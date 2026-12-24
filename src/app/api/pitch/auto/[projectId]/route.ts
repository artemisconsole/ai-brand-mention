import { after, type NextRequest } from "next/server";
import { handOver } from "@/lib/pitch/auto/handOver";
import { abandoned, isProjectId, readJob, viewOf, writeJob } from "@/lib/pitch/auto/job";
import { work } from "@/lib/pitch/auto/run";
import { missingFor } from "@/lib/pitch/auto/setup";

/**
 * A project's automatic run.
 *  GET                              → { job }, null when there is none. Also picks up a run whose worker died.
 *  POST { action: "retry" }         → go on with the steps that failed or were skipped, keeping what is done
 *  POST { action: "stop" }          → stop after the current step
 *  POST { action: "continue" }      → used by the run itself, to move on to a fresh function
 */
export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: Promise<{ projectId: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { projectId } = await params;
  const job = isProjectId(projectId) ? await readJob(projectId) : null;
  if (job && abandoned(job)) after(() => work(projectId, handOver(req, projectId)));
  return Response.json({ job: job && viewOf(job) });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { projectId } = await params;
  const job = isProjectId(projectId) ? await readJob(projectId) : null;
  if (!job) return Response.json({ error: "There is no run for this project." }, { status: 404 });
  const { action } = ((await req.json().catch(() => null)) ?? {}) as { action?: unknown };

  if (action === "stop" && job.status === "running") {
    await writeJob(Object.assign(job, { status: "failed", error: "Stopped.", lease: null, steps: job.steps.map((s) => (s.state === "working" ? { ...s, state: "waiting", note: "" } : s)) }));
  } else if (action === "retry" && job.status !== "running") {
    const missing = await missingFor(job.full);
    if (missing) return Response.json({ error: missing }, { status: 409 });
    // The report is made again too, so it includes what the other steps now find.
    const steps = job.steps.map((s) => (s.state === "done" && s.id !== "report" ? s : { ...s, state: "waiting" as const, note: "" }));
    await writeJob(Object.assign(job, { status: "running", error: undefined, lease: null, steps }));
    after(() => work(projectId, handOver(req, projectId)));
  } else if (action === "continue") {
    after(() => work(projectId, handOver(req, projectId)));
  } else if (action !== "stop" && action !== "retry") {
    return Response.json({ error: "Unknown action" }, { status: 400 });
  }
  return Response.json({ job: viewOf(job) });
}
