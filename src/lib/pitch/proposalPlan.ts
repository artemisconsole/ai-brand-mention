// Deterministic V2 "4-Act" proposal plan — the narrative pillars, chapter map and 4-workstream delivery timeline are
// derived from the computed facts of a run (visibility, missed keywords, addressable demand, forecast), never
// invented. Used by the V2 report layout when the input doesn't carry an explicit proposalPlan.

import type { PitchDetail, ProposalPlan, NarrativePillar, ChapterMapItem, WorkstreamTimeline } from "./types";
import { forecastCumulative } from "./forecast";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const pctStr = (f: number) => `${Math.round(f * 100)}%`;

const capital = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;

/** "This, that and the other" from the parts that apply. */
function listed(parts: Array<string | null | false>): string {
  const list = parts.filter((p) => typeof p === "string");
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : (list[0] ?? "");
}

export function buildProposalPlan(pitch: PitchDetail): ProposalPlan {
  const m = pitch.report?.metrics;
  const target = m?.target;
  const forecast = pitch.forecast ?? null;
  const traffic = pitch.trafficAndTopics ?? null;
  const audit = pitch.techAudit ?? null;
  const matrix = pitch.keywordMatrix ?? null;

  const p1 = audit ? audit.checks.filter((c) => (c.priority ? c.priority === "P1" : c.status === "bad")).length : 0;
  const demand = traffic?.baseline.totalAddressableDemand ?? 0;
  const nonBrand = traffic?.baseline.monthlyTrafficNonBrand ?? null;
  const clusters = traffic?.topicClusters.length ?? 0;

  // Missed buyer keywords: client absent but a competitor ranks.
  let missed = 0;
  if (matrix) {
    const clientId = matrix.competitors.find((c) => c.isClient)?.id;
    missed = matrix.rows.filter((r) => (clientId ? r.ranks[clientId] == null : true) && Object.values(r.ranks).some((p) => p != null)).length;
  }

  const m6 = forecast?.months.find((mm) => mm.label === "M6");
  const m12 = forecast?.months[forecast.months.length - 1];
  const m6Total = m6 ? m6.organic + m6.aiSearch : 0;
  const m12Total = m12 ? m12.organic + m12.aiSearch : 0;
  const yearOne = forecast ? forecastCumulative(forecast).total : 0;
  const enquiries = forecast?.commercialImpact.month12Enquiries ?? 0;
  const growth = forecast?.growth;
  const extraM6 = m6Total - (m6?.baseline ?? 0);
  const extraM12 = m12Total - (m12?.baseline ?? 0);

  const first = target?.firstListed ?? 0;
  const branded = traffic?.baseline.brandedSharePct ?? 0;
  const where = listed([
    target ? (target.mentions ? `ranks #${m?.targetRank} in AI Search (${first} first-listed answer${first === 1 ? "" : "s"})` : "isn’t named in any AI answer yet") : null,
    branded >= 50 && `relies on its own name for ${branded}% of organic visits`,
    p1 > 0 && `faces ${p1} P1 technical blocker${p1 === 1 ? "" : "s"} limiting search and LLM discovery`,
  ]);

  const pillars: NarrativePillar[] = [
    {
      act: "01 · Audit & Overview",
      subtitle: "Here’s where you are",
      headlineStat: [target && `${pctStr(target.visibility)} AI visibility`, nonBrand !== null && `${fmt(nonBrand)} non-brand visits`].filter(Boolean).join(" · ") || "Your starting point",
      body: where ? `${pitch.brandName} ${where}.` : `Where ${pitch.brandName} stands today, and what every target in this proposal is measured against.`,
    },
    {
      act: "02 · Opportunities & Gaps",
      subtitle: "Here’s what we can help you do",
      headlineStat: demand ? `${fmt(demand)}/mo untapped search demand` : m?.gaps.length ? `${m.gaps.length} buyer prompts to win` : "Grow AI recommendations",
      body: capital(
        listed([
          p1 > 0 && `eliminate ${p1} P1 technical & schema gap${p1 === 1 ? "" : "s"}`,
          missed > 0 && `capture ${missed} missed buyer keyword${missed === 1 ? "" : "s"} on Google Page 1`,
          clusters > 0 && `build ${clusters} priority topic hub${clusters === 1 ? "" : "s"}`,
          Boolean(m?.gaps.length) && "win the buyer prompts where competitors are named instead",
          "strengthen AI citation authority",
        ]),
      ),
    },
    {
      act: "03 · Projected Results",
      subtitle: "Here’s what success looks like",
      headlineStat: growth ? `+${fmt(growth.conservative.yearExtra)} to +${fmt(growth.optimistic.yearExtra)} visits in year one` : m12Total ? `${fmt(m12Total)} visits/mo · ~${fmt(enquiries)} enquiries/mo` : "A clear 12-month growth path",
      body: growth
        ? `On top of today’s ${fmt(forecast!.baselineMonthly)} organic visits a month, the conservative case adds ${fmt(extraM6)} visits in Month 6 and ${fmt(extraM12)} in Month 12, from keywords ${pitch.brandName} doesn’t rank for yet and from AI Search.`
        : forecast
        ? `Conservative Top 5–10 CTR modelling projects ${fmt(m6Total)} visits/mo by Month 6 and ${fmt(m12Total)} visits/mo by Month 12 (${fmt(m12?.organic ?? 0)} Organic + ${fmt(m12?.aiSearch ?? 0)} AI Search), totalling ~${fmt(yearOne)} Year-1 visits.`
        : "A conservative 12-month projection of organic and AI-search visits, modelled from addressable demand and realistic click-through.",
    },
  ];

  const chapters: ChapterMapItem[] = [
    { num: "01", title: "Audit & Overview", tagline: "Here’s where you are", pages: "Pages 2–4" },
    { num: "02", title: "Opportunities & Gaps", tagline: "What we can help you do", pages: "Pages 5–7" },
    { num: "03", title: "Projected Results", tagline: "What success looks like", pages: "Page 8" },
    { num: "04", title: "Action Timeline", tagline: "How we deliver together", pages: "Page 9" },
  ];

  const workstreamTimeline: WorkstreamTimeline = {
    phases: [
      { id: "m1", label: "Month 1", range: "Foundation", focus: "Fix blockers, set the baseline" },
      { id: "m23", label: "Months 2–3", range: "Build", focus: "Hubs & entity architecture" },
      { id: "m46", label: "Months 4–6", range: "Scale", focus: "Content velocity & citations" },
      { id: "m712", label: "Months 7–12", range: "Compound", focus: "Authority & conversion" },
    ],
    tracks: [
      {
        name: "Technical & AI Entity",
        tag: "SEO + GEO",
        accent: "primary",
        cells: ["Fix P1 crawl/schema blockers, add Organisation & Product JSON-LD", "Entity architecture, llms.txt, internal link graph", "Core Web Vitals, structured-data coverage across hubs", "Ongoing technical health & schema expansion"],
      },
      {
        name: "SEO & Topic Hubs",
        tag: "SEO",
        accent: "secondary",
        cells: ["Keyword matrix, prioritise P1 clusters", "Build P1 hub pages + money pages", "Fill clusters with supporting guides", "Expand P2/P3 hubs, refresh & interlink"],
      },
      {
        name: "GEO & AI Citations",
        tag: "GEO",
        accent: "ai",
        cells: ["Baseline AI visibility across ChatGPT & Google AI", "Target gap prompts & cited sources", "Earn citations on high-authority sources", "Defend & grow AI mention share"],
      },
      {
        name: "CRO & Measurement",
        tag: "GEO + UX",
        accent: "positive",
        cells: ["Set up tracking, baseline enquiries", "Conversion paths on hub & money pages", "A/B test CTAs, booking flow", "Report ROI, iterate on what converts"],
      },
    ],
    milestones: [
      { month: "M1", title: "Baseline locked", detail: "Technical blockers fixed, tracking live" },
      { month: "M3", title: "Hubs shipped", detail: "P1 topic hubs & entity architecture in place" },
      { month: "M6", title: growth ? `+${fmt(extraM6)} visits/mo` : m6Total ? `~${fmt(m6Total)} visits/mo` : "Momentum", detail: "Rankings maturing, citations building" },
      { month: "M12", title: growth ? `+${fmt(extraM12)} visits/mo` : m12Total ? `~${fmt(m12Total)} visits/mo` : "Compounding", detail: enquiries ? `~${fmt(enquiries)} ${growth ? "extra " : ""}enquiries/mo` : "Authority & conversion compounding" },
    ],
  };

  const subheadline = demand
    ? `A 12-month strategy to capture ${fmt(demand)}/mo of non-branded organic demand and win AI Search recommendations.`
    : `A 12-month strategy to grow non-branded organic demand and win AI Search recommendations.`;

  return {
    version: "v2-proposal-flow",
    headline: "SEO & GEO Growth Proposal",
    subheadline,
    pillars,
    chapters,
    topicExecutionPillars: traffic?.topicExecutionPillars,
    workstreamTimeline,
  };
}
