import { createChatCompletion } from "../execute";
import { isMockMode } from "../openai";
import { cleanDomain } from "./keywordMatrix";
import type {
  MarketBenchmarkRow,
  TopicCluster,
  TopicExecutionPillar,
  TopicPriority,
  TrafficAndTopics,
  TrafficBaseline,
} from "./types";

const MODEL = process.env.PITCH_TRAFFIC_MODEL?.trim() || "gpt-5.5";

export interface TrafficTopicsCompetitor {
  name: string;
  domain: string | null;
}

export interface TrafficTopicsKeyword {
  keyword: string;
  volume: number;
  intent?: string;
}

export interface TrafficTopicsInput {
  brand: string;
  domain: string | null;
  /** Short descriptor of what the business sells, e.g. "adventure travel operator in Indonesia". */
  category?: string;
  location?: string;
  competitors: TrafficTopicsCompetitor[];
  /** A sample of real ranked keywords (from the Semrush matrix) to ground the estimate. */
  keywords?: TrafficTopicsKeyword[];
}

const VALID_PRIORITIES: TopicPriority[] = ["P1 · Core", "P1 · High AOV", "P2 · Growth", "P3 · Expand"];

/** No key, or the stub key, means we return deterministic mock data instead of calling the model. */
export function trafficTopicsMock(userKey?: string): boolean {
  return isMockMode(userKey);
}

// ---------------------------------------------------------------------------
// Deterministic normalisation — the model proposes, these helpers enforce the
// data invariants the report relies on (allocations sum to 100, cluster volumes
// sum to the addressable demand) so the figures are always internally consistent.
// ---------------------------------------------------------------------------

/** Round a list of non-negative weights to integers that sum to exactly `target` (largest remainder). */
function distributeToTarget(weights: number[], target: number): number[] {
  const safe = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const total = safe.reduce((a, b) => a + b, 0);
  if (total <= 0 || target <= 0) return safe.map(() => 0);
  const raw = safe.map((w) => (w / total) * target);
  const floors = raw.map((r) => Math.floor(r));
  let remainder = target - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);
  const out = [...floors];
  for (let k = 0; k < order.length && remainder > 0; k++, remainder--) out[order[k].i] += 1;
  return out;
}

function toInt(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[^0-9.-]/g, "")) : NaN;
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function toStr(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function coercePriority(value: unknown, index: number): TopicPriority {
  const s = toStr(value);
  const hit = VALID_PRIORITIES.find((p) => p.toLowerCase() === s.toLowerCase());
  if (hit) return hit;
  // Derive a sensible default from position when the model returns something off-list.
  return VALID_PRIORITIES[Math.min(index, VALID_PRIORITIES.length - 1)];
}

/** Take the model's raw object and force every invariant the report depends on. */
export function normaliseTrafficTopics(raw: unknown, input: TrafficTopicsInput): TrafficAndTopics {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  // --- Baseline -------------------------------------------------------------
  const b = (obj.baseline && typeof obj.baseline === "object" ? obj.baseline : {}) as Record<string, unknown>;
  const brandedSharePct = Math.max(0, Math.min(100, toInt(b.brandedSharePct, 35)));
  const monthlyTrafficTotal = Math.max(0, toInt(b.monthlyTrafficTotal, 0));
  const nonBrandedSharePct = 100 - brandedSharePct;
  const baseline = {
    brandedSharePct,
    nonBrandedSharePct,
    monthlyTrafficTotal,
    monthlyTrafficNonBrand: Math.round((monthlyTrafficTotal * nonBrandedSharePct) / 100),
    totalKeywordsRanked: Math.max(0, toInt(b.totalKeywordsRanked, 0)),
    keywordsInTop10: Math.max(0, toInt(b.keywordsInTop10, 0)),
    totalAddressableDemand: Math.max(0, toInt(b.totalAddressableDemand, 0)),
  } satisfies TrafficBaseline;

  // --- Market benchmark -----------------------------------------------------
  const benchRaw = Array.isArray(obj.marketBenchmark) ? obj.marketBenchmark : [];
  const clientDomain = cleanDomain(input.domain || "");
  const rows: MarketBenchmarkRow[] = benchRaw
    .map((r) => {
      const row = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
      const domain = cleanDomain(toStr(row.domain)) || null;
      const name = toStr(row.name, domain || "Competitor");
      const isClient =
        row.isClient === true || (!!clientDomain && !!domain && domain === clientDomain) || name === input.brand;
      return {
        name,
        domain,
        isClient,
        brandedTraffic: Math.max(0, toInt(row.brandedTraffic, 0)),
        nonBrandedTraffic: Math.max(0, toInt(row.nonBrandedTraffic, 0)),
      } satisfies MarketBenchmarkRow;
    })
    .filter((r) => r.name);

  // Guarantee a client row exists and carries the baseline figures.
  if (!rows.some((r) => r.isClient)) {
    rows.unshift({
      name: input.brand,
      domain: clientDomain || null,
      isClient: true,
      brandedTraffic: Math.round((monthlyTrafficTotal * brandedSharePct) / 100),
      nonBrandedTraffic: baseline.monthlyTrafficNonBrand,
    });
  }
  // Client first, then competitors by total traffic.
  rows.sort((a, b2) => {
    if (a.isClient !== b2.isClient) return a.isClient ? -1 : 1;
    return b2.brandedTraffic + b2.nonBrandedTraffic - (a.brandedTraffic + a.nonBrandedTraffic);
  });

  // Append a computed market-average row (competitors only).
  const competitors = rows.filter((r) => !r.isClient && !r.isBenchmarkAvg);
  if (competitors.length) {
    const avgBranded = Math.round(competitors.reduce((s, r) => s + r.brandedTraffic, 0) / competitors.length);
    const avgNon = Math.round(competitors.reduce((s, r) => s + r.nonBrandedTraffic, 0) / competitors.length);
    rows.push({
      name: "Market average",
      domain: null,
      isClient: false,
      isBenchmarkAvg: true,
      brandedTraffic: avgBranded,
      nonBrandedTraffic: avgNon,
    });
  }

  // --- Topic clusters -------------------------------------------------------
  const clustersRaw = Array.isArray(obj.topicClusters) ? obj.topicClusters : [];
  const draft = clustersRaw.map((c, i) => {
    const row = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
    const sampleRaw = Array.isArray(row.sampleKeywords) ? row.sampleKeywords : [];
    return {
      priority: coercePriority(row.priority, i),
      topic: toStr(row.topic, `Topic ${i + 1}`),
      hubPath: toStr(row.hubPath, "/"),
      keywordCount: Math.max(1, toInt(row.keywordCount, 1)),
      _volumeWeight: Math.max(0, toInt(row.monthlyVolume, 0)),
      allocationPct: 0,
      conversionFit: toStr(row.conversionFit, "—"),
      sampleKeywords: sampleRaw
        .map((s) => {
          const kw = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
          return { term: toStr(kw.term), volume: Math.max(0, toInt(kw.volume, 0)) };
        })
        .filter((s) => s.term)
        .slice(0, 6),
    };
  });

  // Volumes must sum to the addressable demand; allocations must sum to 100.
  const volumes = distributeToTarget(
    draft.map((d) => d._volumeWeight),
    baseline.totalAddressableDemand
  );
  const allocations = distributeToTarget(
    draft.map((d) => d._volumeWeight),
    100
  );
  const topicClusters: TopicCluster[] = draft.map((d, i) => ({
    priority: d.priority,
    topic: d.topic,
    hubPath: d.hubPath,
    keywordCount: d.keywordCount,
    monthlyVolume: volumes[i],
    allocationPct: allocations[i],
    conversionFit: d.conversionFit,
    sampleKeywords: d.sampleKeywords,
  }));

  // --- Execution pillars ----------------------------------------------------
  const pillarsRaw = Array.isArray(obj.topicExecutionPillars) ? obj.topicExecutionPillars : [];
  const topicExecutionPillars: TopicExecutionPillar[] = pillarsRaw
    .map((p, i) => {
      const row = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      return {
        step: toStr(row.step, String(i + 1).padStart(2, "0")),
        title: toStr(row.title),
        body: toStr(row.body),
      };
    })
    .filter((p) => p.title && p.body);

  return {
    baseline,
    marketBenchmark: rows,
    topicClusters,
    topicExecutionPillars: topicExecutionPillars.length ? topicExecutionPillars : undefined,
    estimated: true,
  };
}

// ---------------------------------------------------------------------------
// Model call
// ---------------------------------------------------------------------------

function buildPrompt(input: TrafficTopicsInput): string {
  const comps = input.competitors
    .filter((c) => c.name || c.domain)
    .map((c) => `- ${c.name || c.domain}${c.domain ? ` (${cleanDomain(c.domain)})` : ""}`)
    .join("\n");
  const sample = (input.keywords ?? [])
    .slice(0, 40)
    .map((k) => `- ${k.keyword} — ${k.volume}/mo${k.intent ? ` [${k.intent}]` : ""}`)
    .join("\n");

  return [
    `Client brand: ${input.brand}`,
    input.domain ? `Client domain: ${cleanDomain(input.domain)}` : "",
    input.category ? `Business: ${input.category}` : "",
    input.location ? `Primary market: ${input.location}` : "",
    "",
    "Competitors:",
    comps || "- (none supplied)",
    "",
    sample ? "Sample of the client's currently ranked keywords (organic, monthly search volume):\n" + sample : "",
    "",
    "Estimate an organic traffic benchmark and a priority topic architecture. Return JSON with exactly these keys:",
    `- "baseline": { "brandedSharePct": int 0-100, "monthlyTrafficTotal": int (est. monthly organic sessions), "totalKeywordsRanked": int, "keywordsInTop10": int, "totalAddressableDemand": int (total non-brand monthly search volume the client could realistically target) }`,
    `- "marketBenchmark": array of one row per player INCLUDING the client, each { "name": string, "domain": string, "isClient": bool, "brandedTraffic": int, "nonBrandedTraffic": int } — monthly organic sessions split into branded vs non-branded.`,
    `- "topicClusters": 4 to 6 rows, each { "priority": one of ["P1 · Core","P1 · High AOV","P2 · Growth","P3 · Expand"], "topic": string, "hubPath": url path like "/tours/komodo", "keywordCount": int, "monthlyVolume": int, "conversionFit": one short phrase, "sampleKeywords": array of up to 6 { "term": string, "volume": int } }. The sum of all monthlyVolume must equal baseline.totalAddressableDemand.`,
    `- "topicExecutionPillars": 3 to 4 rows { "step": "01", "title": string, "body": one or two sentences } describing how the topic hubs get built and interlinked.`,
    "",
    "All traffic figures are estimates. Use only the brands and keywords given; do not invent competitors. Reply with JSON only, no prose.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** AI-estimated brand/non-brand traffic benchmark + priority topic architecture. */
export async function buildTrafficTopics(
  input: TrafficTopicsInput,
  openaiKey?: string
): Promise<TrafficAndTopics> {
  if (trafficTopicsMock(openaiKey)) return { ...mockTrafficTopics(input), mock: true };

  try {
    const completion = await createChatCompletion(
      {
        model: MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are a senior SEO strategist producing a client-facing organic-growth proposal. " +
              "You estimate realistic traffic and search-demand figures from the brands and keywords given. " +
              "Never invent competitors or keywords beyond those supplied. Reply with JSON only.",
          },
          { role: "user", content: buildPrompt(input) },
        ],
        response_format: { type: "json_object" },
        max_tokens: 3000,
      },
      openaiKey
    );
    const parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}") as unknown;
    return normaliseTrafficTopics(parsed, input);
  } catch {
    return { ...mockTrafficTopics(input), mock: true };
  }
}

// ---------------------------------------------------------------------------
// Mock — deterministic, invariant-clean sample used without a key or on error.
// ---------------------------------------------------------------------------

export function mockTrafficTopics(input: TrafficTopicsInput): TrafficAndTopics {
  const raw = {
    baseline: {
      brandedSharePct: 38,
      monthlyTrafficTotal: 1200,
      totalKeywordsRanked: 420,
      keywordsInTop10: 46,
      totalAddressableDemand: 38000,
    },
    marketBenchmark: [
      { name: input.brand, domain: cleanDomain(input.domain || "") || "client.com", isClient: true, brandedTraffic: 456, nonBrandedTraffic: 744 },
      ...input.competitors.slice(0, 4).map((c, i) => ({
        name: c.name || c.domain || `Competitor ${i + 1}`,
        domain: cleanDomain(c.domain || "") || null,
        isClient: false,
        brandedTraffic: 900 - i * 140,
        nonBrandedTraffic: 3200 - i * 520,
      })),
    ],
    topicClusters: [
      { priority: "P1 · Core", topic: "Flagship tours & packages", hubPath: "/tours", keywordCount: 42, monthlyVolume: 14200, conversionFit: "High — bottom funnel", sampleKeywords: [ { term: "komodo tour package", volume: 2900 }, { term: "flores island tour", volume: 1600 } ] },
      { priority: "P1 · High AOV", topic: "Multi-day & private trips", hubPath: "/private", keywordCount: 28, monthlyVolume: 8600, conversionFit: "High value — longer stays", sampleKeywords: [ { term: "private komodo boat trip", volume: 880 }, { term: "liveaboard komodo", volume: 1300 } ] },
      { priority: "P2 · Growth", topic: "Destination guides", hubPath: "/guides", keywordCount: 55, monthlyVolume: 9800, conversionFit: "Mid funnel — research", sampleKeywords: [ { term: "best time to visit komodo", volume: 2400 }, { term: "flores itinerary", volume: 1100 } ] },
      { priority: "P3 · Expand", topic: "Practical travel info", hubPath: "/info", keywordCount: 33, monthlyVolume: 5400, conversionFit: "Top funnel — awareness", sampleKeywords: [ { term: "komodo national park fee", volume: 1900 }, { term: "labuan bajo airport", volume: 720 } ] },
    ],
    topicExecutionPillars: [
      { step: "01", title: "Build the hub", body: "Create a pillar page per P1 cluster with clear commercial intent and internal links to every supporting sub-page." },
      { step: "02", title: "Fill the cluster", body: "Publish supporting guides that answer the research-stage queries and link up to the money page." },
      { step: "03", title: "Interlink & refresh", body: "Connect clusters, add schema and refresh quarterly so both Google and AI engines keep citing the hubs." },
    ],
  };
  return normaliseTrafficTopics(raw, input);
}
