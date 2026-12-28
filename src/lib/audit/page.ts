/**
 * Reads one HTML page into the facts the checks need. It follows the source from top to bottom, as a search engine
 * does, because where a tag stands matters: Google stops reading the head at the first element that doesn't belong there.
 */

import { Parser } from "htmlparser2";

export interface PageLink {
  /** As written, and as a full address (null when it isn't a web address). */
  raw: string;
  href: string | null;
  text: string;
  nofollow: boolean;
  newTab: boolean;
  noopener: boolean;
}
export interface PageImage {
  src: string;
  alt: string | null;
  title: string;
  sized: boolean;
}
export interface HeadLink {
  raw: string;
  href: string | null;
  inHead: boolean;
  /** Other attributes that change what the tag means. */
  extra: string[];
}

export interface PageFacts {
  lang: string;
  titles: Array<{ text: string; inHead: boolean }>;
  descriptions: Array<{ text: string; inHead: boolean }>;
  robots: Array<{ text: string; inHead: boolean }>;
  viewport: string | null;
  charsetFirst: boolean;
  metaFragment: boolean;
  metaRefresh: string | null;
  openGraph: boolean;
  headings: Array<{ level: number; text: string; alt: string }>;
  canonicals: HeadLink[];
  hreflang: Array<HeadLink & { lang: string }>;
  next: HeadLink[];
  prev: HeadLink[];
  mobileAlternate: string | null;
  amphtml: string | null;
  amp: { isAmp: boolean; script: boolean; boilerplate: boolean };
  links: PageLink[];
  emptyLinks: number;
  /** Links that only work through a script. */
  scriptLinks: string[];
  images: PageImage[];
  backgrounds: string[];
  forms: string[];
  plugins: string[];
  /** Images, scripts, styles and frames the page loads, as written. */
  resources: Array<{ raw: string; href: string | null; kind: "image" | "script" | "style" | "frame" | "media" }>;
  ids: Set<string>;
  jsonLd: Array<{ data: unknown } | { error: string }>;
  otherStructuredData: boolean;
  doctype: boolean;
  headTags: number;
  bodyTags: number;
  beforeHtml: string | null;
  beforeHead: string | null;
  invalidInHead: string | null;
  /** The text people read, menus and footer left out, and the paragraphs only. */
  text: string;
  paragraphs: string;
  /** Accessibility problems that show in the HTML: axe rule → where, once per place. */
  a11y: Map<string, string[]>;
}

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const IN_HEAD = new Set(["title", "meta", "link", "script", "style", "base", "noscript", "template"]);
const HEADING = /^h([1-6])$/;
/** Elements that end a word: without this "<li>One</li><li>Two</li>" would read "OneTwo". */
const BLOCK = /^(p|div|li|ul|ol|dl|dt|dd|h[1-6]|br|tr|td|th|table|section|article|header|footer|nav|main|aside|figure|figcaption|blockquote|form|label|option|button|hr|pre)$/;
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const validLanguage = (code: string) => {
  try {
    const base = code.split(/[-_]/)[0];
    return /^[a-z]{2,3}$/i.test(base) && new Intl.DisplayNames(["en"], { type: "language", fallback: "none" }).of(base.toLowerCase()) !== undefined;
  } catch {
    return false;
  }
};

export function readPage(html: string, address: string): PageFacts {
  let base = address;
  const full = (raw: string): string | null => {
    const value = raw.trim();
    if (!value || /^(javascript|mailto|tel|sms|data|blob|about|whatsapp|zalo|viber):/i.test(value)) return null;
    try {
      const url = new URL(value, base);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  };

  const page: PageFacts = {
    lang: "", titles: [], descriptions: [], robots: [], viewport: null, charsetFirst: false, metaFragment: false, metaRefresh: null, openGraph: false,
    headings: [], canonicals: [], hreflang: [], next: [], prev: [], mobileAlternate: null, amphtml: null, amp: { isAmp: false, script: false, boilerplate: false },
    links: [], emptyLinks: 0, scriptLinks: [], images: [], backgrounds: [], forms: [], plugins: [], resources: [], ids: new Set(), jsonLd: [], otherStructuredData: false,
    doctype: /^\uFEFF?\s*(<!--[\s\S]*?-->\s*)*<!doctype html\b/i.test(html.slice(0, 5000)), headTags: 0, bodyTags: 0, beforeHtml: null, beforeHead: null, invalidInHead: null,
    text: "", paragraphs: "", a11y: new Map(),
  };
  const flag = (rule: string, where: string) => {
    const places = page.a11y.get(rule) ?? [];
    page.a11y.set(rule, places);
    places.push(clip(squash(where), 120));
  };

  /* Where we are */
  const stack: Array<{ name: string; hidden: boolean; name2?: Named }> = [];
  const depth: Record<string, number> = {};
  const inside = (...names: string[]) => names.some((n) => (depth[n] ?? 0) > 0);
  let hiddenDepth = 0;
  let htmlSeen = false;
  let headEnded = false;
  let metaCount = 0;
  let elementsInHtml = 0;

  /* Text being collected */
  interface Named {
    rule: string;
    where: string;
    text: string;
  }
  const naming: Named[] = [];
  let title: string | null = null;
  let heading: { level: number; text: string; alt: string } | null = null;
  let link: PageLink | null = null;
  let script: { kind: "ld" | "other"; text: string } | null = null;
  let style: string | null = null;
  const text: string[] = [];
  const paragraphs: string[] = [];

  /* For checks across the page */
  const labelsFor = new Map<string, number>();
  const fields: Array<{ id: string; rule: string; where: string }> = [];
  const idCount = new Map<string, number>();
  const referenced = new Set<string>();
  const frameTitles = new Map<string, string>();
  const accessKeys = new Set<string>();
  let mains = 0;
  let firstLink: string | null = null;

  const endHead = () => {
    headEnded = true;
  };

  const parser = new Parser(
    {
      onopentag(name, a) {
        const parent = stack.at(-1)?.name;
        const opaque = inside("noscript", "template", "svg");

        /* The document's frame */
        if (name === "html" && htmlSeen) {
          // A second document pasted into the page: browsers keep the first one's language.
        } else if (name === "html") {
          htmlSeen = true;
          page.lang = (a.lang ?? "").trim();
          page.amp.isAmp = "amp" in a || "⚡" in a;
          if (!page.lang) flag("html-has-lang", "<html>");
          else if (!validLanguage(page.lang)) flag("html-lang-valid", `lang="${page.lang}"`);
          if (page.lang && a["xml:lang"] && a["xml:lang"].slice(0, 2).toLowerCase() !== page.lang.slice(0, 2).toLowerCase()) flag("html-xml-lang-mismatch", `${page.lang} / ${a["xml:lang"]}`);
        } else if (name === "head") {
          page.headTags++;
          if (page.headTags === 1 && elementsInHtml > 0 && htmlSeen) page.beforeHead ??= "another element";
        } else {
          if (!htmlSeen && !IN_HEAD.has(name) && name !== "body") page.beforeHtml ??= name;
          if (htmlSeen) elementsInHtml++;
          if (name === "body") {
            page.bodyTags++;
            if (a["aria-hidden"] === "true") flag("aria-hidden-body", "<body>");
            endHead();
          } else if (!headEnded && !opaque && !IN_HEAD.has(name)) {
            if (inside("head")) page.invalidInHead ??= name;
            endHead();
          }
        }

        const inHead = !headEnded;
        const hidden = "hidden" in a || a["aria-hidden"] === "true" || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style ?? "") || (name === "input" && a.type?.toLowerCase() === "hidden");
        const seen = hiddenDepth === 0 && !hidden && !opaque;

        if (BLOCK.test(name)) {
          text.push(" ");
          if (heading) heading.text += " ";
          if (link) link.text += " ";
        }

        /* Head tags. The ones inside <noscript> only count for browsers without scripts. */
        if (name === "title" && !inside("svg")) title = "";
        else if (name === "base" && a.href) base = full(a.href) ?? base;
        else if (name === "meta" && !opaque) {
          metaCount++;
          const key = (a.name ?? a.property ?? "").toLowerCase();
          const content = a.content ?? "";
          if (metaCount === 1 && a.charset?.toLowerCase() === "utf-8") page.charsetFirst = true;
          if (key === "description") page.descriptions.push({ text: squash(content), inHead });
          else if (key === "robots" || key === "googlebot") page.robots.push({ text: content.toLowerCase(), inHead });
          else if (key === "viewport") page.viewport ??= content;
          else if (key === "fragment" && content.trim() === "!") page.metaFragment = true;
          else if (/^og:(title|image)$/.test(key) && content) page.openGraph = true;
          if (a["http-equiv"]?.toLowerCase() === "refresh") page.metaRefresh = content;
        } else if (name === "link" && a.href !== undefined) {
          const rel = (a.rel ?? "").toLowerCase().split(/\s+/);
          const entry: HeadLink = { raw: a.href, href: full(a.href), inHead, extra: ["hreflang", "lang", "media", "type"].filter((k) => k in a) };
          if (rel.includes("canonical")) page.canonicals.push(entry);
          else if (rel.includes("alternate") && a.hreflang) page.hreflang.push({ ...entry, lang: a.hreflang.trim() });
          else if (rel.includes("alternate") && /max-width|handheld/i.test(a.media ?? "")) page.mobileAlternate = entry.href;
          if (rel.includes("next")) page.next.push(entry);
          if (rel.includes("prev")) page.prev.push(entry);
          if (rel.includes("amphtml")) page.amphtml = entry.href;
          if (rel.includes("stylesheet")) page.resources.push({ raw: a.href, href: entry.href, kind: "style" });
        } else if (name === "script") {
          const type = (a.type ?? "").toLowerCase();
          script = { kind: type.includes("ld+json") ? "ld" : "other", text: "" };
          if (a.src) {
            page.resources.push({ raw: a.src, href: full(a.src), kind: "script" });
            if (/cdn\.ampproject\.org\/v0\.m?js/.test(a.src)) page.amp.script = true;
          }
        } else if (name === "style") {
          style = "";
          if ("amp-boilerplate" in a) page.amp.boilerplate = true;
        }

        if ("itemscope" in a || "typeof" in a) page.otherStructuredData = true;
        if (a.id) {
          page.ids.add(a.id);
          idCount.set(a.id, (idCount.get(a.id) ?? 0) + 1);
        }
        if (name === "a" && a.name) page.ids.add(a.name);
        for (const key of ["aria-labelledby", "aria-describedby", "aria-controls"]) for (const id of (a[key] ?? "").split(/\s+/)) if (id) referenced.add(id);
        for (const m of (a.style ?? "").matchAll(/background(?:-image)?\s*:[^;]*url\(\s*["']?([^"')]+)/gi)) if (!m[1].startsWith("data:")) page.backgrounds.push(m[1]);

        /* Content */
        const label = squash(a["aria-label"] ?? "") || (a["aria-labelledby"] ? "labelled" : "") || squash(a.title ?? "");
        let named: Named | undefined;
        const needsName = (rule: string, where: string) => {
          if (!label && seen) naming.push((named = { rule, where, text: "" }));
        };
        const h = HEADING.exec(name);
        if (h && !opaque) heading = { level: Number(h[1]), text: "", alt: "" };
        else if (name === "a" && !opaque) {
          if (a.href === undefined) {
            if (/location|window\.open|navigate|goto/i.test(a.onclick ?? "")) page.scriptLinks.push(clip(a.onclick));
          } else if (!a.href.trim()) page.emptyLinks++;
          else if (/^javascript:/i.test(a.href.trim())) {
            if (!/^javascript:\s*(void\s*\(?\s*0\s*\)?|;|return)?\s*;?\s*$/i.test(a.href.trim())) page.scriptLinks.push(clip(a.href));
          } else {
            const rel = (a.rel ?? "").toLowerCase();
            link = { raw: a.href, href: full(a.href), text: label ? `${label} ` : "", nofollow: /\bnofollow\b/.test(rel), newTab: a.target?.toLowerCase() === "_blank", noopener: /noopener|noreferrer/.test(rel) };
            page.links.push(link);
            firstLink ??= a.href;
            needsName("link-name", `<a href="${a.href}">`);
          }
          if (inside("a", "button") && seen) flag("nested-interactive", `<a> in <${inside("button") ? "button" : "a"}>`);
        } else if ((name === "span" || name === "div") && a.href) page.scriptLinks.push(`<${name} href="${clip(a.href, 60)}">`);
        else if (name === "img" && !inside("template")) {
          const src = a.src && !a.src.startsWith("data:") ? a.src : (a["data-src"] ?? a["data-lazy-src"] ?? a.src ?? "");
          const alt = a.alt === undefined ? null : squash(a.alt);
          if (!inside("noscript")) {
            if (src && !src.startsWith("data:")) page.resources.push({ raw: src, href: full(src), kind: "image" });
            // A 1-pixel image is a tracking pixel, not content.
            if (src && !(a.width === "1" && a.height === "1")) page.images.push({ src: src.startsWith("data:") ? "(inline image)" : src, alt, title: squash(a.title ?? ""), sized: Boolean(a.width && a.height) || /width/.test(a.style ?? "") });
            if (alt === null && !label && seen && !/^(presentation|none)$/.test(a.role ?? "")) flag("image-alt", src);
            if ("ismap" in a) flag("server-side-image-map", src);
          }
          if (alt) {
            if (heading) heading.alt += ` ${alt}`;
            if (link) link.text += ` ${alt}`;
            for (const n of naming) n.text += alt;
          }
        } else if (name === "form") page.forms.push(a.action ?? "");
        else if (name === "iframe" || name === "frame") {
          if (a.src && !opaque) {
            page.resources.push({ raw: a.src, href: full(a.src), kind: "frame" });
            const t = squash(a.title ?? "") || label;
            if (!t && seen) flag("frame-title", a.src);
            else if (t && frameTitles.has(t) && frameTitles.get(t) !== a.src) flag("frame-title-unique", t);
            if (t) frameTitles.set(t, a.src);
          }
        } else if (name === "video" || name === "audio" || name === "source") {
          if (a.src) page.resources.push({ raw: a.src, href: full(a.src), kind: "media" });
          if (name !== "source" && "autoplay" in a && !("muted" in a) && seen) flag("no-autoplay-audio", a.src ?? `<${name}>`);
        } else if (name === "applet" || ((name === "object" || name === "embed") && /flash|\.swf|x-java|silverlight/i.test(`${a.type ?? ""} ${a.data ?? ""} ${a.src ?? ""}`))) page.plugins.push(a.data ?? a.src ?? name);

        /* Accessibility that shows in the HTML */
        if (Number(a.tabindex) > 0 && seen) flag("tabindex", `<${name} tabindex="${a.tabindex}">`);
        if (a.accesskey) {
          if (accessKeys.has(a.accesskey)) flag("accesskeys", `accesskey="${a.accesskey}"`);
          accessKeys.add(a.accesskey);
        }
        if (name === "marquee" || name === "blink") flag(name, `<${name}>`);
        if (a.lang && name !== "html" && !validLanguage(a.lang)) flag("valid-lang", `lang="${a.lang}"`);
        if ((name === "main" || a.role === "main") && seen && ++mains > 1) flag("landmark-no-duplicate-main", "a second <main>");
        if (name === "button" && !opaque) {
          if (inside("a", "button") && seen) flag("nested-interactive", `<button> in <${inside("a") ? "a" : "button"}>`);
          needsName("button-name", `<button${a.class ? ` class="${a.class}"` : ""}>`);
        } else if (name === "summary") needsName("summary-name", "<summary>");
        else if (name === "th") needsName("empty-table-header", "<th>");
        else if (name === "label" && a.for) {
          referenced.add(a.for);
          labelsFor.set(a.for, (labelsFor.get(a.for) ?? 0) + 1);
        } else if (name === "area" && a.href && a.alt === undefined && !label) flag("area-alt", a.href);
        else if (name === "li" && parent && !/^(ul|ol|menu)$/.test(parent) && seen) flag("listitem", `<li> in <${parent}>`);
        else if ((name === "dt" || name === "dd") && parent !== "dl" && parent !== "div") flag("dlitem", `<${name}> in <${parent ?? "body"}>`);
        if ((parent === "ul" || parent === "ol") && !/^(li|script|template)$/.test(name) && seen && !stack.at(-1)?.hidden) flag("list", `<${name}> in <${parent}>`);
        if (/^(input|select|textarea)$/.test(name) && seen) {
          const type = (a.type ?? "text").toLowerCase();
          if (name === "input" && type === "image") {
            if (!a.alt && !label) flag("input-image-alt", a.src ?? "<input type=image>");
          } else if (name === "input" && type === "button") {
            if (!a.value && !label) flag("input-button-name", "<input type=button>");
          } else if (!/^(submit|reset|hidden)$/.test(type) && !label && !inside("label")) fields.push({ id: a.id ?? "", rule: name === "select" ? "select-name" : "label", where: `<${name}${a.name ? ` name="${a.name}"` : ""}>` });
        }

        if (VOID.has(name)) return;
        stack.push({ name, hidden, name2: named });
        depth[name] = (depth[name] ?? 0) + 1;
        if (hidden) hiddenDepth++;
      },

      ontext(data) {
        if (title !== null) title += data;
        else if (script) script.text += data;
        else if (style !== null) style += data;
        else if (!inside("noscript", "template", "svg")) {
          if (!headEnded && data.trim()) {
            if (inside("head")) page.invalidInHead ??= "text";
            endHead();
          }
          if (heading) heading.text += data;
          if (link) link.text += data;
          for (const n of naming) n.text += data;
          if (!inside("nav", "footer")) text.push(data);
          if (inside("p") && !inside("nav", "footer")) paragraphs.push(data);
        } else if (inside("svg") && inside("title", "text")) for (const n of naming) n.text += data;
      },

      onclosetag(name) {
        const at = stack.findLastIndex((s) => s.name === name);
        if (at < 0) return;
        for (const s of stack.splice(at)) {
          depth[s.name]--;
          if (s.hidden) hiddenDepth--;
          if (s.name2) {
            naming.splice(naming.indexOf(s.name2), 1);
            if (!s.name2.text.trim()) flag(s.name2.rule, s.name2.where);
          }
        }
        if (name === "head") endHead();
        else if (name === "title" && title !== null) {
          page.titles.push({ text: squash(title), inHead: !headEnded });
          title = null;
        } else if (name === "script" && script) {
          if (script.kind === "ld") {
            try {
              page.jsonLd.push({ data: JSON.parse(script.text.replace(/^\s*(?:<!--|\/\/<!\[CDATA\[)|(?:-->|\/\/\]\]>)\s*$/g, "").trim()) as unknown });
            } catch (e) {
              page.jsonLd.push({ error: clip((e as Error).message, 140) });
            }
          }
          script = null;
        } else if (name === "style") style = null;
        else if (name === "a" && link) {
          link.text = squash(link.text);
          link = null;
        } else if (heading && name === `h${heading.level}`) {
          page.headings.push({ level: heading.level, text: squash(heading.text), alt: squash(heading.alt) });
          heading = null;
        }
        if (name === "p") paragraphs.push("\n");
        if (BLOCK.test(name)) text.push(" ");
      },
    },
    { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true },
  );
  parser.write(html);
  parser.end();
  for (const l of page.links) l.text = squash(l.text);

  page.text = squash(text.join(""));
  page.paragraphs = paragraphs.join("").split("\n").map(squash).filter(Boolean).join("\n");

  /* Checks that need the whole page */
  for (const f of fields) if (!f.id || !labelsFor.has(f.id)) flag(f.rule, f.where);
  for (const [id, n] of labelsFor) if (n > 1) flag("form-field-multiple-labels", `#${id}`);
  for (const id of referenced) if ((idCount.get(id) ?? 0) > 1) flag("duplicate-id-aria", `#${id}`);
  if (!page.titles.some((t) => t.text)) flag("document-title", "no title");
  if (!mains) flag("landmark-one-main", "no <main>");
  const skip = (firstLink as string | null)?.match(/^#(.+)$/)?.[1];
  if (skip && !page.ids.has(skip)) flag("skip-link", `#${skip}`);
  if (!page.headings.some((h) => h.level === 1 && (h.text || h.alt))) flag("page-has-heading-one", "no <h1>");
  page.headings.forEach((h, i) => {
    if (!h.text && !h.alt) flag("empty-heading", `<h${h.level}>`);
    if (i && h.level > page.headings[i - 1].level + 1) flag("heading-order", `h${page.headings[i - 1].level} → h${h.level}: ${h.text}`);
  });
  const zoom = page.viewport?.replace(/\s/g, "").toLowerCase() ?? "";
  const most = Number(zoom.match(/maximum-scale=([\d.]+)/)?.[1] ?? 10);
  if (/user-scalable=(no|0)/.test(zoom) || most < 2) flag("meta-viewport", page.viewport!);
  else if (most < 5) flag("meta-viewport-large", page.viewport!);
  if (/^\s*[1-9]/.test(page.metaRefresh ?? "")) flag("meta-refresh-no-exceptions", page.metaRefresh!);
  return page;
}

/** axe rules readPage() looks for. The others need a real browser. */
export const HTML_RULES = [
  "html-has-lang", "html-lang-valid", "html-xml-lang-mismatch", "aria-hidden-body", "link-name", "nested-interactive", "image-alt", "server-side-image-map", "frame-title", "frame-title-unique",
  "no-autoplay-audio", "tabindex", "accesskeys", "marquee", "blink", "valid-lang", "landmark-no-duplicate-main", "button-name", "summary-name", "empty-table-header", "area-alt", "listitem", "dlitem", "list",
  "input-image-alt", "input-button-name", "select-name", "label", "form-field-multiple-labels", "duplicate-id-aria", "document-title", "landmark-one-main", "skip-link", "page-has-heading-one", "empty-heading",
  "heading-order", "meta-viewport", "meta-viewport-large", "meta-refresh-no-exceptions",
];

/** Words in any language: spaces separate them in most, but not in Chinese, Japanese or Thai. */
export function countWords(text: string): number {
  if (!/[\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF]/.test(text)) return text ? text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  let n = 0;
  for (const part of new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)) if (part.isWordLike) n++;
  return n;
}
