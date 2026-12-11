import type { NextRequest } from "next/server";
import { newReportId } from "@/lib/report-builder/document";
import { fetchSheetCsv, parseCsv, SheetFetchError } from "@/lib/report-builder/ingest";
import { listDatasets, saveDataset, type ReportDataset } from "@/lib/report-builder/storage";

/**
 * Datasets attached to a Report Studio document.
 *  GET  → list dataset metadata (ReportDatasetMeta[])
 *  POST → ingest a CSV string or a published Google Sheet URL, save it, return its metadata.
 */
export const runtime = "nodejs";
export const maxDuration = 60;

const ID_RE = /^[a-z0-9]+$/i;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_RE.test(id)) return Response.json({ error: "Invalid report id" }, { status: 400 });
  return Response.json(await listDatasets(id));
}

interface CsvBody {
  source?: "csv" | "googlesheet";
  name?: unknown;
  csv?: unknown;
  url?: unknown;
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ID_RE.test(id)) return Response.json({ error: "Invalid report id" }, { status: 400 });

  let body: CsvBody;
  try {
    body = (await req.json()) as CsvBody;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const source = body.source;
  const name = typeof body.name === "string" ? body.name.slice(0, 200).trim() : "";

  let columns: string[];
  let rows: (string | number | null)[][];
  let sourceUrl: string | undefined;
  let datasetName: string;
  let datasetSource: ReportDataset["source"];

  if (source === "csv") {
    if (typeof body.csv !== "string") {
      return Response.json({ error: "csv (string) is required" }, { status: 400 });
    }
    try {
      ({ columns, rows } = await parseCsv(body.csv.slice(0, 8_000_000)));
    } catch {
      return Response.json({ error: "The CSV could not be parsed." }, { status: 422 });
    }
    if (columns.length === 0) {
      return Response.json({ error: "The CSV appears to be empty (no header row)." }, { status: 422 });
    }
    datasetName = name || "Dataset";
    datasetSource = "csv";
  } else if (source === "googlesheet") {
    if (typeof body.url !== "string" || !body.url.trim()) {
      return Response.json({ error: "url (string) is required" }, { status: 400 });
    }
    const url = body.url.trim().slice(0, 2000);
    let csvText: string;
    try {
      csvText = await fetchSheetCsv(url);
    } catch (e) {
      const message = e instanceof SheetFetchError ? e.message : "The Google Sheet could not be fetched.";
      return Response.json({ error: message }, { status: 422 });
    }
    try {
      ({ columns, rows } = await parseCsv(csvText));
    } catch {
      return Response.json({ error: "The Google Sheet CSV could not be parsed." }, { status: 422 });
    }
    if (columns.length === 0) {
      return Response.json({ error: "The Google Sheet appears to be empty (no header row)." }, { status: 422 });
    }
    datasetName = name || "Google Sheet";
    datasetSource = "googlesheet";
    sourceUrl = url;
  } else {
    return Response.json({ error: 'source must be "csv" or "googlesheet"' }, { status: 400 });
  }

  const dataset: ReportDataset = {
    id: newReportId(),
    reportId: id,
    source: datasetSource,
    name: datasetName,
    sourceUrl,
    columns,
    rows,
    rowCount: rows.length,
    createdAt: new Date().toISOString(),
  };

  const meta = await saveDataset(dataset);
  return Response.json(meta);
}
