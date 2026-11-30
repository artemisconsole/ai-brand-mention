import type { NextRequest } from "next/server";
import { getOpenAIClient, isMockMode } from "@/lib/openai";

/** Resolves each brand name to its official website domain, for the report's favicons (rendered via Google's favicon
 * service, like the citations). The citations the AI returned are passed in as candidates and strongly preferred, so
 * the common case (the brand's own site was cited) is grounded in real data. Returns {} without a key (mock) or when
 * the model isn't confident; the report then shows clean initials. GPT-4o mini is enough given the candidates. */
export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  let body: { names?: unknown; candidateDomains?: unknown; openaiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const names = Array.isArray(body.names)
    ? [...new Set(body.names.map((x) => String(x).trim()).filter(Boolean))].slice(0, 40)
    : [];
  if (!names.length) return Response.json({ domains: {} });
  const candidates = Array.isArray(body.candidateDomains)
    ? [...new Set(body.candidateDomains.map((x) => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 60)
    : [];

  const key = body.openaiKey?.trim() || undefined;
  if (isMockMode(key)) return Response.json({ domains: {} });

  try {
    const client = getOpenAIClient(key);
    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You map business names to their official website domain. Reply with JSON only, no prose." },
        {
          role: "user",
          content:
            `For each business below, give its official website domain — hostname only, no https://, no www, no path. ` +
            (candidates.length
              ? `These domains were cited by AI for this topic; strongly prefer the one that belongs to each business when it matches:\n${candidates.join(", ")}\n\n`
              : "") +
            `Only include a business if you are confident of its real domain; otherwise omit it (a wrong domain is worse than none). ` +
            `Return JSON {"domains": {"<name>": "<domain>"}} using each name exactly as written.\n\nBusinesses:\n` +
            names.map((n) => `- ${n}`).join("\n"),
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0,
    });
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(resp.choices[0]?.message?.content ?? "{}") as Record<string, unknown>;
    } catch {
      data = {};
    }
    const raw = (data.domains && typeof data.domains === "object" ? data.domains : data) as Record<string, unknown>;
    const domains: Record<string, string> = {};
    for (const n of names) {
      const v = raw[n];
      if (typeof v !== "string") continue;
      const d = v.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
      if (d && d.includes(".") && /^[a-z0-9.-]+$/.test(d)) domains[n] = d;
    }
    return Response.json({ domains });
  } catch {
    return Response.json({ domains: {} });
  }
}
