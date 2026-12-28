/** Runs a whole audit: crawl, checks, speed test, score. The same input always gives the same findings and score. */

import { sectionOf } from "../siteSection";
import { byUrgency, scoreOf } from "./catalog";
import { runChecks } from "./checks";
import { crawl, type Fetcher, type Site } from "./crawl";
import { pageSpeed, type PageSpeed } from "./lighthouse";
import type { Finding, SiteAudit } from "./types";
import { AuditError } from "./types";

export interface AuditOptions {
  fetcher: Fetcher;
  maxPages: number;
  /** For reading pages. Checking links and files afterwards takes up to half a minute more. */
  maxMs: number;
  concurrency?: number;
  pageSpeedKey?: string;
  onProgress?: (pages: number, found: number) => void;
}

/** Findings of another tool on top of the crawl's: an issue found by both keeps the wider count. */
export function merge(audit: SiteAudit, more: { findings: Finding[]; passed: string[] }): SiteAudit {
  const known = new Map(audit.findings.map((f) => [f.id, f]));
  for (const f of more.findings) if (!known.has(f.id)) known.set(f.id, f);
  const findings = [...known.values()].sort(byUrgency);
  const passed = [...new Set([...audit.passed, ...more.passed])].filter((id) => !known.has(id));
  const checked = new Set([...known.keys(), ...passed]);
  return { ...audit, findings, passed, skipped: audit.skipped.map((s) => ({ ...s, ids: s.ids.filter((id) => !checked.has(id)) })).filter((s) => s.ids.length), score: scoreOf(findings) };
}

export async function auditSite(website: string, options: AuditOptions): Promise<{ audit: SiteAudit; site: Site }> {
  const address = /^https?:\/\//i.test(website.trim()) ? website.trim() : `https://${website.trim()}`;
  if (!URL.canParse(address) || !new URL(address).hostname.includes(".")) throw new AuditError("That isn't a website address.");
  const startedAt = new Date().toISOString();
  const path = sectionOf(address);
  const section = path && !/\.\w+$/.test(path) ? `${path}/` : null;

  const speed: Promise<PageSpeed | { error: string } | null> = options.pageSpeedKey
    ? pageSpeed(address, options.pageSpeedKey, AbortSignal.timeout(110_000)).catch((e: Error) => ({ error: e.message }))
    : Promise.resolve(null);
  const site = await crawl(address, { ...options, section });
  const { findings, passed, skipped, pages } = runChecks(site);
  if (!pages) throw new AuditError(`No page of ${new URL(site.start).host} could be read. If it opens in a browser, it is built entirely with JavaScript or keeps crawlers out.`);

  const audit: SiteAudit = {
    url: site.start, section, startedAt, finishedAt: "", pages, addresses: site.addresses.size, complete: site.complete,
    score: 0, findings, passed, skipped,
    site: {
      robotsTxt: site.robots !== null,
      sitemaps: site.sitemaps.length,
      sitemapUrls: new Set(site.sitemaps.flatMap((s) => s.urls)).size,
      llmsTxt: site.llmsTxt,
      blockedAiCrawlers: findings.find((f) => f.id === "ai-search/ai-crawlers-blocked")?.hits[0].note?.split(", ") ?? [],
    },
    vitals: null,
  };
  const measured = await speed;
  const ok = measured && "findings" in measured ? measured : null;
  const done = merge(audit, ok ?? { findings: [], passed: [] });
  if (measured && "error" in measured) done.skipped = done.skipped.map((s) => (s.reason === "Needs a PageSpeed key" ? { ...s, reason: `The speed test failed: ${measured.error.slice(0, 160)}` } : s));
  return { audit: { ...done, vitals: ok?.vitals ?? null, finishedAt: new Date().toISOString() }, site };
}
