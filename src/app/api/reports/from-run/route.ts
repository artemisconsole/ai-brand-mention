import type { NextRequest } from "next/server";
import type { PitchInput } from "@/lib/pitch/adapter";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { buildReport } from "@/lib/report-builder/buildDocument";
import { sectionsFromRun } from "@/lib/report-builder/fromRun";
import { createReport } from "@/lib/report-builder/storage";

/**
 * Create an editable Studio report (a draft) from a pitching run.
 * POST { input: PitchInput, kind?: "geo" | "proposal", agency?, projectId? } → the saved document.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { input?: PitchInput; kind?: unknown; agency?: unknown; projectId?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.input || typeof body.input !== "object") return Response.json({ error: "input (PitchInput) is required" }, { status: 400 });
  const agency = AGENCIES.includes(body.agency as Agency) ? (body.agency as Agency) : "artemis";

  let sections;
  try {
    sections = sectionsFromRun(body.input, agency);
  } catch {
    return Response.json({ error: "This run is incomplete, so it can't become a report. Run the project again." }, { status: 422 });
  }
  if (!sections) return Response.json({ error: "This run has no AI answers to report on." }, { status: 422 });
  return Response.json(await createReport(buildReport(sections, body.kind === "geo" ? "geo" : "proposal", agency, typeof body.projectId === "string" ? body.projectId : null)));
}
