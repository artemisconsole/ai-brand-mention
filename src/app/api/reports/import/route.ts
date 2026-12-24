import type { NextRequest } from "next/server";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { defaultTitle } from "@/lib/pitch/templates";
import { FileFormatError, readImportedFile } from "@/lib/report-builder/importFile";
import { createReport } from "@/lib/report-builder/storage";

/**
 * Make a Studio report (a draft) from a file of the Claude Code edition.
 * POST { file: <proposal-data.json | geo.json contents>, agency?, projectId? } → the report.
 */
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { file?: unknown; agency?: unknown; projectId?: unknown } | null;
  if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  const agency = AGENCIES.includes(body.agency as Agency) ? (body.agency as Agency) : "hop";
  try {
    const { pitch, template } = readImportedFile(body.file);
    return Response.json(await createReport({ title: defaultTitle(pitch.brandName, template), template, agency, projectId: typeof body.projectId === "string" ? body.projectId : null, source: { type: "file", pitch }, useProjectData: !pitch.keywordMatrix && !pitch.trafficAndTopics }));
  } catch (e) {
    if (e instanceof FileFormatError) return Response.json({ error: e.message }, { status: 422 });
    throw e;
  }
}
