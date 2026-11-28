import { countMentionsAny, splitList } from "./mentions";
import type { SubjectType } from "./types";

/**
 * Detects the tracked "subject" inside an AI answer. A subject is either a brand NAME (matched as text, like
 * before) or a web ADDRESS matched wherever it appears in the answer - as a bare host, a www. host, or inside a
 * full URL. The address types differ only in how much of the address has to line up:
 *
 *   rootDomain  danpal.com.au          -> the whole site: danpal.com.au and any sub-domain of it, any path
 *   subdomain   shop.danpal.com.au     -> that one host only (and its paths), not the apex, not other sub-domains
 *   subfolder   danpal.com.au/products -> the apex/www host AND a path under /products (segment-aware)
 *   exactUrl    danpal.com.au/a/b      -> that one page (scheme, www and a trailing slash are optional)
 *
 * Matching is case-insensitive and boundary-aware, so "evildanpal.com.au" never counts for "danpal.com.au" and
 * "/blogger" never counts for "/blog".
 */

export interface Subject {
  type: SubjectType;
  /** The value as entered, for display. */
  label: string;
  /** Terms used to find the subject in the businesses leaderboard (name-based), separate from text detection. */
  rankTerms: string[];
  /** Brand mode: name + aliases, matched as whole-word text. */
  terms: string[];
  /** Address modes: regex sources (built fresh with /gi per count to avoid shared lastIndex state). */
  patternSources: string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Splits a web address into a normalised host (lower-case, no scheme, no leading "www.") and its path. */
function hostAndPath(value: string): { host: string; path: string } | null {
  let v = value.trim();
  if (!v) return null;
  v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//i, ""); // strip scheme
  v = v.replace(/^www\./i, "");
  const slash = v.indexOf("/");
  let host = (slash === -1 ? v : v.slice(0, slash)).toLowerCase().replace(/\.+$/, "");
  let path = slash === -1 ? "" : v.slice(slash);
  // Drop query/fragment; they are rarely reproduced verbatim by an AI answer.
  path = path.replace(/[?#].*$/, "").replace(/\/+$/, "");
  host = host.replace(/\s+/g, "");
  if (!host.includes(".") || /\s/.test(host)) return null;
  return { host, path };
}

/** The leading "www." and scheme are optional in answers; this is the common prefix for every address pattern. */
const PREFIX = "(?:https?:\\/\\/)?(?:www\\.)?";
/** Not preceded by a char that would make this the tail of a longer host/path. */
const LEAD = "(?<![\\w.-])";
/** Not followed by a char that would make this a prefix of a longer label/segment. */
const TAIL = "(?![\\w-])";

function patternFor(type: SubjectType, value: string): string | null {
  const hp = hostAndPath(value);
  if (!hp) return null;
  const host = escapeRegExp(hp.host);
  switch (type) {
    case "rootDomain":
      // The host itself or any sub-domain of it; path ignored.
      return `${LEAD}(?:[a-z0-9-]+\\.)*${host}${TAIL}`;
    case "subdomain":
      // Exactly this host (www. allowed), path ignored.
      return `${LEAD}${PREFIX}${host}${TAIL}`;
    case "subfolder": {
      // Apex/www host AND a path that starts with the folder, segment-aware.
      if (!hp.path) return `${LEAD}${PREFIX}${host}${TAIL}`;
      return `${LEAD}${PREFIX}${host}${escapeRegExp(hp.path)}${TAIL}`;
    }
    case "exactUrl":
      // The whole address; a trailing slash is optional.
      return `${LEAD}${PREFIX}${host}${escapeRegExp(hp.path)}\\/?${TAIL}`;
    default:
      return null;
  }
}

const firstLabel = (host: string) => host.split(".")[0] ?? host;

/**
 * Builds a subject from the brand-mode inputs. `value` is the brand name or the web address; `aliasesRaw` is the
 * comma-separated aliases field (extra names for "brand", extra addresses of the same type otherwise).
 * Returns null when there is nothing usable to track (so the caller can reject the request).
 */
export function buildSubject(type: SubjectType, value: string, aliasesRaw?: string): Subject | null {
  const main = value.trim();
  if (!main) return null;
  const aliases = splitList(aliasesRaw);

  if (type === "brand") {
    const terms = [main, ...aliases].filter((t) => t.trim().length > 1);
    if (!terms.length) return null;
    return { type, label: main, rankTerms: terms, terms, patternSources: [] };
  }

  const patternSources: string[] = [];
  const rankTerms = new Set<string>();
  for (const raw of [main, ...aliases]) {
    const src = patternFor(type, raw);
    if (!src) continue;
    patternSources.push(src);
    const hp = hostAndPath(raw);
    if (hp) {
      rankTerms.add(hp.host);
      rankTerms.add(firstLabel(hp.host));
    }
  }
  if (!patternSources.length) return null;
  return { type, label: main, rankTerms: [...rankTerms], terms: [], patternSources };
}

/** How many times the subject appears in the answer text. */
export function countSubjectMentions(text: string, subject: Subject): number {
  if (!text) return 0;
  if (subject.type === "brand") return countMentionsAny(text, subject.terms);
  let total = 0;
  for (const src of subject.patternSources) {
    const matches = text.match(new RegExp(src, "gi"));
    if (matches) total += matches.length;
  }
  return total;
}
