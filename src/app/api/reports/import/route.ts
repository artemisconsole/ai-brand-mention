import type { NextRequest } from "next/server";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { buildReport } from "@/lib/report-builder/buildDocument";
import { FileFormatError, sectionsFromFile } from "@/lib/report-builder/fromFile";
import { createReport } from "@/lib/report-builder/storage";

/**
 * Create a Studio report (a draft) from a file made by the Claude Code edition.
 * POST { file: <proposal-data.json | geo.json contents>, agency?, projectId? } → the saved document.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  let body: { file?: unknown; agency?: unknown; projectId?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const agency = AGENCIES.includes(body.agency as Agency) ? (body.agency as Agency) : "artemis";
  try {
    const { sections, kind } = sectionsFromFile(body.file);
    return Response.json(await createReport(buildReport(sections, kind, agency, typeof body.projectId === "string" ? body.projectId : null)));
  } catch (e) {
    if (e instanceof FileFormatError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
