import type { NextRequest } from "next/server";
import { listProjects, newProjectId, saveProject, type PitchProject } from "@/lib/pitch/projects";
import { SUBJECT_TYPES, type SubjectType } from "@/lib/types";

/** Shared pitching projects: GET lists them; POST creates or updates one (matched by id). */
export const runtime = "nodejs";

export async function GET() {
  return Response.json(await listProjects());
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const strArr = (v: unknown, max: number, each = 200) => (Array.isArray(v) ? v.map((x) => String(x).trim().slice(0, each)).filter(Boolean).slice(0, max) : []);

export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const brandName = str(b.brandName, 120);
  if (!brandName) return Response.json({ error: "Brand name is required" }, { status: 400 });

  const now = new Date().toISOString();
  const existingId = typeof b.id === "string" && b.id ? b.id : null;
  let createdAt = now;
  if (existingId) {
    const existing = (await listProjects()).find((p) => p.id === existingId);
    if (existing) createdAt = existing.createdAt;
  }
  const subjectType = (SUBJECT_TYPES.includes(b.subjectType as SubjectType) ? b.subjectType : "brand") as SubjectType;
  const project: PitchProject = {
    id: existingId ?? newProjectId(),
    url: str(b.url, 300),
    domain: str(b.domain, 200) || null,
    brandName,
    subjectType,
    category: str(b.category, 200),
    goals: str(b.goals, 2000),
    budget: str(b.budget, 100),
    competitors: strArr(b.competitors, 50),
    locations: strArr(b.locations, 20, 120),
    prompts: strArr(b.prompts, 100, 300),
    keywords: strArr(b.keywords, 10, 160),
    keywordMatrixTsv: str(b.keywordMatrixTsv, 100000) || undefined,
    createdAt,
    updatedAt: now,
  };
  await saveProject(project);
  return Response.json(project);
}
