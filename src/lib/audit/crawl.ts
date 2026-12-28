/**
 * Reads a website the way a search engine does: from the start page along the links, then the sitemap, then the pages
 * other tags name. It keeps to robots.txt, slows down when the server asks, and stops when the site turns crawlers away.
 */

import { readPage, type PageFacts } from "./page";
import { allowed, parseRobots, type Robots } from "./robots";
import { AuditError } from "./types";

/** One request that doesn't follow redirects. The web app passes one that refuses private addresses. */
export type Fetcher = (url: string, init: { method: "GET" | "HEAD"; headers: Record<string, string>; signal: AbortSignal; redirect: "manual" }) => Promise<Response>;

export const USER_AGENT = "Mozilla/5.0 (compatible; HOPSiteAudit/1.0; technical SEO audit)";
/** Enough to see that a page or sitemap is too large, without downloading something endless. */
const MAX_BYTES = 55 * 1024 * 1024;
const MAX_HTML = 5_000_000;
const MAX_HOPS = 10;

export interface Inlink {
  from: string;
  nofollow: boolean;
  text: string;
}
export interface Address {
  url: string;
  /** 0 = no answer. Null = not requested (yet, or because robots.txt forbids it). */
  status: number | null;
  error?: string;
  blocked: boolean;
  redirectTo: string | null;
  headers: Record<string, string>;
  type: string;
  bytes: number;
  /** Clicks from the start page. Null when no link leads here. */
  depth: number | null;
  inlinks: Inlink[];
  page: PageFacts | null;
  html: string;
}

export interface Site {
  start: string;
  host: string;
  section: string | null;
  robots: Robots | null;
  sitemaps: Array<{ url: string; urls: string[]; bytes: number }>;
  llmsTxt: boolean;
  /** Does http:// lead to https://? Null when it couldn't be checked. */
  httpRedirects: boolean | null;
  addresses: Map<string, Address>;
  complete: boolean;
  /** Links to other sites that were tried; images, and the site's own scripts and styles, with their size. */
  external: Map<string, { status: number; from: string }>;
  /** Most other sites gave no answer, so the trouble is on this side and nothing is said about them. */
  externalUnknown: boolean;
  files: Map<string, { status: number; bytes: number; type: string; from: string; kind: string }>;
}

export interface CrawlOptions {
  fetcher: Fetcher;
  maxPages: number;
  maxMs: number;
  concurrency?: number;
  /** Read only the pages belonging to this path, such as one hotel of a chain. */
  section?: string | null;
  onProgress?: (pages: number, found: number) => void;
}

const FILE = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|css|js|mjs|json|xml|txt|zip|rar|gz|docx?|xlsx?|pptx?|mp[34]|m4[av]|webm|mov|avi|woff2?|ttf|eot|ics|csv|rss|atom)$/i;
/** Machinery of common site builders: not pages, and noisy when requested. */
const NOT_A_PAGE = /\/(wp-json|wp-admin|wp-login\.php|xmlrpc\.php|cdn-cgi|feed)(\/|$)|\/feed\/?$/i;
/**
 * Whether an address belongs to a section. A chain's site often spreads a hotel over several folders
 * (/hotels/lake-hotel, /dining/lake-hotel-bistro, /vi/hotels/lake-hotel), so a telling last part counts anywhere.
 */
export function belongsTo(section: string, url: string): boolean {
  const { pathname } = new URL(url);
  if (pathname === section || pathname.startsWith(`${section}/`)) return true;
  const name = section.split("/").at(-1)!.toLowerCase();
  return name.length >= 8 && /[-_]/.test(name) && pathname.toLowerCase().includes(name);
}
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The address without its #part, with the host in lower case. */
export function tidy(raw: string): string {
  const url = new URL(raw);
  url.hash = "";
  return url.href;
}

/** A page whose only content is a check whether the visitor is human. */
const challenge = (status: number, headers: Record<string, string>, html: string) =>
  headers["cf-mitigated"] === "challenge" || ((status === 403 || status === 503) && /<title>\s*(just a moment|attention required|access denied|security check)/i.test(html.slice(0, 5000)));

export async function crawl(startUrl: string, options: CrawlOptions): Promise<Site> {
  const { fetcher, maxPages, maxMs, onProgress } = options;
  const until = Date.now() + maxMs;
  let workers = options.concurrency ?? 6;
  let turnedAway = 0;

  async function request(url: string, method: "GET" | "HEAD" = "GET", ms = 15_000): Promise<{ status: number; headers: Record<string, string>; body: string; bytes: number; error?: string }> {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetcher(url, { method, redirect: "manual", signal: AbortSignal.timeout(ms), headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,*/*;q=0.8", "Accept-Language": "en,*;q=0.5" } });
        const headers = Object.fromEntries([...res.headers].map(([k, v]) => [k.toLowerCase(), v]));
        if ((res.status === 429 || res.status === 503) && attempt === 0 && Date.now() < until) {
          // The server is asking for a pause: wait, and go on more slowly.
          workers = Math.min(workers, 2);
          await res.body?.cancel();
          await wait(Math.min(10, Number(headers["retry-after"]) || 3) * 1000);
          continue;
        }
        const readable = method === "GET" && /html|xml|text|json/.test(headers["content-type"] ?? "text/html");
        if (!readable) {
          await res.body?.cancel();
          return { status: res.status, headers, body: "", bytes: Number(headers["content-length"]) || 0 };
        }
        const data = await take(res, /xml/.test(headers["content-type"] ?? "") ? MAX_BYTES : MAX_HTML);
        const charset = headers["content-type"]?.match(/charset=["']?([\w-]+)/i)?.[1] ?? "utf-8";
        let decoder: TextDecoder;
        try {
          decoder = new TextDecoder(charset);
        } catch {
          decoder = new TextDecoder();
        }
        return { status: res.status, headers, body: decoder.decode(data), bytes: data.byteLength };
      } catch (e) {
        const { name, message, cause } = e as Error & { cause?: { code?: unknown; message?: string } };
        return { status: 0, headers: {}, body: "", bytes: 0, error: name === "TimeoutError" ? "no answer in time" : (typeof cause?.code === "string" && cause.code) || cause?.message || message };
      }
    }
  }

  /* Where the site really is: follow the start address to its page. */
  let start = tidy(startUrl);
  let first = await request(start);
  for (let hop = 0; hop < MAX_HOPS && first.status >= 300 && first.status < 400 && first.headers.location; hop++) {
    start = tidy(new URL(first.headers.location, start).href);
    first = await request(start);
  }
  if (first.status === 0) throw new AuditError(`${new URL(start).host} didn't answer (${first.error}). Check the address, or try again later.`);
  if (challenge(first.status, first.headers, first.body)) throw new AuditError(`${new URL(start).host} only lets browsers in, so it can't be audited from here. Ask the client to let "HOPSiteAudit" through their firewall, or use a Screaming Frog export.`);
  if (first.status >= 400) throw new AuditError(`${start} answered with error ${first.status}, so there is nothing to audit.`);

  const origin = new URL(start).origin;
  const host = bareHost(new URL(start).host);
  const section = options.section ?? null;
  const ours = (url: string) => bareHost(new URL(url).host) === host;
  const inSection = (url: string) => !section || belongsTo(section, url);

  const [robotsRes, llms, plain] = await Promise.all([request(`${origin}/robots.txt`, "GET", 8000), request(`${origin}/llms.txt`, "GET", 8000), origin.startsWith("https:") ? request(`${origin.replace("https:", "http:")}/`, "GET", 8000) : null]);
  const isText = (r: { status: number; body: string }) => r.status === 200 && Boolean(r.body.trim()) && !/^\s*</.test(r.body);
  const robots = isText(robotsRes) ? parseRobots(robotsRes.body) : null;
  const mayRead = (url: string) => !robots || (allowed(robots, "HOPSiteAudit", url) && allowed(robots, "Googlebot", url));

  const site: Site = {
    start, host, section, robots, sitemaps: [], llmsTxt: isText(llms),
    httpRedirects: !plain || plain.status === 0 ? null : plain.status >= 300 && plain.status < 400 && /^(https:|\/)/i.test(plain.headers.location ?? ""),
    addresses: new Map(), complete: false, external: new Map(), externalUnknown: false, files: new Map(),
  };
  if (!mayRead(start)) throw new AuditError(`robots.txt on ${new URL(start).host} doesn't let crawlers read ${start}, so it can't be audited from here.`);

  /* Sitemaps: the ones robots.txt names, else the usual places. */
  const readSitemaps = async () => {
    const queue = robots?.sitemaps.length ? [...robots.sitemaps] : ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"].map((p) => origin + p);
    const guessed = !robots?.sitemaps.length;
    const done = new Set<string>();
    while (queue.length && done.size < 25 && Date.now() < until) {
      let url: string;
      try {
        url = tidy(new URL(queue.shift()!, origin).href);
      } catch {
        continue;
      }
      if (done.has(url)) continue;
      done.add(url);
      let res = await request(url);
      for (let hop = 0; hop < 3 && res.status >= 300 && res.status < 400 && res.headers.location; hop++) res = await request(new URL(res.headers.location, url).href);
      if (res.status !== 200 || !/<(urlset|sitemapindex)\b/i.test(res.body)) continue;
      const locs = [...res.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].replaceAll("&amp;", "&"));
      if (/<sitemapindex\b/i.test(res.body)) queue.push(...locs);
      else site.sitemaps.push({ url, bytes: res.bytes, urls: locs.flatMap((l) => (URL.canParse(l) ? [tidy(l)] : [])) });
      if (guessed && site.sitemaps.length + queue.length > 0 && /<sitemapindex\b/i.test(res.body)) queue.splice(0, queue.length, ...locs);
      else if (guessed && site.sitemaps.length) break;
    }
  };

  /* Pages */
  const at = (url: string): Address => {
    let a = site.addresses.get(url);
    if (!a) site.addresses.set(url, (a = { url, status: null, blocked: false, redirectTo: null, headers: {}, type: "", bytes: 0, depth: null, inlinks: [], page: null, html: "" }));
    return a;
  };
  const queue: string[] = [];
  const queued = new Set<string>();
  const variants = new Map<string, number>();
  const add = (url: string) => {
    if (queued.has(url) || FILE.test(new URL(url).pathname) || NOT_A_PAGE.test(new URL(url).pathname) || !inSection(url)) return;
    const { search, pathname } = new URL(url);
    if (search) {
      // Filters and calendars can make endless versions of one page; a few are enough to see the problem.
      const n = (variants.get(pathname) ?? 0) + 1;
      variants.set(pathname, n);
      if (n > 5) return;
    }
    queued.add(url);
    queue.push(url);
  };
  let pages = 0;

  async function visit(url: string) {
    const a = at(url);
    if (a.status !== null || a.blocked) return;
    if (!mayRead(url)) {
      a.blocked = true;
      return;
    }
    const res = url === start && first.status ? first : await request(url);
    if (challenge(res.status, res.headers, res.body)) {
      turnedAway++;
      return;
    }
    Object.assign(a, { status: res.status, headers: res.headers, bytes: res.bytes, type: res.headers["content-type"] ?? "", error: res.error });
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      try {
        const to = tidy(new URL(res.headers.location, url).href);
        a.redirectTo = to;
        if (ours(to)) {
          const target = at(to);
          if (a.depth !== null) target.depth = Math.min(target.depth ?? Infinity, a.depth);
          add(to);
        }
      } catch {
        a.redirectTo = res.headers.location;
      }
      return;
    }
    if (!/html/i.test(a.type || "text/html") || !res.body) return;
    a.page = readPage(res.body, url);
    a.html = res.body;
    if (res.status === 200) {
      pages++;
      onProgress?.(pages, site.addresses.size);
      for (const l of a.page.links) {
        if (!l.href || !ours(l.href)) continue;
        const target = at(tidy(l.href));
        if (target.url === url) continue;
        if (target.inlinks.length < 500) target.inlinks.push({ from: url, nofollow: l.nofollow, text: l.text });
        if (a.depth !== null) target.depth = Math.min(target.depth ?? Infinity, a.depth + 1);
        add(target.url);
      }
    }
  }

  /** Works through the queue. True when it got to the end of it. */
  async function drain(limit: number): Promise<boolean> {
    const running = new Set<Promise<void>>();
    while ((queue.length || running.size) && turnedAway < 5) {
      if (queue.length && running.size < workers && pages + running.size < limit && Date.now() < until) {
        const job = visit(queue.shift()!).finally(() => running.delete(job));
        running.add(job);
      } else if (running.size) await Promise.race(running);
      else break;
    }
    await Promise.all(running);
    return queue.length === 0;
  }

  const sitemapsRead = readSitemaps();
  at(start).depth = 0;
  add(start);
  const linksDone = await drain(maxPages);
  await sitemapsRead;
  // The rest of the site may link to a section too, so nothing in it can be called unlinked.
  site.complete = linksDone && turnedAway === 0 && !section;

  // What is left of the limit goes to pages only the sitemap or other tags name.
  if (linksDone) {
    for (const s of site.sitemaps) for (const url of s.urls) if (ours(url)) add(url);
    await drain(maxPages);
    queue.length = 0;
  }
  if (turnedAway >= 5 && pages < 5) throw new AuditError(`${new URL(start).host} turns crawlers away after a few pages, so it can't be audited from here. Ask the client to let "HOPSiteAudit" through their firewall, or use a Screaming Frog export.`);

  const named = new Set<string>();
  for (const a of site.addresses.values()) {
    if (!a.page) continue;
    const { canonicals, hreflang, next, prev, amphtml } = a.page;
    for (const l of [...canonicals, ...hreflang, ...next, ...prev]) if (l.href) named.add(tidy(l.href));
    if (amphtml) named.add(tidy(amphtml));
  }
  const extra = [...named].filter((u) => site.addresses.get(u)?.status == null).slice(0, 60);
  await each(extra, workers, until + 10_000, (url) => visit(url));

  /* Linked pages that weren't read: too many, or outside the section. Whether they work is still worth knowing. */
  const unread = [...site.addresses.values()].filter((a) => a.status === null && !a.blocked && a.inlinks.length > 0 && !NOT_A_PAGE.test(new URL(a.url).pathname)).slice(0, 150);
  await each(unread, workers, until + 20_000, async (a) => {
    if (!mayRead(a.url)) {
      a.blocked = true;
      return;
    }
    let res = await request(a.url, "HEAD", 8000);
    if (res.status >= 400 || res.status === 0) res = await request(a.url, "GET", 8000);
    if (challenge(res.status, res.headers, res.body)) return;
    Object.assign(a, { status: res.status, headers: res.headers, type: res.headers["content-type"] ?? "", error: res.error });
    if (res.status >= 300 && res.status < 400 && res.headers.location && URL.canParse(res.headers.location, a.url)) a.redirectTo = tidy(new URL(res.headers.location, a.url).href);
  });

  /* Files of the site, and links to other sites */
  const files = new Map<string, { from: string; kind: string }>();
  const outside = new Map<string, string>();
  for (const a of site.addresses.values()) {
    if (a.status !== 200 || !a.page) continue;
    for (const r of a.page.resources) if (r.href && (r.kind === "image" || (ours(r.href) && (r.kind === "script" || r.kind === "style")))) if (!files.has(tidy(r.href))) files.set(tidy(r.href), { from: a.url, kind: r.kind });
    for (const l of a.page.links) if (l.href && !ours(l.href) && !outside.has(tidy(l.href))) outside.set(tidy(l.href), a.url);
  }
  const some = <T,>(list: T[], n: number) => list.slice(0, n);
  const images = [...files].filter(([, f]) => f.kind === "image");
  const code = [...files].filter(([, f]) => f.kind === "script" || f.kind === "style");
  await Promise.all([
    each([...some(images, 120), ...some(code, 40)], workers, until + 25_000, async ([url, f]) => {
      if (ours(url) && !mayRead(url)) return;
      const res = await request(url, "HEAD", 8000);
      site.files.set(url, { ...f, status: res.status, bytes: res.bytes, type: res.headers["content-type"] ?? "" });
    }),
    each(some([...outside], 60), 6, until + 25_000, async ([url, from]) => {
      let to = url;
      let res = await request(to, "HEAD", 8000);
      for (let hop = 0; hop < 5 && res.status >= 300 && res.status < 400 && res.headers.location; hop++) {
        to = new URL(res.headers.location, to).href;
        res = await request(to, "HEAD", 8000);
      }
      // Many servers only answer a full request properly.
      if (res.status >= 400 || res.status === 0) res = await request(to, "GET", 8000);
      site.external.set(url, { status: res.status, from });
    }),
  ]);
  const silent = [...site.external.values()].filter((e) => e.status === 0).length;
  site.externalUnknown = silent >= 4 && silent > site.external.size / 2;
  return site;
}

/** The body, up to a limit. */
async function take(res: Response, limit: number): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (reader && size < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.byteLength;
  }
  if (size >= limit) await reader?.cancel();
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

async function each<T>(list: T[], workers: number, until: number, job: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(workers, list.length) }, async () => {
      while (next < list.length && Date.now() < until) await job(list[next++]);
    }),
  );
}
