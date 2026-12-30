/**
 * Reads an exported table (CSV, semicolons or tabs) and recognises what it is from its column names. Runs in the
 * browser, so a large export is boiled down to the few columns that matter before it is sent. Pure.
 */

import { cleanDomain } from "../keywordMatrix";
import type { DomainTotals, FileContent, KeywordRow } from "./types";

export const MAX_FILE_ROWS = 20_000;
const MAX_RAW_ROWS = 2_000;

export class TableError extends Error {}

/** Text of an uploaded file; some Excel exports are UTF-16. */
export function decodeFile(bytes: ArrayBuffer): string {
  const b = new Uint8Array(bytes);
  if (b[0] === 0x50 && b[1] === 0x4b) throw new TableError("This is an Excel file. Open it, choose Save as → CSV, and upload that.");
  const encoding = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(bytes);
}

/** Rows of cells. The separator is whichever of tab, semicolon and comma the header uses most. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "").replace(/^sep=.\r?\n/i, "");
  const header = src.slice(0, src.search(/\r?\n|$/));
  const sep = ["\t", ";", ","].map((s) => ({ s, n: header.split(s).length })).sort((a, b) => b.n - a.n)[0].s;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  endRow();
  return rows;
}

/** "1,300", "1.3K", "12 000" → a number; blank, "n/a", "-" → null. */
export function toNumber(v: string | undefined): number | null {
  const m = (v ?? "").replace(/[\s,\u00a0]/g, "").match(/^([\d.]+)([KM])?$/i);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] ? (m[2].toUpperCase() === "K" ? 1e3 : 1e6) : 1);
  return Number.isFinite(n) ? n : null;
}
/** Semrush writes 0 for "not ranking". */
const toRank = (v: string | undefined) => {
  const n = toNumber(v?.replace(/^#/, ""));
  return n && n >= 1 && n <= 100 ? Math.round(n) : null;
};

/** Which column holds what; an index into the header, or null. */
export interface ColumnMap {
  keyword: number | null;
  volume: number | null;
  intent: number | null;
  position: number | null;
  traffic: number | null;
  url: number | null;
  domain: number | null;
  /** In a table with one row per website. */
  nonBrand?: number | null;
  ranked?: number | null;
  top10?: number | null;
  source?: number | null;
  sites: Array<{ column: number; domain: string }>;
}

const HEADERS = {
  keyword: /^(keywords?|quer(y|ies)|top queries|search terms?)$/i,
  volume: /^(search volume|volume|vol|sv|avg\.? monthly searches|monthly searches)$/i,
  intent: /^((keyword |search )?intents?)$/i,
  position: /^((current )?position|rank|avg\.? position)$/i,
  traffic: /^((current )?(organic )?traffic|est\.? traffic|clicks)$/i,
  url: /^((current )?url|landing page|page)$/i,
  domain: /^(domain|competitor|website)$/i,
  nonBrand: /^non-?brand(ed)? traffic$/i,
  ranked: /^(organic |ranked )?keywords$/i,
  top10: /^keywords in top 10$/i,
  source: /^source$/i,
};
const DOMAIN_RE = /^(https?:\/\/)?(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}\/?\*?$/i;

export function mapColumns(header: string[]): ColumnMap {
  const find = (re: RegExp) => {
    const i = header.findIndex((h) => re.test(h));
    return i < 0 ? null : i;
  };
  const [volume, position, domain, traffic] = [find(HEADERS.volume), find(HEADERS.position), find(HEADERS.domain), find(HEADERS.traffic)];
  // With a website per row, "Keywords" is how many it ranks for.
  const perSite = domain !== null && traffic !== null && volume === null && position === null;
  return {
    keyword: perSite ? null : find(HEADERS.keyword),
    volume,
    intent: find(HEADERS.intent),
    position,
    traffic,
    url: find(HEADERS.url),
    domain,
    nonBrand: find(HEADERS.nonBrand),
    ranked: perSite ? find(HEADERS.ranked) : null,
    top10: find(HEADERS.top10),
    source: find(HEADERS.source),
    sites: header.flatMap((h, i) => (DOMAIN_RE.test(h) ? [{ column: i, domain: cleanDomain(h.replace(/\*$/, "")) }] : [])),
  };
}

function toolOf(header: string[]): string | null {
  const has = (re: RegExp) => header.some((h) => re.test(h));
  if (has(/^(traffic \(%\)|keyword intents?|number of results|competitor relevance|serp features by keyword|keyword difficulty|com\.)$/i)) return "Semrush";
  if (has(/^impressions$/i) && has(/^clicks$/i)) return "Google Search Console";
  return null;
}

/** The site a list of URLs belongs to: its most common host. */
function mainHost(urls: string[]): string | null {
  const count = new Map<string, number>();
  for (const u of urls) {
    const host = cleanDomain(u);
    if (host.includes(".")) count.set(host, (count.get(host) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Turns rows into a file's content using a column map (its own, or one Claude worked out). Null when the columns
 * don't add up to a table we can use. `clientDomain` is the site for rankings that don't name one.
 */
export function readColumns(table: string[][], map: ColumnMap, clientDomain: string): FileContent | null {
  const [header, ...rows] = table;
  const cell = (r: string[], i: number | null | undefined) => (typeof i === "number" ? r[i] : undefined);
  const source = rows.map((r) => cell(r, map.source)).find(Boolean)?.slice(0, 300);
  const empty = { tool: toolOf(header), sites: [], keywords: [], competitors: [], ...(source ? { source } : {}) };

  if (map.keyword === null) {
    if (map.domain === null || map.traffic === null) return null;
    const count = (r: string[], i: number | null | undefined) => {
      const n = toNumber(cell(r, i));
      return n === null ? undefined : Math.round(n);
    };
    const competitors = rows.flatMap((r): DomainTotals[] => {
      const domain = cleanDomain(cell(r, map.domain) ?? "");
      const traffic = count(r, map.traffic);
      if (!domain.includes(".") || traffic === undefined) return [];
      const nonBrand = count(r, map.nonBrand);
      const [keywords, top10] = [count(r, map.ranked), count(r, map.top10)];
      return [{ domain, traffic, ...(nonBrand !== undefined && nonBrand <= traffic ? { nonBrand } : {}), ...(keywords !== undefined ? { keywords } : {}), ...(top10 !== undefined ? { top10 } : {}) }];
    });
    return competitors.length ? { ...empty, kind: "competitors", competitors: competitors.slice(0, 200) } : null;
  }

  const kind = map.position !== null ? "positions" : map.sites.length >= 2 ? "gap" : map.volume !== null ? "keywords" : null;
  if (!kind) return null;
  const sites = kind === "positions" ? [mainHost(rows.slice(0, 500).map((r) => cell(r, map.url) ?? "")) ?? clientDomain] : kind === "gap" ? map.sites.map((s) => s.domain) : [];
  const keywords = rows.flatMap((r): KeywordRow[] => {
    const keyword = (cell(r, map.keyword) ?? "").toLowerCase().slice(0, 120);
    if (!keyword) return [];
    const volume = toNumber(cell(r, map.volume));
    const traffic = toNumber(cell(r, map.traffic));
    const ranks = kind === "positions" ? [toRank(cell(r, map.position))] : kind === "gap" ? map.sites.map((s) => toRank(r[s.column])) : [];
    return [[keyword, volume === null ? null : Math.round(volume), (cell(r, map.intent) ?? "").slice(0, 60), traffic, ranks]];
  });
  return keywords.length ? { ...empty, kind, sites, keywords } : null;
}

/** An uploaded table, recognised if its columns are familiar and kept as it is if not. */
export function readTable(text: string, clientDomain: string): FileContent {
  const table = parseTable(text);
  if (table.length < 2) throw new TableError("This file has no rows under its header.");
  if (/^\s*</.test(text)) throw new TableError("This is a web page, not a table. Export it as CSV and upload that.");
  return readRows(table, clientDomain);
}

/** The same, for rows that are cells already. */
export function readRows(table: string[][], clientDomain: string): FileContent {
  if (table.length - 1 > MAX_FILE_ROWS) throw new TableError(`This file has ${(table.length - 1).toLocaleString("en-US")} rows; the limit is ${MAX_FILE_ROWS.toLocaleString("en-US")}. In Semrush, filter by volume or position before exporting.`);
  const known = readColumns(table, mapColumns(table[0]), clientDomain);
  if (known) return known;
  const columns = table[0].slice(0, 40);
  return { kind: "unknown", tool: toolOf(columns), sites: [], keywords: [], competitors: [], raw: { columns, rows: table.slice(1, MAX_RAW_ROWS + 1).map((r) => r.slice(0, columns.length)) } };
}

export const rowCount = (c: FileContent) => c.raw?.rows.length ?? (c.competitors.length || c.keywords.length);
