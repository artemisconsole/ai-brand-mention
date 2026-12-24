import type { NextRequest } from "next/server";
import { writeReportCopy } from "@/lib/pitch/reportCopy";

/** The report's prose, written from its computed facts. POST { facts, openaiKey? } → { summary?, insight?, opportunities? } */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: { facts?: unknown; openaiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.facts || typeof body.facts !== "object") return Response.json({});
  return Response.json(await writeReportCopy(body.facts, body.openaiKey?.trim() || undefined));
}
