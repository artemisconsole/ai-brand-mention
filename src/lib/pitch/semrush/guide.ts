/**
 * What to look up in Semrush for a project: the country, seed keywords by topic, and competitors to compare with. Plus
 * the links that open each report, and what the uploaded files already cover. Pure, used by the browser and the server.
 */

import { cleanDomain } from "../keywordMatrix";
import { sameSite } from "./compute";
import type { DataFileMeta } from "./types";

export interface PlanTopic {
  name: string;
  /** Searches to type into the Keyword Magic Tool, the widest one first. */
  seeds: string[];
}
/** traffic = the same kind of business, to compare visits with; topics = ranks for more, so its keywords show what to cover. */
export type CompetitorUse = "traffic" | "topics";
export interface PlanCompetitor {
  name: string;
  domain: string;
  use: CompetitorUse;
  why: string;
}
export interface SemrushPlan {
  /** Semrush's code for the country, or "" while nobody has chosen one. */
  database: string;
  topics: PlanTopic[];
  competitors: PlanCompetitor[];
  /** The client's domain also serves other businesses or locations, so its traffic isn't the client's alone. */
  sharedSite: boolean;
  /** What Claude's suggestions left out or couldn't check. */
  notes: string[];
}

export const EMPTY_PLAN: SemrushPlan = { database: "", topics: [], competitors: [], sharedSite: false, notes: [] };
/** With the client's own file and a Keyword Gap this stays within the 12 files a project can hold. */
export const MAX_TOPICS = 5;
export const MAX_COMPETITORS = 5;
const MAX_SEEDS = 8;

/** The countries Semrush has data for: ISO codes, except its own "uk". From developer.semrush.com/api/v3/seo/overview. */
export const DATABASES =
  "us uk ca ru de fr es it br au ar be ch dk fi hk ie il mx nl no pl se sg tr jp in hu af al dz ao am at az bh bd by bz bo ba bw bn bg cv kh cm cl co cr hr cy cz cd do ec eg sv ee et ge gh gr gt gy ht hn is id jm jo kz kw lv lb lt lu mg my mt mu md mn me ma mz na np nz ni ng om py pe ph pt ro sa sn rs sk si za kr lk th bs tt tn ua ae uy ve vn zm zw ly pa pk tw qa ad".split(
    " ",
  );
const regions = new Intl.DisplayNames(["en"], { type: "region" });
export const databaseName = (code: string) => regions.of(code === "uk" ? "GB" : code.toUpperCase()) ?? code;

/** A country code as Semrush writes it, or "" when it has no data for it. */
export function databaseFor(country: string): string {
  const code = country.trim().toLowerCase();
  const db = code === "gb" ? "uk" : code;
  return DATABASES.includes(db) ? db : "";
}

/** Country endings that businesses anywhere use. */
const GENERIC_TLDS = new Set(["co", "me", "tv", "io", "ai", "cc", "ly", "in"]);

/** The country a project's locations or web address name outright, or "". */
export function guessDatabase(locations: string[], domain: string): string {
  const text = ` ${locations.join(" , ").toLowerCase().replace(/viet nam/g, "vietnam").replace(/\bu\.?k\.?\b/g, "united kingdom").replace(/\b(usa|u\.s\.a?\.?)(?=\W|$)/g, "united states")} `;
  const named = DATABASES.filter((db) => new RegExp(`(^|[^\\p{L}])${databaseName(db).toLowerCase().replace(/[^\p{L} ]/gu, ".")}(?![\\p{L}])`, "u").test(text));
  if (named.length) return named.sort((a, b) => text.indexOf(databaseName(a).toLowerCase()) - text.indexOf(databaseName(b).toLowerCase()))[0];
  const tld = cleanDomain(domain).split(".").at(-1) ?? "";
  return GENERIC_TLDS.has(tld) ? "" : databaseFor(tld);
}

/**
 * What to look up for a website. An address with its own section, such as one hotel of a chain, is looked up as a
 * folder: the whole domain would count every other hotel's visits as the client's. A language or home page isn't one.
 */
export function exportTarget(website: string): { q: string; type: "domain" | "subfolder" | "url"; label: string } {
  const address = /^https?:\/\//i.test(website.trim()) ? website.trim() : `https://${website.trim()}`;
  const domain = cleanDomain(address);
  const url = URL.canParse(address) ? new URL(address) : null;
  const path = (url?.pathname ?? "").replace(/\/+$/, "");
  if (!url || !path || /^\/([a-z]{2}([-_][a-z]{2})?|home|index(\.\w+)?|(default|home)\.\w+)$/i.test(path)) return { q: domain, type: "domain", label: domain };
  const page = /\.(html?|php|aspx?|jsp)$/i.test(path);
  return { q: `${url.origin}${path}${page ? "" : "/"}`, type: page ? "url" : "subfolder", label: `${domain}${path}` };
}

const link = (path: string, params: Record<string, string>) =>
  `https://www.semrush.com/analytics/${path}/?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`;
export const positionsLink = (website: string, db: string) => {
  const t = exportTarget(website);
  return link("organic/positions", { db, q: t.q, searchType: t.type });
};
export const competitorsLink = (website: string, db: string) => {
  const t = exportTarget(website);
  return link("organic/competitors", { db, q: t.q, searchType: t.type });
};
export const keywordMagicLink = (keyword: string, db: string) => link("keywordmagic", { q: keyword, db });
export const keywordGapLink = (db: string) => link("keywordgap", { db });

export interface Coverage {
  /** The client's own Organic Positions file is here. */
  client: boolean;
  /** Domains of the plan's competitors that have an Organic Positions file. */
  competitors: string[];
  keywordLists: number;
  gap: boolean;
}

/** Which of the exports are already uploaded. */
export function coverage(files: DataFileMeta[], domain: string, plan: SemrushPlan): Coverage {
  const measured = files.filter((f) => f.kind === "positions").flatMap((f) => f.sites);
  const has = (d: string) => measured.some((s) => sameSite(s, cleanDomain(d)));
  return {
    client: has(domain),
    competitors: plan.competitors.map((c) => c.domain).filter(has),
    keywordLists: files.filter((f) => f.kind === "keywords").length,
    gap: files.some((f) => f.kind === "gap"),
  };
}

/* Editing as text: one line per topic or competitor, easy to paste into from a sheet. */

export const topicsAsText = (topics: PlanTopic[]) => topics.map((t) => `${t.name}: ${t.seeds.join(", ")}`).join("\n");
export const competitorsAsText = (list: PlanCompetitor[]) => list.map((c) => `${c.domain}, ${c.name}`).join("\n");

/** "Topic: keyword, keyword" per line. A line without a colon is a list of keywords; the first one names the topic. */
export function readTopics(text: string): PlanTopic[] {
  return text.split("\n").flatMap((l) => {
    const at = l.indexOf(":");
    const seeds = l.slice(at + 1).split(/[,;\t]/).map((s) => s.trim()).filter(Boolean);
    const name = at > 0 ? l.slice(0, at).trim() : (seeds[0] ?? "");
    return name ? [{ name, seeds: seeds.length ? seeds : [name] }] : [];
  });
}

/** "domain, name" per line, in either order. A competitor that was already there keeps its reason. */
export function readCompetitors(text: string, before: PlanCompetitor[]): PlanCompetitor[] {
  return text.split("\n").flatMap((l) => {
    const parts = l.split(/[,;\t]/).map((s) => s.trim()).filter(Boolean);
    const site = parts.find((p) => /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(p));
    if (!site) return [];
    const domain = cleanDomain(site);
    const old = before.find((c) => c.domain === domain);
    return [{ domain, name: parts.filter((p) => p !== site).join(", ") || old?.name || domain, use: old?.use ?? "traffic", why: old?.why ?? "" }];
  });
}

/** A plan from the browser or from Claude, checked value by value. The client's own site is never its competitor. */
export function coercePlan(v: unknown, clientDomain: string): SemrushPlan {
  const o = (v ?? {}) as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? (x as unknown[]) : []);
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const used = new Set<string>();
  const topics = list(o.topics).flatMap((t): PlanTopic[] => {
    const { name, seeds } = (t ?? {}) as Record<string, unknown>;
    // A keyword in two topics would be exported twice.
    const own = list(seeds).flatMap((s) => {
      const k = text(s, 80).toLowerCase();
      if (!k || used.has(k)) return [];
      used.add(k);
      return [k];
    });
    return text(name, 60) && own.length ? [{ name: text(name, 60), seeds: own.slice(0, MAX_SEEDS) }] : [];
  });
  const competitors = list(o.competitors).flatMap((c): PlanCompetitor[] => {
    const { name, domain, use, why } = (c ?? {}) as Record<string, unknown>;
    const site = cleanDomain(text(domain, 200));
    if (!/^[^\s,]+\.[a-z]{2,}$/i.test(site) || sameSite(site, cleanDomain(clientDomain))) return [];
    return [{ name: text(name, 80) || site, domain: site, use: use === "topics" ? "topics" : "traffic", why: text(why, 160) }];
  });
  return {
    database: databaseFor(text(o.database, 4)),
    topics: topics.slice(0, MAX_TOPICS),
    competitors: competitors.filter((c, i) => competitors.findIndex((x) => sameSite(x.domain, c.domain)) === i).slice(0, MAX_COMPETITORS),
    sharedSite: o.sharedSite === true,
    notes: list(o.notes).map((n) => text(n, 300)).filter(Boolean).slice(0, 5),
  };
}
