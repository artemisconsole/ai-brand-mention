/** One check per issue: from what the crawl saw to the addresses that have the problem. Pure. */

import type { Address, Site } from "./crawl";
import { belongsTo, tidy } from "./crawl";
import { ISSUES } from "./catalog";
import { countWords, HTML_RULES, type HeadLink, type PageFacts } from "./page";
import { AI_CRAWLERS, allowed } from "./robots";
import type { Finding, Hit } from "./types";

type Read = Address & { page: PageFacts };
interface Ctx {
  site: Site;
  all: Address[];
  /** Working pages of the site, and those of them search engines may index. */
  pages: Read[];
  indexable: Read[];
  content: Map<string, { words: number; near: string | null }>;
  /** Working pages that are the AMP version of something. */
  amp: Read[];
  sitemapUrls: Set<string>;
}
type Result = { hits: Hit[]; of: number; minor?: boolean };
type Check = (c: Ctx) => Result;

const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const path = (url: string) => {
  const u = new URL(url);
  return clip(decodeURI(u.pathname + u.search), 90);
};

/* ---- What a page tells search engines ---- */
const directives = (a: Read): string[] => {
  const header = (a.headers["x-robots-tag"] ?? "").toLowerCase();
  return [...a.page.robots.map((r) => r.text), header].flatMap((t) => t.split(",").map((d) => d.trim().replace(/^(googlebot|robots)\s*:\s*/, ""))).filter(Boolean);
};
const says = (a: Read, ...names: string[]) => directives(a).some((d) => names.includes(d.split(":")[0].trim()));
const noindexed = (a: Read) => says(a, "noindex", "none");

const headerCanonicals = (a: Address): HeadLink[] =>
  [...(a.headers.link ?? "").matchAll(/<([^>]+)>\s*;[^,]*rel="?canonical"?/gi)].map((m) => ({ raw: m[1], href: URL.canParse(m[1], a.url) ? new URL(m[1], a.url).href : null, inHead: true, extra: [] }));
const canonicals = (a: Read) => [...a.page.canonicals, ...headerCanonicals(a)];
/** The one canonical search engines can use, or null. */
const canonicalOf = (a: Read): string | null => {
  const urls = [...new Set(canonicals(a).filter((l) => l.inHead && l.href && !l.raw.includes("#") && !l.extra.length).map((l) => tidy(l.href!)))];
  return urls.length === 1 ? urls[0] : null;
};
const canonicalised = (a: Read) => {
  const c = canonicalOf(a);
  return c !== null && c !== a.url;
};
const readable = (site: Site, url: string) => !site.robots || allowed(site.robots, "Googlebot", url);
const isRead = (a: Address | undefined): a is Read => a?.page != null && a.status === 200;
/** Why an address can't be indexed, or null when it can or nothing is known about it. */
function whyNot(site: Site, url: string): string | null {
  const a = site.addresses.get(url);
  if (!a) return null;
  if (a.blocked) return "blocked by robots.txt";
  if (a.status === null) return null;
  if (a.status === 0) return "no answer";
  if (a.redirectTo) return "redirects";
  if (a.status !== 200) return `error ${a.status}`;
  if (isRead(a) && noindexed(a)) return "noindex";
  if (isRead(a) && canonicalised(a)) return `canonical to ${path(canonicalOf(a)!)}`;
  return null;
}

/* ---- Building blocks ---- */
/** What a check says about a page: nothing, "yes", a note, or a note with every element concerned. */
type Said = string | boolean | null | undefined | { note: string; items: string[] };
const hit = (url: string, said: Said): Hit[] => {
  if (!said) return [];
  if (typeof said === "object") return [{ url, note: clip(said.note), items: said.items.map((i) => clip(i, 160)) }];
  return [{ url, ...(typeof said === "string" ? { note: clip(said) } : {}) }];
};
/** "12 images", and which ones. */
const several = <T,>(list: T[], one: string, show: (item: T) => string): Said => {
  if (!list.length) return null;
  const items = [...new Set(list.map(show))];
  return { note: count(list.length, one), items };
};
const on =
  (list: "pages" | "indexable" | "amp", test: (a: Read, c: Ctx) => Said): Check =>
  (c) => ({
    of: (list === "amp" ? c.pages : c[list]).length,
    hits: c[list].flatMap((a) => hit(a.url, test(a, c))),
  });
const addresses =
  (test: (a: Address, c: Ctx) => Said, among: (a: Address) => boolean = () => true): Check =>
  (c) => {
    const list = c.all.filter(among);
    return {
      of: list.length,
      hits: list.flatMap((a) => hit(a.url, test(a, c))),
    };
  };
const tried = (a: Address) => a.status !== null || a.blocked;
const linkedFrom = (a: Address) => (a.inlinks[0] ? `linked from ${path(a.inlinks[0].from)}` : "");
/** A note about an address, with the pages that link to it and the words they use. */
const withLinks = (a: Address, note: string): Said => {
  const from = [...new Set(a.inlinks.map((l) => `${path(l.from)}${l.text ? ` “${clip(l.text, 60)}”` : ""}`))];
  return from.length ? { note: `${note}, linked from ${from.length === 1 ? from[0] : count(new Set(a.inlinks.map((l) => l.from)).size, "page")}`, items: from.length > 1 ? from.map((f) => `from ${f}`) : [] } : note;
};
/** Pages sharing a value with another page. */
const shared =
  (value: (a: Read) => string): Check =>
  (c) => {
    const groups = new Map<string, Read[]>();
    for (const a of c.indexable) {
      const v = value(a).toLowerCase();
      if (v) groups.set(v, [...(groups.get(v) ?? []), a]);
    }
    return { of: c.indexable.length, hits: [...groups.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length).flatMap((g) => g.map((a) => ({ url: a.url, note: clip(`${g.length} pages: “${value(a)}”`) }))) };
  };
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const quoted = (s: string, unit = "characters") => `${s.length} ${unit}: “${s}”`;

/* ---- How wide a text is in Google's results (Arial), in thousandths of the font size ---- */
const WIDTHS: Record<string, number> = Object.fromEntries(
  (
    [
      [191, "'"], [222, "ijl"], [260, "|"], [278, " !,./:;I[\\]ft"], [333, "()-`r"], [334, "{}"], [355, '"'], [389, "*"], [469, "^"], [500, "ckvxyzJs"], [556, "#$0123456789?_abdeghnopquL"],
      [584, "+<=>~"], [611, "FTZ"], [667, "&ABEKPSVXY"], [722, "CDHNRUw"], [778, "GOQ"], [833, "Mm"], [889, "%"], [944, "W"], [1015, "@"],
    ] as Array<[number, string]>
  ).flatMap(([w, chars]) => [...chars].map((ch) => [ch, w])),
);
export const pixels = (text: string, size: number) =>
  Math.round(([...text.normalize("NFD").replace(/\p{M}/gu, "")].reduce((n, ch) => n + (WIDTHS[ch] ?? (/[\u2E80-\u9FFF\uAC00-\uD7AF\u3040-\u30FF]/.test(ch) ? 1000 : 556)), 0) * size) / 1000);
const titlePixels = (t: string) => pixels(t, 20);
const descriptionPixels = (t: string) => pixels(t, 14);

/* ---- Text ---- */
const syllables = (word: string) => Math.max(1, (word.toLowerCase().replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").match(/[aeiouy]{1,2}/g) ?? []).length);
/** Flesch reading ease of a page's paragraphs. Null for other languages and for too little text to judge. */
export function readingEase(p: PageFacts): number | null {
  if (!/^en\b/i.test(p.lang || "")) return null;
  const words = p.paragraphs.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  if (words.length < 150) return null;
  const sentences = p.paragraphs.split(/[.!?]+(?:\s|$)|\n/).filter((s) => /[a-z]{2}/i.test(s)).length;
  return Math.round(206.835 - 1.015 * (words.length / sentences) - 84.6 * (words.reduce((n, w) => n + syllables(w), 0) / words.length));
}

const hash = (s: string, seed: number) => {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h;
};
/** MinHash of a text's three-word runs: the share of equal numbers estimates how much two texts have in common. */
function signature(text: string): Uint32Array | null {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < 50) return null;
  const sig = new Uint32Array(128).fill(0xffffffff);
  for (let i = 0; i + 3 <= words.length; i++) {
    const a = hash(`${words[i]} ${words[i + 1]} ${words[i + 2]}`, 0x811c9dc5);
    const b = (Math.imul(a ^ (a >>> 15), 0x85ebca6b) | 1) >>> 0;
    for (let k = 0; k < sig.length; k++) {
      const v = (a + Math.imul(k, b)) >>> 0;
      if (v < sig[k]) sig[k] = v;
    }
  }
  return sig;
}
function nearDuplicates(pages: Read[]): Map<string, string> {
  const sigs = pages.map((a) => ({ a, sig: signature(a.page.text) }));
  const out = new Map<string, string>();
  for (let i = 0; i < sigs.length; i++)
    for (let j = i + 1; j < sigs.length; j++) {
      const [x, y] = [sigs[i].sig, sigs[j].sig];
      if (!x || !y) continue;
      let same = 0;
      for (let k = 0; k < x.length; k++) if (x[k] === y[k]) same++;
      if (same / x.length < 0.9) continue;
      if (!out.has(sigs[i].a.url)) out.set(sigs[i].a.url, sigs[j].a.url);
      if (!out.has(sigs[j].a.url)) out.set(sigs[j].a.url, sigs[i].a.url);
    }
  return out;
}

/* ---- Structured data ---- */
/** What Google requires before it shows a rich result. "a|b" = one of them. From Google's structured data documentation. */
const REQUIRED: Record<string, string[]> = {
  Product: ["name", "review|aggregateRating|offers"],
  Event: ["name", "startDate", "location"],
  FAQPage: ["mainEntity"],
  BreadcrumbList: ["itemListElement"],
  JobPosting: ["title", "description", "datePosted", "hiringOrganization"],
  LocalBusiness: ["name", "address"],
  Hotel: ["name", "address"],
  Restaurant: ["name", "address"],
  Recipe: ["name", "image"],
  VideoObject: ["name", "thumbnailUrl", "uploadDate"],
};
function missingProperties(p: PageFacts): string[] {
  const out: string[] = [];
  const look = (v: unknown, top: boolean) => {
    if (Array.isArray(v)) return v.forEach((x) => look(x, top));
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (Array.isArray(o["@graph"])) look(o["@graph"], true);
    // Nested items are often only a reference ({"@id": …}) or a mention, so only the main ones are judged.
    if (!top) return;
    for (const type of [o["@type"]].flat()) {
      const need = typeof type === "string" && Object.hasOwn(REQUIRED, type) ? REQUIRED[type] : [];
      const gone = need.filter((n) => !n.split("|").some((k) => o[k] !== undefined && o[k] !== null && o[k] !== ""));
      if (gone.length) out.push(`${type as string}: no ${gone.map((g) => g.split("|").join(" or ")).join(", ")}`);
    }
  };
  for (const block of p.jsonLd) if ("data" in block) look(block.data, true);
  return out;
}

/* ---- hreflang ---- */
const language = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" });
const region = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
/** "UK" is what people write for GB; Google ignores it. EU and UN aren't countries. */
const NOT_REGIONS = new Set(["UK", "EU", "UN", "EZ"]);
export function validHreflang(code: string): boolean {
  if (/^x-default$/i.test(code)) return true;
  const m = code.match(/^([a-z]{2})(?:-([a-z]{4}))?(?:-([a-z]{2}))?$/i);
  if (!m) return false;
  try {
    return language.of(m[1].toLowerCase()) !== undefined && (!m[3] || (!NOT_REGIONS.has(m[3].toUpperCase()) && region.of(m[3].toUpperCase()) !== undefined));
  } catch {
    return false;
  }
}
const versions = (a: Read) => a.page.hreflang.flatMap((h) => (h.href ? [{ lang: h.lang.toLowerCase(), url: tidy(h.href) }] : []));
/** Pages of the set that were read, with what they say about this page in return. */
const partners = (a: Read, c: Ctx) =>
  versions(a).flatMap((v) => {
    const other = c.site.addresses.get(v.url);
    return v.url !== a.url && isRead(other) ? [{ ...v, other, back: versions(other).filter((b) => b.url === a.url || b.url === canonicalOf(a)) }] : [];
  });
const sameLanguage = (a: string, b: string) => a.toLowerCase().split(/[-_]/)[0] === b.toLowerCase().split(/[-_]/)[0];

/* ---- Links ---- */
const link = (l: { raw: string; text: string }) => `${l.raw}${l.text ? ` “${clip(l.text, 60)}”` : ""}`;
const VAGUE = /^(click( here)?|here|more|read more|learn more|find out more|see more|view more|view|details|more info(rmation)?|this|this page|link|go|continue|xem( thêm)?|xem chi tiết|chi tiết|tại đây|đọc tiếp|tìm hiểu thêm)\W*$/i;
const internal = (a: Read, c: Ctx) => a.page.links.filter((l) => l.href && new URL(l.href).host.replace(/^www\./, "") === c.site.host);
/** Links to the site's other pages: "#" and links to the page itself are controls, not navigation. */
const onward = (a: Read, c: Ctx) => internal(a, c).filter((l) => tidy(l.href!) !== a.url);
const outbound = (a: Read, c: Ctx) => a.page.links.filter((l) => l.href && new URL(l.href).host.replace(/^www\./, "") !== c.site.host);
const redirectChain = (site: Site, a: Address): { hops: string[]; loop: boolean } => {
  const hops = [a.url];
  let next = a.redirectTo;
  while (next && hops.length < 12) {
    if (hops.includes(next)) return { hops: [...hops, next], loop: true };
    hops.push(next);
    next = site.addresses.get(next)?.redirectTo ?? null;
  }
  return { hops, loop: false };
};
const follow = (a: Read, key: "next" | "prev") => a.page[key].flatMap((l) => (l.href ? [tidy(l.href)] : []));
const series = (a: Read) => [...follow(a, "next"), ...follow(a, "prev")];

const lacks = (header: string, ok: (value: string) => boolean = Boolean) => on("pages", (a) => !ok(a.headers[header] ?? ""));
/** Tags that stand outside the head. A second one out there does no harm when the first is where it belongs. */
const outsideHead = (pick: (p: PageFacts) => Array<{ inHead: boolean }>) =>
  on("pages", (a) => {
    const tags = pick(a.page);
    return tags.length > 0 && !tags.some((x) => x.inHead) && (a.page.invalidInHead ? `after <${a.page.invalidInHead}> in the head` : true);
  });
const directive = (...names: string[]) => on("pages", (a) => says(a, ...names) && directives(a).join(", "));
const title = (a: Read) => a.page.titles.find((t) => t.text)?.text ?? "";
const description = (a: Read) => a.page.descriptions.find((t) => t.text)?.text ?? "";
const headings = (a: Read, level: number) => a.page.headings.filter((h) => h.level === level && (h.text || h.alt));
const first = (a: Read, level: number) => headings(a, level)[0]?.text ?? "";
const url = (test: (u: URL, raw: string) => boolean) => addresses((a) => test(new URL(a.url), a.url) && (linkedFrom(a) || true), (a) => isRead(a) || a.blocked);
const files = (test: (f: { status: number; bytes: number; type: string; kind: string }, u: string) => string | null, kinds: string[]): Check => (c) => {
  const list = [...c.site.files].filter(([, f]) => kinds.includes(f.kind));
  return { of: list.length, hits: list.flatMap(([u, f]) => (test(f, u) ? [{ url: u, note: clip(`${test(f, u)}, on ${path(f.from)}`) }] : [])) };
};
/** Answers that mean "no robots", not "no page". */
const REFUSED = new Set([401, 403, 405, 406, 429, 451, 503, 999]);
const external = (test: (status: number) => boolean, say: (status: number) => string): Check => (c) => ({
  of: c.site.external.size,
  hits: [...c.site.external].filter(([, e]) => !REFUSED.has(e.status) && test(e.status)).map(([u, e]) => ({ url: u, note: clip(`${say(e.status)}, linked from ${path(e.from)}`) })),
});
const kb = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.round(n / 1000)} KB`);
const whole = (hits: Hit[]): Result => ({ hits, of: 1 });

const ampOnly = (test: (a: Read, c: Ctx) => Said) => on("amp", test);

export const CHECKS: Record<string, Check> = {
  /* Response codes */
  "response-codes/internal-no-response": addresses((a) => a.status === 0 && withLinks(a, a.error ?? "no answer"), tried),
  "response-codes/internal-client-error-4xx": addresses((a) => a.status !== null && a.status >= 400 && a.status < 500 && a.status !== 429 && withLinks(a, `error ${a.status}`), tried),
  "response-codes/internal-server-error-5xx": addresses((a) => a.status !== null && a.status >= 500 && withLinks(a, `error ${a.status}`), tried),
  "response-codes/internal-redirect-loop": addresses((a, c) => a.redirectTo !== null && redirectChain(c.site, a).loop, tried),
  "response-codes/internal-blocked-by-robots-txt": addresses((a) => a.blocked && withLinks(a, "blocked"), tried),
  "response-codes/internal-blocked-resource": on("pages", (a, c) => {
    const blocked = a.page.resources.filter((r) => r.href && r.kind !== "frame" && new URL(r.href).host.replace(/^www\./, "") === c.site.host && !readable(c.site, r.href)).map((r) => path(r.href!));
    return several(blocked, "file", (b) => b);
  }),
  "response-codes/internal-redirect-chains": addresses((a, c) => {
    const { hops, loop } = redirectChain(c.site, a);
    return !loop && hops.length > 2 && hops.map(path).join(" → ");
  }, tried),
  "response-codes/internal-redirection-3xx": addresses((a) => a.redirectTo !== null && a.inlinks.length > 0 && withLinks(a, `${a.status} to ${a.redirectTo}`), tried),
  "response-codes/internal-redirection-meta-refresh": on("pages", (a) => /url\s*=/i.test(a.page.metaRefresh ?? "") && a.page.metaRefresh),
  "response-codes/internal-redirection-http-refresh": on("pages", (a) => a.headers.refresh),
  "response-codes/external-no-response": external((s) => s === 0, () => "no answer"),
  "response-codes/external-client-error-4xx": external((s) => s >= 400 && s < 500, (s) => `error ${s}`),
  "response-codes/external-server-error-5xx": external((s) => s >= 500, (s) => `error ${s}`),

  /* Security */
  "security/http-urls": (c) => {
    const linked = c.all.filter((a) => a.url.startsWith("http:") && (a.inlinks.length > 0 || a.status === 200)).map((a) => ({ url: a.url, note: linkedFrom(a) || undefined }));
    const open = c.site.httpRedirects === false ? [{ url: c.site.start.replace(/^https:\/\/([^/]+).*/, "http://$1/"), note: "doesn't redirect to https" }] : [];
    return { of: c.all.length, hits: [...open, ...linked] };
  },
  "security/mixed-content": on("pages", (a) => {
    const http = a.url.startsWith("https:") ? a.page.resources.filter((r) => /^http:/i.test(r.raw)).map((r) => r.raw) : [];
    return several(http, "file", (h) => h);
  }),
  "security/form-url-insecure": on("pages", (a) => several(a.page.forms.filter((f) => /^http:/i.test(f)), "form", (f) => f)),
  "security/form-on-http-url": on("pages", (a) => a.url.startsWith("http:") && a.page.forms.length > 0),
  "security/missing-hsts-header": on("pages", (a) => a.url.startsWith("https:") && !a.headers["strict-transport-security"]),
  "security/unsafe-cross-origin-links": on("pages", (a, c) => {
    const bad = outbound(a, c).filter((l) => l.newTab && !l.noopener);
    return several(bad, "link", link);
  }),
  "security/protocol-relative-resource-links": on("pages", (a) => several(a.page.resources.filter((r) => /^\/\//.test(r.raw)), "file", (r) => r.raw)),
  "security/missing-content-security-policy-header": lacks("content-security-policy"),
  "security/missing-x-content-type-options-header": lacks("x-content-type-options", (v) => /nosniff/i.test(v)),
  "security/missing-x-frames-options-header": on("pages", (a) => !/deny|sameorigin/i.test(a.headers["x-frame-options"] ?? "") && !/frame-ancestors/i.test(a.headers["content-security-policy"] ?? "")),
  "security/missing-secure-referrer-policy-header": lacks("referrer-policy", (v) => /no-referrer|strict-origin|same-origin/i.test(v)),
  "security/bad-content-type": files((f, u) => {
    const ext = new URL(u).pathname.match(/\.(jpe?g|png|gif|webp|avif|svg|css|m?js)$/i)?.[1].toLowerCase();
    if (!ext || f.status !== 200 || !f.type) return null;
    const ok = ext === "css" ? /text\/css/i : /js$/.test(ext) ? /javascript|ecmascript/i : /^image\//i;
    return ok.test(f.type) ? null : `sent as ${f.type}`;
  }, ["image", "script", "style"]),

  /* Addresses */
  "url/multiple-slashes": url((u) => /\/\//.test(u.pathname)),
  "url/contains-a-space": url((_, raw) => /%20| /.test(new URL(raw).pathname)),
  "url/broken-bookmark": on("pages", (a, c) => {
    const broken = internal(a, c).filter((l) => {
      const hashPart = new URL(l.href!).hash.slice(1);
      // "#top" always works, and "#/…" or "#a=b" are read by scripts.
      if (!hashPart || /^top$|^!|[/=&:]/i.test(hashPart)) return false;
      const target = c.site.addresses.get(tidy(l.href!));
      let id = hashPart;
      try {
        id = decodeURIComponent(hashPart);
      } catch {}
      return isRead(target) && !target.page.ids.has(id) && !target.page.ids.has(hashPart);
    });
    return several(broken, "link", link);
  }),
  "url/non-ascii-characters": url((u) => /%[89a-f][0-9a-f]/i.test(u.pathname)),
  "url/uppercase": url((u) => /[A-Z]/.test(u.pathname.replace(/%[0-9A-F]{2}/gi, ""))),
  "url/repetitive-path": url((u) => {
    const parts = u.pathname.split("/").filter(Boolean);
    return new Set(parts).size < parts.length;
  }),
  "url/internal-search": url((u) => /\/search(\/|$)/i.test(u.pathname) || /[?&](s|q|query|search|keyword)=/i.test(u.search)),
  "url/parameters": url((u) => u.search.length > 1),
  "url/ga-tracking-parameters": url((u) => /[?&](utm_\w+|_ga|_gl|gclid)=/i.test(u.search)),
  "url/underscores": url((u) => u.pathname.includes("_")),
  "url/over-115-characters": url((_, raw) => raw.length > 115),

  /* Titles */
  "page-titles/page-title-missing": on("indexable", (a) => !title(a)),
  "page-titles/multiple": on("indexable", (a) => a.page.titles.length > 1 && several(a.page.titles, "title", (t) => t.text)),
  "page-titles/page-title-outside-head": outsideHead((p) => p.titles),
  "page-titles/duplicate": shared(title),
  "page-titles/over-60-characters": on("indexable", (a) => title(a).length > 60 && quoted(title(a))),
  "page-titles/below-30-characters": on("indexable", (a) => title(a) !== "" && title(a).length < 30 && quoted(title(a))),
  "page-titles/over-561-pixels": on("indexable", (a) => titlePixels(title(a)) > 561 && `about ${titlePixels(title(a))} px: “${title(a)}”`),
  "page-titles/below-200-pixels": on("indexable", (a) => title(a) !== "" && titlePixels(title(a)) < 200 && `about ${titlePixels(title(a))} px: “${title(a)}”`),
  "page-titles/same-as-h1": on("indexable", (a) => title(a) !== "" && title(a).toLowerCase() === first(a, 1).toLowerCase() && `“${title(a)}”`),

  /* Meta descriptions */
  "meta-description/meta-description-multiple": on("indexable", (a) => a.page.descriptions.length > 1 && several(a.page.descriptions, "description", (d) => d.text)),
  "meta-description/meta-description-outside-head": outsideHead((p) => p.descriptions),
  "meta-description/meta-description-missing": on("indexable", (a) => !description(a)),
  "meta-description/meta-description-duplicate": shared(description),
  "meta-description/over-155-characters": on("indexable", (a) => description(a).length > 155 && quoted(description(a))),
  "meta-description/below-70-characters": on("indexable", (a) => description(a) !== "" && description(a).length < 70 && quoted(description(a))),
  "meta-description/over-985-pixels": on("indexable", (a) => descriptionPixels(description(a)) > 985 && `about ${descriptionPixels(description(a))} px`),
  "meta-description/below-400-pixels": on("indexable", (a) => description(a) !== "" && descriptionPixels(description(a)) < 400 && `about ${descriptionPixels(description(a))} px: “${description(a)}”`),

  /* Headings */
  "h1/h1-missing": on("indexable", (a) => !headings(a, 1).length),
  "h1/h1-multiple": on("indexable", (a) => headings(a, 1).length > 1 && several(headings(a, 1), "H1", (h) => h.text || h.alt)),
  "h1/alt-text-in-h1": on("indexable", (a) => headings(a, 1).find((h) => h.alt)?.alt),
  "h1/h1-non-sequential": on("indexable", (a) => headings(a, 1).length > 0 && a.page.headings[0].level !== 1 && `h${a.page.headings[0].level} first: “${a.page.headings[0].text}”`),
  "h1/h1-duplicate": shared((a) => first(a, 1)),
  "h1/h1-over-70-characters": on("indexable", (a) => first(a, 1).length > 70 && quoted(first(a, 1))),
  "h2/h2-missing": on("indexable", (a) => !headings(a, 2).length),
  "h2/h2-multiple": on("indexable", (a) => headings(a, 2).length > 1 && several(headings(a, 2), "H2", (h) => h.text || h.alt)),
  "h2/h2-non-sequential": on("indexable", (a) => {
    const i = a.page.headings.findIndex((h) => h.level === 1);
    const next = a.page.headings[i + 1];
    return i >= 0 && next && next.level > 2 && headings(a, 2).length > 0 && `h${next.level} after the H1: “${next.text}”`;
  }),
  "h2/h2-duplicate": shared((a) => first(a, 2)),
  "h2/h2-over-70-characters": on("indexable", (a) => {
    const long = headings(a, 2).filter((h) => h.text.length > 70);
    return several(long, "H2", (h) => `${h.text.length} characters: ${h.text}`);
  }),

  /* Content */
  "content/exact-duplicates": (c) => {
    const groups = new Map<string, Read[]>();
    for (const a of c.indexable) groups.set(a.html, [...(groups.get(a.html) ?? []), a]);
    return { of: c.indexable.length, hits: [...groups.values()].filter((g) => g.length > 1).flatMap((g) => g.map((a) => ({ url: a.url, note: `same as ${path(g.find((b) => b !== a)!.url)}` }))) };
  },
  "content/soft-404-pages": on("pages", (a) => {
    const said = [title(a), first(a, 1)].find((t) => /\b404\b|(page|site|trang)\b.{0,25}(not found|can.?t be found|doesn.?t exist|no longer (available|exists)|không (tìm thấy|tồn tại))|^(not found|không tìm thấy)/i.test(t));
    return said && `“${said}”`;
  }),
  "content/lorem-ipsum-placeholder": on("pages", (a) => /lorem ipsum dolor/i.test(a.page.text)),
  "content/near-duplicates": on("indexable", (a, c) => {
    const other = c.content.get(a.url)?.near;
    return other && c.site.addresses.get(other)?.html !== a.html && `very like ${path(other)}`;
  }),
  "content/low-content-pages": on("indexable", (a, c) => {
    const { words } = c.content.get(a.url)!;
    return words < 200 && count(words, "word");
  }),
  "content/readability-difficult": on("indexable", (a) => {
    const s = readingEase(a.page);
    return s !== null && s >= 30 && s < 50 && `Flesch score ${s}`;
  }),
  "content/readability-very-difficult": on("indexable", (a) => {
    const s = readingEase(a.page);
    return s !== null && s < 30 && `Flesch score ${s}`;
  }),

  /* Images */
  "images/missing-alt-text": on("pages", (a) => {
    return several(a.page.images.filter((i) => i.alt === ""), "image", (i) => i.src);
  }),
  "images/missing-alt-attribute": on("pages", (a) => {
    return several(a.page.images.filter((i) => i.alt === null), "image", (i) => i.src);
  }),
  "images/background-images": on("pages", (a) => several(a.page.backgrounds, "image", (b) => b)),
  "images/over-100-kb": files((f) => (f.status === 200 && f.bytes > 100_000 ? kb(f.bytes) : null), ["image"]),
  "images/alt-text-over-100-characters": on("pages", (a) => {
    return several(a.page.images.filter((i) => (i.alt?.length ?? 0) > 100), "image", (i) => `${i.alt!.length} characters: ${i.alt}`);
  }),
  "images/missing-size-attributes": on("pages", (a) => {
    return several(a.page.images.filter((i) => !i.sized), "image", (i) => i.src);
  }),
  "images/missing-image-title": on("pages", (a) => {
    return several(a.page.images.filter((i) => !i.title), "image", (i) => i.src);
  }),

  /* Canonicals */
  "canonicals/multiple-conflicting": on("pages", (a) => {
    const urls = [...new Set(canonicals(a).map((l) => l.href ?? l.raw))];
    return urls.length > 1 && several(urls, "canonical", (u) => u);
  }),
  "canonicals/non-indexable-canonical": on("pages", (a, c) => {
    const target = canonicalOf(a);
    const why = target && target !== a.url ? whyNot(c.site, target) : null;
    return why && `${path(target!)}: ${why}`;
  }),
  "canonicals/invalid-attribute-in-annotation": on("pages", (a) => {
    const bad = a.page.canonicals.find((l) => l.extra.length);
    return bad && `has ${bad.extra.join(", ")}`;
  }),
  "canonicals/contains-fragment-url": on("pages", (a) => canonicals(a).find((l) => l.raw.includes("#"))?.raw),
  "canonicals/canonicals-outside-head": outsideHead((p) => p.canonicals),
  "canonicals/canonicalised": on("pages", (a) => canonicalised(a) && `to ${canonicalOf(a)}`),
  "canonicals/canonical-missing": on("pages", (a) => !noindexed(a) && !canonicals(a).length),
  "canonicals/unlinked": on("pages", (a, c) => {
    const target = canonicalOf(a);
    return target !== null && target !== a.url && c.site.addresses.has(target) && !c.site.addresses.get(target)!.inlinks.length && target !== c.site.start && target;
  }),
  "canonicals/canonical-multiple": on("pages", (a) => canonicals(a).length > 1 && `${canonicals(a).length} canonicals`),
  "canonicals/canonical-is-relative": on("pages", (a) => canonicals(a).find((l) => l.raw.trim() && !/^https?:\/\//i.test(l.raw.trim()))?.raw),

  /* Pagination */
  "pagination/pagination-url-not-in-anchor-tag": on("pages", (a) => {
    const links = new Set(a.page.links.flatMap((l) => (l.href ? [tidy(l.href)] : [])));
    return series(a).find((u) => !links.has(u));
  }),
  "pagination/non-200-pagination-urls": on("pages", (a, c) => {
    const bad = series(a).find((u) => {
      const t = c.site.addresses.get(u);
      return t && (t.blocked || (t.status !== null && t.status !== 200));
    });
    return bad && `${path(bad)}: ${whyNot(c.site, bad)}`;
  }),
  "pagination/unlinked-pagination-urls": on("pages", (a, c) => series(a).find((u) => c.site.addresses.has(u) && !c.site.addresses.get(u)!.inlinks.length)),
  "pagination/multiple-pagination-urls": on("pages", (a) => (a.page.next.length > 1 || a.page.prev.length > 1) && `${a.page.next.length} next, ${a.page.prev.length} prev`),
  "pagination/pagination-loop": on("pages", (a, c) => {
    const visited = new Set([a.url]);
    let next = follow(a, "next")[0];
    while (next) {
      if (visited.has(next)) return next === a.url && [...visited].map(path).join(" → ");
      visited.add(next);
      const t = c.site.addresses.get(next);
      next = isRead(t) ? follow(t, "next")[0] : "";
    }
    return false;
  }),
  "pagination/sequence-error": on("pages", (a, c) => {
    const after = c.site.addresses.get(follow(a, "next")[0] ?? "");
    return isRead(after) && !follow(after, "prev").includes(a.url) && `${path(after.url)} doesn't name this page as prev`;
  }),
  "pagination/non-indexable": on("pages", (a, c) => series(a).length > 0 && whyNot(c.site, a.url)),

  /* Directives */
  "directives/directive-outside-head": outsideHead((p) => p.robots),
  "directives/noimageindex": directive("noimageindex"),
  "directives/noindex": directive("noindex"),
  "directives/nofollow": directive("nofollow"),
  "directives/none": directive("none"),
  "directives/unavailable-after": directive("unavailable_after"),
  "directives/nosnippet": directive("nosnippet"),
  "directives/noodp": directive("noodp"),
  "directives/noydir": directive("noydir"),
  "directives/notranslate": directive("notranslate"),

  /* hreflang */
  "hreflang/non-200-hreflang-urls": on("pages", (a, c) => {
    const bad = versions(a).find((v) => {
      const t = c.site.addresses.get(v.url);
      return t && (t.blocked || (t.status !== null && t.status !== 200));
    });
    return bad && `${bad.lang} ${bad.url}: ${whyNot(c.site, bad.url)}`;
  }),
  "hreflang/missing-return-links": on("pages", (a, c) => {
    const bad = partners(a, c).find((p) => !p.back.length);
    return bad && `${bad.url} doesn't link back`;
  }),
  "hreflang/inconsistent-language-region-confirmation-links": on("pages", (a, c) => {
    const own = versions(a).filter((v) => v.url === a.url && v.lang !== "x-default").map((v) => v.lang);
    const bad = partners(a, c).find((p) => own.length > 0 && p.back.some((b) => b.lang !== "x-default" && !own.includes(b.lang)));
    return bad && `${own.join(", ")} here, ${bad.back.map((b) => b.lang).join(", ")} on ${path(bad.url)}`;
  }),
  "hreflang/non-canonical-return-links": on("pages", (a, c) => {
    const bad = partners(a, c).find((p) => canonicalised(p.other));
    return bad && `${path(bad.url)} has another canonical`;
  }),
  "hreflang/noindex-returns-links": on("pages", (a, c) => {
    const bad = partners(a, c).find((p) => noindexed(p.other));
    return bad && `${path(bad.url)} is noindex`;
  }),
  "hreflang/incorrect-language-region-codes": on("pages", (a) => several(a.page.hreflang.filter((h) => !validHreflang(h.lang)), "code", (h) => `${h.lang} for ${h.raw}`)),
  "hreflang/multiple-entries": on("pages", (a) => {
    const by = new Map<string, Set<string>>();
    for (const v of versions(a)) by.set(v.lang, (by.get(v.lang) ?? new Set()).add(v.url));
    const twice = [...by].find(([, urls]) => urls.size > 1);
    return twice && `${twice[0]}: ${twice[1].size} addresses`;
  }),
  "hreflang/self-reference-only": on("pages", (a) => versions(a).length > 0 && versions(a).every((v) => v.url === a.url)),
  "hreflang/not-using-canonical": on("pages", (a) => {
    const target = canonicalOf(a);
    return versions(a).length > 0 && target !== null && !versions(a).some((v) => v.url === target);
  }),
  "hreflang/hreflang-outside-head": outsideHead((p) => p.hreflang),
  "hreflang/unlinked-hreflang-urls": on("pages", (a, c) => versions(a).find((v) => c.site.addresses.has(v.url) && v.url !== c.site.start && !c.site.addresses.get(v.url)!.inlinks.length)?.url),
  "hreflang/mismatch-with-html-lang-attribute": on("pages", (a) => {
    const own = versions(a).filter((v) => v.url === a.url && v.lang !== "x-default");
    return a.page.lang !== "" && own.length > 0 && !own.some((v) => sameLanguage(v.lang, a.page.lang)) && `lang="${a.page.lang}", hreflang ${own.map((v) => v.lang).join(", ")}`;
  }),
  "hreflang/missing-self-reference": on("pages", (a) => versions(a).length > 0 && !versions(a).some((v) => v.url === a.url)),
  "hreflang/missing-x-default": on("pages", (a) => versions(a).length > 0 && !versions(a).some((v) => v.lang === "x-default")),

  /* JavaScript: the two that show in the HTML */
  "javascript/uses-old-ajax-crawling-scheme-urls": on("pages", (a) => several(a.page.links.filter((l) => l.raw.includes("#!")), "link", link)),
  "javascript/uses-old-ajax-crawling-scheme-meta-fragment-tag": on("pages", (a) => a.page.metaFragment),

  /* Links */
  "links/pages-with-empty-anchor-tags": on("pages", (a) => a.page.emptyLinks > 0 && count(a.page.emptyLinks, "link")),
  "links/outlinks-to-localhost": on("pages", (a) => several(a.page.links.filter((l) => /^https?:\/\/(localhost|127\.0\.0\.1)([:/]|$)/i.test(l.raw)), "link", link)),
  "links/pages-with-uncrawlable-internal-outlinks": on("pages", (a) => several(a.page.scriptLinks, "link", (l) => l)),
  "links/pages-without-internal-outlinks": on("pages", (a, c) => !onward(a, c).length),
  "links/non-indexable-page-inlinks-only": on("indexable", (a, c) => a.inlinks.length > 0 && a.inlinks.length < 500 && a.inlinks.every((l) => whyNot(c.site, l.from)) && linkedFrom(a)),
  "links/internal-nofollow-outlinks": on("pages", (a, c) => {
    return several(onward(a, c).filter((l) => l.nofollow), "link", link);
  }),
  "links/pages-with-high-external-outlinks": on("pages", (a, c) => {
    const n = outbound(a, c).filter((l) => !l.nofollow).length;
    return n > 100 && count(n, "link");
  }),
  "links/pages-with-high-internal-outlinks": on("pages", (a, c) => {
    const n = internal(a, c).filter((l) => !l.nofollow).length;
    return n > 1000 && count(n, "link");
  }),
  "links/follow-nofollow-internal-inlinks-to-page": on("pages", (a) => a.inlinks.some((l) => l.nofollow) && a.inlinks.some((l) => !l.nofollow)),
  "links/internal-nofollow-inlinks-only": on("pages", (a) => a.inlinks.length > 0 && a.inlinks.every((l) => l.nofollow)),
  "links/pages-with-high-crawl-depth": on("pages", (a) => (a.depth ?? 0) >= 4 && `${a.depth} clicks`),
  "links/internal-outlinks-with-no-anchor-text": on("pages", (a, c) => {
    return several(onward(a, c).filter((l) => !l.text), "link", link);
  }),
  "links/non-descriptive-anchor-text-in-internal-outlinks": on("pages", (a, c) => {
    return several(onward(a, c).filter((l) => VAGUE.test(l.text)), "link", link);
  }),

  /* AMP */
  "amp/non-200-response": on("pages", (a, c) => {
    const why = a.page.amphtml ? whyNot(c.site, tidy(a.page.amphtml)) : null;
    return why && /error|answer|redirects|robots/.test(why) && `${a.page.amphtml}: ${why}`;
  }),
  "amp/missing-non-amp-return-link": ampOnly((a, c) => {
    const main = c.site.addresses.get(canonicalOf(a) ?? "");
    return isRead(main) && main.url !== a.url && (!main.page.amphtml || tidy(main.page.amphtml) !== a.url) && path(main.url);
  }),
  "amp/missing-canonical-to-non-amp": ampOnly((a, c) => {
    const main = c.site.addresses.get(canonicalOf(a) ?? "");
    return isRead(main) && main.url !== a.url && main.page.amp.isAmp && path(main.url);
  }),
  "amp/amp-non-indexable-canonical": ampOnly((a, c) => {
    const main = canonicalOf(a);
    return main !== null && main !== a.url && whyNot(c.site, main);
  }),
  "amp/missing-htmlamp-tag": ampOnly((a) => !a.page.amp.isAmp),
  "amp/missing-invalid-doctype-html-tag": ampOnly((a) => !a.page.doctype),
  "amp/amp-missing-head-tag": ampOnly((a) => a.page.headTags === 0),
  "amp/amp-missing-body-tag": ampOnly((a) => a.page.bodyTags === 0),
  "amp/amp-missing-canonical": ampOnly((a) => !canonicals(a).length),
  "amp/missing-invalid-meta-charset-tag": ampOnly((a) => !a.page.charsetFirst),
  "amp/missing-invalid-meta-viewport-tag": ampOnly((a) => !/width=device-width/.test(a.page.viewport ?? "")),
  "amp/missing-invalid-amp-script": ampOnly((a) => !a.page.amp.script),
  "amp/missing-invalid-amp-boilerplate": ampOnly((a) => !a.page.amp.boilerplate),
  "amp/indexable": ampOnly((a, c) => c.pages.some((p) => p.url !== a.url && p.page.amphtml && tidy(p.page.amphtml) === a.url) && whyNot(c.site, a.url) === null),

  /* Structured data */
  "structured-data/rich-result-validation-errors": on("pages", (a) => several(missingProperties(a.page), "item", (m) => m)),
  "structured-data/parse-errors": on("pages", (a) => several(a.page.jsonLd.flatMap((b) => ("error" in b ? [b.error] : [])), "block", (e) => e)),
  "structured-data/structured-data-missing": on("indexable", (a) => !a.page.jsonLd.length && !a.page.otherStructuredData),

  /* Sitemaps */
  "sitemaps/xml-sitemap-missing": (c) => whole(c.site.sitemaps.length ? [] : [{ url: `${new URL(c.site.start).origin}/sitemap.xml` }]),
  "sitemaps/xml-sitemap-with-over-50k-urls": (c) => ({ of: c.site.sitemaps.length, hits: c.site.sitemaps.filter((s) => s.urls.length > 50_000).map((s) => ({ url: s.url, note: count(s.urls.length, "address", "addresses") })) }),
  "sitemaps/xml-sitemap-over-50mb": (c) => ({ of: c.site.sitemaps.length, hits: c.site.sitemaps.filter((s) => s.bytes > 50 * 1024 * 1024).map((s) => ({ url: s.url, note: kb(s.bytes) })) }),
  "sitemaps/urls-not-in-sitemap": on("indexable", (a, c) => c.site.sitemaps.length > 0 && !c.sitemapUrls.has(a.url)),
  "sitemaps/orphan-urls": (c) => ({ of: c.sitemapUrls.size, hits: [...c.sitemapUrls].filter((u) => u !== c.site.start && new URL(u).host.replace(/^www\./, "") === c.site.host && (!c.site.section || belongsTo(c.site.section, u)) && !c.site.addresses.get(u)?.inlinks.length).map((u) => ({ url: u })) }),
  "sitemaps/non-indexable-urls-in-sitemap": (c) => ({ of: [...c.sitemapUrls].filter((u) => c.site.addresses.get(u)?.status != null || c.site.addresses.get(u)?.blocked).length, hits: [...c.sitemapUrls].flatMap((u) => (whyNot(c.site, u) ? [{ url: u, note: whyNot(c.site, u)! }] : [])) }),
  "sitemaps/urls-in-multiple-sitemaps": (c) => {
    const n = new Map<string, number>();
    for (const s of c.site.sitemaps) for (const u of new Set(s.urls)) n.set(u, (n.get(u) ?? 0) + 1);
    return { of: n.size, hits: [...n].filter(([, k]) => k > 1).map(([u, k]) => ({ url: u, note: `in ${k} sitemaps` })) };
  },

  /* Mobile */
  "mobile/viewport-not-set": (c) => {
    const { hits, of } = on("pages", (a) => !/(^|[,;\s])width\s*=/.test(a.page.viewport ?? "") && (a.page.viewport === null ? "no viewport tag" : `content="${a.page.viewport}"`))(c);
    // Phones take initial-scale=1 as "as wide as the screen", so such pages do show correctly.
    return { hits, of, minor: hits.every((h) => /initial-scale\s*=\s*1(\.0+)?\b/.test(h.note ?? "")) };
  },
  "mobile/contains-unsupported-plugins": on("pages", (a) => a.page.plugins[0]),
  "mobile/mobile-alternate-link": on("pages", (a) => a.page.mobileAlternate),

  /* Validation */
  "validation/missing-head-tag": on("pages", (a) => a.page.headTags === 0),
  "validation/multiple-head-tags": on("pages", (a) => a.page.headTags > 1 && `${a.page.headTags} head tags`),
  "validation/missing-body-tag": on("pages", (a) => a.page.bodyTags === 0),
  "validation/multiple-body-tags": on("pages", (a) => a.page.bodyTags > 1 && `${a.page.bodyTags} body tags`),
  "validation/html-document-over-2mb": on("pages", (a) => a.bytes > 2 * 1024 * 1024 && kb(a.bytes)),
  "validation/resource-over-2mb": files((f) => (f.status === 200 && f.bytes > 2 * 1024 * 1024 ? kb(f.bytes) : null), ["script", "style"]),
  "validation/invalid-html-elements-in-head": on("pages", (a) => a.page.invalidInHead && (a.page.invalidInHead === "text" ? "loose text" : `<${a.page.invalidInHead}>`)),
  "validation/body-element-preceding-html": on("pages", (a) => a.page.beforeHtml && `<${a.page.beforeHtml}>`),
  "validation/head-not-first-in-html-element": on("pages", (a) => a.page.beforeHead),

  /* AI search and social */
  "ai-search/ai-crawlers-blocked": (c) => {
    const blocked = AI_CRAWLERS.filter((bot) => c.site.robots && !allowed(c.site.robots, bot, c.site.start));
    return whole(blocked.length ? [{ url: `${new URL(c.site.start).origin}/robots.txt`, note: blocked.join(", ") }] : []);
  },
  "ai-search/llms-txt-missing": (c) => whole(c.site.llmsTxt ? [] : [{ url: `${new URL(c.site.start).origin}/llms.txt` }]),
  "social/open-graph-missing": on("indexable", (a) => !a.page.openGraph),
};
/* Accessibility rules that show in the HTML */
for (const issue of ISSUES) if (issue.by === "axe" && HTML_RULES.includes(issue.rule!)) CHECKS[issue.id] = on("pages", (a) => several(a.page.a11y.get(issue.rule!) ?? [], "place", (w) => w));

/** How many pages, and how many elements on each, are kept as evidence. The counts are always complete. */
const KEPT_HITS = 100;
const KEPT_ITEMS = 10;
const HITS_WITH_ITEMS = 25;

/** Groups that only apply to sites using the feature. */
const USED: Array<{ group: string; what: string; test: (c: Ctx) => boolean }> = [
  { group: "Hreflang", what: "hreflang", test: (c) => c.pages.some((a) => a.page.hreflang.length > 0) },
  { group: "Pagination", what: "rel next and prev", test: (c) => c.pages.some((a) => a.page.next.length + a.page.prev.length > 0) },
  { group: "AMP", what: "AMP pages", test: (c) => c.amp.length > 0 || c.pages.some((a) => a.page.amphtml) },
];

export function runChecks(site: Site): { findings: Finding[]; passed: string[]; skipped: Array<{ reason: string; ids: string[] }>; pages: number } {
  const all = [...site.addresses.values()];
  const own = (a: Address) => new URL(a.url).host.replace(/^www\./, "") === site.host;
  const pages = all.filter((a): a is Read => isRead(a) && own(a));
  const indexable = pages.filter((a) => whyNot(site, a.url) === null);
  const near = nearDuplicates(indexable);
  const ampUrls = new Set(pages.flatMap((a) => (a.page.amphtml ? [tidy(a.page.amphtml)] : [])));
  const c: Ctx = {
    site, all: all.filter(own), pages, indexable,
    content: new Map(pages.map((a) => [a.url, { words: countWords(a.page.text), near: near.get(a.url) ?? null }])),
    amp: pages.filter((a) => a.page.amp.isAmp || ampUrls.has(a.url)),
    sitemapUrls: new Set(site.sitemaps.flatMap((s) => s.urls)),
  };

  const findings: Finding[] = [];
  const passed: string[] = [];
  const skipped = new Map<string, string[]>();
  const skip = (reason: string, id: string) => skipped.set(reason, [...(skipped.get(reason) ?? []), id]);
  const REASON: Record<string, string> = {
    axe: "Needs a real browser",
    browser: "Needs a real browser",
    lighthouse: "Needs a PageSpeed key",
    "search-console": "Needs Search Console data",
    analytics: "Needs Google Analytics data",
    review: "Needs a person or another tool",
  };
  for (const issue of ISSUES) {
    const check = CHECKS[issue.id];
    const unused = USED.find((u) => u.group === issue.group && !u.test(c));
    if (!check) skip(REASON[issue.by] ?? "Not checked", issue.id);
    else if (site.externalUnknown && issue.id.startsWith("response-codes/external-")) skip("Other websites couldn't be reached from here", issue.id);
    else if (unused) skip(`The site doesn't use ${unused.what}`, issue.id);
    else if (issue.by === "full-crawl" && (!site.complete || (issue.id === "sitemaps/orphan-urls" && !site.sitemaps.length))) skip(site.complete ? "The site has no sitemap" : "Only certain when every page was read", issue.id);
    else {
      const { hits, of, minor } = check(c);
      const kept = hits.slice(0, KEPT_HITS).map(({ items, ...h }, i) => (items?.length && i < HITS_WITH_ITEMS ? { ...h, items: items.slice(0, KEPT_ITEMS) } : h));
      if (hits.length) findings.push({ id: issue.id, count: hits.length, of: Math.max(of, hits.length), hits: kept, ...(minor ? { minor } : {}) });
      else passed.push(issue.id);
    }
  }
  return { findings, passed, skipped: [...skipped].map(([reason, ids]) => ({ reason, ids })), pages: pages.length };
}
