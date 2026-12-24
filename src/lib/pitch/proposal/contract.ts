/**
 * What a proposal template is given: one plain object, the same for every template. proposalFromPitchDetail fills it
 * from a run, an imported file and any Semrush data. The shape started from schema/proposal-data.schema.json.
 */

import type { ForecastGrowth, MarketTraffic } from "../types";

export interface ProposalMeta {
  clientName: string;
  clientMonogram?: string;
  domain: string;
  market: string;
  industry: string;
  reportDate: string;
  reportTitle: string;
  promptCount: number;
  /** Real answers per engine: what every percentage and "x of y" in the report is out of. */
  engines: Array<{ id: string; name: string; answersCount: number }>;
}
export interface ProposalKpi {
  label: string;
  value: string;
  delta: string;
  tone?: string;
  /** Names the text fields of this card, so an edit stays with its figure when other cards come or go. */
  id?: string;
}
export interface ProposalExecutive {
  summary?: string;
  keyTakeaway: string;
  kpis: ProposalKpi[];
}
export interface ProposalCompetitor {
  name: string;
  domain: string;
  isClient: boolean;
  role: string;
  visibilityPct: number;
  sovPct: number;
  chatgptCount: number;
  googleAiCount: number;
  listedFirst: number;
}
export interface ProposalGeoSnapshot {
  /** The client's place among all brands named, which can be lower than the rows shown. */
  clientRank?: number;
  totalMentions: number;
  totalBrandsNamed: number;
  competitorOpportunityNote: string;
  competitors: ProposalCompetitor[];
}
export interface ProposalNamedBrand {
  name: string;
  domain: string;
}
export interface ProposalGap {
  query: string;
  /** null = that engine gave no answer to this prompt. */
  chatgptCited: boolean | null;
  googleAiCited: boolean | null;
  namedInstead: Array<ProposalNamedBrand | string>;
  extraCount: number;
  coveragePct: number;
}
export interface ProposalCitationSource {
  domain: string;
  answersCount: number;
  category: string;
  isClient: boolean;
}
export interface ProposalOpportunity {
  title: string;
  description: string;
}
export interface ProposalPromptGaps {
  gaps: ProposalGap[];
  citationSources: ProposalCitationSource[];
  opportunities: ProposalOpportunity[];
}
export interface ProposalKmCompetitor {
  id: string;
  name: string;
  shortName: string;
  domain: string;
  isClient: boolean;
}
export interface ProposalKmRow {
  keyword: string;
  volume: number | null;
  intent: string;
  ranks: Record<string, number | null>;
}
export interface ProposalKeywordMatrix {
  searchEngineLabel: string;
  competitors: ProposalKmCompetitor[];
  rows: ProposalKmRow[];
  insights: Array<{ title: string; body: string }>;
}
export interface ProposalBaseline {
  brandedSharePct: number | null;
  monthlyTrafficTotal?: number | null;
  monthlyTrafficNonBrand: number | null;
  totalKeywordsRanked: number | null;
  keywordsInTop10: number | null;
}
export interface ProposalBenchmarkRow {
  name: string;
  domain: string | null;
  isClient: boolean;
  isBenchmarkAvg?: boolean;
  brandedTraffic: number;
  nonBrandedTraffic: number;
  /** Only the total is known: it sits in nonBrandedTraffic and is drawn without a split. */
  unsplit?: boolean;
}
export interface ProposalTopicCluster {
  priority: string;
  topic: string;
  shortLabel?: string;
  hubPath: string;
  keywordCount: number;
  monthlyVolume: number;
  allocationPct: number;
  conversionFit: string;
  sampleKeywords: Array<{ term: string; volume: number }>;
}
export interface ProposalTrafficAndTopics {
  baseline: ProposalBaseline;
  marketBenchmark: ProposalBenchmarkRow[];
  topicClusters: ProposalTopicCluster[];
  /** The client's traffic per country, main market first. Only with two or more. */
  markets?: MarketTraffic[];
  /** The figures are a model's estimate, not measured: every card that shows them says so. */
  estimated?: boolean;
}
export interface ProposalForecastMonth {
  label: string;
  organic: number;
  aiSearch: number;
  month?: string;
  baseline?: number;
  optimistic?: number;
}
export interface ProposalForecastPhase {
  kicker: string;
  text: string;
}
export interface ProposalForecast {
  baselineMonthly: number;
  assumptions: {
    addressableVolume: number;
    targetTop10CoveragePct: number;
    blendedCtrPct: number;
    aiCaptureNote: string;
    ctrTiers: Array<{ position: string; ctr: string; role: string }>;
  };
  months: ProposalForecastMonth[];
  commercialImpact: {
    enquiryConversionRatePct: number;
    month12Enquiries: number;
    notes: string;
  };
  phases: ProposalForecastPhase[];
  estimated?: boolean;
  /** Two levels on top of current traffic. Absent on forecasts made with the first model. */
  growth?: ForecastGrowth;
}
export interface ProposalAuditIssue {
  priority: "P1" | "P2" | "P3";
  title: string;
  impact: string;
  finding: string;
  fix: string;
}
export interface ProposalTechnicalAudit {
  score: number | null;
  statusLabel: string;
  summary: string;
  issues: ProposalAuditIssue[];
  passedChecks: Array<{ title: string; detail: string }>;
}
export interface ProposalMethodology {
  text: string;
  dataSourceCredit: string;
}
export interface ProposalData {
  meta: ProposalMeta;
  executive: ProposalExecutive;
  // null = nobody has measured this yet. A template leaves the section out, or asks for the data in the Studio.
  geoSnapshot: ProposalGeoSnapshot | null;
  promptGaps: ProposalPromptGaps | null;
  keywordMatrix: ProposalKeywordMatrix | null;
  trafficAndTopics: ProposalTrafficAndTopics | null;
  forecast: ProposalForecast | null;
  technicalAudit: ProposalTechnicalAudit | null;
  methodology: ProposalMethodology;
  roadmap: ProposalRoadmapPhase[];
  plan: ProposalPlanCopy;
}
export interface ProposalRoadmapPhase {
  phase: string;
  timeframe: string;
  title: string;
  deliverables: string[];
}
export interface ProposalPlanCopy {
  headline: string;
  subheadline: string;
  pillars: Array<{ act: string; subtitle: string; headlineStat: string; body: string }>;
  chapters: Array<{ num: string; title: string; tagline: string; pages: string }>;
  topicExecutionPillars: Array<{ step: string; title: string; body: string }>;
  workstreamTimeline: {
    phases: Array<{ id?: string; label: string; range: string; focus: string }>;
    tracks: Array<{ name: string; tag: string; accent: string; cells: string[] }>;
    milestones: Array<{ month: string; title: string; detail: string }>;
  };
}
