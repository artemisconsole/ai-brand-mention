// Adapter: a computed PitchDetail -> the reference proposal data contract ({ data, v2 }) that
// renderProposalV2 consumes. Used for real client reports (the Trek demo feeds the reference JSON
// directly). Returns null when the run lacks the sections the 9-page proposal needs, so the caller
// can show a clear "needs full proposal data" notice instead of a broken page.

import type { PitchDetail } from "@/lib/pitch/types";
import type { BrandScore } from "@/lib/pitch/metrics";
import type { TechPriority } from "@/lib/pitch/types";
import { buildProposalPlan } from "@/lib/pitch/proposalPlan";
import { forecastCumulative } from "@/lib/pitch/forecast";
import type { ProposalData, ProposalV2, ProposalCompetitor, ProposalGap } from "@/components/pitch/proposal/renderProposalV2";
import type { ProposalDataV1, ProposalRoadmapPhase } from "@/components/pitch/proposal/renderProposalV1";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const pct1 = (f: number) => `${(f * 100).toFixed(1)}%`;
const num1 = (f: number) => Number((f * 100).toFixed(1));

const dateOf = (ms: number) =>
  new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Derive the P1/P2/P3/passed bucket for an audit check (mirrors the report's own fallback). */
function checkPriority(status: string, explicit?: TechPriority): TechPriority {
  if (explicit) return explicit;
  if (status === "bad") return "P1";
  if (status === "warn") return "P2";
  if (status === "info") return "P3";
  return "passed";
}

/** A short title from an opportunity sentence (first clause, title-cased-ish, capped). */
function deriveTitle(text: string, fallback: string): string {
  const first = text.split(/[.,:;]/)[0]?.trim() ?? "";
  if (first.length >= 6 && first.length <= 64) return first;
  return fallback;
}

export interface ProposalBundle {
  data: ProposalData;
  /** V1 (8-page thematic) view data: the same sections plus a roadmap and reportTitle/promptCount meta. */
  dataV1: ProposalDataV1;
  v2: ProposalV2;
}

export function proposalFromPitchDetail(pitch: PitchDetail): ProposalBundle | null {
  const report = pitch.report;
  const forecast = pitch.forecast;
  const traffic = pitch.trafficAndTopics;
  const matrix = pitch.keywordMatrix;
  const audit = pitch.techAudit;
  // The 9-page proposal needs the full dataset. Any missing -> let the caller show a notice.
  if (!report || !forecast || !traffic || !matrix || !audit) return null;
  if (forecast.months.length < 12 || !traffic.topicClusters.length) return null;

  const m = report.metrics;
  const target = m.target;
  const countries = (pitch.profile.countries ?? [pitch.profile.market.location]).filter(Boolean);
  const market = countries.join(", ") || pitch.profile.market.location || "—";
  const date = dateOf(report.finishedAt);

  // ---- geoSnapshot --------------------------------------------------------
  const ranked = m.brands.slice(0, 8);
  if (!ranked.some((b) => b.isTarget)) ranked.push(target);
  const rankIdx = ranked.findIndex((b) => b.isTarget);
  const leader = ranked.find((b) => !b.isTarget) ?? null;
  const countOf = (b: BrandScore, e: "chatgpt" | "google_ai") =>
    Math.round((b.byEngine[e] ?? 0) * (m.answered[e] ?? 0));
  const competitors: ProposalCompetitor[] = ranked.map((b) => ({
    name: b.name,
    domain: b.domain ?? "",
    isClient: b.isTarget,
    role: b.isTarget ? "You" : "Competitor",
    visibilityPct: num1(b.visibility),
    sovPct: num1(b.shareOfVoice),
    chatgptCount: countOf(b, "chatgpt"),
    googleAiCount: countOf(b, "google_ai"),
    listedFirst: b.firstListed ?? 0,
  }));
  const totalMentions = m.brands.reduce((s, b) => s + b.mentions, 0);
  const totalBrandsNamed = Math.max(m.brands.filter((b) => b.mentions > 0).length, competitors.length);
  const top6Sov = competitors.slice(0, 6).reduce((s, c) => s + c.sovPct, 0);
  const othersSharePct = Math.max(0, Number((100 - top6Sov).toFixed(1)));
  const ppGap = leader ? Math.round((leader.visibility - target.visibility) * 100) : 0;

  // ---- executive ----------------------------------------------------------
  const demand = traffic.baseline.totalAddressableDemand ?? traffic.topicClusters.reduce((s, t) => s + t.monthlyVolume, 0);
  const totalTopicKws = traffic.topicClusters.reduce((s, t) => s + t.keywordCount, 0);
  const m6 = forecast.months[5];
  const m12 = forecast.months[11];
  const m6Tot = m6.organic + m6.aiSearch;
  const m12Tot = m12.organic + m12.aiSearch;
  const nonBrand = traffic.baseline.monthlyTrafficNonBrand;
  const brandedShare = traffic.baseline.brandedSharePct;
  const totalTraffic = traffic.baseline.monthlyTrafficTotal ?? nonBrand;

  const whyActNow = `${leader ? `${leader.name} and other competitors are already named by the AI engines and rank for the buyer keywords you don't. ` : ""}Every month without the technical fixes, topic hubs and AI-citation work is non-brand demand compounding to them, not ${pitch.brandName}. Starting now captures it while the AI-search landscape is still forming.`;

  const kpis = [
    { label: "AI Visibility Score", value: pct1(target.visibility), delta: `Rank #${rankIdx + 1}${leader ? ` · -${ppGap}pp vs #1 leader` : ""}`, tone: "alert" },
    { label: "Non-Brand SEO Traffic", value: `${fmt(nonBrand)} / mo`, delta: `${brandedShare}% branded dependency (${fmt(totalTraffic)} total)`, tone: "alert" },
    { label: "Addressable Demand", value: `${fmt(demand)} / mo`, delta: `${totalTopicKws} keywords across ${traffic.topicClusters.length} topic hubs`, tone: "neutral" },
    { label: "12-Month Target", value: `${fmt(m12Tot)} / mo`, delta: `${fmt(m12.organic)} Organic + ${fmt(m12.aiSearch)} AI Search`, tone: "positive" },
  ];

  // ---- promptGaps ---------------------------------------------------------
  const gaps: ProposalGap[] = m.gaps.map((g) => ({
    query: g.prompt,
    chatgptCited: g.engines.find((e) => e.engine === "chatgpt")?.state === "named",
    googleAiCited: g.engines.find((e) => e.engine === "google_ai")?.state === "named",
    namedInstead: g.named.map((n) => ({ name: n.name, domain: n.domain ?? "" })),
    extraCount: g.more,
    coveragePct: g.coverage < 0 ? 0 : Math.round(g.coverage * 100),
  }));
  const targetDomain = (pitch.domain ?? "").toLowerCase();
  const citationSources = report.topSources.map((s) => ({
    domain: s.domain,
    answersCount: s.count,
    category: s.domain === targetDomain ? "Your Site" : "Cited source",
    isClient: s.domain === targetDomain,
  }));
  const opportunities = (report.insight.opportunities ?? []).slice(0, 3).map((text, i) => ({
    title: deriveTitle(text, `Priority GEO action ${i + 1}`),
    description: text,
  }));

  // ---- technicalAudit -----------------------------------------------------
  const issues = audit.checks
    .map((c) => ({ c, p: checkPriority(c.status, c.priority) }))
    .filter((x) => x.p !== "passed")
    .map((x) => ({
      priority: x.p as "P1" | "P2" | "P3",
      title: x.c.label,
      impact: x.c.impact ?? "SEO",
      finding: x.c.finding,
      fix: x.c.recommendation ?? "",
    }));
  const passedChecks = audit.checks
    .filter((c) => checkPriority(c.status, c.priority) === "passed")
    .map((c) => ({ title: c.label, detail: c.finding }));

  // ---- forecast phases (generic, replaces the Trek-specific reference defaults) --------------
  const yearOne = forecastCumulative(forecast).total;
  const phases = [
    { kicker: "Months 1–3 · Foundation", text: `Technical fixes, entity schema and initial quick-win pages lift early monthly visits off the ${fmt(forecast.baselineMonthly)}/mo baseline.` },
    { kicker: "Months 4–6 · Topic Hubs", text: `Priority topic hubs enter Top 10 and AI citations compound to ~${fmt(m6Tot)}/mo.` },
    { kicker: "Months 7–12 · Authority Scale", text: `Top 5–10 stability plus rising AI visibility reaches ${fmt(m12Tot)} visits/mo (~${fmt(yearOne)} Year-1 visits).` },
  ];

  // ---- methodology --------------------------------------------------------
  const methodologyText = `${m.prompts} unbranded buyer prompts were each asked on ChatGPT${m.answered.google_ai > 0 ? " and Google AI Overview" : ""}${market ? ` from ${market}` : ""} on ${date}. Visibility is the share of answers naming a brand; Share of Voice is a brand's share of all brand mentions (${totalMentions} total). Google SEO positions reflect Top 10 organic results; traffic forecasts apply conservative Top 5–10 CTR modelling (${forecast.assumptions.blendedCtrPct.toFixed(1)}% blended CTR across ${forecast.assumptions.targetTop10CoveragePct}% of addressable volume) plus incremental AI citation capture.`;

  // ---- plan -> v2.proposalMeta -------------------------------------------
  const plan = pitch.proposalPlan ?? buildProposalPlan(pitch);
  const topicExecutionPillars = plan.topicExecutionPillars?.length
    ? plan.topicExecutionPillars
    : [
        { step: "01", title: "Commercial Topic Hub Pages", body: "Build conversion-engineered destination/service hubs pairing clear information, transparent pricing and direct enquiry CTAs." },
        { step: "02", title: "AI-Extractable Entity Architecture", body: "Pair every hub with Organisation, Product/Service and FAQPage schema plus concise comparison blocks so ChatGPT and Google AI cite you directly." },
        { step: "03", title: "Topical Authority & Citation Alignment", body: "Connect supporting guides to core hubs via hub-and-spoke internal links while aligning facts across the third-party sites AI trusts." },
      ];

  const data: ProposalData = {
    meta: {
      clientName: pitch.brandName,
      domain: pitch.domain ?? "",
      market,
      industry: pitch.profile.category || "—",
      reportDate: date,
    },
    executive: { summary: report.summary, keyTakeaway: whyActNow, kpis },
    geoSnapshot: {
      totalMentions,
      totalBrandsNamed,
      othersSharePct,
      competitorOpportunityNote: `${pitch.brandName} ranks #${rankIdx + 1} of ${competitors.length} named operators. Moving into the Top 3 puts your brand inside more high-intent AI answers, displacing competitors that lack your authority.`,
      competitors,
    },
    promptGaps: { gaps, citationSources, opportunities },
    keywordMatrix: {
      searchEngineLabel: matrix.searchEngineLabel,
      competitors: matrix.competitors.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, domain: c.domain, isClient: c.isClient })),
      rows: matrix.rows.map((r) => ({ keyword: r.keyword, volume: r.volume, intent: r.intent, ranks: r.ranks })),
      insights: matrix.insights.map((i) => ({ title: i.title, body: i.body })),
    },
    trafficAndTopics: {
      baseline: {
        brandedSharePct: traffic.baseline.brandedSharePct,
        monthlyTrafficNonBrand: traffic.baseline.monthlyTrafficNonBrand,
        totalKeywordsRanked: traffic.baseline.totalKeywordsRanked,
        keywordsInTop10: traffic.baseline.keywordsInTop10,
        totalAddressableDemand: traffic.baseline.totalAddressableDemand,
      },
      marketBenchmark: traffic.marketBenchmark.map((b) => ({
        name: b.name,
        domain: b.domain,
        isClient: b.isClient,
        isBenchmarkAvg: b.isBenchmarkAvg,
        brandedTraffic: b.brandedTraffic,
        nonBrandedTraffic: b.nonBrandedTraffic,
      })),
      topicClusters: traffic.topicClusters.map((t) => ({
        priority: t.priority,
        topic: t.topic,
        shortLabel: (t as { shortLabel?: string }).shortLabel,
        hubPath: t.hubPath,
        keywordCount: t.keywordCount,
        monthlyVolume: t.monthlyVolume,
        allocationPct: t.allocationPct,
        conversionFit: t.conversionFit,
        sampleKeywords: t.sampleKeywords.map((k) => ({ term: k.term, volume: k.volume })),
      })),
    },
    forecast: {
      baselineMonthly: forecast.baselineMonthly,
      assumptions: {
        addressableVolume: forecast.assumptions.addressableVolume,
        targetTop10CoveragePct: forecast.assumptions.targetTop10CoveragePct,
        blendedCtrPct: forecast.assumptions.blendedCtrPct,
        aiCaptureNote: forecast.assumptions.aiCaptureNote,
        ctrTiers: forecast.assumptions.ctrTiers.map((t) => ({ position: t.position, ctr: t.ctr, role: t.role })),
      },
      months: forecast.months.map((mo) => ({ label: mo.label, organic: mo.organic, aiSearch: mo.aiSearch })),
      commercialImpact: {
        enquiryConversionRatePct: forecast.commercialImpact.enquiryConversionRatePct,
        month12Enquiries: forecast.commercialImpact.month12Enquiries,
        notes: forecast.commercialImpact.notes,
      },
      phases,
    },
    technicalAudit: {
      score: audit.score ?? 0,
      statusLabel: audit.statusLabel ?? "Action Required",
      summary: audit.summary,
      issues,
      passedChecks,
    },
    methodology: {
      text: methodologyText,
      dataSourceCredit: "AI Visibility, Organic Search & Technical Audit Suite",
    },
    copy: {
      competitiveLead: `How ${pitch.brandName} currently compares against competitors across both AI mentions and organic acquisition.`,
    },
  };

  const v2: ProposalV2 = {
    proposalMeta: {
      headline: plan.headline ?? "SEO & GEO Growth Proposal",
      subheadline:
        plan.subheadline ??
        `A 12-month strategy to capture non-branded organic demand and win AI Search recommendations for ${pitch.brandName}.`,
      pillars: plan.pillars.map((p) => ({ act: p.act, subtitle: p.subtitle, headlineStat: p.headlineStat, body: p.body })),
      chapters: (plan.chapters ?? []).map((c) => ({ num: c.num, title: c.title, tagline: c.tagline, pages: c.pages })),
      topicExecutionPillars: topicExecutionPillars.map((t) => ({ step: t.step, title: t.title, body: t.body })),
      workstreamTimeline: {
        phases: (plan.workstreamTimeline?.phases ?? []).map((p) => ({ id: p.id, label: p.label, range: p.range, focus: p.focus })),
        tracks: (plan.workstreamTimeline?.tracks ?? []).map((t) => ({ name: t.name, tag: t.tag, accent: t.accent, cells: t.cells })),
        milestones: (plan.workstreamTimeline?.milestones ?? []).map((ms) => ({ month: ms.month, title: ms.title, detail: ms.detail })),
      },
    },
  };

  // ---- roadmap (V1 page 8) : derived from the workstream timeline, else a generic 3-phase plan ----
  const wt = plan.workstreamTimeline;
  const roadmap: ProposalRoadmapPhase[] =
    wt?.phases?.length
      ? wt.phases.slice(0, 4).map((ph, i) => {
          const deliverables = (wt.tracks ?? [])
            .map((t) => t.cells?.[i])
            .filter((c): c is string => Boolean(c && c.trim()));
          return {
            phase: `Phase 0${i + 1}`,
            timeframe: ph.range,
            title: ph.label,
            deliverables: deliverables.length ? deliverables : [ph.focus].filter(Boolean),
          };
        })
      : [
          {
            phase: "Phase 01",
            timeframe: "Month 1",
            title: "Technical & AI Entity Foundation",
            deliverables: [
              `Resolve the ${issues.filter((i) => i.priority === "P1").length} P1 critical blockers (schema, on-page copy, crawl access)`,
              "Publish entity schema (Organisation, Service, FAQPage) and verify clean Googlebot & AI crawler access",
              "Configure enquiry/booking conversion tracking and Search Console hub segments",
            ],
          },
          {
            phase: "Phase 02",
            timeframe: "Months 2–4",
            title: "Priority Topic Hubs & Content",
            deliverables: [
              `Launch the top ${Math.min(3, traffic.topicClusters.length)} non-brand topic hubs with conversion-engineered pages`,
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
              `Reach the ${fmt(m12Tot)}/mo run-rate target and report on booking-enquiry impact`,
            ],
          },
        ];

  const dataV1: ProposalDataV1 = {
    ...data,
    meta: {
      ...data.meta,
      reportTitle: "SEO & GEO Growth Audit",
      promptCount: m.prompts,
    },
    roadmap,
  };

  return { data, dataV1, v2 };
}
