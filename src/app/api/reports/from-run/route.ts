import type { NextRequest } from "next/server";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { defaultTitle, isTemplate } from "@/lib/pitch/templates";
import { createReport } from "@/lib/report-builder/storage";

/** Make an editable Studio report (a draft) from a run. POST { input: PitchInput, template, agency?, projectId? } → the report. */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { input?: PitchInput; template?: unknown; agency?: unknown; projectId?: unknown } | null;
  if (!body?.input || typeof body.input !== "object") return Response.json({ error: "input (PitchInput) is required" }, { status: 400 });
  const agency = AGENCIES.includes(body.agency as Agency) ? (body.agency as Agency) : "hop";
  const template = isTemplate(body.template) ? body.template : "v2";
  // The report keeps its own copy of the Semrush data, read from the project, so it isn't stored twice.
  const input: PitchInput = { ...body.input, semrush: undefined };
  let pitch;
  try {
    pitch = buildPitchDetail(input, agency);
  } catch {
    return Response.json({ error: "This run is incomplete, so it can't become a report. Run the project again." }, { status: 422 });
  }
  if (!pitch) return Response.json({ error: "This run has no AI answers to report on." }, { status: 422 });
  const report = await createReport({
    title: defaultTitle(pitch.brandName, template),
    template,
    agency,
    projectId: typeof body.projectId === "string" ? body.projectId : null,
    source: { type: "run", input },
  });
  return Response.json(report);
}
