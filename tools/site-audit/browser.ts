/**
 * What only shows in a real browser: pages that change while scripts run, script errors, image sizes, and the full set
 * of axe accessibility rules. Only the command line version has a browser; the web app doesn't.
 */

import { ISSUES, issueOf } from "../../src/lib/audit/catalog";
import type { Address, Site } from "../../src/lib/audit/crawl";
import { countWords, readPage, type PageFacts } from "../../src/lib/audit/page";
import type { Finding, Hit } from "../../src/lib/audit/types";

/** The part of Playwright used here. The package isn't a dependency of this repo: the skill finds it where it runs. */
interface Request {
  url(): string;
  resourceType(): string;
  failure(): { errorText: string } | null;
}
interface Response {
  url(): string;
  status(): number;
  headers(): Record<string, string>;
  request(): Request;
}
interface Page {
  on(event: "pageerror", listener: (e: Error) => void): void;
  on(event: "requestfailed", listener: (r: Request) => void): void;
  on(event: "response", listener: (r: Response) => void): void;
  goto(url: string, options: { waitUntil: "load"; timeout: number }): Promise<Response | null>;
  waitForLoadState(state: "networkidle", options: { timeout: number }): Promise<void>;
  evaluate<T>(job: () => T | Promise<T>): Promise<T>;
  evaluate<T, A>(job: (arg: A) => T | Promise<T>, arg: A): Promise<T>;
  content(): Promise<string>;
  url(): string;
}
export interface Browser {
  newContext(options: object): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }>;
  close(): Promise<void>;
}

const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

interface Opened {
  after: PageFacts;
  errors: string[];
  failed: string[];
  redirectedTo: string | null;
  /** Bytes downloaded in all. */
  bytes: number;
  oversized: string[];
  tooWide: number;
  smallText: number;
  axe: { broken: Array<{ id: string; where: string }>; fine: string[] };
}

async function open(browser: Browser, url: string, axeSource: string | null): Promise<Opened | null> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page: Page = await context.newPage();
  const errors: string[] = [];
  const failed: string[] = [];
  let bytes = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (r) => {
    // A request the page itself gave up on, such as a cancelled tracking call, isn't a blocked file.
    if (/^(script|stylesheet|image|font)$/.test(r.resourceType()) && !/ABORTED/.test(r.failure()?.errorText ?? "")) failed.push(r.url());
  });
  page.on("response", (r) => {
    bytes += Number(r.headers()["content-length"] ?? 0);
    if (r.status() >= 400 && /^(script|stylesheet|image|font)$/.test(r.request().resourceType())) failed.push(r.url());
  });
  try {
    const response = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    if (!response || response.status() >= 400) return null;
    const measured = await page.evaluate(() => {
      const visible = [...document.querySelectorAll("body *")].filter((e) => e.childNodes.length > 0 && (e as HTMLElement).offsetParent !== null);
      let all = 0;
      let small = 0;
      for (const e of visible) {
        const own = [...e.childNodes].filter((n) => n.nodeType === 3).reduce((n, t) => n + (t.textContent ?? "").trim().length, 0);
        all += own;
        if (parseFloat(getComputedStyle(e).fontSize) < 12) small += own;
      }
      const oversized = [...document.images]
        .filter((i) => i.complete && i.naturalWidth > 0 && i.clientWidth > 0 && !/\.svg(\?|$)/i.test(i.currentSrc))
        .filter((i) => i.naturalWidth > i.clientWidth * devicePixelRatio * 1.5 && i.naturalWidth * i.naturalHeight - i.clientWidth * i.clientHeight * devicePixelRatio ** 2 > 60_000)
        .map((i) => `${i.currentSrc.slice(0, 120)} is ${i.naturalWidth}×${i.naturalHeight}, shown at ${i.clientWidth}×${i.clientHeight}`);
      return { oversized, tooWide: Math.max(0, document.documentElement.scrollWidth - innerWidth), smallText: all ? Math.round((small / all) * 100) : 0 };
    });
    const html = await page.content();
    let axe: Opened["axe"] = { broken: [], fine: [] };
    if (axeSource) {
      axe = await page
        .evaluate(async (source) => {
          // A page's own module loader would otherwise catch the library.
          const run = new Function("module", "exports", "define", `${source};return window.axe;`) as (...a: undefined[]) => { run: (d: Document, o: object) => Promise<{ violations: Array<{ id: string; nodes: Array<{ html: string }> }>; passes: Array<{ id: string }> }> };
          const r = await run(undefined, undefined, undefined).run(document, { resultTypes: ["violations"], rules: { "color-contrast-enhanced": { enabled: true }, "target-size": { enabled: true }, "identical-links-same-purpose": { enabled: true }, "meta-refresh-no-exceptions": { enabled: true } } });
          return { broken: r.violations.map((v) => ({ id: v.id, where: v.nodes[0]?.html.slice(0, 160) ?? "" })), fine: r.passes.map((p) => p.id) };
        }, axeSource)
        .catch(() => ({ broken: [], fine: [] }));
    }
    const end = page.url();
    return { after: readPage(html, end), errors, failed, bytes, redirectedTo: new URL(end).href.replace(/#.*$/, "") === url ? null : end, ...measured, axe };
  } catch {
    return null;
  } finally {
    await context.close();
  }
}

type Compare = (before: PageFacts, o: Opened, a: Address) => string | boolean | null | undefined;
const title = (p: PageFacts) => p.titles.find((t) => t.text)?.text ?? "";
const description = (p: PageFacts) => p.descriptions.find((t) => t.text)?.text ?? "";
const h1 = (p: PageFacts) => p.headings.find((h) => h.level === 1 && h.text)?.text ?? "";
const canonical = (p: PageFacts) => p.canonicals[0]?.href ?? "";
const says = (p: PageFacts, word: string) => p.robots.some((r) => r.text.split(",").some((d) => d.trim() === word || d.trim() === "none"));
const only = (get: (p: PageFacts) => string): Compare => (b, o) => !get(b) && get(o.after) && `“${get(o.after)}”`;
const changed = (get: (p: PageFacts) => string): Compare => (b, o) => get(b) !== "" && get(o.after) !== "" && squash(get(b)) !== squash(get(o.after)) && `“${get(b)}” becomes “${get(o.after)}”`;

const CHECKS: Record<string, Compare> = {
  "response-codes/external-blocked-resource": (_, o, a) => o.failed.find((u) => new URL(u).host !== new URL(a.url).host),
  "response-codes/internal-redirection-javascript": (_, o) => o.redirectedTo && `to ${o.redirectedTo}`,
  "images/incorrectly-sized-images": (_, o) => o.oversized[0] && `${o.oversized.length} ${o.oversized.length === 1 ? "image" : "images"}: ${o.oversized[0]}`,
  "javascript/noindex-only-in-original-html": (b, o) => says(b, "noindex") && !says(o.after, "noindex"),
  "javascript/nofollow-only-in-original-html": (b, o) => says(b, "nofollow") && !says(o.after, "nofollow"),
  "javascript/canonical-mismatch": changed(canonical),
  "javascript/canonical-only-in-rendered-html": only(canonical),
  "javascript/pages-with-blocked-resources": (_, o) => o.failed.length > 0 && `${o.failed.length}: ${o.failed[0]}`,
  "javascript/contains-javascript-links": (b, o) => {
    const known = new Set(b.links.map((l) => l.href));
    const added = o.after.links.filter((l) => l.href && !known.has(l.href));
    return added.length > 0 && `${added.length} ${added.length === 1 ? "link" : "links"}, such as ${added[0].href}`;
  },
  "javascript/contains-javascript-content": (b, o) => {
    const [before, after] = [countWords(b.text), countWords(o.after.text)];
    return after - before > Math.max(20, after * 0.1) && `${before} words in the HTML, ${after} after scripts`;
  },
  "javascript/page-title-only-in-rendered-html": only(title),
  "javascript/page-title-updated-by-javascript": changed(title),
  "javascript/meta-description-only-in-rendered-html": only(description),
  "javascript/meta-description-updated-by-javascript": changed(description),
  "javascript/h1-only-in-rendered-html": only(h1),
  "javascript/h1-updated-by-javascript": changed(h1),
  "javascript/pages-with-javascript-errors": (_, o) => o.errors[0],
  "mobile/content-not-sized-correctly": (_, o) => o.tooWide > 5 && `${o.tooWide} pixels wider than the screen`,
  "mobile/illegible-font-size": (_, o) => o.smallText > 40 && `${o.smallText}% of the text is under 12 pixels`,
  "validation/high-carbon-rating": (_, o) => o.bytes > 2_400_000 && `at least ${(o.bytes / 1e6).toFixed(1)} MB`,
};

/** Opens up to `limit` pages, spread over the site's sections, the start page first. */
export async function browserChecks(browser: Browser, site: Site, limit: number, axeSource: string | null, onProgress: (done: number, of: number) => void): Promise<{ findings: Finding[]; passed: string[]; opened: number }> {
  const pages = [...site.addresses.values()].filter((a) => a.status === 200 && a.page && new URL(a.url).host === new URL(site.start).host);
  const sections = new Map<string, Address[]>();
  for (const a of pages) {
    const key = a.url === site.start ? "" : new URL(a.url).pathname.split("/").slice(1, 3).join("/");
    sections.set(key, [...(sections.get(key) ?? []), a]);
  }
  const lists = [...sections.values()].sort((a, b) => Number(b[0].url === site.start) - Number(a[0].url === site.start) || b.length - a.length);
  const chosen: Address[] = [];
  for (let i = 0; chosen.length < Math.min(limit, pages.length); i++) for (const l of lists) if (l[i] && chosen.length < limit) chosen.push(l[i]);

  const hits = new Map<string, Hit[]>();
  const add = (id: string, hit: Hit) => hits.set(id, [...(hits.get(id) ?? []), hit]);
  const byRule = new Map(ISSUES.filter((i) => i.by === "axe" || i.rule === "target-size").map((i) => [i.rule!, i.id]));
  const checked = new Set<string>();
  let opened = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < chosen.length) {
        const a = chosen[next++];
        const o = await open(browser, a.url, axeSource);
        if (o) {
          opened++;
          for (const [id, check] of Object.entries(CHECKS)) {
            checked.add(id);
            // Once a script has moved on to another page, comparing the two says nothing.
            const r = o.redirectedTo && id !== "response-codes/internal-redirection-javascript" ? false : check(a.page!, o, a);
            if (r) add(id, { url: a.url, ...(typeof r === "string" ? { note: clip(r) } : {}) });
          }
          for (const v of o.axe.broken) if (byRule.has(v.id)) add(byRule.get(v.id)!, { url: a.url, note: clip(squash(v.where)) });
          for (const id of o.axe.fine) if (byRule.has(id)) checked.add(byRule.get(id)!);
        }
        onProgress(opened, chosen.length);
      }
    }),
  );
  if (axeSource && opened) for (const id of byRule.values()) checked.add(id);
  const findings = [...hits].map(([id, list]): Finding => ({ id: issueOf(id).id, count: list.length, of: opened, hits: list }));
  return { findings, passed: [...checked].filter((id) => !hits.has(id)), opened };
}
