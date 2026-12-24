/** Keyword and traffic data (uploaded files or DataForSEO), and the report sections made from it. Isomorphic. */

import type { KeywordMatrix, TrafficAndTopics } from "../types";

/**
 * What a file holds:
 *  positions    one site's rankings and traffic (Semrush Organic Positions, Search Console queries)
 *  gap          several sites' positions side by side (Semrush Keyword Gap, or a hand-made table)
 *  keywords     keywords with search volume (Semrush Keyword Magic / Overview / Manager)
 *  competitors  one row per domain with its organic traffic (Semrush Organic Competitors)
 *  unknown      kept as it came; Claude works out the columns
 */
export type FileKind = "positions" | "gap" | "keywords" | "competitors" | "unknown";
export const FILE_KIND_LABEL: Record<FileKind, string> = {
  positions: "Organic Positions",
  gap: "Keyword Gap",
  keywords: "Keyword list",
  competitors: "Organic Competitors",
  unknown: "Other table",
};

/** keyword, searches a month, intent, visits a month, a position per site in `sites` order, searches per calendar month (January first). */
export type KeywordRow = [keyword: string, volume: number | null, intent: string, traffic: number | null, ranks: Array<number | null>, monthly?: number[]];

/** The tool name on data the app fetched itself, which is how it is told apart from uploads. */
export const DATAFORSEO = "DataForSEO";

export interface FileContent {
  kind: FileKind;
  /** The tool it was exported from, when the columns give it away. */
  tool: string | null;
  sites: string[];
  keywords: KeywordRow[];
  competitors: Array<{ domain: string; traffic: number }>;
  /** Whole-site figures, when the source gives them: the keyword rows may stop at the first thousand. */
  totals?: { traffic: number; ranked: number; top10: number };
  /** Only for "unknown". */
  raw?: { columns: string[]; rows: string[][] };
}

export interface DataFileMeta {
  id: string;
  name: string;
  kind: FileKind;
  tool: string | null;
  sites: string[];
  rowCount: number;
  addedAt: string;
}
export type DataFile = DataFileMeta & { content: FileContent };

/** What DataForSEO gives beyond keyword rows: other countries, and the traffic of past months. */
export interface FillExtras {
  mainCountry?: string;
  otherCountries?: Array<{ country: string; content: FileContent }>;
  history?: Array<{ month: string; visits: number }>;
}

/** The sections Claude and the calculation made from the files. Absent = these files don't give it. */
export interface SemrushFill {
  keywordMatrix?: KeywordMatrix;
  trafficAndTopics?: TrafficAndTopics;
  sources: { keywordMatrix?: string; trafficAndTopics?: string };
  /** What happened, for the person who uploaded the files. */
  notes: string[];
  updatedAt: string;
}

/** A relevant keyword with everything known about it, for the Sheet the Claude Code skill fills. */
export interface SortedKeyword {
  topic: string;
  keyword: string;
  volume: number;
  /** The client's best Google position; null when it doesn't rank. */
  position: number | null;
  monthly?: number[];
}

/** Whose report this is: tells Claude which keywords matter and which are the client's own name. */
export interface ClientInfo {
  name: string;
  domain: string;
  industry: string;
  market: string;
  competitors: string[];
}
