import type { NextRequest } from "next/server";
import { findBrandDomains } from "@/lib/pitch/brandDomains";

/** Each brand's official website domain, for its icon in the report. POST { names, candidateDomains?, openaiKey?, serpApiKey? } → { domains } */
export const runtime = "nodejs";
export const maxDuration = 45;

export async function POST(req: NextRequest) {
  let body: { names?: unknown; candidateDomains?: unknown; openaiKey?: string; serpApiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const unique = (v: unknown, max: number, tidy: (s: string) => string) => (Array.isArray(v) ? [...new Set(v.map((x) => tidy(String(x).trim())).filter(Boolean))].slice(0, max) : []);
  const names = unique(body.names, 40, (s) => s);
  const candidates = unique(body.candidateDomains, 60, (s) => s.toLowerCase());
  return Response.json({ domains: await findBrandDomains(names, candidates, body.openaiKey?.trim() || undefined, body.serpApiKey) });
}
