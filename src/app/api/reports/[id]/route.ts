import type { NextRequest } from "next/server";
import { deleteReport, getReport, updateReport, type SaveReportInput } from "@/lib/report-builder/storage";

/** A single Report Studio document: GET load, PUT save, DELETE remove. */
export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getReport(id);
  if (!doc) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json(doc);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let body: SaveReportInput;
  try {
    body = (await req.json()) as SaveReportInput;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const doc = await updateReport(id, body);
  if (!doc) return Response.json({ error: "This report no longer exists." }, { status: 404 });
  return Response.json(doc);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await deleteReport(id);
  return Response.json({ ok: true });
}
