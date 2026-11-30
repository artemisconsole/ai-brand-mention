import { countMentions, matchesBrand } from "../mentions";
import type { AnalysisSummary, Leaderboard, LeaderboardEntry, PromptResult, SubjectType } from "../types";
import { computeMetrics, type AnswerRow, type BrandInfo, type PitchMetrics } from "./metrics";
import type { Agency, Engine } from "./shared";
import type { Insight, PitchDetail } from "./types";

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

/** A strict, last-resort favicon source: a competitor gets a site only when its normalised name EXACTLY equals a
 * cited site's registrable label (the part before the first dot). Looser matching produced wrong icons (e.g. a brand
 * mentioned on a google.com result page getting Google's favicon), so it was removed in favour of the resolved map. */
function inferCompetitorDomains(names: string[], sources: Array<{ domain: string; title: string | null }>): Map<string, string> {
  const cands = sources
    .map((s) => ({ domain: s.domain, label: normName((s.domain || "").replace(/^www\./, "").split(".")[0] ?? "") }))
    .filter((c) => c.domain && c.label.length >= 4);
  const out = new Map<string, string>();
  for (const name of names) {
    const key = normName(name);
    if (key.length < 4) continue;
    const hit = cands.find((c) => c.label === key);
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

export function buildPitchDetail(input: PitchInput, agency: Agency): PitchDetail | null {
  const brand = input.brand.trim();
  if (!brand || !input.leaderboard) return null;

  const ordered = input.results.filter((r) => !r.error && r.response.trim()).sort((a, b) => a.index - b.index);
  if (!ordered.length) return null;
  const pos = new Map<number, number>();
  ordered.forEach((r, i) => pos.set(r.index, i));
  const prompts = ordered.map((r) => r.prompt);

  // Competitors are the named businesses that aren't the client; the client is tracked by subject match.
  const src: LeaderboardEntry[] = input.leaderboard.entries.length ? input.leaderboard.entries : input.leaderboard.brands;
  const competitors = src.filter((e) => !matchesBrand(e.name, input.brandTerms) && !matchesBrand(e.brand, input.brandTerms));
  // Favicons: prefer the resolved website map (reliable), then a strict citation match, else null (clean initials).
  const compDomains = inferCompetitorDomains(
    competitors.map((e) => e.name),
    input.results.flatMap((r) => r.aiOverview?.sources ?? []),
  );
  const targetDomain = clientDomain(input) ?? domainForName(brand, input.brandDomains);
  const brands: BrandInfo[] = [
    { name: brand, domain: targetDomain, favicon: faviconForName(brand, input.brandFavicons), isTarget: true },
    ...competitors.map((e) => ({ name: e.name, domain: domainForName(e.name, input.brandDomains) ?? compDomains.get(e.name) ?? null, favicon: faviconForName(e.name, input.brandFavicons), isTarget: false })),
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

  // GPT-written prose when present; otherwise the computed template.
  const base = buildInsight(metrics, brand);
  const insight = {
    insight: input.copy?.insight?.trim() || base.insight,
    opportunities: input.copy?.opportunities?.length ? input.copy.opportunities.slice(0, 3) : base.opportunities,
  };

  return {
    brandName: brand,
    domain: targetDomain,
    agency,
    profile: {
      category: "",
      market: { location: input.locations[0] ?? "", language: "en" },
      countries: input.locations.length ? input.locations : [],
      languages: ["en"],
    },
    report: { metrics, insight, topSources, finishedAt, summary: input.copy?.summary?.trim() || undefined },
  };
}
