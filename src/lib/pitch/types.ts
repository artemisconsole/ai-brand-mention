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
  techAudit?: TechAudit | null;
}

/** A basic technical SEO/GEO audit of the tracked website, written by Claude. */
export interface TechAuditCheck {
  label: string;
  status: "good" | "warn" | "bad" | "info";
  finding: string;
  recommendation?: string;
}
export interface TechAudit {
  url: string;
  summary: string;
  /** Overall readiness score 0-100. */
  score: number | null;
  checks: TechAuditCheck[];
  model?: string;
  mock?: boolean;
}
