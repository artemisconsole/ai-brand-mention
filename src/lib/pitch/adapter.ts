import { countMentions, matchesBrand } from "../mentions";
import type { AnalysisSummary, Leaderboard, LeaderboardEntry, PromptResult, SubjectType } from "../types";
import { computeMetrics, type AnswerRow, type BrandInfo, type PitchMetrics } from "./metrics";
import type { Agency, Engine } from "./shared";
import type { Insight, KeywordMatrix, PitchDetail, ProposalPlan, RoadmapPhase, TrafficAndTopics, TrafficForecast } from "./types";
import { buildForecast, buildGrowthForecast } from "./forecast";
import { readableDates } from "./reportText";
import type { SemrushFill } from "./semrush/types";

/**
 * Turns one ChatGPT Mentions brand-mode run into the pitch report's data. It builds the answers/mentions the
 * seo-console metrics expect (one engine, ChatGPT) and reuses their exact computeMetrics, so every figure matches
 * the agency's pitch. The second engine (Google AI Overview) and citations arrive with the SpySERP phase.
 */
export interface PitchInput {
  brand: string;
  brandTerms: string[];
  subjectType: SubjectType;
  locations: string[];
  startedAt: string;
  model: string;
  summary: AnalysisSummary;
  leaderboard: Leaderboard | null;
  results: PromptResult[];
  /** Official website per brand name (resolved once per run), so the report can show real favicons. */
  brandDomains?: Record<string, string>;
  /** Absolute favicon URL per brand name (fetched from each site), the primary favicon source. */
  brandFavicons?: Record<string, string>;
  /** GPT-written report prose (summary, insight, opportunities); falls back to the computed template when absent. */
  copy?: { summary?: string; insight?: string; opportunities?: string[] };
  /** Claude-written technical SEO/GEO audit of the tracked website, shown at the end of the report. */
  techAudit?: import("./types").TechAudit | null;
  /** Google organic (SEO) ranking for the project's service keywords, via SerpApi. */
  keywordRankings?: import("./types").KeywordRankings | null;
  /** Buyer keyword ranking matrix (client + top-5 competitors), from a Semrush paste/import. */
  keywordMatrix?: KeywordMatrix | null;
  /** Brand vs non-brand organic traffic benchmark + priority topic architecture (AI-estimated). */
  trafficAndTopics?: TrafficAndTopics | null;
  /** Deterministic traffic forecast; auto-derived from trafficAndTopics when omitted. */
  forecast?: TrafficForecast | null;
  /** V2 4-Act sales wrapper (narrative pillars, chapter map, topic pillars, timeline). */
  proposalPlan?: ProposalPlan | null;
  /** V1 3-phase execution roadmap. */
  roadmap?: RoadmapPhase[] | null;
  /** The client's industry, from the project. */
  category?: string;
  /** Sections filled from uploaded Semrush files. They replace the run's own version of the same section. */
  semrush?: SemrushFill | null;
}

/** What a person can correct about a report without touching its data. Empty = as measured. */
export interface ReportDetails {
  clientName?: string;
  domain?: string;
  market?: string;
  industry?: string;
  date?: string;
  /** Names the AI answers contain that aren't brands (a suburb, a booking site), left out of every figure. */
  hiddenBrands?: string[];
}

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The resolved website for a brand name (normalised match), or null. */
function domainForName(name: string, domains: Record<string, string> | undefined): string | null {
  if (!domains) return null;
  const key = normName(name);
  if (!key) return null;
  for (const [n, d] of Object.entries(domains)) if (d && normName(n) === key) return d.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
  return null;
}

/** The fetched favicon URL for a brand name (normalised match), or null. */
function faviconForName(name: string, favicons: Record<string, string> | undefined): string | null {
  if (!favicons) return null;
  const key = normName(name);
  if (!key) return null;
  for (const [n, u] of Object.entries(favicons)) if (u && normName(n) === key) return u;
  return null;
}

/** For a domain/URL subject, the host (so the report shows the site's favicon); for a brand name, null. */
function clientDomain(input: PitchInput): string | null {
  if (input.subjectType === "brand") return null;
  const raw = input.brand.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  const host = raw.split(/[/?#]/)[0];
  return host && host.includes(".") ? host.toLowerCase() : null;
}

// Corporate/industry words dropped when matching a brand name to its website (so "Capital World Group" matches
// capitalworldgroup.com and "Viet Tien Garment Corporation" matches viettien...). Kept short to avoid over-stripping.
const BRAND_STOPWORDS = new Set([
  "the", "and", "corporation", "corp", "company", "co", "group", "holdings", "holding", "jsc", "inc", "incorporated",
  "ltd", "limited", "llc", "plc", "enterprise", "enterprises", "international", "intl", "vietnam", "vn",
  "garment", "garments", "textile", "textiles", "apparel", "clothing", "fashion", "manufacturing",
  "cruise", "cruises", "hotel", "hotels", "resort", "resorts", "spa", "travel", "tours",
]);
const brandCore = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !BRAND_STOPWORDS.has(w)).join("");
const domainLabel = (domain: string) => normName((domain || "").replace(/^www\./, "").split(".")[0] ?? "");

/** Map each brand name to a cited site's domain, matching the brand's name (and its stripped core) against the
 * cited domain's registrable label only — never the citation's title, which points at the citing site, not the brand.
 * This resolves the brand and competitors whose own site the AI cited (the common case), with real domains. */
function citationDomainMap(names: string[], sources: Array<{ domain: string }>): Map<string, string> {
  const cands = [...new Set(sources.map((s) => s.domain).filter(Boolean))]
    .map((domain) => ({ domain, label: domainLabel(domain) }))
    .filter((c) => c.label.length >= 3);
  const out = new Map<string, string>();
  for (const name of names) {
    const full = normName(name);
    const core = brandCore(name);
    if (full.length < 4 && core.length < 4) continue;
    const hit =
      cands.find((c) => c.label === full || c.label === core) ??
      cands.find((c) => c.label.length >= 6 && (full.includes(c.label) || c.label.includes(full))) ??
      cands.find((c) => core.length >= 6 && c.label.length >= 6 && (core.includes(c.label) || c.label.includes(core)));
    if (hit) out.set(name, hit.domain);
  }
  return out;
}

const asPct = (v: number) => `${Math.round(v * 100)}%`;
const quote = (s: string) => `“${s}”`;
function proseList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Rule-based takeaway + three opportunities, in the pitch's plain voice (no invented figures). */
function buildInsight(m: PitchMetrics, brand: string): Insight {
  const rivals = m.brands.filter((b) => !b.isTarget);
  const leader = rivals[0] ?? null;
  const gapNames = Array.from(new Set(m.gaps.flatMap((g) => g.named.map((n) => n.name)))).slice(0, 3);

  let insight: string;
  if (m.target.mentions === 0) {
    insight = leader
      ? `${brand} is not named in any answer, while ${leader.name} is named in ${asPct(leader.visibility)}. Every tracked prompt is an opening to earn a first mention.`
      : `${brand} is not named in any answer.`;
  } else if (m.targetRank === 1) {
    insight = leader
      ? `${brand} leads on AI visibility (${asPct(m.target.visibility)}), ahead of ${leader.name} (${asPct(leader.visibility)}), but it is still absent from ${m.gaps.length} prompt${m.gaps.length === 1 ? "" : "s"}.`
      : `${brand} leads on AI visibility at ${asPct(m.target.visibility)}.`;
  } else {
    insight = `${brand} ranks #${m.targetRank} of ${m.brands.length} at ${asPct(m.target.visibility)} visibility${leader ? `, behind ${leader.name} (${asPct(leader.visibility)})` : ""}${gapNames.length ? `, and is absent from prompts where ${proseList(gapNames)} are named instead` : ""}.`;
  }

  const opportunities: string[] = [];
  if (m.gaps.length) {
    const examples = m.gaps.slice(0, 2).map((g) => quote(g.prompt));
    opportunities.push(
      `Publish pages that answer the ${m.gaps.length} prompt${m.gaps.length === 1 ? "" : "s"} where ${brand} is absent, for example ${proseList(examples)}${gapNames.length ? `, covering what ${proseList(gapNames)} are named for.` : "."}`
    );
  }
  if (leader && m.targetRank !== 1) {
    opportunities.push(`Close the visibility gap with ${leader.name} (${asPct(leader.visibility)}); ${brand} is at ${asPct(m.target.visibility)}.`);
  }
  opportunities.push(`Earn mentions on the third-party sites these AI answers cite most, and add structured data so engines can quote your facts directly.`);

  return { insight, opportunities: opportunities.slice(0, 3) };
}

const nextMonth = (asOf: string) => {
  const [year, month] = asOf.split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
};

/**
 * The forecast that fits the data. With the client's positions known: current traffic plus the keywords it doesn't rank
 * for yet. Older data only has total demand, so it keeps the first model and the figures its reports already show:
 * null when the site already gets more non-brand visits than that demand would bring.
 */
export function forecastFrom(t: TrafficAndTopics | null | undefined): TrafficForecast | null {
  const b = t?.baseline;
  if (!b) return null;
  if (b.openDemand !== undefined) {
    const now = b.monthlyTrafficTotal ?? b.monthlyTrafficNonBrand;
    return now === null || !b.openDemand ? null : buildGrowthForecast({ baselineOrganic: now, openVolume: b.openDemand, startMonth: t.asOf ? nextMonth(t.asOf) : null, seasonality: t.seasonality });
  }
  if (!b.totalAddressableDemand || b.monthlyTrafficNonBrand == null) return null;
  const forecast = buildForecast({ baselineOrganic: b.monthlyTrafficNonBrand, addressableVolume: b.totalAddressableDemand });
  return forecast.months[11].organic > b.monthlyTrafficNonBrand ? forecast : null;
}

/** Puts uploaded Semrush sections over whatever the run or file had. */
export function withSemrush(pitch: PitchDetail, fill: SemrushFill | null | undefined): PitchDetail {
  if (!fill) return pitch;
  const trafficAndTopics = fill.trafficAndTopics ?? pitch.trafficAndTopics;
  return {
    ...pitch,
    keywordMatrix: fill.keywordMatrix ?? pitch.keywordMatrix,
    trafficAndTopics,
    forecast: fill.trafficAndTopics ? forecastFrom(fill.trafficAndTopics) : pitch.forecast,
    sources: { ...pitch.sources, ...fill.sources },
  };
}

export function buildPitchDetail(input: PitchInput, agency: Agency, details: ReportDetails = {}): PitchDetail | null {
  const brand = input.brand.trim();
  if (!brand || !input.leaderboard) return null;

  const ordered = input.results.filter((r) => !r.error && r.response.trim()).sort((a, b) => a.index - b.index);
  if (!ordered.length) return null;
  const pos = new Map<number, number>();
  ordered.forEach((r, i) => pos.set(r.index, i));
  const prompts = ordered.map((r) => r.prompt);

  // Competitors are the named businesses that aren't the client; the client is tracked by subject match.
  const hidden = new Set((details.hiddenBrands ?? []).map(normName));
  const src: LeaderboardEntry[] = (input.leaderboard.entries.length ? input.leaderboard.entries : input.leaderboard.brands).filter((e) => !hidden.has(normName(e.name)));
  const competitors = src.filter((e) => !matchesBrand(e.name, input.brandTerms) && !matchesBrand(e.brand, input.brandTerms));
  // Favicons come from each brand's domain via Google's favicon service (the proven path — it already renders the
  // citation favicons). Domain priority: the citation the AI gave (real, free) → the GPT-resolved map → the client's
  // own URL for the tracked brand. This applies to the tracked brand too, which was previously skipped.
  const citeDomains = citationDomainMap(
    [brand, ...competitors.map((e) => e.name)],
    input.results.flatMap((r) => r.aiOverview?.sources ?? []),
  );
  const resolve = (name: string) => citeDomains.get(name) ?? domainForName(name, input.brandDomains);
  const targetDomain = clientDomain(input) ?? resolve(brand);
  // "Listed first" counts come from the ChatGPT leaderboard; the tracked brand's own entry carries its count.
  const firstListedOf = (name: string) => src.find((e) => e.name === name)?.firstCount ?? 0;
  const targetFirst = (src.find((e) => matchesBrand(e.name, input.brandTerms) || matchesBrand(e.brand, input.brandTerms)) ?? input.leaderboard.brands.find((e) => matchesBrand(e.name, input.brandTerms)))?.firstCount ?? 0;
  const brands: BrandInfo[] = [
    { name: brand, domain: targetDomain, favicon: faviconForName(brand, input.brandFavicons), firstListed: targetFirst, isTarget: true },
    ...competitors.map((e) => ({ name: e.name, domain: resolve(e.name) ?? null, favicon: faviconForName(e.name, input.brandFavicons), firstListed: firstListedOf(e.name), isTarget: false })),
  ];

  const answers: AnswerRow[] = [];
  const mentions: Record<string, string[]> = {};
  const add = (idx: number, engine: Engine, name: string) => {
    const k = `${idx}:${engine}`;
    (mentions[k] ??= []).push(name);
  };
  for (const r of ordered) {
    const idx = pos.get(r.index)!;
    // ChatGPT engine: always asked. The client is tracked by subject match; competitors by the leaderboard below.
    answers.push({ idx, engine: "chatgpt", status: "done", answer: { hasAnswer: true, text: "", entities: [], sources: [] } });
    if (r.brandCount > 0) add(idx, "chatgpt", brand);
    // Google AI Overview engine: only when it was fetched (SerpApi). Scan its text for every named brand.
    const ov = r.aiOverview;
    if (ov) {
      answers.push({ idx, engine: "google_ai", status: "done", answer: { hasAnswer: ov.present, text: "", entities: [], sources: ov.sources } });
      if (ov.present) {
        if (ov.brandCount > 0) add(idx, "google_ai", brand);
        for (const e of competitors) if (countMentions(ov.text, e.name) > 0) add(idx, "google_ai", e.name);
      }
    }
  }
  for (const e of competitors) for (const gi of e.mentionedInIndexes) {
    const p = pos.get(gi);
    if (p !== undefined) add(p, "chatgpt", e.name);
  }

  // "Where AI gets its answers": how many overview answers cite each site.
  const srcCount = new Map<string, number>();
  for (const r of ordered) {
    const domains = new Set((r.aiOverview?.sources ?? []).map((s) => s.domain).filter(Boolean));
    for (const d of domains) srcCount.set(d, (srcCount.get(d) ?? 0) + 1);
  }
  const topSources = [...srcCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([domain, count]) => ({ domain, count }));

  const metrics = computeMetrics({ prompts, answers, brands, mentions, targetDomain: targetDomain ?? "" });
  const finishedAt = (input.startedAt && Date.parse(input.startedAt)) || Date.now();

  // Renamed only now: every figure above is counted under the name the answers were searched for.
  const displayName = details.clientName?.trim() || brand;
  metrics.target.name = displayName;

  // GPT-written prose when present; otherwise the computed template. It quotes figures, so it is dropped when brands
  // were taken out and the figures changed.
  const copy = hidden.size ? undefined : input.copy;
  const base = buildInsight(metrics, displayName);
  const insight = {
    insight: readableDates(copy?.insight?.trim() || base.insight),
    opportunities: (copy?.opportunities?.length ? copy.opportunities.slice(0, 3) : base.opportunities).map(readableDates),
  };

  const pitch: PitchDetail = {
    brandName: displayName,
    domain: details.domain?.trim() || targetDomain,
    dateLabel: details.date?.trim() || undefined,
    agency,
    profile: {
      category: details.industry?.trim() || input.category?.trim() || "",
      market: { location: input.locations[0] ?? "", language: "en" },
      countries: details.market?.trim() ? [details.market.trim()] : input.locations,
      languages: ["en"],
    },
    report: { metrics, insight, topSources, finishedAt, summary: copy?.summary?.trim() ? readableDates(copy.summary.trim()) : undefined },
    techAudit: input.techAudit ?? null,
    keywordRankings: input.keywordRankings ?? null,
    keywordMatrix: input.keywordMatrix ?? null,
    trafficAndTopics: input.trafficAndTopics ?? null,
    forecast: input.forecast ?? forecastFrom(input.trafficAndTopics),
    proposalPlan: input.proposalPlan ?? null,
    roadmap: input.roadmap ?? null,
  };
  return withSemrush(pitch, input.semrush);
}
