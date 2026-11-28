import { readJson, writeJson } from "../blobJson";
import type { PitchInput } from "./adapter";

/**
 * A saved run of a project: the compact run data (enough to rebuild the report for any agency) plus a headline for
 * the history list. Stored per project under pitch/runs/<projectId>.json, shared for the team. Kept to the last 50.
 */
export interface RunRecord {
  runId: string;
  startedAt: string;
  savedAt: string;
  brandVisibility: number | null;
  totalAnswers: number;
  engines: string[];
  input: PitchInput;
}

const path = (projectId: string) => `pitch/runs/${projectId}.json`;

export async function listRuns(projectId: string): Promise<RunRecord[]> {
  return ((await readJson<RunRecord[]>(path(projectId))) ?? []).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

export async function saveRun(projectId: string, rec: RunRecord): Promise<void> {
  const all = (await readJson<RunRecord[]>(path(projectId))) ?? [];
  all.unshift(rec);
  await writeJson(path(projectId), all.slice(0, 50));
}

export async function deleteRun(projectId: string, runId: string): Promise<void> {
  const all = (await readJson<RunRecord[]>(path(projectId))) ?? [];
  await writeJson(
    path(projectId),
    all.filter((r) => r.runId !== runId)
  );
}

export function newRunId(): string {
  return `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}
