import type { NextRequest } from "next/server";
import { listReports, saveReport, type SaveReportInput } from "@/lib/report-builder/storage";

/** Report Studio documents. GET lists (optionally by ?projectId=); POST creates or updates one. */
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get("projectId") || undefined;
  return Response.json(await listReports(projectId));
}

export async function POST(req: NextRequest) {
  let body: SaveReportInput;
  try {
    body = (await req.json()) as SaveReportInput;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const doc = await saveReport(body);
  return Response.json(doc);
}
