// Build the buyer keyword ranking matrix from a pasted Semrush table (keyword rows × domain columns).
//
// The intended source is a Semrush "Keyword Gap" / position export copied straight out of the spreadsheet,
// which is tab-separated: a header row naming a Keyword column, an optional Volume and Intent column, and then
// one column per domain holding that domain's Google position. We detect those columns by header name and treat
// every remaining column as a domain. A DataforSEO adapter can later emit the same KeywordMatrix shape.

import type { BuyerIntent, KeywordMatrix, KeywordMatrixCompetitor, KeywordMatrixRow } from "./types";

const INTENTS: BuyerIntent[] = ["Transactional", "Commercial", "Package", "Local"];

/** Normalise a domain-ish cell to a bare registrable host (drops scheme / www / path). */
export function cleanDomain(v: string): string {
  return v
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#\s]/)[0]
    .toLowerCase();
}

const shortLabel = (domain: string) => {
  const core = domain.replace(/\.(com|net|org|co|io|travel)(\.[a-z]{2})?$/i, "").split(".").pop() ?? domain;
  return core.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

/** Lightweight buyer-intent classifier used when the paste has no Intent column. */
export function classifyIntent(keyword: string): BuyerIntent {
  const k = keyword.toLowerCase();
  if (/\b(buy|book|booking|order|price|pricing|cost|cheap|deal|deals|discount|quote|hire|rent|for sale)\b/.test(k)) return "Transactional";
  if (/\b(package|packages|tour|tours|holiday|holidays|vacation|trip|trips|itinerary|cruise|retreat|getaway)\b/.test(k)) return "Package";
  if (/\b(near me|nearby)\b/.test(k)) return "Local";
  if (/\b(best|top|review|reviews|rated|rating|vs|versus|compare|comparison|recommended)\b/.test(k)) return "Commercial";
  return "Commercial";
}

/** Normalise a free-text intent cell to one of the four buyer intents. */
function normaliseIntent(cell: string, keyword: string): BuyerIntent {
  const v = cell.trim().toLowerCase();
  if (!v) return classifyIntent(keyword);
  const exact = INTENTS.find((i) => i.toLowerCase() === v);
  if (exact) return exact;
  if (/transaction/.test(v)) return "Transactional";
  if (/package|tour|trip|holiday|vacation/.test(v)) return "Package";
  if (/local|near/.test(v)) return "Local";
  if (/commercial|information|navigation/.test(v)) return "Commercial";
  return classifyIntent(keyword);
}

/** Parse a position cell: a positive integer within `depth`, else null (not ranking / outside tracked depth). */
function parsePosition(cell: string, depth: number): number | null {
  const v = cell.trim();
  if (!v || /^(-|–|—|n\/?a|not? rank|none|null)$/i.test(v)) return null;
  const n = parseInt(v.replace(/[^\d]/g, ""), 10);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n <= depth ? n : null;
}

function parseVolume(cell: string): number {
  const n = parseInt((cell ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

/** Split one line into cells. Tab-separated by default (pasted from a spreadsheet); minimal CSV fallback. */
function splitCells(line: string, delim: "\t" | ","): string[] {
  if (delim === "\t") return line.split("\t");
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === "," && !q) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}

const HEADER = {
  keyword: /^(keyword|keywords|query|queries|term|terms|search term)$/i,
  volume: /^(volume|search volume|sv|vol|avg\.? monthly searches|monthly searches)$/i,
  intent: /^(intent|search intent|keyword intent)$/i,
};

export interface ParseResult {
  matrix: KeywordMatrix | null;
  /** Human-readable problems to surface in the paste UI; empty when the paste parsed cleanly. */
  errors: string[];
  warnings: string[];
}

export interface ParseOptions {
  /** The client's own domain, so its column is flagged isClient and ordered first. */
  targetDomain?: string | null;
  /** Friendly names per domain (e.g. from the project's competitor list). */
  domainNames?: Record<string, string>;
  /** Positions beyond this depth count as "not in top N" (null). Default 10 (Google Top 10). */
  depth?: number;
  searchEngineLabel?: string;
}

/**
 * Parse a pasted Semrush table into a KeywordMatrix. Expects a header row (Keyword, optional Volume, optional
 * Intent, then one column per domain). Returns the matrix plus any errors/warnings for the paste UI.
 */
export function parseKeywordMatrixTsv(text: string, opts: ParseOptions = {}): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const depth = opts.depth ?? 10;
  const rawLines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim().length);
  if (rawLines.length < 2) {
    return { matrix: null, errors: ["Paste a header row plus at least one keyword row."], warnings };
  }

  const delim: "\t" | "," = rawLines[0].includes("\t") ? "\t" : ",";
  const header = splitCells(rawLines[0], delim).map((c) => c.trim());

  let keywordCol = header.findIndex((h) => HEADER.keyword.test(h));
  if (keywordCol < 0) keywordCol = 0; // fall back to the first column
  const volumeCol = header.findIndex((h) => HEADER.volume.test(h));
  const intentCol = header.findIndex((h) => HEADER.intent.test(h));

  // Every other column is a domain column.
  const domainCols = header
    .map((h, i) => ({ h, i }))
    .filter(({ i }) => i !== keywordCol && i !== volumeCol && i !== intentCol && header[i].trim().length > 0);
  if (!domainCols.length) {
    return { matrix: null, errors: ["No competitor/domain columns found. Include one column per domain, with its position per keyword."], warnings };
  }

  const target = opts.targetDomain ? cleanDomain(opts.targetDomain) : null;
  const competitors: KeywordMatrixCompetitor[] = domainCols.map(({ h, i }) => {
    const domain = cleanDomain(h);
    const isClient = Boolean(target) && (domain === target || domain.endsWith(`.${target}`) || target!.endsWith(`.${domain}`));
    const name = opts.domainNames?.[domain] ?? (isClient ? opts.domainNames?.[target ?? ""] ?? shortLabel(domain) : shortLabel(domain));
    return { id: `c${i}`, name, shortName: name, domain, isClient, rankedCount: 0, avgPosition: null };
  });
  if (target && !competitors.some((c) => c.isClient)) {
    warnings.push(`None of the pasted columns matched the client domain "${target}". The matrix will render without a highlighted "You" column.`);
  }

  const rows: KeywordMatrixRow[] = [];
  for (let li = 1; li < rawLines.length; li++) {
    const cells = splitCells(rawLines[li], delim);
    const keyword = (cells[keywordCol] ?? "").trim();
    if (!keyword) continue;
    const volume = volumeCol >= 0 ? parseVolume(cells[volumeCol]) : 0;
    const intent = normaliseIntent(intentCol >= 0 ? cells[intentCol] ?? "" : "", keyword);
    const ranks: Record<string, number | null> = {};
    for (const [ci, { i }] of domainCols.entries()) ranks[competitors[ci].id] = parsePosition(cells[i] ?? "", depth);
    rows.push({ keyword, volume, intent, ranks });
  }
  if (!rows.length) return { matrix: null, errors: ["No keyword rows found under the header."], warnings };

  // Per-column stats (ranked count + average of ranked positions).
  for (const c of competitors) {
    const ranked = rows.map((r) => r.ranks[c.id]).filter((p): p is number => p != null);
    c.rankedCount = ranked.length;
    c.avgPosition = ranked.length ? Math.round((ranked.reduce((a, b) => a + b, 0) / ranked.length) * 10) / 10 : null;
  }

  // Client first, then competitors by most keywords ranked.
  competitors.sort((a, b) => Number(b.isClient) - Number(a.isClient) || b.rankedCount! - a.rankedCount! || (a.avgPosition ?? 99) - (b.avgPosition ?? 99));

  return {
    matrix: {
      searchEngineLabel: opts.searchEngineLabel ?? "Google Organic Top 10",
      competitors,
      rows,
      insights: [],
    },
    errors,
    warnings,
  };
}

export interface KeywordMatrixSummary {
  totalKeywords: number;
  /** Keywords the client does not rank for in the tracked depth. */
  clientMissed: number;
  /** Search volume on keywords where a competitor ranks but the client does not. */
  volumeCapturedByCompetitors: number;
  /** Total volume across all matrix keywords. */
  totalVolume: number;
}

/** Headline figures for the matrix card ("X of Y keywords missed", "N searches/mo captured by competitors"). */
export function keywordMatrixSummary(matrix: KeywordMatrix): KeywordMatrixSummary {
  const client = matrix.competitors.find((c) => c.isClient) ?? null;
  const competitorIds = matrix.competitors.filter((c) => !c.isClient).map((c) => c.id);
  let clientMissed = 0;
  let volumeCapturedByCompetitors = 0;
  let totalVolume = 0;
  for (const r of matrix.rows) {
    totalVolume += r.volume;
    const clientRanks = client ? r.ranks[client.id] != null : false;
    if (!clientRanks) {
      clientMissed++;
      if (competitorIds.some((id) => r.ranks[id] != null)) volumeCapturedByCompetitors += r.volume;
    }
  }
  return { totalKeywords: matrix.rows.length, clientMissed, volumeCapturedByCompetitors, totalVolume };
}
