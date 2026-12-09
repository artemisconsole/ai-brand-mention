import type { PitchInput } from "./adapter";
import type { LeaderboardEntry, PromptResult } from "../types";

// A self-contained demo run for the SEO/GEO proposal report. Loaded by /report?demo=trek so the live app can show a
// fully-rendered V1/V2 proposal (both agency brands) without a real pitch pipeline run. The figures are illustrative
// but internally consistent: the metrics engine computes visibility/share-of-voice/gaps from the leaderboard + results
// below exactly as it would for a real run, and the forecast is derived deterministically from the traffic baseline.

const CLIENT = "Trek Indonesia";
const PROMPTS = [
  "best volcano trekking tours in indonesia",
  "mount bromo sunrise tour operator",
  "multi-day java volcano trekking package",
  "ijen crater blue fire guided tour",
  "rinjani trekking package lombok",
  "bromo tour from surabaya",
  "indonesia adventure travel company",
  "best time to climb mount bromo",
  "guided volcano hikes java",
  "trek operator east java",
  "indonesia volcano tour packages",
  "sunrise tour mount bromo price",
];

// Where the client (ChatGPT) names Trek Indonesia, and where Google showed an AI Overview.
const CLIENT_CG = new Set([2, 6, 9]);
const OVERVIEW = new Set([0, 1, 2, 4, 5, 7, 8, 10, 11]);
// Per competitor: ChatGPT prompts that named it, and (separately) which AI Overviews mention it in their text.
const COMP: Array<{ name: string; domain: string; cg: number[]; firstCount: number; avg: number; ovText: number[] }> = [
  { name: "Indonesia Trekking", domain: "indonesiatrekking.com", cg: [0, 1, 4, 5, 7, 8, 10], firstCount: 6, avg: 1.6, ovText: [0, 5, 10] },
  { name: "Bromo Adventure", domain: "bromoadventure.com", cg: [0, 3, 5, 9, 11], firstCount: 3, avg: 2.4, ovText: [2, 11] },
  { name: "Volcano Trails", domain: "volcanotrails.id", cg: [1, 4, 7], firstCount: 1, avg: 3.1, ovText: [1, 4] },
  { name: "Summit Java", domain: "summitjava.com", cg: [3, 8, 11], firstCount: 0, avg: 3.8, ovText: [8] },
];

const entry = (name: string, idxs: number[], firstCount: number, avg: number | null): LeaderboardEntry => ({
  name, brand: name, mentionCount: idxs.length, mentionedInIndexes: idxs, firstCount, avgPosition: avg,
});
const entries: LeaderboardEntry[] = [
  entry(CLIENT, [...CLIENT_CG], 0, 4.2),
  ...COMP.map((c) => entry(c.name, c.cg, c.firstCount, c.avg)),
];

// Build each AI Overview's cited sources + the competitor names woven into its text.
const srcPool = [
  { domain: "tripadvisor.com", url: "https://www.tripadvisor.com/", title: "Tripadvisor" },
  { domain: "lonelyplanet.com", url: "https://www.lonelyplanet.com/", title: "Lonely Planet" },
  { domain: "reddit.com", url: "https://www.reddit.com/r/indonesia/", title: "Reddit" },
  { domain: "indonesiatrekking.com", url: "https://indonesiatrekking.com/", title: "Indonesia Trekking" },
];
function overviewText(idx: number): string {
  const names = COMP.filter((c) => c.ovText.includes(idx)).map((c) => c.name);
  if (CLIENT_CG.has(idx) && idx === 2) names.unshift(CLIENT);
  const lead = names.length ? `Top-rated operators include ${names.join(", ")}.` : "Several local operators run guided departures.";
  return `For "${PROMPTS[idx]}", travellers recommend booking a licensed guide in advance. ${lead}`;
}

const results: PromptResult[] = PROMPTS.map((prompt, index) => {
  const clientNamed = CLIENT_CG.has(index);
  const present = OVERVIEW.has(index);
  const r: PromptResult = {
    index, prompt,
    response: clientNamed
      ? `Good options for "${prompt}" include ${CLIENT} alongside other established local operators.`
      : `For "${prompt}", the most frequently recommended operators are the established local specialists.`,
    brandMentioned: clientNamed,
    brandCount: clientNamed ? 1 : 0,
    competitorCounts: Object.fromEntries(COMP.filter((c) => c.cg.includes(index)).map((c) => [c.name, 1])),
    location: "Indonesia",
  };
  if (present) {
    const text = overviewText(index);
    const sources = [srcPool[index % srcPool.length], srcPool[(index + 1) % srcPool.length]];
    if (index === 2) sources.push({ domain: "trekindonesia.com", url: "https://trekindonesia.com/", title: "Trek Indonesia" });
    r.aiOverview = {
      present: true,
      text,
      brandMentioned: index === 2,
      brandCount: index === 2 ? 1 : 0,
      competitorCounts: Object.fromEntries(COMP.filter((c) => c.ovText.includes(index)).map((c) => [c.name, 1])),
      sources,
    };
  }
  return r;
});

export const TREK_DEMO: PitchInput = {
  brand: CLIENT,
  brandTerms: [CLIENT, "trekindonesia"],
  subjectType: "brand",
  locations: ["Indonesia"],
  startedAt: new Date("2026-12-09T00:00:00Z").toISOString(),
  model: "gpt-5.5",
  summary: {
    totalPrompts: 12, completed: 12, failed: 0, brand: CLIENT, subjectType: "brand",
    brandMentionCount: 3, brandTotalOccurrences: 3, brandMentionRate: 0.25,
    competitors: [], model: "gpt-5.5", mock: true, mode: "brand", locations: ["Indonesia"],
  },
  leaderboard: { entries, brands: entries, totalPromptsAnalyzed: 12 },
  results,
  brandDomains: {
    [CLIENT]: "trekindonesia.com",
    "Indonesia Trekking": "indonesiatrekking.com",
    "Bromo Adventure": "bromoadventure.com",
    "Volcano Trails": "volcanotrails.id",
    "Summit Java": "summitjava.com",
  },
  copy: {
    summary:
      "Across 12 unbranded buyer prompts, Trek Indonesia appears in just one in five AI answers and is never listed first. Indonesia Trekking leads and is named first in most answers. The gap is widest on package and sunrise-tour prompts — exactly the high-intent queries that drive bookings.",
  },
  techAudit: {
    url: "trekindonesia.com", summary: "Two critical blockers limit search and LLM discovery; several medium items follow.", statusLabel: "Action required", score: 54,
    checks: [
      { label: "Indexability", status: "bad", finding: "Key tour pages are blocked by robots.txt and carry no canonical.", recommendation: "Remove the disallow and add self-referencing canonicals.", priority: "P1", impact: "SEO + GEO" },
      { label: "Structured data", status: "bad", finding: "No Product/Tour or FAQ schema, so AI engines can't parse offers.", recommendation: "Add Tour + FAQ JSON-LD to every package page.", priority: "P1", impact: "SEO + GEO" },
      { label: "Core Web Vitals", status: "warn", finding: "LCP 4.1s on mobile for the homepage hero.", recommendation: "Compress the hero image and preload it.", priority: "P2", impact: "SEO" },
      { label: "Internal linking", status: "warn", finding: "Orphaned package pages with no contextual links.", recommendation: "Add hub-and-spoke links from the topic hubs.", priority: "P2", impact: "SEO" },
      { label: "llms.txt", status: "info", finding: "No llms.txt to guide AI crawlers.", recommendation: "Publish an llms.txt pointing at the key hubs.", priority: "P3", impact: "GEO" },
      { label: "HTTPS", status: "good", finding: "Valid certificate, HTTPS enforced site-wide.", priority: "passed", impact: "SEO" },
      { label: "Mobile viewport", status: "good", finding: "Responsive, correct viewport meta.", priority: "passed", impact: "SEO" },
    ],
    model: "claude-opus-5-5",
  },
  keywordMatrix: {
    searchEngineLabel: "Google (Indonesia)",
    competitors: [
      { id: "client", name: "Trek Indonesia", shortName: "Trek Indonesia", domain: "trekindonesia.com", isClient: true },
      { id: "c1", name: "Indonesia Trekking", shortName: "Indonesia Trek.", domain: "indonesiatrekking.com", isClient: false },
      { id: "c2", name: "Bromo Adventure", shortName: "Bromo Adv.", domain: "bromoadventure.com", isClient: false },
      { id: "c3", name: "Volcano Trails", shortName: "Volcano Trails", domain: "volcanotrails.id", isClient: false },
    ],
    rows: [
      { keyword: "mount bromo sunrise tour", volume: 8100, intent: "Transactional", ranks: { client: 18, c1: 3, c2: 5, c3: 11 } },
      { keyword: "ijen crater tour package", volume: 3600, intent: "Package", ranks: { client: 24, c1: 4, c2: 7, c3: null } },
      { keyword: "java volcano trekking", volume: 2900, intent: "Commercial", ranks: { client: 9, c1: 2, c2: 6, c3: 14 } },
      { keyword: "rinjani trekking package", volume: 2400, intent: "Package", ranks: { client: null, c1: 5, c2: 8, c3: 19 } },
      { keyword: "bromo tour from surabaya", volume: 1900, intent: "Local", ranks: { client: 15, c1: 1, c2: 4, c3: 9 } },
      { keyword: "indonesia volcano guide", volume: 1300, intent: "Commercial", ranks: { client: 7, c1: 6, c2: 12, c3: null } },
    ],
    insights: [
      { title: "9 buyer keywords stranded on page 2+", body: "Trek Indonesia ranks 11–24 for high-volume package terms the competitors own on page 1." },
      { title: "Bromo cluster is the fastest win", body: "Three Bromo terms (12,900/mo) sit just below the fold — on-page work + links move them into the top 10." },
      { title: "Rinjani is a whitespace gap", body: "No ranking at all for rinjani trekking package (2,400/mo); a dedicated hub captures it outright." },
    ],
  },
  trafficAndTopics: {
    baseline: { brandedSharePct: 62, nonBrandedSharePct: 38, monthlyTrafficTotal: 1960, monthlyTrafficNonBrand: 744, totalKeywordsRanked: 210, keywordsInTop10: 28, totalAddressableDemand: 38000 },
    marketBenchmark: [
      { name: "Trek Indonesia", domain: "trekindonesia.com", isClient: true, brandedTraffic: 1216, nonBrandedTraffic: 744 },
      { name: "Indonesia Trekking", domain: "indonesiatrekking.com", isClient: false, brandedTraffic: 2100, nonBrandedTraffic: 5400 },
      { name: "Bromo Adventure", domain: "bromoadventure.com", isClient: false, brandedTraffic: 1400, nonBrandedTraffic: 3100 },
    ],
    topicClusters: [
      { priority: "P1 · Core", topic: "Mount Bromo tours", hubPath: "/bromo", keywordCount: 42, monthlyVolume: 14800, allocationPct: 34, conversionFit: "High — direct booking intent", sampleKeywords: [{ term: "mount bromo sunrise tour", volume: 8100 }, { term: "bromo tour from surabaya", volume: 1900 }] },
      { priority: "P1 · High AOV", topic: "Multi-day packages", hubPath: "/packages", keywordCount: 28, monthlyVolume: 9200, allocationPct: 28, conversionFit: "Highest AOV", sampleKeywords: [{ term: "rinjani trekking package", volume: 2400 }, { term: "ijen crater tour package", volume: 3600 }] },
      { priority: "P2 · Growth", topic: "Ijen crater", hubPath: "/ijen", keywordCount: 19, monthlyVolume: 8600, allocationPct: 22, conversionFit: "Strong", sampleKeywords: [{ term: "ijen blue fire tour", volume: 4200 }] },
      { priority: "P3 · Expand", topic: "Travel guides", hubPath: "/guides", keywordCount: 31, monthlyVolume: 5400, allocationPct: 16, conversionFit: "Top-of-funnel", sampleKeywords: [{ term: "best time to visit bromo", volume: 2600 }] },
    ],
    topicExecutionPillars: [
      { step: "01", title: "Hub pages", body: "Build a money page per cluster with schema and strong internal links." },
      { step: "02", title: "Supporting guides", body: "Fill each cluster with intent-matched guides that link up to the hub." },
      { step: "03", title: "Convert", body: "Add booking CTAs and A/B-test the enquiry path on every hub." },
    ],
    estimated: true,
  },
};
