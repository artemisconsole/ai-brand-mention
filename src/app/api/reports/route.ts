import type { NextRequest } from "next/server";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { emptyBlock } from "@/lib/report-builder/document";
import { createReport, listReports } from "@/lib/report-builder/storage";

/** Report Studio documents. GET lists them (optionally by ?projectId=); POST starts a blank one. */
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("projectId") || undefined;
  return Response.json(await listReports(projectId));
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { title?: unknown; agency?: unknown; projectId?: unknown };
  const agency = AGENCIES.includes(body.agency as Agency) ? (body.agency as Agency) : "artemis";
  const doc = await createReport({
    title: typeof body.title === "string" ? body.title : "Untitled report",
    kind: "blank",
    brandKey: agency,
    projectId: typeof body.projectId === "string" ? body.projectId : null,
    blocks: [emptyBlock("heading"), emptyBlock("richtext")],
  });
  return Response.json(doc);
}
