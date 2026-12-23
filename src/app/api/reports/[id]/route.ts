import type { NextRequest } from "next/server";
import { deleteReport, getReport, getSource, isStudioReport, updateReport, type ReportChanges } from "@/lib/report-builder/storage";

/** One Studio report. GET → { report, source }; PUT saves changes → the report; DELETE removes it. */
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const report = await getReport(id);
  if (!report) return Response.json({ error: "This report doesn't exist. It may have been deleted." }, { status: 404 });
  return Response.json({ report, source: isStudioReport(report) ? await getSource(id) : null });
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as ReportChanges | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  const report = await updateReport(id, body);
  return report ? Response.json(report) : Response.json({ error: "This report no longer exists." }, { status: 404 });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  await deleteReport(id);
  return Response.json({ ok: true });
}
