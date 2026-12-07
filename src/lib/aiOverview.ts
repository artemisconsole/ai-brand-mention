import { getSharedRotator, hasServerApiKeys } from "./serpKeyPool";
import { flattenTextBlocks, mapReferences } from "./tracking/serpapi";

/**
 * Google AI Overview for a query, via SerpApi, as a second "engine" for Proposal Pitching: the overview text (to
 * count brand mentions) and the sites it cites (for "Where AI gets its answers"). Uses the visitor's SerpApi key
 * when given, otherwise the server key pool. Reuses the same parsing as the Brand Mentions tab.
 */
export interface OverviewSource {
  domain: string;
  url: string;
  title: string | null;
}
export interface AiOverviewResult {
  present: boolean;
  text: string;
  sources: OverviewSource[];
  serpCredits: number;
}

const BASE_URL = "https://serpapi.com/search.json";

/** True when an AI Overview can be fetched: a visitor key, or server keys. */
export function serpConfigured(userKey?: string): boolean {
  return !!userKey?.trim() || hasServerApiKeys();
}

async function serpGet(params: Record<string, string>, apiKey: string): Promise<Record<string, unknown>> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) query.set(k, v);
  query.set("api_key", apiKey);
  const res = await fetch(`${BASE_URL}?${query.toString()}`);
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const error = typeof body.error === "string" ? body.error : undefined;
  if (error && /hasn't returned any results/i.test(error)) return {};
  if (res.status === 401 || res.status === 403 || res.status === 429 || error) throw new Error(`SerpApi: ${error ?? `HTTP ${res.status}`}`);
  return body;
}

type OverviewBlock = { text_blocks?: Parameters<typeof flattenTextBlocks>[0]; references?: Parameters<typeof mapReferences>[0]; page_token?: string };

function toSources(refs: ReturnType<typeof mapReferences>): OverviewSource[] {
  const seen = new Set<string>();
  const out: OverviewSource[] = [];
  for (const r of refs) {
    const key = r.link.replace(/[#?].*$/, "").replace(/\/$/, "");
    if (!r.link || seen.has(key)) continue;
    seen.add(key);
    out.push({ domain: r.domain, url: r.link, title: r.title || r.source || r.domain || null });
    if (out.length >= 20) break;
  }
  return out;
}

async function fetchWithKey(query: string, country: string, language: string, apiKey: string): Promise<AiOverviewResult> {
  // The AI Overview is inline on the Google results page, or behind a page_token redeemed with a second call.
  const page = (await serpGet({ engine: "google", q: query, gl: country, hl: language }, apiKey)) as { ai_overview?: OverviewBlock };
  let overview = page.ai_overview;
  let credits = 1;
  if (overview?.page_token && !overview.text_blocks?.length) {
    const full = (await serpGet({ engine: "google_ai_overview", page_token: overview.page_token }, apiKey)) as { ai_overview?: OverviewBlock };
    overview = full.ai_overview;
    credits++;
  }
  const text = flattenTextBlocks(overview?.text_blocks);
  return { present: text.length > 0, text, sources: toSources(mapReferences(overview?.references)), serpCredits: credits };
}

export async function fetchAiOverview(query: string, opts: { serpApiKey?: string; country?: string; language?: string } = {}): Promise<AiOverviewResult> {
  const country = (opts.country || "us").toLowerCase();
  const language = (opts.language || "en").toLowerCase();
  const userKey = opts.serpApiKey?.trim();
  if (userKey) return fetchWithKey(query, country, language, userKey);
  if (!hasServerApiKeys()) return { present: false, text: "", sources: [], serpCredits: 0 };
  return getSharedRotator().run((key) => fetchWithKey(query, country, language, key));
}

// Directories, marketplaces and social/reference sites that are never a brand's own official website.
const NON_OFFICIAL =
  /(?:^|\.)(facebook|instagram|linkedin|twitter|x|youtube|tiktok|threads|pinterest|reddit|wikipedia|wikimedia|fandom|crunchbase|bloomberg|reuters|forbes|zoominfo|dnb|yelp|tripadvisor|booking|agoda|expedia|trivago|amazon|alibaba|aliexpress|made-in-china|globalsources|glassdoor|indeed|yellowpages|europages|google|googleusercontent|maps|apple|play\.google|vietnamcredit|vietstock|cafef|cophieu68|hsx|hnx|tradingview|opencorporates)\.[a-z.]+$/i;

function hostFrom(link: string): string | null {
  try {
    return new URL(link).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

async function findSiteWithKey(name: string, country: string, language: string, apiKey: string): Promise<string | null> {
  const page = (await serpGet({ engine: "google", q: `${name} official website`, gl: country, hl: language, num: "10" }, apiKey)) as {
    knowledge_graph?: { website?: string };
    organic_results?: Array<{ link?: string }>;
  };
  const kg = page.knowledge_graph?.website ? hostFrom(page.knowledge_graph.website) : null;
  if (kg && !NON_OFFICIAL.test(kg)) return kg;
  for (const r of page.organic_results ?? []) {
    const h = r.link ? hostFrom(r.link) : null;
    if (h && !NON_OFFICIAL.test(h)) return h;
  }
  return null;
}

export interface OrganicResult {
  position: number;
  domain: string;
  link: string;
  title: string | null;
}

async function organicWithKey(query: string, country: string, language: string, apiKey: string): Promise<OrganicResult[]> {
  const page = (await serpGet({ engine: "google", q: query, gl: country, hl: language, num: "100" }, apiKey)) as {
    organic_results?: Array<{ position?: number; link?: string; title?: string }>;
  };
  const out: OrganicResult[] = [];
  for (const r of page.organic_results ?? []) {
    const d = r.link ? hostFrom(r.link) : null;
    if (d && typeof r.position === "number") out.push({ position: r.position, domain: d, link: r.link!, title: r.title ?? null });
  }
  return out;
}

/** Google organic (SEO) results for a query via SerpApi (up to ~100). One SerpApi credit per call. */
export async function serpOrganic(query: string, opts: { serpApiKey?: string; country?: string; language?: string } = {}): Promise<OrganicResult[]> {
  const country = (opts.country || "us").toLowerCase();
  const language = (opts.language || "en").toLowerCase();
  const userKey = opts.serpApiKey?.trim();
  try {
    if (userKey) return await organicWithKey(query, country, language, userKey);
    if (!hasServerApiKeys()) return [];
    return await getSharedRotator().run((key) => organicWithKey(query, country, language, key));
  } catch {
    return [];
  }
}

/** Find a brand's official website domain via SerpApi (knowledge-graph website, else the first non-directory organic
 * result). One SerpApi credit per call. Returns null when nothing suitable is found or SerpApi isn't configured. */
export async function findOfficialSite(name: string, opts: { serpApiKey?: string; country?: string; language?: string } = {}): Promise<string | null> {
  const country = (opts.country || "us").toLowerCase();
  const language = (opts.language || "en").toLowerCase();
  const userKey = opts.serpApiKey?.trim();
  try {
    if (userKey) return await findSiteWithKey(name, country, language, userKey);
    if (!hasServerApiKeys()) return null;
    return await getSharedRotator().run((key) => findSiteWithKey(name, country, language, key));
  } catch {
    return null;
  }
}

const MOCK_SITES = ["tripadvisor.com", "booking.com", "lonelyplanet.com", "agoda.com", "vinpearl.com", "reddit.com", "theculturetrip.com"];

/** A stand-in AI Overview for mock mode, so the two-engine report can be seen without a SerpApi key. */
export function mockAiOverview(query: string, brand: string, competitors: string[], idx: number): AiOverviewResult {
  // Google shows no AI Overview for roughly a quarter of prompts.
  if (idx % 4 === 0) return { present: false, text: "", sources: [], serpCredits: 1 };
  const includeBrand = idx % 3 !== 0;
  const named = [...(includeBrand ? [brand] : []), ...competitors.slice(0, 2 + (idx % 2))].filter(Boolean);
  const text = `For ${query}, travellers often consider ${named.join(", ")}.` + (includeBrand ? ` ${brand} stands out for its location and guest reviews.` : "");
  const sources = Array.from({ length: 3 + (idx % 3) }, (_, i) => {
    const d = MOCK_SITES[(idx + i) % MOCK_SITES.length];
    return { domain: d, url: `https://www.${d}/${encodeURIComponent(query.toLowerCase().replace(/\s+/g, "-"))}-${i}`, title: d };
  });
  return { present: true, text, sources, serpCredits: 2 };
}
