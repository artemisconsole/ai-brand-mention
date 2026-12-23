// Adapter: a computed PitchDetail -> the reference proposal data contract ({ data, v2 }) that
// renderProposalV2 consumes. Used for real client reports (the Trek demo feeds the reference JSON
// directly). Returns null when the run lacks the sections the 9-page proposal needs, so the caller
// can show a clear "needs full proposal data" notice instead of a broken page.

import type { PitchDetail, KeywordMatrix, KeywordMatrixCompetitor, KeywordMatrixRow, TrafficAndTopics, TrafficForecast, TechAudit } from "@/lib/pitch/types";
import type { BrandScore, PitchMetrics } from "@/lib/pitch/metrics";
import type { TechPriority } from "@/lib/pitch/types";
import { buildProposalPlan } from "@/lib/pitch/proposalPlan";
import { forecastCumulative, buildForecast } from "@/lib/pitch/forecast";
import { classifyIntent } from "@/lib/pitch/keywordMatrix";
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

/**
 * Client-safe deterministic audit used when a run has no real technical audit (no site URL / Anthropic key).
 * Mirrors the server mockAudit's findings, but defined here so the client report bundle doesn't import the
 * server-only audit module (which pulls in fs/storage).
 */
function fallbackAudit(url: string): TechAudit {
  return {
    url,
    summary:
      "Core HTTPS, mobile viewport and indexability tags are intact, but three high-impact blockers restrict Google and AI retrieval: missing structured data, thin client-rendered copy with weak H1/H2 hierarchy, and overly broad robots.txt asset blocks.",
    statusLabel: "Action Required",
    score: 54,
    mock: true,
    checks: [
      { label: "Structured Data (JSON-LD Entity Graph)", status: "bad", priority: "P1", impact: "SEO + GEO", finding: "Generic WebPage markup with no Organization/Product/Offer or FAQPage entities, so LLMs cannot reliably parse your services, pricing or FAQs.", recommendation: "Deploy connected Organization schema on the homepage and Product/Service + Offer + FAQPage JSON-LD across hub and detail pages." },
      { label: "Crawlable Copy & Heading Hierarchy (H1/H2)", status: "bad", priority: "P1", impact: "SEO + GEO", finding: "Key page copy is minimal or injected dynamically, and several pages lack a single descriptive H1 targeting non-brand intent.", recommendation: "Set one keyword-aligned H1 per hub page, then semantic H2 sections for highlights, options and direct Q&A facts." },
      { label: "robots.txt Asset & Parameter Blocking", status: "bad", priority: "P1", impact: "SEO", finding: "Wildcard rules disallow theme/plugin directories and all query strings, preventing Googlebot from rendering versioned CSS/JS.", recommendation: "Allow static CSS/JS directories, replace broad '/*?' with targeted rules, and verify the rendered DOM in Search Console." },
      { label: "llms.txt & AI Crawler Guidance", status: "warn", priority: "P2", impact: "GEO", finding: "No /llms.txt at the domain root, so AI crawlers have no curated index of flagship pages, credentials or terms.", recommendation: "Publish a clean /llms.txt summarising positioning and linking to the key hub, FAQ and enquiry pages." },
      { label: "Open Graph & Social Entity Signals", status: "warn", priority: "P2", impact: "GEO + UX", finding: "Missing og:image previews and mismatched locale tags weaken third-party citation snippets.", recommendation: "Define 1200x630 og:image tags with descriptive alt text per hub and standardise locale metadata." },
      { label: "Core Web Vitals & Page Weight", status: "warn", priority: "P2", impact: "SEO", finding: "Uncompressed gallery imagery and duplicate tracking tags push mobile LCP above 4s on landing pages.", recommendation: "Convert heroes to WebP with responsive srcset, consolidate tracking, and target mobile LCP under 2.5s." },
      { label: "Internal Linking & Topic Hub Silos", status: "info", priority: "P3", impact: "SEO + GEO", finding: "Detail pages sit isolated from topic hubs, diluting topical authority across clusters.", recommendation: "Implement hub-and-spoke breadcrumbs and contextual cross-links between hubs and supporting pages." },
      { label: "XML Sitemap & Canonical Hygiene", status: "info", priority: "P3", impact: "SEO", finding: "The sitemap includes thin tag/archive URLs alongside core pages, wasting crawl budget.", recommendation: "Noindex thin archives, prune low-value URLs and enforce self-referencing HTTPS canonicals." },
      { label: "HTTPS & SSL Security", status: "good", priority: "passed", impact: "SEO", finding: "Primary URLs serve HTTP 200 over HTTPS with clean redirects." },
      { label: "Robots Meta & Snippet Permissions", status: "good", priority: "passed", impact: "GEO", finding: "index, follow, max-snippet:-1 and max-image-preview:large allow full rich snippets and AI previews." },
      { label: "Mobile Viewport Configuration", status: "good", priority: "passed", impact: "SEO", finding: "A responsive viewport meta tag is implemented site-wide." },
      { label: "Core Brand Title & Meta Baseline", status: "good", priority: "passed", impact: "SEO", finding: "Brand title and meta description tags are present without truncation." },
    ],
  };
}

function shortColName(name: string): string {
  const n = (name || "").trim();
  return n.length <= 14 ? n : n.split(/\s+/)[0].slice(0, 14) || n.slice(0, 14);
}

const cleanDom = (v: string) => (v || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];

/**
 * Client-safe deterministic traffic & topics estimate for runs without AI-generated traffic data. Category-aware
 * generic topic hubs and buyer keywords, clearly flagged as an estimate. Kept here (not imported from the server
 * trafficTopics module) so the client report bundle stays free of the OpenAI SDK.
 */
function fallbackTrafficAndTopics(
  brand: string,
  domain: string | null,
  category: string | undefined,
  competitors: Array<{ name: string; domain: string | null }>,
): TrafficAndTopics {
  const cat = (category || "service").toLowerCase().split(/[,–—-]/)[0].trim() || "service";
  return {
    estimated: true,
    mock: true,
    baseline: {
      brandedSharePct: 38,
      nonBrandedSharePct: 62,
      monthlyTrafficTotal: 1200,
      monthlyTrafficNonBrand: 744,
      totalKeywordsRanked: 420,
      keywordsInTop10: 46,
      totalAddressableDemand: 38000,
    },
    marketBenchmark: [
      { name: brand, domain: cleanDom(domain || "") || "client.com", isClient: true, brandedTraffic: 456, nonBrandedTraffic: 744 },
      ...competitors.slice(0, 4).map((c, i) => ({
        name: c.name || c.domain || `Competitor ${i + 1}`,
        domain: cleanDom(c.domain || "") || null,
        isClient: false,
        brandedTraffic: 900 - i * 140,
        nonBrandedTraffic: 3200 - i * 520,
      })),
    ],
    topicClusters: [
      { priority: "P1 · Core", topic: `Core ${cat} & packages`, hubPath: "/services", keywordCount: 42, monthlyVolume: 14200, allocationPct: 32, conversionFit: "High — bottom funnel", sampleKeywords: [ { term: `${cat} packages`, volume: 2900 }, { term: `${cat} pricing`, volume: 1600 } ] },
      { priority: "P1 · High AOV", topic: `Premium & high-value ${cat}`, hubPath: "/premium", keywordCount: 28, monthlyVolume: 8600, allocationPct: 26, conversionFit: "High value — longer stays", sampleKeywords: [ { term: `premium ${cat}`, volume: 880 }, { term: `best ${cat}`, volume: 1300 } ] },
      { priority: "P2 · Growth", topic: `${cat} guides & comparisons`, hubPath: "/guides", keywordCount: 55, monthlyVolume: 9800, allocationPct: 24, conversionFit: "Mid funnel — research", sampleKeywords: [ { term: `${cat} comparison`, volume: 2400 }, { term: `${cat} reviews`, volume: 1100 } ] },
      { priority: "P3 · Expand", topic: `Practical ${cat} info`, hubPath: "/info", keywordCount: 33, monthlyVolume: 5400, allocationPct: 18, conversionFit: "Top funnel — awareness", sampleKeywords: [ { term: `${cat} near me`, volume: 1900 }, { term: `${cat} cost`, volume: 720 } ] },
    ],
  };
}

/**
 * Deterministic fallback keyword matrix for runs without a pasted Semrush export. Rows come from the
 * topic-cluster sample keywords; competitor columns hold reproducible Top-10 positions while the client is
 * mostly absent (the opportunity). Clearly labelled as an estimate so the user knows to paste real data.
 */
function synthKeywordMatrix(pitch: PitchDetail, traffic: TrafficAndTopics, m: PitchMetrics): KeywordMatrix {
  const clientCol: KeywordMatrixCompetitor = {
    id: "client",
    name: pitch.brandName,
    shortName: shortColName(pitch.brandName),
    domain: pitch.domain ?? "",
    isClient: true,
  };
  const compCols: KeywordMatrixCompetitor[] = m.brands
    .filter((b) => !b.isTarget)
    .slice(0, 4)
    .map((b, i) => ({ id: `c${i}`, name: b.name, shortName: shortColName(b.name), domain: b.domain ?? "", isClient: false }));
  const competitors = [clientCol, ...compCols];

  const kws = traffic.topicClusters
    .flatMap((t) => t.sampleKeywords.slice(0, 2).map((k) => ({ term: k.term, volume: k.volume })))
    .slice(0, 12);
  const rows: KeywordMatrixRow[] = kws.map((k, ri) => {
    const ranks: Record<string, number | null> = {};
    ranks["client"] = ri % 4 === 0 ? ((ri % 3) + 6) : null;
    compCols.forEach((c, ci) => {
      ranks[c.id] = (ri + ci) % 9 < 6 ? (((ri * 3 + ci * 2) % 9) + 1) : null;
    });
    return { keyword: k.term, volume: k.volume, intent: classifyIntent(k.term), ranks };
  });

  return {
    searchEngineLabel: "Estimated preview · paste a Semrush Organic Positions export to replace",
    competitors,
    rows,
    insights: [
      { title: "Convert competitor-held demand", body: "Competitors already rank in the Top 10 for these buyer keywords; targeted hub pages convert that existing demand into enquiries." },
      { title: "Prioritise transactional intent", body: "Lead with the transactional and package terms — they sit closest to a booking and compound fastest once ranked." },
      { title: "Replace with live Semrush data", body: "Paste a Semrush Organic Positions export on the project to swap these estimates for real head-to-head SERP positions." },
    ],
    mock: true,
  };
}

export interface ProposalBundle {
  data: ProposalData;
  /** V1 (8-page thematic) view data: the same sections plus a roadmap and reportTitle/promptCount meta. */
  dataV1: ProposalDataV1;
  v2: ProposalV2;
}

export function proposalFromPitchDetail(pitch: PitchDetail): ProposalBundle | null {
  const report = pitch.report;
  // The proposal always renders for a completed brand run. Sections the run didn't capture — no Semrush
  // paste (keyword matrix), or no OpenAI/Anthropic key (traffic / technical audit) — are filled with
  // deterministic estimates and flagged in-report so the user knows exactly what to add. Only a run with
  // no report at all (nothing to show) returns null.
  if (!report) return null;

  const m = report.metrics;
  const target = m.target;
  const countries = (pitch.profile.countries ?? [pitch.profile.market.location]).filter(Boolean);
  const market = countries.join(", ") || pitch.profile.market.location || "—";
  const date = dateOf(report.finishedAt);

  // ---- traffic & topics (real, else a deterministic estimate) -------------
  const trafficEstimated = !pitch.trafficAndTopics;
  const traffic: TrafficAndTopics =
    pitch.trafficAndTopics ??
    fallbackTrafficAndTopics(
      pitch.brandName,
      pitch.domain ?? null,
      pitch.profile.category || undefined,
      m.brands.filter((b) => !b.isTarget).slice(0, 5).map((b) => ({ name: b.name, domain: b.domain ?? null })),
    );

  // ---- forecast (real, else derived from the traffic baseline) ------------
  const forecastEstimated = !pitch.forecast;
  const forecast: TrafficForecast =
    pitch.forecast ??
    buildForecast({
      baselineOrganic: traffic.baseline.monthlyTrafficTotal || traffic.baseline.monthlyTrafficNonBrand || 0,
      addressableVolume:
        traffic.baseline.totalAddressableDemand || traffic.topicClusters.reduce((s, t) => s + t.monthlyVolume, 0),
    });

  // ---- keyword matrix (real Semrush paste, else an estimate) --------------
  const matrixEstimated = !pitch.keywordMatrix;
  const matrix: KeywordMatrix = pitch.keywordMatrix ?? synthKeywordMatrix(pitch, traffic, m);

  // ---- technical audit (real, else the deterministic preview audit) -------
  const auditEstimated = !pitch.techAudit;
  const audit: TechAudit = pitch.techAudit ?? fallbackAudit(pitch.domain ?? pitch.brandName);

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

  // Flag any sections filled with deterministic estimates so the reader knows what to replace with real data.
  const estimatedParts: string[] = [];
  if (trafficEstimated) estimatedParts.push("traffic & topic benchmark");
  if (forecastEstimated) estimatedParts.push("growth forecast");
  if (matrixEstimated) estimatedParts.push("keyword ranking matrix");
  if (auditEstimated) estimatedParts.push("technical audit");
  const estimatedNote = estimatedParts.length
    ? ` Note: the ${estimatedParts.join(", ")} ${estimatedParts.length === 1 ? "section is a deterministic estimate" : "sections are deterministic estimates"} — paste a Semrush export (keyword matrix) and set your OpenAI / Anthropic keys (traffic & audit) on the project to replace ${estimatedParts.length === 1 ? "it" : "them"} with live data.`
    : "";
  // Even with a key, traffic and search demand are a model's estimate, and the forecast is built on them.
  const aiEstimateNote = pitch.trafficAndTopics?.estimated
    ? " Traffic, search demand and topic volumes are AI estimates, not measured analytics; the growth forecast is calculated from them."
    : "";
  const methodologyFull = methodologyText + aiEstimateNote + estimatedNote;
  const auditSummary = auditEstimated
    ? `Estimated preview — add a site URL and an Anthropic key on the project to run the real technical audit. ${audit.summary}`
    : audit.summary;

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
      summary: auditSummary,
      issues,
      passedChecks,
    },
    methodology: {
      text: methodologyFull,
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
