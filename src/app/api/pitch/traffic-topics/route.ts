import type { NextRequest } from "next/server";
import { buildTrafficTopics, type TrafficTopicsInput } from "@/lib/pitch/trafficTopics";

/** AI-estimated brand/non-brand organic traffic benchmark + priority topic architecture for the pitch report. */
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  let body: Partial<TrafficTopicsInput> & { openaiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const brand = body.brand?.trim();
  if (!brand) return Response.json({ error: "No brand" }, { status: 400 });

  const input: TrafficTopicsInput = {
    brand,
    domain: body.domain?.trim() || null,
    category: body.category?.trim() || undefined,
    location: body.location?.trim() || undefined,
    competitors: Array.isArray(body.competitors) ? body.competitors : [],
    keywords: Array.isArray(body.keywords) ? body.keywords : undefined,
  };

  const trafficAndTopics = await buildTrafficTopics(input, body.openaiKey?.trim() || undefined);
  return Response.json({ trafficAndTopics });
}
