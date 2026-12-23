/**
 * Report Studio: the sourced content of a pitch, before it becomes blocks.
 *
 * Every section is optional and carries where its numbers come from. A section that nobody measured is simply
 * absent: it is never filled with a plausible figure. buildDocument.ts turns an absent section into an empty block
 * that tells the user what to add and stays hidden from the client.
 *
 * Isomorphic: no fs, no React, no SDK.
 */

export type PromptState = "named" | "not-named" | "no-answer";

export interface GeoEngine {
  id: string;
  name: string;
  /** Answers this engine gave (a prompt with no AI Overview isn't an answer). */
  answers: number;
  /** Share of those answers naming the client; null when unknown. */
  visibilityPct: number | null;
}
export interface GeoBrand {
  name: string;
  isClient: boolean;
  visibilityPct: number;
  sovPct: number;
  listedFirst: number | null;
}
export interface GeoPrompt {
  query: string;
  /** Per engine id. */
  states: Record<string, PromptState>;
  namedInstead: string[];
  /** Share of answering engines that name the client; null when no engine answered. */
  coveragePct: number | null;
}
export interface GeoSection {
  prompts: number;
  totalAnswers: number;
  engines: GeoEngine[];
  /** Best first. */
  brands: GeoBrand[];
  brandsNamed: number;
  promptRows: GeoPrompt[];
  citations: Array<{ domain: string; answers: number }>;
  opportunities: string[];
}

export interface KeywordSection {
  /** Column headers after Keyword / Volume / Intent: one per site, the client first. */
  sites: string[];
  rows: Array<{ keyword: string; volume: number | null; intent: string; ranks: Array<number | null> }>;
}

export interface TrafficSection {
  nonBrandMonthly: number | null;
  totalMonthly: number | null;
  keywordsRanked: number | null;
  keywordsTop10: number | null;
  addressableDemand: number | null;
  topics: Array<{ topic: string; keywords: number | null; volume: number | null; allocationPct: number | null; fit: string }>;
}

export interface ForecastSection {
  months: Array<{ label: string; organic: number; aiSearch: number }>;
  baselineMonthly: number | null;
  month12Enquiries: number | null;
}

export interface AuditSection {
  score: number | null;
  statusLabel: string;
  summary: string;
  issues: Array<{ priority: string; title: string; finding: string; fix: string }>;
}

export type SectionKey = "geo" | "keywords" | "traffic" | "forecast" | "audit";

export interface StudioSections {
  client: string;
  domain?: string;
  market?: string;
  industry?: string;
  reportDate?: string;
  summary?: string;
  takeaway?: string;
  geo?: GeoSection;
  keywords?: KeywordSection;
  traffic?: TrafficSection;
  forecast?: ForecastSection;
  audit?: AuditSection;
  roadmap?: Array<{ phase: string; timeframe: string; focus: string }>;
  methodology?: string;
  sources: Partial<Record<SectionKey, string>>;
}

/** The label on any figure a model guessed rather than measured. */
export const AI_ESTIMATE = "AI estimate, not measured analytics";

export const pct1 = (n: number): string => `${n.toFixed(1)}%`;
export const count = (n: number): string => Math.round(n).toLocaleString("en-US");
