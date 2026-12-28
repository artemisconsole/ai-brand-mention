/** A website audit: what was looked at, what is wrong and where. Isomorphic. */

export type IssueType = "issue" | "warning" | "opportunity";
export type IssuePriority = "high" | "medium" | "low";
/**
 * How an issue is found: "crawl" from the pages' HTML and headers, "full-crawl" only when the whole site was read,
 * "browser" by opening the page, "axe" and "lighthouse" with those tools, the rest from other data or by a person.
 */
export type IssueSource = "crawl" | "full-crawl" | "browser" | "axe" | "lighthouse" | "search-console" | "analytics" | "review";

export interface IssueDef {
  /** group/name, the same as the issue's address in the Screaming Frog library. */
  id: string;
  group: string;
  name: string;
  type: IssueType;
  priority: IssuePriority;
  by: IssueSource;
  /** The Lighthouse audit or axe rule that finds it. */
  rule?: string;
  what: string;
  fix: string;
  impact: "SEO + GEO" | "GEO" | "SEO" | "GEO + UX";
}

export interface Hit {
  url: string;
  /** What was found there, such as the title or the broken link. */
  note?: string;
  /** Each image, link or element concerned, when there are several. The first ones; the note has the full number. */
  items?: string[];
}

export interface Finding {
  id: string;
  /** How many addresses have it, and out of how many. */
  count: number;
  of: number;
  /** The first ones; `count` is the full number. */
  hits: Hit[];
  /** Listed because the library lists it, but harmless as it was found here. */
  minor?: boolean;
}

export interface Vitals {
  performance: number | null;
  accessibility: number | null;
  /** Seconds, seconds, milliseconds, and the layout shift score, on a simulated phone. */
  lcp: number | null;
  fcp: number | null;
  tbt: number | null;
  cls: number | null;
}

export interface SiteAudit {
  url: string;
  /** The path given, when only the pages belonging to it were read: "/hotels/lake-hotel". */
  section: string | null;
  startedAt: string;
  finishedAt: string;
  /** Working HTML pages read, and addresses of the site seen in all. */
  pages: number;
  addresses: number;
  /** Every linked page was read, so "not linked anywhere" can be said with certainty. */
  complete: boolean;
  /** 0 to 100, from scoreOf(). */
  score: number;
  findings: Finding[];
  /** Checked, and nothing found. */
  passed: string[];
  /** Not checked, and why. */
  skipped: Array<{ reason: string; ids: string[] }>;
  site: { robotsTxt: boolean; sitemaps: number; sitemapUrls: number; llmsTxt: boolean; blockedAiCrawlers: string[] };
  vitals: Vitals | null;
}

/** A problem to show the person who asked for the audit. */
export class AuditError extends Error {}
