import type { NextRequest } from "next/server";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import { proposalFromPitchDetail } from "@/lib/pitch/proposal/fromPitchDetail";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { proposalToDocument } from "@/lib/report-builder/fromProposal";
import { putReport } from "@/lib/report-builder/storage";

/**
 * Create an editable Studio document from a pitch run.
 * POST { input: PitchInput, agency?: "hop"|"artemis", projectId?: string }
 * → builds the proposal bundle, converts it to a block document, persists it, returns the document.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { input?: PitchInput; agency?: string; projectId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.input || typeof body.input !== "object") {
    return Response.json({ error: "input (PitchInput) is required" }, { status: 400 });
  }
  const agency: Agency = AGENCIES.includes(body.agency as Agency) ? (body.agency as Agency) : "artemis";

  const pitch = buildPitchDetail(body.input, agency);
  if (!pitch) return Response.json({ error: "Could not build report from this run" }, { status: 422 });

  const bundle = proposalFromPitchDetail(pitch);
  if (!bundle) return Response.json({ error: "Report has no data to convert" }, { status: 422 });

  const projectId = typeof body.projectId === "string" ? body.projectId.slice(0, 60) : null;
  const doc = proposalToDocument(bundle, { brandKey: agency, projectId });
  const saved = await putReport(doc);
  return Response.json(saved);
}
