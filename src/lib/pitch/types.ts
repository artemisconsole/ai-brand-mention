// The minimal shape the ported PitchReport reads. In seo-console this is PitchDetail (a DB row with many more
// fields); the tracker builds just what the report renders, from one ChatGPT Mentions run.
import type { PitchMetrics } from "./metrics";
import type { Agency } from "./shared";

export interface Insight {
  insight: string;
  opportunities: string[];
}

export interface PitchReportData {
  metrics: PitchMetrics;
  insight: Insight;
  topSources: Array<{ domain: string; count: number }>;
  finishedAt: number;
  /** GPT-written opening summary; when absent the report computes it from the numbers. */
  summary?: string;
}

export interface PitchProfile {
  category: string;
  market: { location: string; language: string };
  countries: string[];
  languages: string[];
}

export interface PitchDetail {
  brandName: string;
  domain: string | null;
  agency: Agency;
  profile: PitchProfile;
  report: PitchReportData | null;
  /** Shown instead of the run's date. */
  dateLabel?: string;
  /** Written by a person in an imported file; whatever is absent the report writes from the numbers. */
  prose?: { summary?: string; takeaway?: string; methodology?: string };
  /** Where added data came from, e.g. "Semrush Organic Positions, 12 Dec 2026". */
  sources?: { keywordMatrix?: string; trafficAndTopics?: string };
  techAudit?: TechAudit | null;
  /** Legacy SerpApi row-per-site rankings (kept for backward compatibility with older saved runs). */
  keywordRankings?: KeywordRankings | null;
  // ===== SEO & GEO Growth Proposal (V1/V2) sections =====
  // Each is optional so GEO-only runs (and older saved runs) still render; the adapter fills deterministic
  // fallbacks when a section is absent. Shapes mirror docs/proposal-pitching-spec/schema/proposal-data.schema.json.
  /** Buyer keyword ranking matrix (client + up to 5 competitors as columns), from a Semrush paste/import. */
  keywordMatrix?: KeywordMatrix | null;
  /** Brand vs non-brand organic traffic benchmark + priority topic architecture. */
  trafficAndTopics?: TrafficAndTopics | null;
  /** Deterministic 6–12 month traffic growth forecast (Organic SEO + AI Search GEO). */
  forecast?: TrafficForecast | null;
  /** V2 4-Act sales wrapper: narrative pillars, chapter map, topic pillars, 4-workstream timeline. */
  proposalPlan?: ProposalPlan | null;
  /** V1 3-phase execution roadmap. */
  roadmap?: RoadmapPhase[] | null;
}

/** Google organic (SEO) ranking for the project's service/conversion keywords, via SerpApi. */
export interface KeywordRankRow {
  name: string;
  domain: string;
  isTarget: boolean;
  /** A known competitor (from the project), not just any site that ranks. */
  isCompetitor: boolean;
  /** Keywords where this site appears anywhere in the fetched results. */
  keywordsRanked: number;
  top3: number;
  top10: number;
  bestPosition: number | null;
  /** Average of the best position per ranked keyword. */
  avgPosition: number | null;
  /** Best position per keyword, in the keyword order (null = not ranked). */
  positions: Array<number | null>;
}
export interface KeywordRankings {
  keywords: string[];
  location: string | null;
  /** How many organic results were scanned per keyword. */
  depth: number;
  rows: KeywordRankRow[];
  mock?: boolean;
}

/** A basic technical SEO/GEO audit of the tracked website, written by Claude. */
export type TechPriority = "P1" | "P2" | "P3" | "passed";
export type TechImpact = "SEO + GEO" | "GEO" | "SEO" | "GEO + UX";
export interface TechAuditCheck {
  label: string;
  status: "good" | "warn" | "bad" | "info";
  finding: string;
  recommendation?: string;
  /** Severity bucket for the priority UI. Derived from `status` when absent (bad→P1, warn→P2, info→P3, good→passed). */
  priority?: TechPriority;
  /** What the issue affects, for the impact tag. */
  impact?: TechImpact;
}
export interface TechAudit {
  url: string;
  summary: string;
  /** Short status label shown under the gauge, e.g. "Action Required" / "Healthy". */
  statusLabel?: string;
  /** Overall readiness score 0-100. */
  score: number | null;
  checks: TechAuditCheck[];
  model?: string;
  mock?: boolean;
}

// ============================================================================
// SEO & GEO Growth Proposal section data (mirrors schema/proposal-data.schema.json)
// ============================================================================

export type BuyerIntent = "Transactional" | "Commercial" | "Package" | "Local";

/** One column of the buyer keyword matrix: the client first, then up to 5 competitors. */
export interface KeywordMatrixCompetitor {
  id: string;
  name: string;
  /** Short label for the column header (name wraps to at most ~2 lines). */
  shortName: string;
  domain: string;
  isClient: boolean;
  /** How many of the matrix keywords this column ranks for (computed). */
  rankedCount?: number;
  /** Average of this column's ranked positions (computed). */
  avgPosition?: number | null;
}
export interface KeywordMatrixRow {
  keyword: string;
  /** Searches a month; null when only the positions are known. */
  volume: number | null;
  intent: BuyerIntent;
  /** competitor.id → rank (1..depth) or null when outside the tracked depth. */
  ranks: Record<string, number | null>;
}
export interface KeywordInsight {
  title: string;
  body: string;
}
/** Buyer keyword ranking matrix (Google organic), keyword rows × client/competitor columns. */
export interface KeywordMatrix {
  searchEngineLabel: string;
  /** First entry MUST be the client (isClient: true), then the top organic competitors. */
  competitors: KeywordMatrixCompetitor[];
  rows: KeywordMatrixRow[];
  /** 3 SEO quick-win opportunity cards. */
  insights: KeywordInsight[];
  mock?: boolean;
}

export interface TrafficBaseline {
  // null = not measured
  brandedSharePct: number | null;
  nonBrandedSharePct: number | null;
  monthlyTrafficTotal: number | null;
  monthlyTrafficNonBrand: number | null;
  totalKeywordsRanked: number | null;
  keywordsInTop10: number | null;
  totalAddressableDemand: number | null;
  /** The part of that demand where the client isn't in Google's top 10 yet. Data from before this was measured has none. */
  openDemand?: number | null;
}
/** The client's organic search traffic in one country. */
export interface MarketTraffic {
  country: string;
  /** The market the keywords and the forecast are for. */
  main: boolean;
  brandedTraffic: number;
  nonBrandedTraffic: number;
  keywordsRanked: number;
  keywordsInTop10: number;
}
export interface MarketBenchmarkRow {
  name: string;
  domain: string | null;
  isClient: boolean;
  /** A computed market-average row (no favicon). */
  isBenchmarkAvg?: boolean;
  brandedTraffic: number;
  nonBrandedTraffic: number;
  /** Only the total is known: it sits in nonBrandedTraffic. */
  unsplit?: boolean;
}
export type TopicPriority = "P1 · Core" | "P1 · High AOV" | "P2 · Growth" | "P3 · Expand";
export interface TopicSampleKeyword {
  term: string;
  volume: number;
}
export interface TopicCluster {
  priority: TopicPriority;
  topic: string;
  shortLabel?: string;
  hubPath: string;
  keywordCount: number;
  monthlyVolume: number;
  /** Share of total site allocation; across clusters must sum to 100. */
  allocationPct: number;
  conversionFit: string;
  sampleKeywords: TopicSampleKeyword[];
}
export interface TopicExecutionPillar {
  step: string;
  title: string;
  body: string;
}
/** Brand vs non-brand organic traffic benchmark + priority topic architecture (AI-estimated). */
export interface TrafficAndTopics {
  baseline: TrafficBaseline;
  marketBenchmark: MarketBenchmarkRow[];
  topicClusters: TopicCluster[];
  topicExecutionPillars?: TopicExecutionPillar[];
  /** Search interest per calendar month, January first, where 1 is an average month. */
  seasonality?: number[];
  /** Organic visits in past months, oldest first ("2026-01"). */
  history?: Array<{ month: string; visits: number }>;
  /** Two or more countries compared, the main one first. */
  markets?: MarketTraffic[];
  /** The month the figures are from ("2026-12"). */
  asOf?: string;
  /** True when the traffic figures are AI estimates rather than measured (shown as a caveat). */
  estimated?: boolean;
  mock?: boolean;
}

export interface CtrTier {
  position: string;
  ctr: string;
  role: string;
}
export interface ForecastAssumptions {
  addressableVolume: number;
  targetTop10CoveragePct: number;
  blendedCtrPct: number;
  aiCaptureNote: string;
  ctrTiers: CtrTier[];
}
export interface ForecastMonth {
  label: string;
  /** Conservative, like aiSearch. */
  organic: number;
  aiSearch: number;
  /** Only in a growth forecast: the calendar month ("Jan"), visits without the work, and the optimistic total. */
  month?: string;
  baseline?: number;
  optimistic?: number;
  /** The organic part of the optimistic total. */
  optimisticOrganic?: number;
}
export interface ForecastScenario {
  /** Share of the open searches that reach page one within 12 months, and the click rate there. */
  coveragePct: number;
  ctrPct: number;
  /** New visits a month (organic + AI search) by month 12, before seasonality. */
  newVisits: number;
  /** Visits over the 12 months, and how many of them wouldn't come without the work. */
  yearTotal: number;
  yearExtra: number;
}
/** The two levels of a growth forecast: what the site gets now, plus keywords it doesn't rank for yet. */
export interface ForecastGrowth {
  conservative: ForecastScenario;
  optimistic: ForecastScenario;
  yearBaseline: number;
  seasonal: boolean;
}
export interface CommercialImpact {
  enquiryConversionRatePct: number;
  month12Enquiries: number;
  notes: string;
}
/** Deterministic 6–12 month traffic growth forecast (never LLM-invented). */
export interface TrafficForecast {
  baselineMonthly: number;
  assumptions: ForecastAssumptions;
  /** Exactly 12 months, M1..M12. */
  months: ForecastMonth[];
  commercialImpact: CommercialImpact;
  /** Absent on forecasts made with the first model (demand × reach × CTR, ignoring current traffic). */
  growth?: ForecastGrowth;
}

export interface NarrativePillar {
  act: string;
  subtitle: string;
  headlineStat: string;
  body: string;
}
export interface ChapterMapItem {
  num: string;
  title: string;
  tagline: string;
  pages: string;
}
export type TimelineAccent = "primary" | "secondary" | "ai" | "positive";
export interface TimelinePhase {
  id: string;
  label: string;
  range: string;
  focus: string;
}
export interface TimelineTrack {
  name: string;
  tag: string;
  accent: TimelineAccent;
  /** Exactly 4 cells, one per phase. */
  cells: string[];
}
export interface TimelineMilestone {
  month: string;
  title: string;
  detail: string;
}
export interface WorkstreamTimeline {
  phases: TimelinePhase[];
  tracks: TimelineTrack[];
  milestones: TimelineMilestone[];
}
/** V1 3-phase execution roadmap (90-day style). */
export interface RoadmapPhase {
  phase: string;
  timeframe: string;
  title: string;
  deliverables: string[];
}
/** V2 4-Act sales proposal wrapper (narrative pillars, chapter map, topic pillars, 4-workstream timeline). */
export interface ProposalPlan {
  version?: string;
  headline?: string;
  subheadline?: string;
  /** Exactly 3 narrative pillars for the cover page. */
  pillars: NarrativePillar[];
  /** 4-part chapter map for the cover page. */
  chapters?: ChapterMapItem[];
  /** 3 "how we turn topic demand into bookings" pillars. */
  topicExecutionPillars?: TopicExecutionPillar[];
  workstreamTimeline?: WorkstreamTimeline;
}
