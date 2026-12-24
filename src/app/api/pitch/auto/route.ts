import { after, type NextRequest } from "next/server";
import { handOver } from "@/lib/pitch/auto/handOver";
import { newJob, readJob, viewOf, writeJob } from "@/lib/pitch/auto/job";
import { work } from "@/lib/pitch/auto/run";
import { missingFor, serverSetup } from "@/lib/pitch/auto/setup";
import { cleanDomain } from "@/lib/pitch/keywordMatrix";
import { getProject, newProjectId, saveProject, type PitchProject } from "@/lib/pitch/projects";
import { clampPromptCount } from "@/lib/pitch/propose";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";

/**
 * Automatic runs.
 *  GET                → what the server has set up for them
 *  POST { url, category?, locations?, brandName?, competitors?, prompts?, promptCount?, agency?, only? } or { projectId, … }
 *                     → { projectId, job }: makes the project if needed and starts. locations[0] is the main market.
 *                       only: "answers" asks the AI engines and nothing else.
 */
export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET() {
  return Response.json(await serverSetup());
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const texts = (v: unknown, count: number, each: number) => (Array.isArray(v) ? v.map((x) => text(x, each)).filter(Boolean).slice(0, count) : []);
const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return bad("Invalid JSON body");
  const full = b.only !== "answers";
  const missing = await missingFor(full);
  if (missing) return bad(missing, 409);

  const now = new Date().toISOString();
  let project: PitchProject | null;
  if (typeof b.projectId === "string") {
    project = await getProject(b.projectId);
    if (!project) return bad("Project not found", 404);
    const running = await readJob(project.id);
    if (running?.status === "running") return Response.json({ projectId: project.id, job: viewOf(running) });
  } else {
    const url = text(b.url, 300);
    const domain = cleanDomain(url);
    if (!/^[^\s]+\.[^\s.]{2,}$/.test(domain)) return bad("Enter the client's website, such as example.com.");
    project = { id: newProjectId(), url, domain, brandName: "", subjectType: "brand", category: "", goals: "", budget: "", competitors: [], locations: [], prompts: [], keywords: [], createdAt: now, updatedAt: now };
  }
  if (!project.url) return bad("Add the website to this project first.");
  const locations = texts(b.locations, 4, 120);
  const competitors = texts(b.competitors, 10, 120);
  const prompts = texts(b.prompts, 100, 300);
  Object.assign(project, {
    brandName: text(b.brandName, 120) || project.brandName,
    category: text(b.category, 200) || project.category,
    goals: text(b.goals, 600) || project.goals,
    ...(locations.length ? { locations } : {}),
    ...(competitors.length ? { competitors } : {}),
    ...(prompts.length ? { prompts } : {}),
    updatedAt: now,
  } satisfies Partial<PitchProject>);
  await saveProject(project);

  const agency = AGENCIES.includes(b.agency as Agency) ? (b.agency as Agency) : "hop";
  const job = newJob({ projectId: project.id, agency, full, promptCount: clampPromptCount(b.promptCount) });
  await writeJob(job);
  after(() => work(job.projectId, handOver(req, job.projectId)));
  return Response.json({ projectId: project.id, job: viewOf(job) });
}
