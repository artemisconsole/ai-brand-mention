import type { NextRequest } from "next/server";
import { deleteRun, listRuns, newRunId, saveRun, type RunRecord } from "@/lib/pitch/runs";
import type { PitchInput } from "@/lib/pitch/adapter";

/** Saved runs of a project: GET lists them, POST saves one, DELETE (?runId=) removes one. */
export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return Response.json(await listRuns(id));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const input = b.input as PitchInput | undefined;
  if (!input || typeof input !== "object" || !input.brand || !input.leaderboard) {
    return Response.json({ error: "A completed run is required" }, { status: 400 });
  }
  const rec: RunRecord = {
    runId: newRunId(),
    startedAt: typeof b.startedAt === "string" && b.startedAt ? b.startedAt : new Date().toISOString(),
    savedAt: new Date().toISOString(),
    brandVisibility: typeof b.brandVisibility === "number" ? b.brandVisibility : null,
    totalAnswers: typeof b.totalAnswers === "number" ? b.totalAnswers : 0,
    engines: Array.isArray(b.engines) ? b.engines.map(String) : ["ChatGPT"],
    input,
  };
  await saveRun(id, rec);
  return Response.json(rec);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const runId = req.nextUrl.searchParams.get("runId");
  if (!runId) return Response.json({ error: "runId is required" }, { status: 400 });
  await deleteRun(id, runId);
  return Response.json({ ok: true });
}
