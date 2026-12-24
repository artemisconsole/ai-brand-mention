/**
 * Reads a file made by the Claude Code edition (talabadao/seo-pitching) into the same shape a run gives:
 *
 *  - geo.json            from scripts/geo-snapshot.mjs   → AI answers only
 *  - proposal-data.json  from scripts/proposal-data.mjs  → whichever sections it has
 *
 * The file is untrusted: every field is checked, and a section with missing numbers is left out, not guessed.
 */

import { forecastFrom } from "@/lib/pitch/adapter";
import type { BrandScore, Gap, PitchMetrics } from "@/lib/pitch/metrics";
import { readableDates } from "@/lib/pitch/reportText";
import type { TemplateId } from "@/lib/pitch/templates";
import type { BuyerIntent, ForecastScenario, KeywordMatrix, PitchDetail, PitchReportData, TechAudit, TechImpact, TechPriority, TopicCluster, TopicPriority, TrafficAndTopics, TrafficForecast } from "@/lib/pitch/types";

export class FileFormatError extends Error {}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown, max = 200): Obj[] => (Array.isArray(v) ? v.slice(0, max).map(obj) : []);
const str = (v: unknown, max = 2000): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const site = (v: unknown) => str(v, 200).toLowerCase() || null;

interface EngineAnswers {
  chatgpt: number;
  google_ai: number;
}
const engineOf = (id: string) => (/chatgpt/i.test(id) ? "chatgpt" : "google_ai");

function engineAnswers(v: unknown): EngineAnswers {
  const out = { chatgpt: 0, google_ai: 0 };
  for (const e of list(v, 6)) out[engineOf(str(e.id, 40))] = num(e.answersCount) ?? 0;
  return out;
}

function brandScores(v: unknown, answered: EngineAnswers): BrandScore[] {
  const share = (n: number, d: number) => (d ? n / d : 0);
  return list(v)
    .flatMap((b): BrandScore[] => {
      const name = str(b.name, 200);
      const visibility = num(b.visibilityPct);
      const sov = num(b.sovPct);
      if (!name || visibility === null || sov === null) return [];
      const chatgpt = num(b.chatgptCount) ?? 0;
      const google = num(b.googleAiCount) ?? 0;
      return [
        {
          name,
          domain: site(b.domain),
          favicon: null,
          isTarget: b.isClient === true,
          mentions: chatgpt + google,
          firstListed: num(b.listedFirst) ?? 0,
          visibility: visibility / 100,
          shareOfVoice: sov / 100,
          byEngine: { chatgpt: share(chatgpt, answered.chatgpt), google_ai: share(google, answered.google_ai) },
        },
      ];
    })
    .sort((a, b) => b.visibility - a.visibility);
}

const named = (v: unknown) =>
  (Array.isArray(v) ? v : []).flatMap((x) => {
    const name = typeof x === "string" ? str(x, 160) : str(obj(x).name, 160);
    return name ? [{ name, domain: typeof x === "string" ? null : site(obj(x).domain) }] : [];
  });

/** One prompt, from "was the client named" per engine: true, false, or anything else for no answer. */
function promptGap(idx: number, query: string, cited: { chatgpt: unknown; google_ai: unknown }, others: ReturnType<typeof named>): Gap {
  const engines = (["chatgpt", "google_ai"] as const).map((engine) => ({ engine, state: cited[engine] === true ? ("named" as const) : cited[engine] === false ? ("not-named" as const) : ("no-answer" as const) }));
  const answered = engines.filter((e) => e.state !== "no-answer");
  return { idx, prompt: query, coverage: answered.length ? answered.filter((e) => e.state === "named").length / answered.length : -1, engines, named: others.slice(0, 3), more: Math.max(0, others.length - 3) };
}

function geoReport(input: { brands: BrandScore[]; answered: EngineAnswers; prompts: Gap[]; promptCount: number; totals: Obj; rank: number | null; citations: unknown; opportunities: string[]; insight: string; finishedAt: number }): PitchReportData {
  const { brands, answered, prompts } = input;
  const target = brands.find((b) => b.isTarget)!;
  const gaps = prompts.filter((g) => g.coverage >= 0 && g.coverage < 1).sort((a, b) => a.coverage - b.coverage || a.idx - b.idx);
  const metrics: PitchMetrics = {
    prompts: input.promptCount || prompts.length,
    answered: { ...answered },
    noAnswer: { chatgpt: 0, google_ai: 0 },
    failed: { chatgpt: 0, google_ai: 0 },
    totalAnswered: answered.chatgpt + answered.google_ai,
    brands,
    totals: { mentions: num(input.totals.totalMentions) ?? brands.reduce((n, b) => n + b.mentions, 0), brandsNamed: num(input.totals.totalBrandsNamed) ?? brands.filter((b) => b.mentions > 0).length },
    target,
    targetRank: input.rank ?? brands.filter((b) => b.mentions > target.mentions).length + 1,
    targetCited: 0,
    gaps: gaps.slice(0, 8),
    allPrompts: prompts,
  };
  return {
    metrics,
    insight: { insight: input.insight, opportunities: input.opportunities.slice(0, 3) },
    topSources: list(input.citations, 8).flatMap((c) => (site(c.domain) && num(c.answersCount) ? [{ domain: site(c.domain)!, count: num(c.answersCount)! }] : [])),
    finishedAt: input.finishedAt,
  };
}

const dateMs = (iso: unknown) => Date.parse(str(iso, 40)) || Date.now();
const profile = (market: string, industry: string) => ({ category: industry, market: { location: market, language: "en" }, countries: market ? [market] : [], languages: ["en"] });

function snapshot(file: Obj): PitchDetail {
  const meta = obj(file.meta);
  const geo = obj(file.geoSnapshot);
  const client = str(meta.brand, 200);
  const answered = engineAnswers(file.byEngine);
  const brands = brandScores(geo.competitors, answered);
  if (!client || !brands.some((b) => b.isTarget) || !(answered.chatgpt + answered.google_ai)) throw new FileFormatError("This GEO snapshot has no answers in it. Run geo-snapshot again and check its messages.");
  const prompts = list(file.prompts).map((p, i) => {
    const e = obj(p.engines);
    return promptGap(i, str(p.query, 400), { chatgpt: obj(e.chatgpt).cited, google_ai: obj(e.aiOverview).cited }, named(p.namedInstead));
  });
  return {
    brandName: client,
    domain: site(meta.domain),
    agency: "artemis",
    profile: profile(str(meta.market, 200), ""),
    report: geoReport({ brands, answered, prompts, promptCount: num(meta.promptCount) ?? 0, totals: geo, rank: num(obj(file.headline).rank), citations: file.citationSources, opportunities: [], insight: str(geo.competitorOpportunityNote), finishedAt: dateMs(meta.reportDateIso) }),
  };
}

const INTENTS: BuyerIntent[] = ["Transactional", "Commercial", "Package", "Local"];
const TOPIC_LEVELS: TopicPriority[] = ["P1 · Core", "P1 · High AOV", "P2 · Growth", "P3 · Expand"];

function keywordMatrix(v: unknown): KeywordMatrix | null {
  const km = obj(v);
  const sites = list(km.competitors, 6).map((c) => ({ id: str(c.id, 120), name: str(c.name, 120), shortName: str(c.shortName, 60) || str(c.name, 60), domain: site(c.domain) ?? "", isClient: c.isClient === true }));
  const rows = list(km.rows, 60).flatMap((r) => {
    const keyword = str(r.keyword, 200);
    const rank = (id: string) => {
      const n = num(obj(r.ranks)[id]);
      return n && n >= 1 && n <= 10 ? n : null;
    };
    return keyword ? [{ keyword, volume: num(r.volume), intent: INTENTS.find((i) => i === r.intent) ?? "Commercial", ranks: Object.fromEntries(sites.map((s) => [s.id, rank(s.id)])) }] : [];
  });
  if (!sites.some((s) => s.isClient) || !rows.length) return null;
  const insights = list(km.insights, 3).flatMap((i) => (str(i.title) && str(i.body) ? [{ title: str(i.title, 160), body: str(i.body, 600) }] : []));
  return { searchEngineLabel: str(km.searchEngineLabel, 120) || "Google organic", competitors: sites, rows, insights };
}

function trafficAndTopics(v: unknown, client: { name: string; domain: string | null }): TrafficAndTopics | null {
  const tt = obj(v);
  const b = obj(tt.baseline);
  const rawTopics = list(tt.topicClusters, 8).filter((t) => str(t.topic) && num(t.monthlyVolume));
  const demand = rawTopics.reduce((n, t) => n + num(t.monthlyVolume)!, 0);
  const total = num(b.monthlyTrafficTotal);
  const other = num(b.monthlyTrafficNonBrand);
  if (!demand && total === null && other === null) return null;
  const topics = rawTopics.map(
    (t, i): TopicCluster => ({
      priority: TOPIC_LEVELS.find((p) => p === t.priority) ?? TOPIC_LEVELS[Math.min(i, 3)],
      topic: str(t.topic, 120),
      shortLabel: str(t.shortLabel, 40) || undefined,
      hubPath: str(t.hubPath, 80) || `/${str(t.topic, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
      keywordCount: num(t.keywordCount) ?? 0,
      monthlyVolume: num(t.monthlyVolume)!,
      allocationPct: num(t.allocationPct) ?? Math.round((num(t.monthlyVolume)! / demand) * 100),
      conversionFit: str(t.conversionFit, 80),
      sampleKeywords: list(t.sampleKeywords, 5).flatMap((k) => (str(k.term) && num(k.volume) !== null ? [{ term: str(k.term, 120), volume: num(k.volume)! }] : [])),
    }),
  );
  const branded = num(b.brandedSharePct) ?? (total && other !== null ? Math.round(((total - other) / total) * 100) : null);
  const bench = list(tt.marketBenchmark, 7).flatMap((r) => (str(r.name) && num(r.brandedTraffic) !== null && num(r.nonBrandedTraffic) !== null ? [{ name: str(r.name, 120), domain: site(r.domain), isClient: r.isClient === true, isBenchmarkAvg: r.isBenchmarkAvg === true, brandedTraffic: num(r.brandedTraffic)!, nonBrandedTraffic: num(r.nonBrandedTraffic)!, ...(r.unsplit === true ? { unsplit: true } : {}) }] : []));
  return {
    baseline: {
      brandedSharePct: branded,
      nonBrandedSharePct: branded === null ? null : 100 - branded,
      monthlyTrafficTotal: total,
      monthlyTrafficNonBrand: other,
      totalKeywordsRanked: num(b.totalKeywordsRanked),
      keywordsInTop10: num(b.keywordsInTop10),
      totalAddressableDemand: demand || num(b.totalAddressableDemand),
      ...(num(b.openDemand) !== null ? { openDemand: num(b.openDemand) } : {}),
    },
    markets: list(tt.markets, 4).flatMap((m) => {
      const [branded, nonBranded] = [num(m.brandedTraffic), num(m.nonBrandedTraffic)];
      return str(m.country) && branded !== null && nonBranded !== null ? [{ country: str(m.country, 60), main: m.main === true, brandedTraffic: branded, nonBrandedTraffic: nonBranded, keywordsRanked: num(m.keywordsRanked) ?? 0, keywordsInTop10: num(m.keywordsInTop10) ?? 0 }] : [];
    }),
    marketBenchmark: bench.length || total === null || other === null ? bench : [{ name: client.name, domain: client.domain, isClient: true, brandedTraffic: Math.max(0, total - other), nonBrandedTraffic: other }],
    topicClusters: topics,
  };
}

function forecast(v: unknown): TrafficForecast | null {
  const f = obj(v);
  const a = obj(f.assumptions);
  const impact = obj(f.commercialImpact);
  const months = list(f.months, 12).flatMap((m) => (num(m.organic) !== null && num(m.aiSearch) !== null ? [{ label: str(m.label, 20), organic: num(m.organic)!, aiSearch: num(m.aiSearch)!, ...(str(m.month) ? { month: str(m.month, 12) } : {}), ...(num(m.baseline) !== null ? { baseline: num(m.baseline)! } : {}), ...(num(m.optimistic) !== null ? { optimistic: num(m.optimistic)! } : {}) }] : []));
  const figures = [f.baselineMonthly, a.addressableVolume, a.targetTop10CoveragePct, a.blendedCtrPct, impact.enquiryConversionRatePct, impact.month12Enquiries].map(num);
  if (months.length !== 12 || figures.some((n) => n === null)) return null;
  const scenario = (v: unknown): ForecastScenario | null => {
    const s = obj(v);
    const [coveragePct, ctrPct, newVisits, yearTotal, yearExtra] = [s.coveragePct, s.ctrPct, s.newVisits, s.yearTotal, s.yearExtra].map(num);
    return coveragePct === null || ctrPct === null || newVisits === null || yearTotal === null || yearExtra === null ? null : { coveragePct, ctrPct, newVisits, yearTotal, yearExtra };
  };
  const g = obj(f.growth);
  const [conservative, optimistic, yearBaseline] = [scenario(g.conservative), scenario(g.optimistic), num(g.yearBaseline)];
  const growth = conservative && optimistic && yearBaseline !== null ? { conservative, optimistic, yearBaseline, seasonal: g.seasonal === true } : null;
  const [baselineMonthly, addressableVolume, targetTop10CoveragePct, blendedCtrPct, enquiryConversionRatePct, month12Enquiries] = figures as number[];
  return {
    baselineMonthly,
    assumptions: { addressableVolume, targetTop10CoveragePct, blendedCtrPct, aiCaptureNote: str(a.aiCaptureNote), ctrTiers: list(a.ctrTiers, 8).map((t) => ({ position: str(t.position, 60), ctr: str(t.ctr, 20), role: str(t.role, 120) })) },
    months,
    commercialImpact: { enquiryConversionRatePct, month12Enquiries, notes: str(impact.notes) },
    ...(growth && months.every((m) => m.baseline !== undefined && m.optimistic !== undefined) ? { growth } : {}),
  };
}

function audit(v: unknown, domain: string | null): TechAudit | null {
  const ta = obj(v);
  const priorities = ["P1", "P2", "P3"] as TechPriority[];
  const issues = list(ta.issues, 60).flatMap((i) => {
    const priority = priorities.find((p) => p === i.priority) ?? "P3";
    return str(i.title) ? [{ label: str(i.title, 300), status: "warn" as const, priority, impact: str(i.impact, 40) as TechImpact, finding: str(i.finding, 800), recommendation: str(i.fix, 800) }] : [];
  });
  const passed = list(ta.passedChecks, 24).flatMap((p) => (str(p.title) ? [{ label: str(p.title, 200), status: "good" as const, priority: "passed" as const, finding: str(p.detail, 400) }] : []));
  if (!issues.length && num(ta.score) === null) return null;
  return { url: domain ?? "", summary: str(ta.summary), statusLabel: str(ta.statusLabel, 60), score: num(ta.score), checks: [...issues, ...passed] };
}

function proposal(file: Obj): PitchDetail {
  const meta = obj(file.meta);
  const client = str(meta.clientName, 200);
  if (!client) throw new FileFormatError("This file has no client name (meta.clientName).");
  const domain = site(meta.domain);
  const geo = obj(file.geoSnapshot);
  const gaps = obj(file.promptGaps);
  const answered = engineAnswers(meta.engines);
  const brands = brandScores(geo.competitors, answered);
  const executive = obj(file.executive);
  const opportunities = list(gaps.opportunities, 3).flatMap((o) => [str(o.title, 200), str(o.description, 800)].filter(Boolean).join(": ") || []);
  const report =
    brands.some((b) => b.isTarget) && answered.chatgpt + answered.google_ai
      ? geoReport({
          brands,
          answered,
          prompts: list(gaps.gaps).map((g, i) => promptGap(i, str(g.query, 400), { chatgpt: g.chatgptCited, google_ai: g.googleAiCited }, named(g.namedInstead))),
          promptCount: num(meta.promptCount) ?? 0,
          totals: geo,
          rank: null,
          citations: gaps.citationSources,
          opportunities,
          insight: str(geo.competitorOpportunityNote),
          finishedAt: dateMs(meta.reportDateIso),
        })
      : null;
  const traffic = trafficAndTopics(file.trafficAndTopics, { name: client, domain });
  const src = obj(file.sources);
  const roadmap = list(file.roadmap, 4).map((r) => ({ phase: str(r.phase, 60), timeframe: str(r.timeframe, 60), title: str(r.title, 160), deliverables: (Array.isArray(r.deliverables) ? r.deliverables : []).map((d) => str(d, 400)).filter(Boolean) }));
  const pitch: PitchDetail = {
    brandName: client,
    domain,
    agency: "artemis",
    dateLabel: str(meta.reportDate, 60) || undefined,
    profile: profile(str(meta.market, 200), str(meta.industry, 200)),
    report,
    prose: { summary: readableDates(str(executive.summary)) || undefined, takeaway: readableDates(str(executive.keyTakeaway)) || undefined, methodology: str(obj(file.methodology).text, 4000) || undefined },
    keywordMatrix: keywordMatrix(file.keywordMatrix),
    trafficAndTopics: traffic,
    forecast: forecast(file.forecast) ?? forecastFrom(traffic),
    techAudit: audit(file.technicalAudit, domain),
    roadmap: roadmap.length ? roadmap : null,
    sources: { keywordMatrix: str(src.keywordMatrix, 300) || undefined, trafficAndTopics: str(src.trafficAndTopics, 400) || undefined },
  };
  if (!pitch.report && !pitch.keywordMatrix && !pitch.trafficAndTopics && !pitch.forecast && !pitch.techAudit) throw new FileFormatError("This file has no report sections in it yet.");
  return pitch;
}

/** An uploaded file as a report source, and the template that suits it. Throws FileFormatError with a message to show. */
export function readImportedFile(input: unknown): { pitch: PitchDetail; template: TemplateId } {
  const file = obj(input);
  const meta = obj(file.meta);
  if (meta.mock === true) throw new FileFormatError("This file is from a test run with made-up answers (--mock), so it can't become a report.");
  if (file.headline && file.geoSnapshot && !meta.clientName) return { pitch: snapshot(file), template: "geo" };
  if (meta.clientName) return { pitch: proposal(file), template: "v2" };
  throw new FileFormatError("This isn't a file from the pitching tool. Upload proposal-data.json or geo.json.");
}
