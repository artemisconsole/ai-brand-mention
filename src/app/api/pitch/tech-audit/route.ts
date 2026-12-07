import type { NextRequest } from "next/server";
import { runTechAudit } from "@/lib/pitch/techAudit";

/** Runs a basic technical SEO/GEO audit of a website with Claude, for the end of the pitch report. */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: { url?: string; anthropicKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const url = body.url?.trim();
  if (!url) return Response.json({ error: "No website URL" }, { status: 400 });
  const audit = await runTechAudit(url, body.anthropicKey?.trim() || undefined);
  return Response.json({ audit });
}
