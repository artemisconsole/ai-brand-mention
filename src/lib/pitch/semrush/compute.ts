/**
 * The figures. Claude decides which keywords belong where (a Sorting: keyword ids and names, never numbers); this adds
 * up what the files say about them. Same files and same sorting give the same report. Pure.
 */

import { FORECAST_DEFAULTS } from "../forecast";
import { classifyIntent, cleanDomain } from "../keywordMatrix";
import type { BuyerIntent, KeywordMatrix, MarketBenchmarkRow, TopicCluster, TopicPriority, TrafficAndTopics } from "../types";
import { FILE_KIND_LABEL, type ClientInfo, type DataFile, type SemrushFill } from "./types";

/** How many keywords Claude reads: the ones with the most searches. */
export const MAX_CANDIDATES = 600;
export const MAX_MATRIX_ROWS = 12;

export interface Candidate {
  id: number;
  keyword: string;
  volume: number;
  /** The client's best position, when a file gives it. */
  position: number | null;
  /** Whether the files say where competitors stand for it. Without that, a gap in the table would read as "not ranking". */
  compared: boolean;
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
  for (const f of files) for (const [keyword, v] of f.content.keywords) if (v) volume.set(keyword, Math.max(volume.get(keyword) ?? 0, v));
  const ranks = rankings(files);
  const mine = ranks.get(clientSite(ranks.keys(), client) ?? "");
  // A competitor's own export lists everything it ranks for, so a keyword missing from it is an answer too.
  const rivalExport = files.some((f) => f.kind === "positions" && !sameSite(f.content.sites[0] ?? "", cleanDomain(client.domain)));
  const sideBySide = new Set(files.filter((f) => f.kind === "gap").flatMap((f) => f.content.keywords.map((k) => k[0])));
  const list = [...volume]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_CANDIDATES)
    .map(([keyword, v], i) => ({ id: i + 1, keyword, volume: v, position: mine?.get(keyword) ?? null, compared: rivalExport || sideBySide.has(keyword) }));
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

const niceName = (domain: string) => {
  const label = domain.replace(/^www\./, "").split(".")[0].replace(/[-_]/g, " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export function buildFill(files: DataFile[], client: ClientInfo, sorting: Sorting, pool: { list: Candidate[]; total: number }, now: string): SemrushFill {
  const notes: string[] = [];
  const domain = cleanDomain(client.domain);
  const siteInfo = (site: string) => sorting.sites.find((s) => sameSite(cleanDomain(s.domain), site));
  const nameOf = (site: string) => (sameSite(site, domain) ? client.name : siteInfo(site)?.name || niceName(site));
  const isBranded = (site: string) => brandTest([...(siteInfo(site)?.brandTerms ?? []), nameOf(site), site.split(".")[0]]);
  const clientBranded = isBranded(domain);
  const byId = new Map(pool.list.map((k) => [k.id, k]));
  const on = new Date(now).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const cite = (used: DataFile[]) => {
    const unstated = used.filter((f) => !f.content.source);
    return [...new Set([...used.flatMap((f) => f.content.source ?? []), ...(unstated.length ? [citeFiles(unstated)] : [])])].join("; ");
  };
  const citeFiles = (used: DataFile[]) => `${[...new Set(used.map((f) => [f.tool, f.kind === "unknown" ? f.name : FILE_KIND_LABEL[f.kind]].filter(Boolean).join(" ")))].join(", ")} (files added ${on})`;

  /* Topics: each keyword counts once, and never the client's own name */
  const used = new Set<number>();
  const groups = sorting.topics
    .map((t) => {
      const list = t.keywordIds.flatMap((id) => {
        const k = byId.get(id);
        if (!k || used.has(id) || clientBranded(k.keyword)) return [];
        used.add(id);
        return [k];
      });
      return { t, list: list.sort((a, b) => b.volume - a.volume) };
    })
    .filter((g) => g.list.length)
    .slice(0, 6);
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
  const positions = files.filter((f) => f.kind === "positions" && f.content.keywords.some((k) => k[3] !== null));
  const traffic = new Map<string, { branded: number; other: number; ranked: number | null; top10: number | null }>();
  for (const f of positions) {
    const site = f.content.sites[0];
    if (traffic.has(site)) notes.push(`There are two traffic files for ${site}. Only “${positions.find((p) => p.content.sites[0] === site)!.name}” is used; delete the other to be sure.`);
    if (traffic.has(site)) continue;
    const branded = isBranded(site);
    const best = new Map<string, number>();
    let own = 0;
    let other = 0;
    for (const [keyword, , , visits, ranks] of f.content.keywords) {
      if (branded(keyword)) own += visits ?? 0;
      else other += visits ?? 0;
      if (ranks[0]) best.set(keyword, Math.min(best.get(keyword) ?? 101, ranks[0]));
    }
    traffic.set(site, { branded: Math.round(own), other: Math.round(other), ranked: best.size, top10: [...best.values()].filter((r) => r <= 10).length });
  }
  /* A table with whole-site totals beats adding up an export, which only holds the rows that were exported */
  const totals = files.filter((f) => f.kind === "competitors").flatMap((f) => f.content.competitors);
  for (const t of totals) {
    if (t.nonBrand === undefined) continue;
    const site = [...traffic.keys()].find((s) => sameSite(s, t.domain)) ?? t.domain;
    const summed = traffic.get(site);
    if (summed) notes.push(`${site} has both an Organic Positions file and a total. The total is used.`);
    traffic.set(site, { branded: t.traffic - t.nonBrand, other: t.nonBrand, ranked: t.keywords ?? summed?.ranked ?? null, top10: t.top10 ?? summed?.top10 ?? null });
  }
  const mine = traffic.get(clientSite(traffic.keys(), client) ?? "") ?? null;
  const rivals: MarketBenchmarkRow[] = [...traffic]
    .filter(([site]) => !sameSite(site, domain))
    .map(([site, t]) => ({ name: nameOf(site), domain: site, isClient: false, brandedTraffic: t.branded, nonBrandedTraffic: t.other }));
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

  const reachable = Math.round((demand * FORECAST_DEFAULTS.targetTop10CoveragePct * FORECAST_DEFAULTS.blendedCtrPct) / 10_000);
  if (mine && demand && mine.other >= reachable)
    notes.push(`No forecast: ${domain} already gets ${fmt(mine.other)} non-brand visits a month, more than the ${fmt(reachable)} this search demand would bring. Add a wider keyword list, such as a Keyword Magic export.`);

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
          },
          marketBenchmark,
          topicClusters,
        }
      : undefined;

  /* Rankings: the client next to its competitors */
  const ranks = rankings(files);
  const me = clientSite(ranks.keys(), client);
  const others = [...ranks.keys()].filter((s) => !sameSite(s, domain));
  const picked = [...sorting.matrix, ...pool.list.filter((k) => k.compared && used.has(k.id)).map((k) => ({ keywordId: k.id, intent: null }))];
  const chosen = picked
    .flatMap(({ keywordId, intent }) => {
      const k = byId.get(keywordId);
      return k?.compared && !clientBranded(k.keyword) ? [{ ...k, intent: intent ?? classifyIntent(k.keyword) }] : [];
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
