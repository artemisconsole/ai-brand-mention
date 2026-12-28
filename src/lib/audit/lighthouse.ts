/** Speed and accessibility of the start page on a phone, from Google's PageSpeed Insights. Needs a free key. */

import { ISSUES } from "./catalog";
import type { Finding, Vitals } from "./types";

interface Audit {
  score: number | null;
  scoreDisplayMode?: string;
  displayValue?: string;
  numericValue?: number;
  details?: { items?: Array<Record<string, unknown>> };
}

const clip = (s: string) => (s.length > 140 ? `${s.slice(0, 139)}…` : s);

/** What the audit found, in a few words: its own summary, or the first element or file it lists. */
function noteOf(a: Audit): string | undefined {
  const first = a.details?.items?.[0];
  const node = first?.node as { snippet?: string } | undefined;
  const text = a.displayValue || node?.snippet || (typeof first?.url === "string" ? first.url : "");
  return text ? clip(text.replace(/\u00a0/g, " ")) : undefined;
}

export interface PageSpeed {
  findings: Finding[];
  passed: string[];
  vitals: Vitals;
}

export async function pageSpeed(url: string, key: string, signal: AbortSignal): Promise<PageSpeed> {
  const query = new URLSearchParams({ url, key, strategy: "mobile" });
  for (const c of ["performance", "accessibility"]) query.append("category", c);
  const res = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${query}`, { signal });
  const body = (await res.json().catch(() => null)) as { error?: { message?: string }; lighthouseResult?: { audits: Record<string, Audit>; categories: Record<string, { score: number | null }> } } | null;
  if (!res.ok || !body?.lighthouseResult) throw new Error(body?.error?.message ?? `PageSpeed answered ${res.status}`);
  return readLighthouse(url, body.lighthouseResult);
}

export function readLighthouse(url: string, result: { audits: Record<string, Audit>; categories: Record<string, { score: number | null }> }): PageSpeed {
  const { audits, categories } = result;
  const findings: Finding[] = [];
  const passed: string[] = [];
  for (const issue of ISSUES) {
    if (issue.by !== "lighthouse" && issue.by !== "axe") continue;
    const a = audits[issue.rule!];
    if (!a || a.score === null || a.scoreDisplayMode === "manual") continue;
    if (a.score >= 0.9) passed.push(issue.id);
    else findings.push({ id: issue.id, count: 1, of: 1, hits: [{ url, note: noteOf(a) }] });
  }
  const percent = (c: string) => (categories[c]?.score == null ? null : Math.round(categories[c].score! * 100));
  const value = (id: string, per = 1, digits = 0) => (audits[id]?.numericValue === undefined ? null : Number((audits[id].numericValue! / per).toFixed(digits)));
  return {
    findings, passed,
    vitals: { performance: percent("performance"), accessibility: percent("accessibility"), lcp: value("largest-contentful-paint", 1000, 1), fcp: value("first-contentful-paint", 1000, 1), tbt: value("total-blocking-time"), cls: value("cumulative-layout-shift", 1, 2) },
  };
}
