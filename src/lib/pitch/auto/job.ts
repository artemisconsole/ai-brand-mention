/** An automatic run as the browser sees it, and where it is stored. The work itself is in run.ts. */

import { deleteJson, readJson, writeJson } from "@/lib/blobJson";
import type { PromptResult } from "@/lib/types";
import type { Agency } from "../shared";
import type { TechAudit } from "../types";
import type { Rival } from "./plan";
import type { JobView, StepId, StepState } from "./view";

export interface Job extends Omit<JobView, "active"> {
  /** True: also fetch keywords and traffic, sort them and audit the site. False: only the AI answers. */
  full: boolean;
  promptCount: number;
  /** One worker at a time: it renews this while it works, so an abandoned job can be picked up again. */
  lease: { worker: string; until: number } | null;
  /** What earlier steps found and later ones need. */
  state: { seeds?: string[]; suggested?: Rival[]; ownCompetitors?: boolean; rivals?: Rival[]; crawlId?: string | null; audit?: TechAudit | null };
}

const jobPath = (projectId: string) => `pitch/jobs/${projectId}.json`;
const answersPath = (projectId: string) => `pitch/jobs/${projectId}-answers.json`;
export const isProjectId = (id: string) => /^[A-Za-z0-9_]{4,60}$/.test(id);

export const readJob = (projectId: string) => readJson<Job>(jobPath(projectId));
export const writeJob = (job: Job) => writeJson(jobPath(job.projectId), { ...job, updatedAt: new Date().toISOString() });
export const deleteJob = (projectId: string) => deleteJson([jobPath(projectId), answersPath(projectId)]);

/** Answers already paid for, kept so a run that is picked up again only asks the rest. */
export const readAnswers = async (job: Job) => {
  const saved = await readJson<{ jobId: string; results: PromptResult[] }>(answersPath(job.projectId));
  return saved?.jobId === job.id ? saved.results : [];
};
export const writeAnswers = (job: Job, results: PromptResult[]) => writeJson(answersPath(job.projectId), { jobId: job.id, results });

const newId = () => `j_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function newJob(input: { projectId: string; agency: Agency; full: boolean; promptCount: number }): Job {
  const now = new Date().toISOString();
  const ids: StepId[] = input.full ? ["setup", "research", "sort", "answers", "audit", "report"] : ["setup", "answers", "report"];
  return { ...input, id: newId(), status: "running", steps: ids.map((id) => ({ id, state: "waiting" as StepState, note: "" })), costUsd: 0, startedAt: now, updatedAt: now, lease: null, state: {} };
}

/** Longer than the gap between two renewals, short enough that a dropped run restarts soon. */
export const LEASE_MS = 90_000;
export const abandoned = (job: Job, now = Date.now()) => job.status === "running" && (job.lease?.until ?? 0) < now;

export function viewOf(job: Job): JobView {
  const { id, projectId, agency, status, steps, costUsd, startedAt, updatedAt, error, reportId, runId } = job;
  return { id, projectId, agency, status, steps, costUsd, startedAt, updatedAt, error, reportId, runId, active: status === "running" };
}
