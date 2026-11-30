import type { NextRequest } from "next/server";
import { getOpenAIClient, isMockMode } from "@/lib/openai";

/** Resolves each brand name to its official website, then fetches that site to read its real favicon, so the report
 * shows proper logos. Returns {} without a key (mock) or when the model isn't confident; the report then shows clean
 * initials. Domain resolution uses GPT-4o mini (cheap); GPT-5.5 is reserved for the report copy. */
export const runtime = "nodejs";
export const maxDuration = 60;

const UA = "Mozilla/5.0 (compatible; PitchBot/1.0; +https://ai-brand-mention.vercel.app)";

/** Fetch a site and return the best favicon URL it declares (apple-touch-icon preferred), else /favicon.ico. */
async function faviconUrl(domain: string): Promise<string> {
  const base = `https://${domain}`;
  try {
    const res = await fetch(base, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6000), redirect: "follow" });
    const finalBase = res.url || base;
    const html = (await res.text()).slice(0, 120000);
    const head = html.split(/<\/head>/i)[0] ?? html;
    let icon: string | null = null;
    let apple: string | null = null;
    for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
      const tag = m[0];
      if (!/rel=["'][^"']*icon/i.test(tag)) continue;
      const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
      if (!href) continue;
      let abs: string;
      try {
        abs = new URL(href, finalBase).href;
      } catch {
        continue;
      }
      if (/apple-touch-icon/i.test(tag)) apple ??= abs;
      else icon ??= abs;
    }
    return apple || icon || `${base}/favicon.ico`;
  } catch {
    return `${base}/favicon.ico`;
  }
}

export async function POST(req: NextRequest) {
  let body: { names?: unknown; openaiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const names = Array.isArray(body.names)
    ? [...new Set(body.names.map((x) => String(x).trim()).filter(Boolean))].slice(0, 40)
    : [];
  if (!names.length) return Response.json({ domains: {}, favicons: {} });

  const key = body.openaiKey?.trim() || undefined;
  if (isMockMode(key)) return Response.json({ domains: {}, favicons: {} });

  const domains: Record<string, string> = {};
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
    for (const n of names) {
      const v = raw[n];
      if (typeof v !== "string") continue;
      const d = v.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
      if (d && d.includes(".") && /^[a-z0-9.-]+$/.test(d)) domains[n] = d;
    }
  } catch {
    return Response.json({ domains: {}, favicons: {} });
  }

  // Fetch each resolved site for its real favicon (in parallel; failures fall back to /favicon.ico).
  const favicons: Record<string, string> = {};
  await Promise.all(
    Object.entries(domains).map(async ([name, domain]) => {
      favicons[name] = await faviconUrl(domain);
    })
  );

  return Response.json({ domains, favicons });
}
