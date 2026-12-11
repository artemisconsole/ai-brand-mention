import type { NextRequest } from "next/server";
import { autoMapDataset, AutoMapError } from "@/lib/report-builder/automap";
import { getDataset, getReport } from "@/lib/report-builder/storage";

/**
 * Auto-map a dataset onto a report's data blocks with Claude.
 * POST { datasetId: string, instructions?: string, apiKey?: string }
 * → { report: ReportDocument, summary: string }
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const ID_RE = /^[a-z0-9]+$/i;

interface AutoMapBody {
  datasetId?: unknown;
  instructions?: unknown;
  apiKey?: unknown;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_RE.test(id)) return Response.json({ error: "Invalid report id" }, { status: 400 });

  let body: AutoMapBody;
  try {
    body = (await req.json()) as AutoMapBody;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const datasetId = typeof body.datasetId === "string" ? body.datasetId : "";
  if (!ID_RE.test(datasetId)) return Response.json({ error: "datasetId is required" }, { status: 400 });

  const report = await getReport(id);
  if (!report) return Response.json({ error: "Report not found" }, { status: 404 });

  const dataset = await getDataset(id, datasetId);
  if (!dataset) return Response.json({ error: "Dataset not found" }, { status: 404 });

  const instructions = typeof body.instructions === "string" ? body.instructions : undefined;
  const apiKey = typeof body.apiKey === "string" ? body.apiKey : undefined;

  try {
    const { report: saved, summary } = await autoMapDataset({ report, dataset, instructions, apiKey });
    return Response.json({ report: saved, summary });
  } catch (e) {
    if (e instanceof AutoMapError) {
      return Response.json({ error: e.message }, { status: e.status });
    }
    return Response.json({ error: "Auto-map failed unexpectedly." }, { status: 502 });
  }
}
