/**
 * The figures. Claude decides which keywords belong where (a Sorting: keyword ids and names, never numbers); this adds
 * up what the files say about them. Same files and same sorting give the same report. Pure.
 */

import { classifyIntent, cleanDomain } from "../keywordMatrix";
import type { BuyerIntent, KeywordMatrix, MarketBenchmarkRow, MarketTraffic, TopicCluster, TopicPriority, TrafficAndTopics } from "../types";
import { DATAFORSEO, FILE_KIND_LABEL, type ClientInfo, type DataFile, type FillExtras, type KeywordRow, type SemrushFill, type SortedKeyword } from "./types";

/** How many keywords Claude reads: the ones with the most searches. */
export const MAX_CANDIDATES = 600;
export const MAX_MATRIX_ROWS = 12;

export interface Candidate {
  id: number;
  keyword: string;
  volume: number;
  /** The client's best position, when a file gives it. */
  position: number | null;
}

export type SortPriority = "core" | "high_value" | "growth" | "expand";
export interface Sorting {
  sites: Array<{ domain: string; name: string; brandTerms: string[] }>;
  topics: Array<{ name: string; shortLabel: string; hubPath: string; priority: SortPriority; fit: string; keywordIds: number[] }>;
  matrix: Array<{ keywordId: number; intent: BuyerIntent }>;
}

const PRIORITY: Record<SortPriority, TopicPriority> = { core: "P1 · Core", high_value: "P1 · High AOV", growth: "P2 · Growth", expand: "P3 · Expand" };
const ORDER = Object.values(PRIORITY);
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const add = (list: number[]) => list.reduce((a, b) => a + b, 0);

export const sameSite = (a: string, b: string) => Boolean(a && b) && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));

/** Best known position of every keyword, per site, over all files. */
function rankings(files: DataFile[]): Map<string, Map<string, number | null>> {
  const bySite = new Map<string, Map<string, number | null>>();
  for (const f of files) {
    f.content.sites.forEach((site, i) => {
      const known = bySite.get(site) ?? new Map<string, number | null>();
      for (const [keyword, , , , ranks] of f.content.keywords) {
        const had = known.get(keyword);
        const now = ranks[i] ?? null;
        known.set(keyword, had && now ? Math.min(had, now) : (had ?? now));
      }
      bySite.set(site, known);
    });
  }
  return bySite;
}

const clientSite = (sites: Iterable<string>, client: ClientInfo) => [...sites].find((s) => sameSite(s, cleanDomain(client.domain))) ?? null;

/** Every keyword in the files with its volume, most searched first. */
export function candidates(files: DataFile[], client: ClientInfo): { list: Candidate[]; total: number } {
  const volume = new Map<string, number>();
  // A fetched competitor file holds everything that site ranks for, down to position 100. Only what it ranks well for
  // says something about this market.
  const weak = (f: DataFile, [, , , , ranks]: KeywordRow) => f.tool === DATAFORSEO && f.kind === "positions" && !sameSite(f.content.sites[0], cleanDomain(client.domain)) && !(ranks[0] && ranks[0] <= 20);
  for (const f of files) for (const row of f.content.keywords) if (row[1] && !weak(f, row)) volume.set(row[0], Math.max(volume.get(row[0]) ?? 0, row[1]));
  const ranks = rankings(files);
  const mine = ranks.get(clientSite(ranks.keys(), client) ?? "");
  const list = [...volume]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_CANDIDATES)
    .map(([keyword, v], i) => ({ id: i + 1, keyword, volume: v, position: mine?.get(keyword) ?? null }));
  return { list, total: volume.size };
}

const squash = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, "");
const words = (s: string) => ` ${s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Tests whether a search names the brand. Short names must match as whole words, so "art" doesn't match "apartment". */
export function brandTest(terms: string[]): (keyword: string) => boolean {
  const list = [...new Set(terms.map((t) => t.trim()).filter((t) => squash(t).length >= 3))].map((t) => ({ word: words(t), solid: squash(t) }));
  return (keyword) => {
    const w = words(keyword);
    const s = squash(keyword);
    return list.some((t) => w.includes(t.word) || (t.solid.length >= 7 && s.includes(t.solid)));
  };
}

/** Shares that add up to exactly 100. */
function shares(values: number[]): number[] {
  const total = add(values) || 1;
  const exact = values.map((v) => (v / total) * 100);
  const out = exact.map(Math.floor);
  const byRest = exact.map((v, i) => ({ i, rest: v - Math.floor(v) })).sort((a, b) => b.rest - a.rest);
  const left = 100 - add(out);
  for (const { i } of byRest.slice(0, left)) out[i]++;
  return out;
}

/**
 * How search interest for these keywords moves through the year: 12 factors around 1, January first. Null unless monthly
 * figures cover at least half of the demand.
 */
export function seasonOf(files: DataFile[], keywords: Candidate[]): number[] | null {
  const monthly = new Map<string, number[]>();
  for (const f of files) for (const [keyword, , , , , m] of f.content.keywords) if (m?.length === 12) monthly.set(keyword, m);
  const known = keywords.filter((k) => monthly.has(k.keyword));
  if (add(known.map((k) => k.volume)) * 2 < add(keywords.map((k) => k.volume))) return null;
  const sums = Array.from({ length: 12 }, (_, i) => add(known.map((k) => monthly.get(k.keyword)![i])));
  const mean = add(sums) / 12;
  return mean > 0 ? sums.map((s) => Math.round((s / mean) * 1000) / 1000) : null;
}

const niceName = (domain: string) => {
  const label = domain.replace(/^www\./, "").split(".")[0].replace(/[-_]/g, " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
};

/** The words that name a site's brand: Claude's list, its name and its domain. */
function brandTerms(site: string, client: ClientInfo, sorting: Sorting): string[] {
  const info = sorting.sites.find((s) => sameSite(cleanDomain(s.domain), site));
  return [...(info?.brandTerms ?? []), sameSite(site, cleanDomain(client.domain)) ? client.name : info?.name || niceName(site), site.split(".")[0]];
}

/** Claude's topics with their keywords, biggest first. Each keyword counts once, and never one with the client's own name. */
function topicGroups(client: ClientInfo, sorting: Sorting, pool: { list: Candidate[] }) {
  const own = brandTest(brandTerms(cleanDomain(client.domain), client, sorting));
  const byId = new Map(pool.list.map((k) => [k.id, k]));
  const used = new Set<number>();
  return sorting.topics
    .map((t) => {
      const list = t.keywordIds.flatMap((id) => {
        const k = byId.get(id);
        if (!k || used.has(id) || own(k.keyword)) return [];
        used.add(id);
        return [k];
      });
      return { t, list: list.sort((a, b) => b.volume - a.volume) };
    })
    .filter((g) => g.list.length)
    .slice(0, 6);
}

/** Every keyword behind the topics, for people who want the list itself. */
export function sortedKeywords(files: DataFile[], client: ClientInfo, sorting: Sorting, pool: { list: Candidate[] }): SortedKeyword[] {
  const monthly = new Map(files.flatMap((f) => f.content.keywords.flatMap((k) => (k[5] ? [[k[0], k[5]] as const] : []))));
  return topicGroups(client, sorting, pool).flatMap((g) => g.list.map((k) => ({ topic: g.t.name, keyword: k.keyword, volume: k.volume, position: k.position, ...(monthly.has(k.keyword) ? { monthly: monthly.get(k.keyword) } : {}) })));
}

export function buildFill(files: DataFile[], client: ClientInfo, sorting: Sorting, pool: { list: Candidate[]; total: number }, now: string, extras: FillExtras = {}): SemrushFill {
  const notes: string[] = [];
  const domain = cleanDomain(client.domain);
  const siteInfo = (site: string) => sorting.sites.find((s) => sameSite(cleanDomain(s.domain), site));
  const nameOf = (site: string) => (sameSite(site, domain) ? client.name : siteInfo(site)?.name || niceName(site));
  const isBranded = (site: string) => brandTest(brandTerms(site, client, sorting));
  const clientBranded = isBranded(domain);
  const byId = new Map(pool.list.map((k) => [k.id, k]));
  const on = new Date(now).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const cite = (used: DataFile[]) => {
    const names = [...new Set(used.map((f) => (f.tool === DATAFORSEO ? DATAFORSEO : [f.tool, f.kind === "unknown" ? f.name : FILE_KIND_LABEL[f.kind]].filter(Boolean).join(" "))))];
    return `${names.join(", ")} (${names.every((n) => n === DATAFORSEO) ? "" : "files added "}${on})`;
  };

  const groups = topicGroups(client, sorting, pool);
  const pct = shares(groups.map((g) => add(g.list.map((k) => k.volume))));
  const topicClusters: TopicCluster[] = groups
    .map((g, i) => ({
      priority: PRIORITY[g.t.priority],
      topic: g.t.name,
      shortLabel: g.t.shortLabel || undefined,
      hubPath: g.t.hubPath.startsWith("/") ? g.t.hubPath : `/${g.t.hubPath}`,
      keywordCount: g.list.length,
      monthlyVolume: add(g.list.map((k) => k.volume)),
      allocationPct: pct[i],
      conversionFit: g.t.fit,
      sampleKeywords: g.list.slice(0, 4).map((k) => ({ term: k.keyword, volume: k.volume })),
    }))
    .sort((a, b) => ORDER.indexOf(a.priority) - ORDER.indexOf(b.priority) || b.monthlyVolume - a.monthlyVolume);
  if (pool.list.length) {
    const kept = add(topicClusters.map((t) => t.keywordCount));
    notes.push(`Search demand: ${fmt(kept)} relevant keywords kept from the ${pool.total > pool.list.length ? `${fmt(pool.list.length)} most searched of ${fmt(pool.total)}` : fmt(pool.list.length)}.`);
  }

  /* Organic traffic: one Organic Positions file per site */
  const positions = files.filter((f) => f.kind === "positions" && (f.content.totals || f.content.keywords.some((k) => k[3] !== null)));
  const measure = (site: string, content: DataFile["content"]) => {
    const isOwn = isBranded(site);
    const best = new Map<string, number>();
    let own = 0;
    let other = 0;
    for (const [keyword, , , visits, ranks] of content.keywords) {
      if (isOwn(keyword)) own += visits ?? 0;
      else other += visits ?? 0;
      if (ranks[0]) best.set(keyword, Math.min(best.get(keyword) ?? 101, ranks[0]));
    }
    // Rows that stop short of the whole site keep its real total, split the way the listed keywords are.
    const { totals } = content;
    const scale = totals && own + other > 0 ? Math.max(1, totals.traffic / (own + other)) : 1;
    const branded = Math.round(own * scale);
    return { branded, other: Math.round((own + other) * scale) - branded, ranked: totals?.ranked ?? best.size, top10: totals?.top10 ?? [...best.values()].filter((r) => r <= 10).length };
  };
  const traffic = new Map<string, ReturnType<typeof measure>>();
  for (const f of positions) {
    const site = f.content.sites[0];
    if (traffic.has(site)) notes.push(`There are two traffic files for ${site}. Only “${positions.find((p) => p.content.sites[0] === site)!.name}” is used; delete the other to be sure.`);
    if (traffic.has(site)) continue;
    traffic.set(site, measure(site, f.content));
  }
  const mine = traffic.get(clientSite(traffic.keys(), client) ?? "") ?? null;
  const rivals: MarketBenchmarkRow[] = [...traffic]
    .filter(([site]) => !sameSite(site, domain))
    .map(([site, t]) => ({ name: nameOf(site), domain: site, isClient: false, brandedTraffic: t.branded, nonBrandedTraffic: t.other }));
  const totals = files.filter((f) => f.kind === "competitors").flatMap((f) => f.content.competitors);
  const totalsOnly = totals
    .filter((t) => !sameSite(t.domain, domain) && !rivals.some((r) => sameSite(r.domain ?? "", t.domain)))
    .slice(0, Math.max(0, 5 - rivals.length))
    .map((t): MarketBenchmarkRow => ({ name: nameOf(t.domain), domain: t.domain, isClient: false, unsplit: true, brandedTraffic: 0, nonBrandedTraffic: t.traffic }));
  const average: MarketBenchmarkRow[] =
    rivals.length >= 2
      ? [{ name: "Competitor average", domain: null, isClient: false, isBenchmarkAvg: true, brandedTraffic: Math.round(add(rivals.map((r) => r.brandedTraffic)) / rivals.length), nonBrandedTraffic: Math.round(add(rivals.map((r) => r.nonBrandedTraffic)) / rivals.length) }]
      : [];
  const marketBenchmark: MarketBenchmarkRow[] = mine
    ? [
        { name: client.name, domain, isClient: true, brandedTraffic: mine.branded, nonBrandedTraffic: mine.other },
        ...[...rivals, ...totalsOnly].sort((a, b) => b.brandedTraffic + b.nonBrandedTraffic - (a.brandedTraffic + a.nonBrandedTraffic)).slice(0, 5),
        ...average,
      ]
    : [];
  const visits = mine ? mine.branded + mine.other : null;
  const demand = add(topicClusters.map((t) => t.monthlyVolume));
  if (mine) notes.push(`Organic traffic: ${fmt(visits!)} visits a month to ${domain}, ${fmt(mine.other)} of them from searches that don't name the brand.`);
  else if (files.length) notes.push(`No traffic figures for ${domain || "the client's site"}. Add its Organic Positions export to fill the traffic section and the forecast.`);

  // Demand the client can still win: relevant searches where it isn't in the top 10. Only known once its positions are.
  const target = groups.flatMap((g) => g.list);
  const open = mine && demand ? add(target.filter((k) => !k.position || k.position > 10).map((k) => k.volume)) : null;
  if (open === 0) notes.push(`No forecast: ${domain} is already in the top 10 for every relevant keyword here. Add a wider keyword list, such as a Keyword Magic export.`);
  else if (open !== null) notes.push(`Forecast: based on ${fmt(open)} searches a month where ${domain} isn't in Google's top 10 yet.`);
  const seasonality = seasonOf(files, target);
  const markets: MarketTraffic[] = mine
    ? [{ country: extras.mainCountry ?? "", main: true, m: mine }, ...(extras.otherCountries ?? []).map((o) => ({ country: o.country, main: false, m: measure(domain, o.content) }))].map(({ country, main, m }) => ({ country, main, brandedTraffic: m.branded, nonBrandedTraffic: m.other, keywordsRanked: m.ranked, keywordsInTop10: m.top10 }))
    : [];

  const trafficAndTopics: TrafficAndTopics | undefined =
    mine || topicClusters.length
      ? {
          baseline: {
            brandedSharePct: mine && visits ? Math.round((mine.branded / visits) * 100) : null,
            nonBrandedSharePct: mine && visits ? 100 - Math.round((mine.branded / visits) * 100) : null,
            monthlyTrafficTotal: visits,
            monthlyTrafficNonBrand: mine?.other ?? null,
            totalKeywordsRanked: mine?.ranked ?? null,
            keywordsInTop10: mine?.top10 ?? null,
            totalAddressableDemand: demand || null,
            openDemand: open,
          },
          marketBenchmark,
          topicClusters,
          ...(seasonality ? { seasonality } : {}),
          ...(extras.history?.length ? { history: extras.history } : {}),
          ...(markets.length > 1 ? { markets } : {}),
          asOf: now.slice(0, 7),
        }
      : undefined;

  /* Rankings: the client next to its competitors */
  const ranks = rankings(files);
  const me = clientSite(ranks.keys(), client);
  const others = [...ranks.keys()].filter((s) => !sameSite(s, domain));
  const chosen = sorting.matrix
    .flatMap(({ keywordId, intent }) => {
      const k = byId.get(keywordId);
      return k && !clientBranded(k.keyword) ? [{ ...k, intent: intent ?? classifyIntent(k.keyword) }] : [];
    })
    .filter((k, i, all) => all.findIndex((x) => x.id === k.id) === i)
    .slice(0, MAX_MATRIX_ROWS)
    .sort((a, b) => b.volume - a.volume);
  const top10 = (site: string, keyword: string) => {
    const r = ranks.get(site)?.get(keyword) ?? null;
    return r !== null && r <= 10 ? r : null;
  };
  let keywordMatrix: KeywordMatrix | undefined;
  if (me && others.length && chosen.length) {
    const columns = others.map((site) => ({ site, n: chosen.filter((k) => top10(site, k.keyword)).length })).sort((a, b) => b.n - a.n).slice(0, 5);
    const sites = [me, ...columns.map((c) => c.site)];
    keywordMatrix = {
      searchEngineLabel: "Google organic",
      competitors: sites.map((site, i) => ({ id: `s${i}`, name: nameOf(site), shortName: nameOf(site), domain: site, isClient: i === 0 })),
      rows: chosen.map((k) => ({ keyword: k.keyword, volume: k.volume, intent: k.intent, ranks: Object.fromEntries(sites.map((site, i) => [`s${i}`, top10(site, k.keyword)])) })),
      insights: [],
    };
    notes.push(`Google rankings: ${chosen.length} buyer keywords compared across ${sites.length} sites.`);
  } else if (files.length) {
    notes.push(me ? "No competitor positions yet. Add a Keyword Gap export, or Organic Positions for a competitor, to fill the rankings table." : `No positions for ${domain || "the client's site"} in these files, so the rankings table can't be filled.`);
  }

  return {
    ...(keywordMatrix ? { keywordMatrix } : {}),
    ...(trafficAndTopics ? { trafficAndTopics } : {}),
    sources: {
      ...(keywordMatrix ? { keywordMatrix: cite(files.filter((f) => f.content.sites.length)) } : {}),
      ...(trafficAndTopics ? { trafficAndTopics: cite(files.filter((f) => f.content.keywords.length || f.content.competitors.length)) } : {}),
    },
    notes,
    updatedAt: now,
  };
}
