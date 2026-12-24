import { readJson, writeJson } from "../blobJson";
import type { Market } from "../dataforseo/labs";
import type { SubjectType } from "../types";

/**
 * A pitching project: a prospect's site plus the setup for its runs (brand, competitors, locations, the buyer
 * prompts). Stored shared for the whole team (one JSON document), so any teammate can open and re-run it. Each run's
 * saved report lives alongside under pitch/runs/<id>.json (added in the run-history step).
 */
export interface PitchProject {
  id: string;
  url: string;
  domain: string | null;
  brandName: string;
  subjectType: SubjectType;
  category: string;
  /** Free text: what the pitch is trying to show / the client's goal. */
  goals: string;
  /** Informational only (shown on the project, not enforced). */
  budget: string;
  competitors: string[];
  locations: string[];
  prompts: string[];
  /** Service / conversion keywords to check Google (SEO/SERP) ranking for, alongside the GEO run. */
  keywords?: string[];
  /**
   * Raw Semrush "Organic Positions" export (tab-separated) pasted for this project. Parsed into the buyer
   * keyword ranking matrix for every run/report, so the proposal shows real SERP positions instead of an estimate.
   */
  keywordMatrixTsv?: string;
  /** Countries the automatic run looked at: the one the keywords and forecast are for, then the ones compared. */
  markets?: Market[];
  createdAt: string;
  updatedAt: string;
}

const PATH = "pitch/projects.json";

export async function listProjects(): Promise<PitchProject[]> {
  const all = (await readJson<PitchProject[]>(PATH)) ?? [];
  return [...all].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function getProject(id: string): Promise<PitchProject | null> {
  return (await listProjects()).find((p) => p.id === id) ?? null;
}

/** Create or update a project (matched by id). */
export async function saveProject(project: PitchProject): Promise<PitchProject> {
  const all = (await readJson<PitchProject[]>(PATH)) ?? [];
  const i = all.findIndex((p) => p.id === project.id);
  if (i >= 0) all[i] = project;
  else all.unshift(project);
  await writeJson(PATH, all);
  return project;
}

export async function deleteProject(id: string): Promise<void> {
  const all = (await readJson<PitchProject[]>(PATH)) ?? [];
  await writeJson(
    PATH,
    all.filter((p) => p.id !== id)
  );
}

export function newProjectId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
