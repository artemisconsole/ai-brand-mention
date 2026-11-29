import type { NextRequest } from "next/server";
import { propose } from "@/lib/pitch/propose";

/** Suggests a project setup (brand, category, competitors, prompts) from a website URL, using the visitor's key. */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: { url?: string; openaiKey?: string; locationHint?: string; count?: number };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const url = body.url?.trim();
  if (!url) return Response.json({ error: "Enter a website URL" }, { status: 400 });
  try {
    const proposal = await propose(url, body.openaiKey?.trim() || undefined, body.locationHint?.trim() || undefined, body.count);
    return Response.json(proposal);
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Couldn't read that site" }, { status: 502 });
  }
}
