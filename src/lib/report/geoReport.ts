import { matchesBrand } from "../mentions";
import type { AnalysisSummary, Leaderboard, LeaderboardEntry, PromptResult, SubjectType } from "../types";

/**
 * The "Executive AI visibility" report model, built from one ChatGPT Mentions brand-mode run. It mirrors the
 * GEO visibility snapshot: a headline, a ranked visibility/share-of-voice table, the prompts where the brand is
 * absent (and who is named instead), and concrete opportunities. Percentages are fractions (0..1).
 *
 * Today it has one engine (ChatGPT). `engines` and the per-engine visibility are structured so a second engine
 * (Google AI Overview, via SpySERP) can be added without reshaping the report.
 */

export interface GeoEngineVisibility {
  engine: string;
  /** Answers from this engine that named the brand, as a share of that engine's answers. */
  visibility: number;
  answers: number;
}

export interface GeoBrandRow {
  name: string;
  isClient: boolean;
  /** Share of all answers that name this brand. */
  visibility: number;
  /** Share of all brand mentions across the answers. */
  sov: number;
  mentionCount: number;
  /** Rank by engine (same order as report.engines); omitted while single-engine. */
  byEngine?: number[];
}

export interface GeoGapRow {
  query: string;
  /** Brands named in that answer instead of the client, strongest first. */
  namedInstead: string[];
}

export interface GeoReport {
  brand: string;
  /** "Brand" / "Domain" / "URL" ... so a domain/URL subject isn't mislabelled. */
  subjectNoun: string;
  prompt: string;
  locations: string[];
  /** ISO timestamp the run started. */
  runDate: string;
  model: string;
  engines: string[];
  /** Total AI answers analysed across engines. */
  totalAnswers: number;
  clientVisibility: number;
  clientSov: number;
  /** 1-based rank among named brands, or null when the brand was never named. */
  clientRank: number | null;
  /** How many distinct brands were named across the answers. */
  brandsNamed: number;
  leader: { name: string; visibility: number } | null;
  perEngine: GeoEngineVisibility[];
  ranking: GeoBrandRow[];
  gaps: GeoGapRow[];
  opportunities: string[];
  summaryParagraph: string;
  analysisParagraph: string;
}

export interface GeoReportInput {
  brand: string;
  brandTerms: string[];
  subjectType: SubjectType;
  prompt: string;
  locations: string[];
  startedAt: string;
  model: string;
  summary: AnalysisSummary;
  leaderboard: Leaderboard | null;
  results: PromptResult[];
}

const pct = (n: number, d: number): number => (d > 0 ? n / d : 0);

function nounFor(type: SubjectType): string {
  switch (type) {
    case "rootDomain":
    case "subdomain":
      return "Domain";
    case "subfolder":
      return "Section";
    case "exactUrl":
      return "URL";
    default:
      return "Brand";
  }
}

const fmtPct = (v: number): string => `${Math.round(v * 100)}%`;

/** Join a short list in prose: "A", "A and B", "A, B and C". */
function proseList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Build the report, or null when the run can't support one (market mode, no leaderboard, or no brand). */
export function buildGeoReport(input: GeoReportInput): GeoReport | null {
  const { summary, leaderboard, results, brandTerms } = input;
  const brand = input.brand.trim();
  if (!brand || !leaderboard) return null;

  const totalAnswers = leaderboard.totalPromptsAnalyzed || summary.completed;
  if (totalAnswers <= 0) return null;

  // Rank by named business (full property/brand names, like the template's competitor ranking); the rolled-up
  // chains are a fallback only when no businesses were extracted.
  const source: LeaderboardEntry[] = leaderboard.entries.length ? leaderboard.entries : leaderboard.brands;

  // The client's own row, from the leaderboard when named, else synthesised from the summary so "You" still shows.
  const clientEntry = source.find((e) => matchesBrand(e.name, brandTerms) || matchesBrand(e.brand, brandTerms));
  const rows: Array<{ entry: LeaderboardEntry; isClient: boolean }> = source.map((e) => ({ entry: e, isClient: e === clientEntry }));
  if (!clientEntry) {
    rows.push({
      entry: { name: brand, brand, mentionCount: summary.brandMentionCount, mentionedInIndexes: [], firstCount: 0, avgPosition: null },
      isClient: true,
    });
  }

  const sumMentions = rows.reduce((s, r) => s + r.entry.mentionCount, 0);
  rows.sort((a, b) => b.entry.mentionCount - a.entry.mentionCount || a.entry.name.localeCompare(b.entry.name));

  const ranking: GeoBrandRow[] = rows.map((r) => ({
    name: r.entry.name,
    isClient: r.isClient,
    visibility: pct(r.entry.mentionCount, totalAnswers),
    sov: pct(r.entry.mentionCount, sumMentions),
    mentionCount: r.entry.mentionCount,
  }));

  const named = ranking.filter((r) => r.mentionCount > 0);
  const brandsNamed = named.length;
  const clientIdx = ranking.findIndex((r) => r.isClient);
  const clientRow = clientIdx >= 0 ? ranking[clientIdx] : null;
  const clientNamed = !!clientRow && clientRow.mentionCount > 0;
  const clientRank = clientNamed ? clientIdx + 1 : null;
  const clientVisibility = clientRow?.visibility ?? pct(summary.brandMentionCount, totalAnswers);
  const clientSov = clientRow?.sov ?? 0;
  const leaderRow = named[0] ?? null;
  const leader = leaderRow && !leaderRow.isClient ? { name: leaderRow.name, visibility: leaderRow.visibility } : named[1] ? { name: named[1].name, visibility: named[1].visibility } : null;

  // Prompts where the brand is absent, and who is named instead (strongest brands appearing in that answer).
  const rankByName = new Map(ranking.map((r, i) => [r.name, i]));
  const answered = results.filter((r) => !r.error && r.response.trim());
  const absent = answered.filter((r) => r.brandCount <= 0);
  const gaps: GeoGapRow[] = absent
    .map((r) => {
      const namedInstead = source
        .filter((e) => e.mentionedInIndexes.includes(r.index) && !matchesBrand(e.name, brandTerms))
        .sort((a, b) => (rankByName.get(a.name) ?? 999) - (rankByName.get(b.name) ?? 999))
        .map((e) => e.name);
      return { query: r.prompt, namedInstead };
    })
    // Gaps where a competitor is clearly named are the most actionable; show those first.
    .sort((a, b) => b.namedInstead.length - a.namedInstead.length)
    .slice(0, 8);

  const engines = ["ChatGPT"];
  const perEngine: GeoEngineVisibility[] = [{ engine: "ChatGPT", visibility: clientVisibility, answers: totalAnswers }];

  // Headline paragraphs, in the template's voice.
  const locText = input.locations.length ? input.locations.join(", ") : "all locations";
  const dateText = input.startedAt ? new Date(input.startedAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "";
  const rankText = clientRank ? `#${clientRank} of ${brandsNamed} brands named` : `not named in any of the ${totalAnswers} answers`;
  const leaderText = leader ? `; ${leader.name} leads at ${fmtPct(leader.visibility)}` : "";
  const summaryParagraph =
    `Across ${answered.length} buyer prompts asked on ${engines.join(" and ")} (${locText}${dateText ? `, ${dateText}` : ""}), ` +
    `${brand} was named in ${fmtPct(clientVisibility)} of the ${totalAnswers} AI answers. That ranks ${rankText}${leaderText}. ` +
    `${brand} holds ${fmtPct(clientSov)} share of voice.`;

  const topGapNames = Array.from(new Set(gaps.flatMap((g) => g.namedInstead).slice(0, 6))).slice(0, 3);
  const analysisParagraph = clientNamed
    ? `${brand} ranks ${clientRank === 1 ? "1st" : `#${clientRank}`} of ${brandsNamed} with ${fmtPct(clientVisibility)} visibility` +
      (leader && clientRank !== 1 ? `, but it trails ${leader.name} (${fmtPct(leader.visibility)})` : "") +
      (gaps.length ? `. It is absent from ${gaps.length} prompt${gaps.length === 1 ? "" : "s"}${topGapNames.length ? `, where ${proseList(topGapNames)} are named instead` : ""}.` : ".")
    : `${brand} was not named in any of the ${totalAnswers} answers${topGapNames.length ? `; ${proseList(topGapNames)} are named instead` : ""}. Every tracked prompt is an opportunity to earn a first mention.`;

  // Concrete, data-derived opportunities.
  const opportunities: string[] = [];
  if (gaps.length) {
    const examples = gaps.slice(0, 2).map((g) => `"${g.query}"`);
    opportunities.push(
      `Answer the ${gaps.length} prompt${gaps.length === 1 ? "" : "s"} where ${brand} is absent — e.g. ${proseList(examples)}` +
        `${topGapNames.length ? ` — with pages that cover what ${proseList(topGapNames)} are named for.` : "."}`
    );
  }
  if (leader && clientRank !== 1) {
    opportunities.push(`Close the gap with ${leader.name} (${fmtPct(leader.visibility)} visibility) — ${brand} is at ${fmtPct(clientVisibility)}.`);
  }
  opportunities.push(`Earn mentions and citations on the third-party sources these AI answers rely on (directories, reviews, press), so ${brand} is surfaced more often.`);

  return {
    brand,
    subjectNoun: nounFor(input.subjectType),
    prompt: input.prompt,
    locations: input.locations,
    runDate: input.startedAt,
    model: input.model,
    engines,
    totalAnswers,
    clientVisibility,
    clientSov,
    clientRank,
    brandsNamed,
    leader,
    perEngine,
    ranking,
    gaps,
    opportunities,
    summaryParagraph,
    analysisParagraph,
  };
}
