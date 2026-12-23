/** Report Studio: the sourced sections of a completed pitching run. Isomorphic. */

import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import type { BrandScore } from "@/lib/pitch/metrics";
import { buildProposalPlan } from "@/lib/pitch/proposalPlan";
import { ENGINE_LABEL, ENGINES, type Agency, type Engine } from "@/lib/pitch/shared";
import { summarySentences } from "@/lib/pitch/summary";
import { AI_ESTIMATE, count, type StudioSections } from "./sections";

const pct = (fraction: number) => Number((fraction * 100).toFixed(1));
const dateOf = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Null when the run has no usable answers. */
export function sectionsFromRun(input: PitchInput, agency: Agency): StudioSections | null {
  const pitch = buildPitchDetail(input, agency);
  const report = pitch?.report;
  if (!pitch || !report) return null;

  const m = report.metrics;
  const market = pitch.profile.countries.join(", ");
  const date = dateOf(report.finishedAt);
  // An engine that was never asked (no SerpApi key) is left out, not shown as 0%.
  const asked: Engine[] = ENGINES.filter((e) => m.answered[e] + m.noAnswer[e] + m.failed[e] > 0);
  const engineNames = asked.map((e) => ENGINE_LABEL[e]).join(" and ");
  const brand = (b: BrandScore) => ({ name: b.name, isClient: b.isTarget, visibilityPct: pct(b.visibility), sovPct: pct(b.shareOfVoice), listedFirst: b.firstListed });

  const sections: StudioSections = {
    client: pitch.brandName,
    domain: pitch.domain ?? undefined,
    market: market || undefined,
    industry: pitch.profile.category || undefined,
    reportDate: date,
    summary: report.summary || summarySentences(m, market, date),
    takeaway: report.insight.insight || undefined,
    geo: {
      prompts: m.prompts,
      totalAnswers: m.totalAnswered,
      engines: asked.map((e) => ({ id: e, name: ENGINE_LABEL[e], answers: m.answered[e], visibilityPct: m.answered[e] ? pct(m.target.byEngine[e]) : null })),
      brands: m.brands.map(brand),
      brandsNamed: m.brands.filter((b) => b.mentions > 0).length,
      promptRows: (m.allPrompts ?? m.gaps).map((g) => ({
        query: g.prompt,
        states: Object.fromEntries(g.engines.filter((e) => asked.includes(e.engine)).map((e) => [e.engine, e.state])),
        namedInstead: g.named.map((n) => n.name),
        coveragePct: g.coverage < 0 ? null : Math.round(g.coverage * 100),
      })),
      citations: report.topSources.map((s) => ({ domain: s.domain, answers: s.count })),
      opportunities: report.insight.opportunities,
    },
    roadmap: (() => {
      const plan = (pitch.proposalPlan ?? buildProposalPlan(pitch)).workstreamTimeline;
      return plan?.phases.map((p, i) => ({
        phase: p.range,
        timeframe: p.label,
        focus: plan.tracks.map((t) => t.cells[i]).filter(Boolean).join("; ") || p.focus,
      }));
    })(),
    methodology:
      `${m.prompts} buyer prompts that don't name any brand were each asked once on ${engineNames}${market ? ` from ${market}` : ""} on ${date}, giving ${m.totalAnswered} answers. ` +
      "Visibility is the share of answers that name a brand. Share of voice is a brand's share of all brand mentions. AI answers change from one asking to the next, so this is a snapshot, not a ranking.",
    sources: { geo: `${m.totalAnswered} answers from ${engineNames}, ${date}` },
  };

  const matrix = pitch.keywordMatrix;
  const rankings = pitch.keywordRankings;
  if (matrix && !matrix.mock && matrix.rows.length) {
    sections.keywords = {
      sites: matrix.competitors.map((c) => c.shortName || c.name),
      rows: matrix.rows.map((r) => ({ keyword: r.keyword, volume: r.volume || null, intent: r.intent, ranks: matrix.competitors.map((c) => r.ranks[c.id] ?? null) })),
    };
    sections.sources.keywords = `Semrush export, ${matrix.searchEngineLabel}`;
  } else if (rankings && !rankings.mock && rankings.rows.length) {
    const sites = [...rankings.rows].sort((a, b) => Number(b.isTarget) - Number(a.isTarget)).slice(0, 6);
    sections.keywords = {
      sites: sites.map((s) => s.name),
      rows: rankings.keywords.map((keyword, i) => ({ keyword, volume: null, intent: "", ranks: sites.map((s) => s.positions[i] ?? null) })),
    };
    sections.sources.keywords = `Google organic results (top ${rankings.depth}) via SerpApi, ${date}`;
  }

  const traffic = pitch.trafficAndTopics;
  if (traffic && !traffic.mock) {
    const b = traffic.baseline;
    sections.traffic = {
      nonBrandMonthly: b.monthlyTrafficNonBrand,
      totalMonthly: b.monthlyTrafficTotal,
      keywordsRanked: b.totalKeywordsRanked,
      keywordsTop10: b.keywordsInTop10,
      addressableDemand: b.totalAddressableDemand,
      topics: traffic.topicClusters.map((t) => ({ topic: t.topic, keywords: t.keywordCount, volume: t.monthlyVolume, allocationPct: t.allocationPct, fit: t.conversionFit })),
    };
    if (traffic.estimated) sections.sources.traffic = AI_ESTIMATE;
    // The forecast is arithmetic on the traffic figures, so it is only as good as they are.
    const f = pitch.forecast;
    if (f) {
      const a = f.assumptions;
      sections.forecast = { months: f.months, baselineMonthly: f.baselineMonthly, month12Enquiries: f.commercialImpact.month12Enquiries };
      sections.sources.forecast =
        `Forecast model: ${a.targetTop10CoveragePct}% top-10 coverage × ${a.blendedCtrPct.toFixed(1)}% click-through on ${count(a.addressableVolume)} searches a month` +
        (traffic.estimated ? ". Search demand is an AI estimate" : "");
    }
  }

  const audit = pitch.techAudit;
  if (audit && !audit.mock && audit.checks.length) {
    const priority = (c: (typeof audit.checks)[number]) => c.priority ?? ({ bad: "P1", warn: "P2", info: "P3", good: "passed" } as const)[c.status];
    sections.audit = {
      score: audit.score,
      statusLabel: audit.statusLabel ?? "",
      summary: audit.summary,
      issues: audit.checks
        .filter((c) => priority(c) !== "passed")
        .map((c) => ({ priority: priority(c), title: c.label, finding: c.finding, fix: c.recommendation ?? "" }))
        .sort((x, y) => x.priority.localeCompare(y.priority)),
    };
    sections.sources.audit = `Automated page audit of ${audit.url}, ${date}`;
  }
  return sections;
}
