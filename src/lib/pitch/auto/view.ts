/** The parts of an automatic run the browser uses. Isomorphic. */

import type { Agency } from "../shared";

export type StepId = "setup" | "research" | "sort" | "answers" | "audit" | "report";
export type StepState = "waiting" | "working" | "done" | "skipped" | "failed";
export const STEP_LABEL: Record<StepId, string> = {
  setup: "Read the website and set up the project",
  research: "Find competitors, keywords and traffic",
  sort: "Sort keywords into topics and calculate the forecast",
  answers: "Ask ChatGPT and Google AI Overview",
  audit: "Audit the website",
  report: "Write the proposal",
};

export interface JobView {
  id: string;
  projectId: string;
  agency: Agency;
  status: "running" | "done" | "failed";
  /** `note`: what the step found, or why it was skipped or failed. */
  steps: Array<{ id: StepId; state: StepState; note: string }>;
  /** What DataForSEO charged. The other services have their own usage pages. */
  costUsd: number;
  startedAt: string;
  updatedAt: string;
  error?: string;
  reportId?: string;
  runId?: string;
  active: boolean;
}

export interface ServerSetup {
  ready: boolean;
  items: Array<{ name: string; set: boolean; required: boolean; why: string }>;
  dataForSeo: { spentTodayUsd: number; limitUsd: number };
}
