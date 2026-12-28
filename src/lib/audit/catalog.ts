/**
 * Every issue the audit knows. The names, types and priorities follow the Screaming Frog issue library, so results line
 * up with a Screaming Frog export; the explanations are our own. A few checks for AI search are added at the end.
 */

import issues from "./issues.json";
import type { Finding, IssueDef } from "./types";

const EXTRA: IssueDef[] = [
  {
    id: "ai-search/ai-crawlers-blocked",
    group: "AI Search",
    name: "AI Crawlers Blocked",
    type: "warning",
    priority: "high",
    by: "crawl",
    what: "robots.txt keeps out crawlers that ChatGPT, Claude, Perplexity or Google's AI use, so they can't quote the site.",
    fix: "Allow the crawlers of the assistants you want to appear in.",
    impact: "GEO",
  },
  {
    id: "ai-search/llms-txt-missing",
    group: "AI Search",
    name: "llms.txt Missing",
    type: "opportunity",
    priority: "low",
    by: "crawl",
    what: "There is no llms.txt, a short guide to the site for AI assistants. It is new and no assistant has promised to use it.",
    fix: "Publish one that lists the main pages with a line on each.",
    impact: "GEO",
  },
  {
    id: "sitemaps/xml-sitemap-missing",
    group: "Sitemaps",
    name: "XML Sitemap Missing",
    type: "issue",
    priority: "medium",
    by: "crawl",
    what: "No XML sitemap was found in robots.txt or at the usual addresses.",
    fix: "Create one with all indexable pages, name it in robots.txt and submit it in Search Console.",
    impact: "SEO",
  },
  {
    id: "social/open-graph-missing",
    group: "Social",
    name: "Open Graph Tags Missing",
    type: "opportunity",
    priority: "low",
    by: "crawl",
    what: "The page has no Open Graph title or image, so shared links look bare.",
    fix: "Add og:title, og:description and og:image.",
    impact: "GEO",
  },
];

const LIBRARY = "https://www.screamingfrog.co.uk/seo-spider/issues/";
const extraIds = new Set(EXTRA.map((i) => i.id));

export const ISSUES: IssueDef[] = [...(issues as IssueDef[]), ...EXTRA];
const byId = new Map(ISSUES.map((i) => [i.id, i]));

export const issueOf = (id: string): IssueDef => {
  const issue = byId.get(id);
  if (!issue) throw new Error(`Unknown issue: ${id}`);
  return issue;
};
/** Further reading, or null for our own checks. */
export const libraryLink = (id: string) => (extraIds.has(id) ? null : `${LIBRARY}${id}/`);

/** "Page Titles: Missing", as Screaming Frog names it in exports. */
export const fullName = (i: IssueDef) => `${i.group}: ${i.name}`;

/** The library rates these high, but browsers and Google cope with them, so they never come first. */
const HARMLESS = new Set(["links/pages-with-empty-anchor-tags", "validation/missing-head-tag", "validation/missing-body-tag"]);

export type Urgency = "P1" | "P2" | "P3";

/**
 * How soon to act. The library's priority says how much an issue can matter; this also looks at whether it is certainly
 * wrong (a warning may be on purpose) and how much of the site has it.
 */
export function urgencyOf(f: Finding): Urgency {
  if (f.minor) return "P3";
  const { priority, type, group } = issueOf(f.id);
  const share = f.count / Math.max(1, f.of);
  // The library rates it low, but it is how AI assistants learn what a business is.
  if (f.id === "structured-data/structured-data-missing" && share >= 0.5) return "P2";
  if (group === "Accessibility") return priority === "high" && share >= 0.5 ? "P2" : "P3";
  if (priority === "high") return type === "issue" && !HARMLESS.has(f.id) && (share >= 0.05 || f.of < 20) ? "P1" : "P2";
  if (priority === "medium") return type === "issue" || share >= 0.5 ? "P2" : "P3";
  return "P3";
}

const WEIGHT: Record<Urgency, number> = { P1: 10, P2: 4, P3: 1 };
/** So that one weak area, such as image details, can't use up the whole score. */
const MAX_PER_GROUP = 15;

/** How much a finding costs, by how urgent it is and how much of the site has it. */
export const weightOf = (f: Finding) => WEIGHT[urgencyOf(f)] * (0.3 + 0.7 * Math.min(1, f.count / Math.max(1, f.of)));

/** 100 minus what every finding costs. The same findings always give the same score. */
export function scoreOf(findings: Finding[]): number {
  const cost = new Map<string, number>();
  for (const f of findings) {
    const { group } = issueOf(f.id);
    cost.set(group, Math.min(MAX_PER_GROUP, (cost.get(group) ?? 0) + weightOf(f)));
  }
  return Math.max(0, Math.round(100 - [...cost.values()].reduce((a, b) => a + b, 0)));
}

/** Most urgent and most widespread first. */
export const byUrgency = (a: Finding, b: Finding) => urgencyOf(a).localeCompare(urgencyOf(b)) || weightOf(b) - weightOf(a) || b.count - a.count;
