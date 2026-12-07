/**
 * "market" ranks every business ChatGPT recommends (segmented by location); "brand" measures how often
 * one brand gets recommended, alongside the same per-location breakdown.
 */
export type AnalysisMode = "market" | "brand";

/**
 * What the brand-mode run tracks. "brand" matches a name in the answer text (as before); the others match a
 * web address wherever it appears in the answer - a whole site ("rootDomain", subdomains included), one host
 * only ("subdomain"), a section of a site ("subfolder"), or one page ("exactUrl").
 */
export type SubjectType = "brand" | "rootDomain" | "subdomain" | "subfolder" | "exactUrl";
export const SUBJECT_TYPES: SubjectType[] = ["brand", "rootDomain", "subdomain", "subfolder", "exactUrl"];

export const SUBJECT_TYPE_LABEL: Record<SubjectType, string> = {
  brand: "Brand name",
  rootDomain: "Root domain",
  subdomain: "Sub-domain",
  subfolder: "Sub-folder",
  exactUrl: "Exact URL",
};

/** Per subject type: the value field's label, its placeholder, and the aliases field's label/placeholder. */
export const SUBJECT_FIELD: Record<SubjectType, { label: string; placeholder: string; aliasLabel: string; aliasPlaceholder: string }> = {
  brand: {
    label: "Your brand name",
    placeholder: "e.g. Danpal Australia",
    aliasLabel: "Brand aliases",
    aliasPlaceholder: "comma-separated, e.g. Danpal, Danpalon",
  },
  rootDomain: {
    label: "Root domain",
    placeholder: "e.g. danpal.com.au",
    aliasLabel: "Other domains that also count",
    aliasPlaceholder: "comma-separated, e.g. danpal.com",
  },
  subdomain: {
    label: "Sub-domain",
    placeholder: "e.g. shop.danpal.com.au",
    aliasLabel: "Other sub-domains that also count",
    aliasPlaceholder: "comma-separated, e.g. blog.danpal.com.au",
  },
  subfolder: {
    label: "Sub-folder",
    placeholder: "e.g. danpal.com.au/products",
    aliasLabel: "Other sub-folders that also count",
    aliasPlaceholder: "comma-separated, e.g. danpal.com.au/blog",
  },
  exactUrl: {
    label: "Exact URL",
    placeholder: "e.g. danpal.com.au/products/polycarbonate-panels",
    aliasLabel: "Other URLs that also count",
    aliasPlaceholder: "comma-separated, full page URLs",
  },
};

export interface AnalyzeRequestBody {
  mode?: AnalysisMode;
  seedPrompt: string;
  /** Required in brand mode only: the brand name, or the web address to track (see subjectType). */
  brand?: string;
  /** What `brand` means. Absent = "brand" (a name), for backward compatibility. */
  subjectType?: SubjectType;
  brandAliases?: string;
  competitors?: string;
  /** Total prompts for the run, split evenly across the locations. */
  variationCount?: number;
  /** Exact prompts to run (a project's chosen buyer questions); when set, no variations are generated. */
  prompts?: string[];
  model?: string;
  /** Each location gets its own set of prompts and its own leaderboard. */
  locations?: string[];
  /** Also pull Google Local & Maps results for each location to compare against. */
  compareLocal?: boolean;
  localSearchQuery?: string;
  /** Bring-your-own key: used only for this request, never logged or persisted server-side. */
  openaiApiKey?: string;
  /** Bring-your-own key: used only for this request, never logged or persisted server-side. */
  serpApiKey?: string;
  /** Bring-your-own Claude key, for the technical website audit. Used only for this request. */
  anthropicApiKey?: string;
}

/** The Google AI Overview answer for a prompt (second engine, via SerpApi). Absent when no SerpApi key is used. */
export interface AiOverviewAnswer {
  /** Whether Google returned an AI Overview for this prompt at all. */
  present: boolean;
  text: string;
  brandMentioned: boolean;
  brandCount: number;
  competitorCounts: Record<string, number>;
  /** Sites the overview cited, for "Where AI gets its answers". */
  sources: Array<{ domain: string; url: string; title: string | null }>;
}

export interface PromptResult {
  index: number;
  prompt: string;
  response: string;
  brandMentioned: boolean;
  brandCount: number;
  competitorCounts: Record<string, number>;
  /** The location this prompt was generated for ("" when the run isn't split by location). */
  location: string;
  /** Google AI Overview answer for the same prompt (brand mode + SerpApi only). */
  aiOverview?: AiOverviewAnswer;
  error?: string;
}

export interface CompetitorSummary {
  name: string;
  mentionCount: number;
  totalOccurrences: number;
  mentionRate: number;
}

export interface AnalysisSummary {
  totalPrompts: number;
  completed: number;
  failed: number;
  brand: string;
  /** What the "brand" value means, so the UI can label the metrics (name vs domain vs URL...). */
  subjectType: SubjectType;
  brandMentionCount: number;
  brandTotalOccurrences: number;
  brandMentionRate: number;
  competitors: CompetitorSummary[];
  model: string;
  mock: boolean;
  mode: AnalysisMode;
  locations: string[];
}

export interface LeaderboardEntry {
  name: string;
  /** Parent brand / chain (e.g. "Vinpearl"), or the business's own name when it's independent. */
  brand: string;
  /** Distinct prompts whose answer mentioned it. */
  mentionCount: number;
  mentionedInIndexes: number[];
  /** Answers that listed it first. */
  firstCount: number;
  /** Average 1-based position among the businesses each answer listed. */
  avgPosition: number | null;
}

export interface Leaderboard {
  /** One row per business/property. */
  entries: LeaderboardEntry[];
  /** The same mentions rolled up to parent brand / chain. */
  brands: LeaderboardEntry[];
  totalPromptsAnalyzed: number;
}

export interface RegionReport {
  location: string;
  leaderboard: Leaderboard;
  /** Brand mode only: prompts in this location whose answer mentioned the brand. */
  brandMentionCount: number;
  brandMentionRate: number;
  brandRank: number | null;
}

export interface SerpLocalResult {
  name: string;
  rating: number | null;
  reviews: number | null;
  address: string | null;
  position: number | null;
  source: "google_local" | "google_maps";
}

export type MatchCategory = "both" | "ai_only" | "serp_only";

export interface ComparisonRow {
  name: string;
  aiMentionCount: number | null;
  serpRating: number | null;
  serpReviews: number | null;
  serpPosition: number | null;
  category: MatchCategory;
}

export interface SerpComparison {
  configured: boolean;
  mock: boolean;
  location: string;
  query: string;
  rows: ComparisonRow[];
}

/** What a run cost (or would cost, in mock mode), against its API key's daily limit. */
export interface RunCost {
  model: string;
  mock: boolean;
  /** Typical cost estimated before the run. */
  estimateUsd: number;
  /** Measured from the API's token counts so far. */
  actualUsd: number;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  keyLabel: string;
  spentTodayUsd: number;
  limitUsd: number;
  final: boolean;
  budgetHit: boolean;
}

export type StreamEvent =
  | { type: "status"; stage: "generating" | "executing" | "aggregating" | "serp" | "done"; message: string }
  | { type: "variations"; variations: string[] }
  | { type: "result"; result: PromptResult; completed: number; total: number }
  | { type: "summary"; summary: AnalysisSummary }
  | { type: "leaderboard"; leaderboard: Leaderboard; yourBrandRank: number | null; regions: RegionReport[] }
  | { type: "serp"; comparison: SerpComparison }
  | { type: "cost"; cost: RunCost }
  | { type: "error"; message: string };
