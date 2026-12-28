/**
 * An audit as a client reads it: a handful of jobs instead of a hundred issues. Related issues become one job; its
 * urgency, counts and advice come from the findings. Pure.
 */

import { byUrgency, issueOf, urgencyOf, weightOf, type Urgency } from "./catalog";
import type { Finding, IssueDef, SiteAudit } from "./types";

const JOBS: Array<{ key: string; title: string; groups: string[] }> = [
  { key: "errors", title: "Broken pages and redirects", groups: ["Response Codes"] },
  { key: "indexing", title: "What Google may index", groups: ["Canonicals", "Directives", "Sitemaps", "Search Console"] },
  { key: "snippets", title: "Titles and descriptions", groups: ["Page Titles", "Meta Description"] },
  { key: "headings", title: "Headings that state the topic", groups: ["H1", "H2"] },
  { key: "content", title: "Page content", groups: ["Content"] },
  { key: "schema", title: "Structured data", groups: ["Structured Data"] },
  { key: "ai", title: "Access for AI assistants", groups: ["AI Search", "Social"] },
  { key: "code", title: "Code search engines can read", groups: ["Validation", "JavaScript", "AMP"] },
  { key: "links", title: "Internal links and addresses", groups: ["Links", "URL", "Pagination"] },
  { key: "languages", title: "Language versions", groups: ["Hreflang"] },
  { key: "speed", title: "Speed and images", groups: ["PageSpeed", "Images"] },
  { key: "usability", title: "Mobile and accessibility", groups: ["Mobile", "Accessibility"] },
  { key: "security", title: "Security", groups: ["Security"] },
];
/** Worth knowing, but never the reason a page doesn't rank. They stay out of a client's summary. */
const DETAILS = new Set(["images/missing-image-title", "images/background-images", "h2/h2-multiple", "url/underscores", "meta-description/below-400-pixels", "meta-description/over-985-pixels", "page-titles/over-561-pixels", "page-titles/below-200-pixels"]);

export interface Job {
  key: string;
  title: string;
  urgency: Urgency;
  impact: IssueDef["impact"];
  findings: Finding[];
}

export function jobsOf(audit: SiteAudit): Job[] {
  return JOBS.flatMap(({ key, title, groups }) => {
    const findings = audit.findings.filter((f) => groups.includes(issueOf(f.id).group) && !DETAILS.has(f.id)).sort(byUrgency);
    if (!findings.length) return [];
    const impacts = new Set(findings.map((f) => issueOf(f.id).impact));
    const impact = impacts.has("SEO + GEO") || (impacts.has("SEO") && impacts.has("GEO")) ? "SEO + GEO" : impacts.has("SEO") ? "SEO" : impacts.has("GEO") ? "GEO" : "GEO + UX";
    return [{ key, title, urgency: urgencyOf(findings[0]), impact, findings } satisfies Job];
  }).sort((a, b) => a.urgency.localeCompare(b.urgency) || total(b) - total(a));
}
const total = (j: Job) => j.findings.reduce((n, f) => n + weightOf(f), 0);

const UNIT: Record<string, string> = { "response-codes": "addresses", "security/http-urls": "addresses", url: "addresses", "sitemaps/urls-in-multiple-sitemaps": "addresses", "sitemaps/non-indexable-urls-in-sitemap": "addresses in the sitemap", "sitemaps/orphan-urls": "addresses in the sitemap", "sitemaps/xml-sitemap-with-over-50k-urls": "sitemaps", "sitemaps/xml-sitemap-over-50mb": "sitemaps", "images/over-100-kb": "images checked" };
/** "12 of 40 pages" */
export function howMany(f: Finding): string {
  if (f.of === 1) return "";
  const external = f.id.includes("/external-");
  const unit = external ? "links to other sites" : (UNIT[f.id] ?? UNIT[f.id.split("/")[0]] ?? "pages");
  return `${f.count.toLocaleString("en-US")} of ${f.of.toLocaleString("en-US")} ${unit}`;
}

/** What was found: the two weightiest problems with their counts. */
export const findingText = (j: Job) =>
  j.findings
    .slice(0, 2)
    .map((f) => {
      const n = howMany(f);
      return n ? `${issueOf(f.id).what.replace(/\.$/, "")} (${n}).` : issueOf(f.id).what;
    })
    .join(" ");
export const fixText = (j: Job) => [...new Set(j.findings.slice(0, 2).map((f) => issueOf(f.id).fix))].join(" ");

/** Good news worth telling: what the site already does right. */
export function strengths(audit: SiteAudit): Array<{ title: string; detail: string }> {
  const ok = (...ids: string[]) => ids.every((id) => audit.passed.includes(id));
  const pages = `${audit.pages} ${audit.pages === 1 ? "page" : "pages"}`;
  return [
    ok("security/http-urls", "security/mixed-content") && { title: "Secure connection", detail: "Every page read is served over https, without insecure files." },
    ok("response-codes/internal-client-error-4xx", "response-codes/internal-server-error-5xx") && { title: "No broken pages", detail: `No internal link among the ${pages} read leads to an error.` },
    ok("mobile/viewport-not-set") && { title: "Set up for phones", detail: "Every page read adapts its width to the screen." },
    ok("sitemaps/xml-sitemap-missing", "sitemaps/non-indexable-urls-in-sitemap") && { title: "Clean XML sitemap", detail: `The sitemap lists ${audit.site.sitemapUrls.toLocaleString("en-US")} addresses, and none of the ones checked fails or redirects.` },
    audit.site.robotsTxt && ok("ai-search/ai-crawlers-blocked", "response-codes/internal-blocked-by-robots-txt") && { title: "Open to search and AI crawlers", detail: "robots.txt doesn't keep them out of any page read." },
    ok("page-titles/page-title-missing", "page-titles/duplicate") && { title: "Unique page titles", detail: "Every page read has a title of its own." },
    ok("canonicals/canonical-missing", "canonicals/multiple-conflicting", "canonicals/non-indexable-canonical") && { title: "Consistent canonicals", detail: "Every page read names one valid canonical." },
  ].filter((x) => x !== false);
}

export const statusLabel = (score: number) => (score < 60 ? "Action Required" : score < 80 ? "Needs Work" : "Search & AI Ready");

export function summaryText(audit: SiteAudit): string {
  const jobs = jobsOf(audit);
  const urgent = jobs.filter((j) => j.urgency === "P1");
  const host = new URL(audit.url).host.replace(/^www\./, "");
  const names = (list: Job[]) => list.map((j) => j.title[0].toLowerCase() + j.title.slice(1)).join(", ").replace(/, ([^,]*)$/, " and $1");
  return [
    `We read ${audit.pages.toLocaleString("en-US")} ${audit.pages === 1 ? "page" : "pages"} of ${host}${audit.complete ? "" : ", not the whole site,"} and checked ${(audit.findings.length + audit.passed.length).toLocaleString("en-US")} points: ${audit.findings.length} need attention, the other ${audit.passed.length} are fine.`,
    urgent.length ? `Start with ${names(urgent.slice(0, 3))}.` : jobs.length ? `Nothing blocks search engines. The most useful next steps are ${names(jobs.slice(0, 2))}.` : "",
  ].filter(Boolean).join(" ");
}
