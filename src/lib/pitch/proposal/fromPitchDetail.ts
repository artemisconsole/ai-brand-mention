/**
 * Turns a run (or an imported file) with its Semrush data into what a proposal template needs. Every figure comes from
 * those two; a section nobody has measured is null. Text around the figures is written here from the figures, so it
 * never claims something the data doesn't show.
 */

import { forecastCumulative } from "@/lib/pitch/forecast";
import { matrixFromRankings, matrixInsights } from "@/lib/pitch/keywordMatrix";
import { buildProposalPlan } from "@/lib/pitch/proposalPlan";
import { reportDate, reportMarket } from "@/lib/pitch/reportText";
import { summarySentences } from "@/lib/pitch/summary";
import type { BrandScore } from "@/lib/pitch/metrics";
import type { KeywordMatrix, PitchDetail, TechPriority } from "@/lib/pitch/types";
import type { ProposalData, ProposalForecast, ProposalGeoSnapshot, ProposalKeywordMatrix, ProposalKpi, ProposalPromptGaps, ProposalRoadmapPhase, ProposalTechnicalAudit, ProposalTrafficAndTopics } from "./contract";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const num1 = (f: number) => Number((f * 100).toFixed(1));
const pct1 = (f: number) => `${num1(f).toFixed(1)}%`;

/** The priority of an audit check: its own, or the one its status implies. */
const priorityOf = (status: string, explicit?: TechPriority): TechPriority => explicit ?? (({ bad: "P1", warn: "P2", info: "P3" }) as Record<string, TechPriority>)[status] ?? "passed";

/** Splits "Do this, because that" into a heading and the rest, so the card doesn't say the same thing twice. */
function titled(text: string, fallback: string): { title: string; description: string } {
  const at = text.search(/[,:;](?=\s)|\.(?=\s|$)/);
  const first = at > 0 ? text.slice(0, at).trim() : "";
  if (first.length < 6 || first.length > 80) return { title: fallback, description: text };
  const rest = text.slice(at + 1).trim().replace(/^(and|but|so)\s+/i, "");
  return { title: first, description: rest.length >= 20 ? rest[0].toUpperCase() + rest.slice(1) : text };
}

/** The rankings from a Semrush file, else from the run's own Google check. */
function measuredMatrix(pitch: PitchDetail): KeywordMatrix | null {
  if (pitch.keywordMatrix?.rows.length) return pitch.keywordMatrix;
  return pitch.keywordRankings && !pitch.keywordRankings.mock ? matrixFromRankings(pitch.keywordRankings, pitch) : null;
}

function matrixSection(m: KeywordMatrix | null): ProposalKeywordMatrix | null {
  if (!m) return null;
  return {
    searchEngineLabel: m.searchEngineLabel,
    competitors: m.competitors.slice(0, 6),
    rows: m.rows.slice(0, 14),
    insights: m.insights.length ? m.insights : matrixInsights(m),
  };
}

function trafficSection(pitch: PitchDetail): ProposalTrafficAndTopics | null {
  const t = pitch.trafficAndTopics;
  if (!t || t.mock) return null;
  return { baseline: t.baseline, marketBenchmark: t.marketBenchmark, topicClusters: t.topicClusters, markets: (t.markets?.length ?? 0) > 1 ? t.markets : undefined, estimated: t.estimated };
}

function forecastSection(pitch: PitchDetail): ProposalForecast | null {
  const f = pitch.forecast;
  if (!f || pitch.trafficAndTopics?.mock) return null;
  const at = (i: number) => f.months[i].organic + f.months[i].aiSearch;
  const g = f.growth;
  const extra = (i: number) => fmt(at(i) - (f.months[i].baseline ?? 0));
  return {
    ...f,
    estimated: pitch.trafficAndTopics?.estimated,
    phases: g ? [
      { kicker: "Months 1–3 · Foundation", text: `Technical fixes, entity schema and the first quick-win pages, on top of today's ${fmt(f.baselineMonthly)} visits a month.` },
      { kicker: "Months 4–6 · Topic Hubs", text: `Priority topic hubs enter the Top 10. By month 6 that is ${extra(5)} extra visits a month.` },
      { kicker: "Months 7–12 · Authority Scale", text: `Steady page-one rankings and AI citations add ${extra(11)} visits in month 12, and ${fmt(g.conservative.yearExtra)}–${fmt(g.optimistic.yearExtra)} over the year.` },
    ] : [
      { kicker: "Months 1–3 · Foundation", text: `Technical fixes, entity schema and initial quick-win pages lift monthly visits off the ${fmt(f.baselineMonthly)}/mo baseline.` },
      { kicker: "Months 4–6 · Topic Hubs", text: `Priority topic hubs enter the Top 10 and AI citations compound to ~${fmt(at(5))}/mo.` },
      { kicker: "Months 7–12 · Authority Scale", text: `Top 5–10 stability plus rising AI visibility reaches ${fmt(at(11))} visits/mo (~${fmt(forecastCumulative(f).total)} Year-1 visits).` },
    ],
  };
}

function auditSection(pitch: PitchDetail): ProposalTechnicalAudit | null {
  const a = pitch.techAudit;
  if (!a || a.mock || !a.checks.length) return null;
  const checks = a.checks.map((c) => ({ ...c, priority: priorityOf(c.status, c.priority) }));
  return {
    score: a.score,
    statusLabel: a.statusLabel ?? "",
    summary: a.summary,
    issues: checks.flatMap((c) => (c.priority === "passed" ? [] : [{ priority: c.priority, title: c.label, impact: c.impact ?? "SEO", finding: c.finding, fix: c.recommendation ?? "" }])),
    passedChecks: checks.filter((c) => c.priority === "passed").map((c) => ({ title: c.label, detail: c.finding })),
  };
}

const roadmap = (name: string, p1: number, topics: number, target: string | null): ProposalRoadmapPhase[] => [
  {
    phase: "Phase 01",
    timeframe: "Month 1",
    title: "Technical & AI Entity Foundation",
    deliverables: [
      p1 ? `Resolve the ${p1} P1 critical blocker${p1 === 1 ? "" : "s"}` : "Audit the site and fix what blocks Google and AI crawlers",
      "Publish entity schema (Organisation, Service, FAQPage) and verify clean Googlebot & AI crawler access",
      "Configure enquiry/booking conversion tracking and Search Console hub segments",
    ],
  },
  {
    phase: "Phase 02",
    timeframe: "Months 2–4",
    title: "Priority Topic Hubs & Content",
    deliverables: [
      `Launch the ${topics ? `top ${Math.min(3, topics)} ` : ""}non-brand topic hubs with conversion-engineered pages`,
      "Build hub-and-spoke internal linking and align facts across the sources AI engines cite",
      "Resolve P2 high-priority audit items to strengthen discoverability and page speed",
    ],
  },
  {
    phase: "Phase 03",
    timeframe: "Months 5–12",
    title: "Authority Scale & AI Citation Growth",
    deliverables: [
      "Scale supporting content to push priority keywords into Top 5–10 stability",
      "Earn recurring AI Search citations across the high-intent buyer prompts",
      target ? `Reach ${target} and report on booking-enquiry impact` : `Report on enquiry growth for ${name} each quarter`,
    ],
  },
];

interface GeoParts {
  snapshot: ProposalGeoSnapshot;
  gaps: ProposalPromptGaps;
  kpis: { first: ProposalKpi; spare: ProposalKpi[] };
  /** What to say about the leader, when the client isn't it. */
  behind: string | null;
  method: string;
}

function geoSection(pitch: PitchDetail, date: string, market: string): GeoParts | null {
  const report = pitch.report;
  if (!report) return null;
  const m = report.metrics;
  const { target, targetRank: rank } = m;
  const name = pitch.brandName;
  const shown = m.brands.slice(0, 8);
  if (!shown.some((b) => b.isTarget)) shown.push(target);
  const count = (b: BrandScore, e: "chatgpt" | "google_ai") => Math.round((b.byEngine[e] ?? 0) * (m.answered[e] ?? 0));
  const mentions = m.totals?.mentions ?? m.brands.reduce((n, b) => n + b.mentions, 0);
  const named = m.totals?.brandsNamed ?? Math.max(m.brands.filter((b) => b.mentions > 0).length, 1);
  const leader = m.brands.find((b) => !b.isTarget && b.mentions > 0) ?? null;
  const gap = leader ? Math.round((leader.visibility - target.visibility) * 100) : 0;
  const domain = (pitch.domain ?? "").toLowerCase();
  const toWin = m.allPrompts?.filter((p) => p.coverage >= 0 && p.coverage < 1).length ?? m.gaps.length;

  let standing: string;
  if (!target.mentions) standing = `None of the ${m.totalAnswered} answers name ${name} yet. Every tracked prompt is an opening to earn a first mention.`;
  else if (rank === 1) standing = `${name} leads the ${named} brands named.${toWin ? ` The work now is to hold that place and win the ${toWin} prompt${toWin === 1 ? "" : "s"} where an engine still leaves it out.` : ""}`;
  else standing = `${name} ranks #${rank} of the ${named} brands named. ${rank <= 3 ? `Closing the ${gap}-point gap to ${leader?.name ?? "the leader"}` : "Moving into the Top 3"} puts it inside more high-intent AI answers.`;

  return {
    snapshot: {
      clientRank: rank,
      totalMentions: mentions,
      totalBrandsNamed: named,
      competitorOpportunityNote: standing,
      competitors: shown.map((b) => ({
        name: b.name,
        domain: b.domain ?? "",
        isClient: b.isTarget,
        role: b.isTarget ? "You" : "Competitor",
        visibilityPct: num1(b.visibility),
        sovPct: num1(b.shareOfVoice),
        chatgptCount: count(b, "chatgpt"),
        googleAiCount: count(b, "google_ai"),
        listedFirst: b.firstListed ?? 0,
      })),
    },
    gaps: {
      gaps: m.gaps.map((g) => {
        const cited = (e: string) => {
          const state = g.engines.find((x) => x.engine === e)?.state;
          return state === "named" ? true : state === "not-named" ? false : null;
        };
        return {
          query: g.prompt,
          chatgptCited: cited("chatgpt"),
          googleAiCited: cited("google_ai"),
          namedInstead: g.named.map((n) => ({ name: n.name, domain: n.domain ?? "" })),
          extraCount: g.more,
          coveragePct: Math.max(0, Math.round(g.coverage * 100)),
        };
      }),
      citationSources: report.topSources.map((s) => ({ domain: s.domain, answersCount: s.count, category: s.domain === domain ? "Your Site" : "Cited source", isClient: s.domain === domain })),
      opportunities: report.insight.opportunities.slice(0, 3).map((text, i) => titled(text, `Priority GEO action ${i + 1}`)),
    },
    kpis: {
      first: {
        id: "visibility",
        label: "AI Visibility Score",
        value: pct1(target.visibility),
        delta: !target.mentions ? `Not named in ${m.totalAnswered} answers` : `Rank #${rank}${!leader ? "" : rank === 1 ? ` · +${Math.max(0, -gap)}pp vs #2` : ` · -${gap}pp vs #1 leader`}`,
      },
      spare: [
        { id: "sov", label: "AI Share of Voice", value: pct1(target.shareOfVoice), delta: `Of ${fmt(mentions)} brand mentions` },
        { id: "missing", label: "Prompts to Win", value: `${toWin} of ${m.prompts}`, delta: "Missing from at least one AI engine" },
        { id: "first", label: "Listed First", value: `${target.firstListed ?? 0}×`, delta: "Times named ahead of every other brand" },
      ],
    },
    behind: rank > 1 && leader ? `${leader.name} is named in ${pct1(leader.visibility)} of AI answers and ${name} in ${pct1(target.visibility)}.` : null,
    method: `${m.prompts} unbranded buyer prompts${market ? ` for ${market}` : ""} were each asked on ChatGPT${m.answered.google_ai > 0 ? " and Google AI Overview" : ""} on ${date}, giving ${m.totalAnswered} answers. Visibility is the share of answers naming a brand; Share of Voice is a brand's share of all ${fmt(mentions)} brand mentions.`,
  };
}

export function proposalFromPitchDetail(pitch: PitchDetail): ProposalData {
  const name = pitch.brandName;
  const date = reportDate(pitch);
  const market = reportMarket(pitch);
  const metrics = pitch.report?.metrics;

  const geo = geoSection(pitch, date, market);
  const rankings = measuredMatrix(pitch);
  const matrix = matrixSection(rankings);
  const traffic = trafficSection(pitch);
  const forecast = forecastSection(pitch);
  const audit = auditSection(pitch);
  // The plan's own sentences must not mention a section the proposal doesn't have.
  const plan = pitch.proposalPlan ?? buildProposalPlan({ ...pitch, keywordMatrix: rankings, trafficAndTopics: traffic && pitch.trafficAndTopics, forecast: forecast && pitch.forecast, techAudit: audit && pitch.techAudit });

  /* Headline figures: the four that matter most among those the data can give */
  const demand = traffic?.topicClusters.reduce((n, t) => n + t.monthlyVolume, 0) ?? 0;
  const keywords = traffic?.topicClusters.reduce((n, t) => n + t.keywordCount, 0) ?? 0;
  const topics = traffic?.topicClusters.length ?? 0;
  const nonBrand = traffic?.baseline.monthlyTrafficNonBrand ?? null;
  const branded = traffic?.baseline.brandedSharePct ?? null;
  const visits = traffic?.baseline.monthlyTrafficTotal;
  const m12 = forecast ? forecast.months[11] : null;
  const label = (text: string) => (traffic?.estimated ? `${text} (AI est.)` : text);
  const kpis = [
    geo?.kpis.first,
    nonBrand !== null && { id: "nonbrand", label: label("Non-Brand SEO Traffic"), value: `${fmt(nonBrand)} / mo`, delta: branded === null ? "Visits from non-brand searches" : `${branded}% branded dependency${visits ? ` (${fmt(visits)} total)` : ""}` },
    demand > 0 && { id: "demand", label: label("Addressable Demand"), value: `${fmt(demand)} / mo`, delta: `${fmt(keywords)} keywords across ${topics} topic hub${topics === 1 ? "" : "s"}` },
    m12 && forecast?.growth && { id: "target", label: label("Extra Visits in Year One"), value: `+${fmt(forecast.growth.conservative.yearExtra)}`, delta: `Up to +${fmt(forecast.growth.optimistic.yearExtra)} in the optimistic case` },
    m12 && !forecast?.growth && { id: "target", label: label("12-Month Target"), value: `${fmt(m12.organic + m12.aiSearch)} / mo`, delta: `${fmt(m12.organic)} Organic + ${fmt(m12.aiSearch)} AI Search` },
    ...(geo?.kpis.spare ?? []),
  ];

  /* Why now: only what the data shows */
  const clientCol = matrix?.competitors.find((s) => s.isClient)?.id;
  const lost = matrix?.rows.filter((r) => !(clientCol && r.ranks[clientCol]) && matrix.competitors.some((s) => !s.isClient && r.ranks[s.id])).length ?? 0;
  const whyNow = [
    geo?.behind,
    lost > 0 && `Competitors ${geo?.behind ? "also " : ""}rank in Google's top 10 for ${lost} buyer keyword${lost === 1 ? "" : "s"} where ${name} doesn't.`,
    "AI search is still taking shape: brands that fix the technical basics, build topic hubs and earn citations now are the ones the engines learn to recommend.",
  ];

  const from = pitch.sources?.trafficAndTopics;
  const method = [
    pitch.prose?.methodology ?? geo?.method,
    matrix && `Google positions: ${pitch.sources?.keywordMatrix ?? matrix.searchEngineLabel}, top 10 only.`,
    traffic?.estimated && "Organic traffic, search demand and topic volumes are AI estimates, not measured figures, and the forecast is calculated from them.",
    traffic && !traffic.estimated && from && `Organic traffic and search demand: ${from}.${/search console/i.test(from) ? "" : " Visits are that tool's estimates, not the site's own analytics."}`,
    forecast?.growth && `The forecast adds new visits to current organic traffic: ${fmt(forecast.assumptions.addressableVolume)} searches a month where the site isn't in Google's top 10, ${forecast.growth.conservative.coveragePct}% of them won at a ${forecast.growth.conservative.ctrPct.toFixed(1)}% click rate (conservative) or ${forecast.growth.optimistic.coveragePct}% at ${forecast.growth.optimistic.ctrPct.toFixed(1)}% (optimistic), plus AI Search visits${forecast.growth.seasonal ? ", adjusted for how search interest moves through the year" : ""}.`,
    forecast && !forecast.growth && `The forecast applies ${forecast.assumptions.blendedCtrPct.toFixed(1)}% blended CTR to ${forecast.assumptions.targetTop10CoveragePct}% of addressable volume, plus incremental AI Search visits.`,
  ];

  return {
    meta: {
      clientName: name,
      domain: pitch.domain ?? "",
      market,
      industry: pitch.profile.category,
      reportDate: date,
      reportTitle: "SEO & GEO Growth Audit",
      promptCount: metrics?.prompts ?? 0,
      engines: [
        { id: "chatgpt", name: "ChatGPT", answersCount: metrics?.answered.chatgpt ?? 0 },
        { id: "google_ai", name: "Google AI Overview", answersCount: metrics?.answered.google_ai ?? 0 },
      ],
    },
    executive: {
      summary: pitch.prose?.summary || pitch.report?.summary || (metrics ? summarySentences(metrics, market, date) : ""),
      keyTakeaway: pitch.prose?.takeaway || whyNow.filter(Boolean).join(" "),
      kpis: kpis.filter((k) => Boolean(k)).slice(0, 4) as ProposalKpi[],
    },
    geoSnapshot: geo?.snapshot ?? null,
    promptGaps: geo?.gaps ?? null,
    keywordMatrix: matrix,
    trafficAndTopics: traffic,
    forecast,
    technicalAudit: audit,
    methodology: { text: method.filter(Boolean).join(" "), dataSourceCredit: "AI Visibility, Organic Search & Technical Audit Suite" },
    roadmap: pitch.roadmap?.length ? pitch.roadmap : roadmap(name, audit?.issues.filter((i) => i.priority === "P1").length ?? 0, topics, forecast?.growth ? `${fmt(forecast.growth.conservative.yearExtra)}+ extra visits in year one` : m12 && `the ${fmt(m12.organic + m12.aiSearch)}/mo run-rate target`),
    plan: {
      headline: plan.headline ?? "SEO & GEO Growth Proposal",
      subheadline: plan.subheadline ?? `A 12-month strategy to capture non-branded organic demand and win AI Search recommendations for ${name}.`,
      pillars: plan.pillars,
      chapters: plan.chapters ?? [],
      topicExecutionPillars: plan.topicExecutionPillars?.length ? plan.topicExecutionPillars : TOPIC_PILLARS,
      workstreamTimeline: plan.workstreamTimeline ?? { phases: [], tracks: [], milestones: [] },
    },
  };
}

const TOPIC_PILLARS = [
  { step: "01", title: "Commercial Topic Hub Pages", body: "Build conversion-engineered destination/service hubs pairing clear information, transparent pricing and direct enquiry CTAs." },
  { step: "02", title: "AI-Extractable Entity Architecture", body: "Pair every hub with Organisation, Product/Service and FAQPage schema plus concise comparison blocks so ChatGPT and Google AI cite you directly." },
  { step: "03", title: "Topical Authority & Citation Alignment", body: "Connect supporting guides to core hubs via hub-and-spoke internal links while aligning facts across the third-party sites AI trusts." },
];
