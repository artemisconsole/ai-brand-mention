/**
 * A project's results as the files the Claude Code edition (talabadao/seo-pitching) works with, so its Google Sheet and
 * this site show the same figures. The shapes are that repo's: geo.json, keywords.json, traffic.json, rankings.json.
 */

import { buildPitchDetail, type PitchInput } from "./adapter";
import type { Gap } from "./metrics";
import type { SemrushFill, SortedKeyword } from "./semrush/types";

const pct = (share: number) => Number((share * 100).toFixed(1));
const NAME = { chatgpt: "ChatGPT", google_ai: "Google AI Overview" } as const;
const SKILL_ID = { chatgpt: "chatgpt", google_ai: "aiOverview" } as const;
const ENGINES = ["chatgpt", "google_ai"] as const;

export function geoFile(input: PitchInput) {
  const detail = buildPitchDetail(input, "hop");
  const m = detail?.report?.metrics;
  if (!detail?.report || !m) return null;
  const shown = m.brands.slice(0, 10).includes(m.target) ? m.brands.slice(0, 10) : [...m.brands.slice(0, 9), m.target];
  const leader = m.brands.find((b) => !b.isTarget && b.mentions > 0);
  const name = m.target.name;
  const mine = pct(m.target.visibility);
  const named = m.brands.filter((b) => b.mentions > 0).length;
  const totalMentions = m.brands.reduce((n, b) => n + b.mentions, 0);
  const engines = ENGINES.filter((e) => m.answered[e] + m.noAnswer[e] + m.failed[e] > 0).map((e) => ({ id: SKILL_ID[e], name: NAME[e], answersCount: m.answered[e], noAnswerCount: m.noAnswer[e], failedCount: m.failed[e], targetVisibilityPct: pct(m.target.byEngine[e]) }));
  const state = (g: Gap) => Object.fromEntries(g.engines.filter((e) => e.state !== "no-answer" || engines.some((x) => x.id === SKILL_ID[e.engine])).map((e) => [SKILL_ID[e.engine], e.state === "no-answer" ? { answered: false } : { answered: true, cited: e.state === "named" }]));
  return {
    meta: { brand: name, domain: detail.domain ?? "", market: input.locations.join(", "), country: "", language: "en", reportDateIso: new Date(detail.report.finishedAt).toISOString().slice(0, 10), engines, promptCount: m.prompts, mock: false },
    headline: { visibilityPct: mine, sovPct: pct(m.target.shareOfVoice), rank: m.targetRank, brandsNamed: named, totalAnswers: m.totalAnswered, failedAnswers: m.failed.chatgpt + m.failed.google_ai, totalMentions, listedFirst: m.target.firstListed },
    geoSnapshot: {
      totalMentions,
      totalBrandsNamed: named,
      othersSharePct: Number(Math.max(0, 100 - shown.reduce((n, b) => n + pct(b.shareOfVoice), 0)).toFixed(1)),
      competitors: shown.map((b) => ({
        name: b.name,
        domain: b.domain,
        isClient: b.isTarget,
        role: b.isTarget ? "You" : "Competitor",
        visibilityPct: pct(b.visibility),
        sovPct: pct(b.shareOfVoice),
        chatgptCount: Math.round(b.byEngine.chatgpt * m.answered.chatgpt),
        googleAiCount: Math.round(b.byEngine.google_ai * m.answered.google_ai),
        listedFirst: b.firstListed,
      })),
      competitorOpportunityNote: !m.target.mentions
        ? `${name} isn't named in any of the ${m.totalAnswered} AI answers${leader ? `; ${leader.name} is named in ${pct(leader.visibility)}%` : ""}.`
        : `${name} ranks #${m.targetRank} of ${named} brands, named in ${mine}% of AI answers${leader ? `. ${leader.name} is named in ${pct(leader.visibility)}%` : ""}.`,
    },
    byEngine: engines,
    citationSources: detail.report.topSources.map((s) => ({ domain: s.domain, answersCount: s.count, category: s.domain === detail.domain ? "Your site" : "Cited source", isClient: s.domain === detail.domain })),
    prompts: (m.allPrompts ?? m.gaps).map((g) => ({ query: g.prompt, engines: state(g), namedInstead: g.coverage < 1 ? g.named.map((n) => n.name) : [], coveragePct: g.coverage < 0 ? null : Math.round(g.coverage * 100) })),
  };
}

export function keywordsFile(keywords: SortedKeyword[], fill: SemrushFill) {
  if (!keywords.length) return null;
  return {
    source: fill.sources.trafficAndTopics ?? "AI Brand Mention",
    // Null positions below mean "not ranking", which is only true where the client's rankings were looked up.
    positionsChecked: fill.trafficAndTopics?.baseline.openDemand != null,
    keywords: keywords.map((k) => ({ category: k.topic, subCategory: "", keyword: k.keyword, volume: k.volume, position: k.position, ...(k.monthly ? { monthly: k.monthly } : {}) })),
  };
}

export function trafficFile(fill: SemrushFill) {
  const t = fill.trafficAndTopics;
  if (!t || t.baseline.monthlyTrafficTotal === null) return null;
  const b = t.baseline;
  return {
    source: fill.sources.trafficAndTopics ?? "AI Brand Mention",
    asOf: t.asOf ?? fill.updatedAt.slice(0, 7),
    nonBrandMonthly: b.monthlyTrafficNonBrand,
    totalMonthly: b.monthlyTrafficTotal,
    keywordsRanked: b.totalKeywordsRanked,
    keywordsTop10: b.keywordsInTop10,
    competitors: t.marketBenchmark.filter((r) => !r.isClient && !r.isBenchmarkAvg).map((r) => ({ name: r.name, domain: r.domain, totalMonthly: r.brandedTraffic + r.nonBrandedTraffic, nonBrandMonthly: r.unsplit ? null : r.nonBrandedTraffic })),
    markets: (t.markets ?? []).map((m) => ({ country: m.country, main: m.main, totalMonthly: m.brandedTraffic + m.nonBrandedTraffic, nonBrandMonthly: m.nonBrandedTraffic, keywordsRanked: m.keywordsRanked, keywordsTop10: m.keywordsInTop10 })),
    history: t.history ?? [],
  };
}

export function rankingsFile(fill: SemrushFill) {
  const k = fill.keywordMatrix;
  if (!k) return null;
  return {
    source: fill.sources.keywordMatrix ?? "AI Brand Mention",
    sites: k.competitors.map((c) => ({ name: c.name, domain: c.domain })),
    rows: k.rows.map((r) => ({ keyword: r.keyword, volume: r.volume, intent: r.intent, ranks: Object.fromEntries(k.competitors.map((c) => [c.domain, r.ranks[c.id] ?? null])) })),
  };
}
