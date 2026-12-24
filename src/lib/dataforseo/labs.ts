/** The DataForSEO questions a pitch asks, each answered in the app's own shapes. SERVER ONLY. */

import { DATAFORSEO, type FileContent, type KeywordRow } from "../pitch/semrush/types";
import { dataForSeo, readTask, startTask } from "./client";

/* Answers are external data: read field by field, never trusted to be complete. */
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
type OnCost = (usd: number) => void;

/* ------------------------------------------------------------------ *
 * Countries
 * ------------------------------------------------------------------ */

export interface LabsCountry {
  locationCode: number;
  name: string;
  iso: string;
  /** Language codes, the one with the most keywords first. */
  languages: string[];
}
export interface Market {
  country: string;
  iso: string;
  locationCode: number;
  languageCode: string;
}

/** Every country with Google keyword data, and the languages it comes in. Free. */
export const labsCountries = (): Promise<LabsCountry[]> =>
  dataForSeo("dataforseo_labs/locations_and_languages", null, (result) =>
    list(result).flatMap((c): LabsCountry[] => {
      const languages = list(c.available_languages)
        .filter((l) => str(l.language_code) && (!Array.isArray(l.available_sources) || l.available_sources.includes("google")))
        .sort((a, b) => (num(b.keywords) ?? 0) - (num(a.keywords) ?? 0))
        .map((l) => str(l.language_code));
      return num(c.location_code) !== null && str(c.location_name) && languages.length ? [{ locationCode: num(c.location_code)!, name: str(c.location_name), iso: str(c.country_iso_code).toUpperCase(), languages: [...new Set(languages)] }] : [];
    }),
  );

/** The market for a country code, in the wanted language if DataForSEO has it there. Null when it has no such country. */
export function marketFor(countries: LabsCountry[], iso: string, language: string): Market | null {
  const c = countries.find((x) => x.iso === iso.toUpperCase());
  if (!c) return null;
  return { country: c.name, iso: c.iso, locationCode: c.locationCode, languageCode: c.languages.includes(language) ? language : c.languages[0] };
}

const place = (m: Market) => ({ location_code: m.locationCode, language_code: m.languageCode });

/* ------------------------------------------------------------------ *
 * Keywords and traffic
 * ------------------------------------------------------------------ */

/** The latest searches of each calendar month, January first. Undefined unless all twelve are there. */
export function monthsOf(searches: unknown): number[] | undefined {
  const latest = list(searches)
    .flatMap((s) => (num(s.year) !== null && num(s.month) !== null && num(s.search_volume) !== null ? [{ at: num(s.year)! * 12 + num(s.month)!, month: num(s.month)!, v: num(s.search_volume)! }] : []))
    .sort((a, b) => b.at - a.at)
    .slice(0, 12);
  const out: number[] = [];
  for (const s of latest) out[s.month - 1] ??= s.v;
  return Object.keys(out).length === 12 ? out : undefined;
}

function keywordRow(data: Obj, visits: number | null, ranks: Array<number | null>): KeywordRow[] {
  const info = obj(data.keyword_info);
  const keyword = str(data.keyword).trim().toLowerCase().slice(0, 120);
  const monthly = monthsOf(info.monthly_searches);
  return keyword ? [[keyword, num(info.search_volume), str(obj(data.search_intent_info).main_intent), visits, ranks, ...(monthly ? [monthly] : [])] as KeywordRow] : [];
}

const top10 = (m: Obj) => (num(m.pos_1) ?? 0) + (num(m.pos_2_3) ?? 0) + (num(m.pos_4_10) ?? 0);

/**
 * What a site ranks for in Google and the visits that brings, biggest first. Null when it ranks for nothing there.
 * `path` narrows it to one part of the site, such as one hotel of a chain (/bangkok).
 */
export const rankedKeywords = (site: string, market: Market, onCost: OnCost, path = ""): Promise<FileContent | null> =>
  dataForSeo(
    "dataforseo_labs/google/ranked_keywords/live",
    { target: site, ...place(market), item_types: ["organic"], limit: 1000, order_by: ["ranked_serp_element.serp_item.etv,desc"], ...(path ? { filters: [["ranked_serp_element.serp_item.relative_url", "like", `${path}%`]] } : {}) },
    ([result]) => {
      const r = obj(result);
      const all = obj(obj(r.metrics).organic);
      const keywords = list(r.items).flatMap((i) => {
        const serp = obj(obj(i.ranked_serp_element).serp_item);
        return keywordRow(obj(i.keyword_data), num(serp.etv), [num(serp.rank_group)]);
      });
      if (!keywords.length) return null;
      return { kind: "positions", tool: DATAFORSEO, sites: [site], keywords, competitors: [], ...(!path && num(all.etv) !== null && num(all.count) !== null ? { totals: { traffic: num(all.etv)!, ranked: num(all.count)!, top10: top10(all) } } : {}) };
    },
    onCost,
  );

/** Searches in the same category as the seeds, closest first. */
export const keywordIdeas = (seeds: string[], market: Market, onCost: OnCost): Promise<FileContent | null> =>
  dataForSeo(
    "dataforseo_labs/google/keyword_ideas/live",
    { keywords: seeds, ...place(market), limit: 1000, filters: [["keyword_info.search_volume", ">=", 10]] },
    ([result]) => {
      const keywords = list(obj(result).items).flatMap((i) => keywordRow(i, null, []));
      return keywords.length ? { kind: "keywords", tool: DATAFORSEO, sites: [], keywords, competitors: [] } : null;
    },
    onCost,
  );

export interface CompetitorCandidate {
  domain: string;
  /** How many of the seed searches it ranks for, or searches it shares with the client. */
  shared: number;
  visits: number;
}
const candidate = (domain: unknown, shared: unknown, visits: unknown): CompetitorCandidate[] =>
  str(domain) ? [{ domain: str(domain).toLowerCase().replace(/^www\./, ""), shared: num(shared) ?? 0, visits: Math.round(num(visits) ?? 0) }] : [];

/** Sites that rank for the seed searches. */
export const sitesRankingFor = (seeds: string[], market: Market, onCost: OnCost): Promise<CompetitorCandidate[]> =>
  dataForSeo("dataforseo_labs/google/serp_competitors/live", { keywords: seeds, ...place(market), item_types: ["organic"], limit: 60 }, ([r]) => list(obj(r).items).flatMap((i) => candidate(i.domain, i.keywords_count, i.etv)), onCost);

/** Sites that rank for the same searches as the client. */
export const sitesLike = (site: string, market: Market, onCost: OnCost): Promise<CompetitorCandidate[]> =>
  dataForSeo("dataforseo_labs/google/competitors_domain/live", { target: site, ...place(market), item_types: ["organic"], limit: 40 }, ([r]) => list(obj(r).items).flatMap((i) => candidate(i.domain, i.intersections, obj(obj(i.full_domain_metrics).organic).etv)), onCost);

/** A site's organic visits in each of the last 12 full months, oldest first. */
export const trafficHistory = (site: string, market: Market, now: Date, onCost: OnCost): Promise<Array<{ month: string; visits: number }>> => {
  const from = new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).toISOString().slice(0, 10);
  return dataForSeo(
    "dataforseo_labs/google/historical_rank_overview/live",
    { target: site, ...place(market), date_from: from, date_to: to },
    ([r]) =>
      list(obj(r).items)
        .flatMap((i) => {
          const visits = num(obj(obj(i.metrics).organic).etv);
          return num(i.year) && num(i.month) && visits !== null ? [{ month: `${num(i.year)}-${String(num(i.month)).padStart(2, "0")}`, visits: Math.round(visits) }] : [];
        })
        .sort((a, b) => a.month.localeCompare(b.month)),
    onCost,
  );
};

/* ------------------------------------------------------------------ *
 * Site crawl
 * ------------------------------------------------------------------ */

const CRAWL_PAGES = 100;

/** Starts a crawl of the site. It runs on their side for a few minutes. */
export const startCrawl = (site: string, url: string, onCost: OnCost) => startTask("on_page/task_post", { target: site, start_url: url, max_crawl_pages: CRAWL_PAGES, enable_javascript: true, crawl_delay: 1000 }, onCost);

export interface CrawlFacts {
  finished: boolean;
  pages: number;
  /** Named figures: pages with an issue, broken links and so on. Only those that aren't zero. */
  site: Record<string, boolean>;
  counts: Record<string, number>;
}

/** What the crawl has found so far, or null when it hasn't reached the site. */
export async function readCrawl(id: string): Promise<CrawlFacts | null> {
  const r = obj(await readTask(`on_page/summary/${encodeURIComponent(id)}`));
  const metrics = obj(r.page_metrics);
  const { checks, ...own } = metrics;
  const counts = Object.fromEntries(Object.entries({ ...own, ...obj(checks) }).flatMap(([k, v]) => (num(v) ? [[k, num(v)!]] : [])));
  const site = Object.fromEntries(Object.entries(obj(obj(r.domain_info).checks)).filter((e): e is [string, boolean] => typeof e[1] === "boolean"));
  const pages = num(obj(r.crawl_status).pages_crawled) ?? 0;
  const finished = r.crawl_progress === "finished";
  return pages || finished ? { finished, pages, site, counts } : null;
}
