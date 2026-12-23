/**
 * Report Studio: read a file produced by the Claude Code edition (talabadao/seo-pitching).
 *
 *  - geo.json            from scripts/geo-snapshot.mjs   → a GEO snapshot
 *  - proposal-data.json  from scripts/proposal-data.mjs  → a proposal, with whichever sections it has
 *
 * The file is untrusted: every field is checked, and a section with missing numbers is left out, not guessed.
 */

import type { GeoBrand, GeoPrompt, GeoSection, PromptState, SectionKey, StudioSections } from "./sections";

export class FileFormatError extends Error {}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown, max = 2000): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const opt = (v: unknown, max?: number): string | undefined => str(v, max) || undefined;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const brands = (v: unknown): GeoBrand[] =>
  list(v)
    .map((b) => ({ name: str(b.name, 200), isClient: b.isClient === true, visibilityPct: num(b.visibilityPct), sovPct: num(b.sovPct), listedFirst: num(b.listedFirst) }))
    .filter((b): b is GeoBrand => Boolean(b.name) && b.visibilityPct !== null && b.sovPct !== null)
    .sort((a, b) => b.visibilityPct - a.visibilityPct);

const names = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : str(obj(x).name))).filter(Boolean).slice(0, 6) : []);
const citations = (v: unknown) => list(v).map((c) => ({ domain: str(c.domain, 200), answers: num(c.answersCount) ?? 0 })).filter((c) => c.domain && c.answers > 0);

function snapshot(file: Obj): StudioSections {
  const meta = obj(file.meta);
  const head = obj(file.headline);
  const client = str(meta.brand, 200);
  const all = brands(obj(file.geoSnapshot).competitors);
  const answers = num(head.totalAnswers) ?? 0;
  if (!client || !all.some((b) => b.isClient) || !answers) throw new FileFormatError("This GEO snapshot has no answers in it. Run geo-snapshot again and check its messages.");

  const engines = list(file.byEngine).map((e) => ({ id: str(e.id, 40), name: str(e.name, 60), answers: num(e.answersCount) ?? 0, visibilityPct: num(e.answersCount) ? num(e.targetVisibilityPct) : null }));
  const promptRows: GeoPrompt[] = list(file.prompts).map((p) => {
    const states: Record<string, PromptState> = {};
    for (const [id, raw] of Object.entries(obj(p.engines))) {
      const e = obj(raw);
      states[id] = typeof e.cited !== "boolean" ? "no-answer" : e.cited ? "named" : "not-named";
    }
    const answered = Object.values(states).some((x) => x !== "no-answer");
    return { query: str(p.query, 400), states, namedInstead: names(p.namedInstead), coveragePct: answered ? num(p.coveragePct) : null };
  });
  const date = opt(meta.reportDateIso, 40);
  const engineNames = engines.map((e) => e.name).join(" and ");
  const prompts = num(meta.promptCount) ?? promptRows.length;
  return {
    client,
    domain: opt(meta.domain, 200),
    market: opt(meta.market, 200),
    reportDate: date,
    summary: opt(obj(file.geoSnapshot).competitorOpportunityNote),
    geo: { prompts, totalAnswers: answers, engines, brands: all, brandsNamed: num(head.brandsNamed) ?? all.length, promptRows, citations: citations(file.citationSources), opportunities: [] },
    methodology: `${prompts} buyer prompts that don't name any brand were each asked once on ${engineNames}, giving ${answers} answers. Visibility is the share of answers that name a brand. Share of voice is a brand's share of all brand mentions. AI answers change from one asking to the next, so this is a snapshot, not a ranking.`,
    sources: { geo: `${answers} answers from ${engineNames}${date ? `, ${date}` : ""}` },
  };
}

function proposal(file: Obj): StudioSections {
  const meta = obj(file.meta);
  const client = str(meta.clientName, 200);
  if (!client) throw new FileFormatError("This file has no client name (meta.clientName).");
  const src = obj(file.sources);
  const sources: StudioSections["sources"] = {};
  const cite = (key: SectionKey, field: string) => {
    const s = str(src[field], 300);
    if (s) sources[key] = s;
  };

  const out: StudioSections = {
    client,
    domain: opt(meta.domain, 200),
    market: opt(meta.market, 200),
    industry: opt(meta.industry, 200),
    reportDate: opt(meta.reportDate, 60),
    summary: opt(obj(file.executive).summary),
    takeaway: opt(obj(file.executive).keyTakeaway),
    methodology: opt(obj(file.methodology).text, 4000),
    sources,
  };

  const gs = obj(file.geoSnapshot);
  const all = brands(gs.competitors);
  const raw = list(gs.competitors);
  const engineMeta = list(meta.engines).map((e) => ({ id: str(e.id, 40), name: str(e.name, 60), answers: num(e.answersCount) ?? 0 }));
  const totalAnswers = engineMeta.reduce((n, e) => n + e.answers, 0);
  if (all.some((b) => b.isClient) && totalAnswers) {
    const me = raw.find((b) => b.isClient === true) ?? {};
    const mine = (id: string) => num(/chatgpt/i.test(id) ? me.chatgptCount : me.googleAiCount);
    const gaps = obj(file.promptGaps);
    const geo: GeoSection = {
      prompts: num(meta.promptCount) ?? 0,
      totalAnswers,
      engines: engineMeta.map((e) => {
        const n = mine(e.id);
        return { ...e, visibilityPct: e.answers && n !== null ? Number(((n / e.answers) * 100).toFixed(1)) : null };
      }),
      brands: all,
      brandsNamed: num(gs.totalBrandsNamed) ?? all.length,
      promptRows: list(gaps.gaps).map((g) => ({
        query: str(g.query, 400),
        states: Object.fromEntries(
          engineMeta.map((e): [string, PromptState] => {
            const cited = /chatgpt/i.test(e.id) ? g.chatgptCited : g.googleAiCited;
            return [e.id, typeof cited !== "boolean" ? "no-answer" : cited ? "named" : "not-named"];
          }),
        ),
        namedInstead: names(g.namedInstead),
        coveragePct: num(g.coveragePct),
      })),
      citations: citations(gaps.citationSources),
      opportunities: list(gaps.opportunities).map((o) => [str(o.title), str(o.description)].filter(Boolean).join(": ")).filter(Boolean),
    };
    out.geo = geo;
    cite("geo", "geoSnapshot");
  }

  const km = obj(file.keywordMatrix);
  const sites = list(km.competitors);
  const kmRows = list(km.rows);
  if (sites.length && kmRows.length) {
    out.keywords = {
      sites: sites.map((c) => str(c.shortName, 60) || str(c.name, 60)),
      rows: kmRows.map((r) => ({ keyword: str(r.keyword, 200), volume: num(r.volume), intent: str(r.intent, 40), ranks: sites.map((c) => num(obj(r.ranks)[str(c.id, 60)])) })),
    };
    cite("keywords", "keywordMatrix");
  }

  const tt = obj(file.trafficAndTopics);
  const b = obj(tt.baseline);
  const topics = list(tt.topicClusters);
  if (Object.values(b).some((v) => num(v) !== null) || topics.length) {
    out.traffic = {
      nonBrandMonthly: num(b.monthlyTrafficNonBrand),
      totalMonthly: num(b.monthlyTrafficTotal),
      keywordsRanked: num(b.totalKeywordsRanked),
      keywordsTop10: num(b.keywordsInTop10),
      addressableDemand: num(b.totalAddressableDemand),
      topics: topics.map((t) => ({ topic: str(t.topic, 200), keywords: num(t.keywordCount), volume: num(t.monthlyVolume), allocationPct: num(t.allocationPct), fit: str(t.conversionFit, 200) })),
    };
    cite("traffic", "trafficAndTopics");
  }

  const fc = obj(file.forecast);
  const months = list(fc.months).map((m) => ({ label: str(m.label, 20), organic: num(m.organic), aiSearch: num(m.aiSearch) }));
  if (months.length && months.every((m) => m.organic !== null && m.aiSearch !== null)) {
    out.forecast = { months: months as { label: string; organic: number; aiSearch: number }[], baselineMonthly: num(fc.baselineMonthly), month12Enquiries: num(obj(fc.commercialImpact).month12Enquiries) };
    cite("forecast", "forecast");
  }

  const ta = obj(file.technicalAudit);
  const issues = list(ta.issues);
  if (issues.length || num(ta.score) !== null) {
    out.audit = {
      score: num(ta.score),
      statusLabel: str(ta.statusLabel, 60),
      summary: str(ta.summary),
      issues: issues.map((i) => ({ priority: str(i.priority, 10), title: str(i.title, 300), finding: str(i.finding, 600), fix: str(i.fix, 600) })).slice(0, 60),
    };
    cite("audit", "technicalAudit");
  }

  const roadmap = list(file.roadmap);
  if (roadmap.length) {
    out.roadmap = roadmap.map((r) => ({
      phase: [str(r.phase, 60), str(r.title, 120)].filter(Boolean).join(": "),
      timeframe: str(r.timeframe, 60),
      focus: (Array.isArray(r.deliverables) ? r.deliverables.map((d) => str(d, 300)).filter(Boolean) : []).join("; "),
    }));
  }
  if (!out.geo && !out.keywords && !out.traffic && !out.forecast && !out.audit) throw new FileFormatError("This file has no report sections in it yet.");
  return out;
}

/** The sections in an uploaded file and which kind of report they make. Throws FileFormatError with a message for the user. */
export function sectionsFromFile(input: unknown): { sections: StudioSections; kind: "geo" | "proposal" } {
  const file = obj(input);
  const meta = obj(file.meta);
  if (meta.mock === true) throw new FileFormatError("This file is from a test run with made-up answers (--mock), so it can't become a report.");
  if (file.headline && file.geoSnapshot && !meta.clientName) return { sections: snapshot(file), kind: "geo" };
  if (meta.clientName) return { sections: proposal(file), kind: "proposal" };
  throw new FileFormatError("This isn't a file from the pitching tool. Upload proposal-data.json or geo.json.");
}
