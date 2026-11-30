import type { NextRequest } from "next/server";
import { getOpenAIClient, isMockMode } from "@/lib/openai";
import { findOfficialSite } from "@/lib/aiOverview";
import { recordSerpSearches } from "@/lib/serp/usage";

/** For each brand: find its official website with ChatGPT (grounded in the domains the AI cited for this topic), with
 * a SerpApi search as a last resort for brands ChatGPT doesn't know, then fetch that website and read its real
 * favicon. Returns {domains, favicons}; the report renders the favicon URL, with Google's favicon service and then
 * initials as fallbacks. Empty without a key (mock). */
export const runtime = "nodejs";
export const maxDuration = 60;

/** Cap the SerpApi lookups per report so favicon resolution can't quietly burn SerpApi credits. */
const MAX_SERP_LOOKUPS = 12;

const UA = "Mozilla/5.0 (compatible; PitchBot/1.0; +https://ai-brand-mention.vercel.app)";

/** Fetch a site and return the best favicon URL it declares (apple-touch-icon preferred, highest-res), else /favicon.ico. */
async function faviconUrl(domain: string): Promise<string> {
  const base = `https://${domain}`;
  try {
    const res = await fetch(base, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6000), redirect: "follow" });
    const finalBase = res.url || base;
    const head = (await res.text()).slice(0, 150000).split(/<\/head>/i)[0] ?? "";
    let apple: { url: string; size: number } | null = null;
    let icon: { url: string; size: number } | null = null;
    for (const m of head.matchAll(/<link\b[^>]*>/gi)) {
      const tag = m[0];
      if (!/rel=["'][^"']*icon/i.test(tag)) continue;
      const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
      if (!href) continue;
      let url: string;
      try {
        url = new URL(href, finalBase).href;
      } catch {
        continue;
      }
      const size = Number(tag.match(/sizes=["'](\d+)/i)?.[1] ?? (/\.svg($|\?)/i.test(url) ? 256 : 32));
      const entry = { url, size };
      if (/apple-touch-icon/i.test(tag)) {
        if (!apple || size > apple.size) apple = entry;
      } else if (!icon || size > icon.size) icon = entry;
    }
    return (apple ?? icon)?.url || `${base}/favicon.ico`;
  } catch {
    return `${base}/favicon.ico`;
  }
}

export async function POST(req: NextRequest) {
  let body: { names?: unknown; candidateDomains?: unknown; openaiKey?: string; serpApiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const names = Array.isArray(body.names)
    ? [...new Set(body.names.map((x) => String(x).trim()).filter(Boolean))].slice(0, 40)
    : [];
  if (!names.length) return Response.json({ domains: {}, favicons: {} });
  const candidates = Array.isArray(body.candidateDomains)
    ? [...new Set(body.candidateDomains.map((x) => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 60)
    : [];

  const key = body.openaiKey?.trim() || undefined;
  if (isMockMode(key)) return Response.json({ domains: {}, favicons: {} });

  const domains: Record<string, string> = {};
  try {
    const client = getOpenAIClient(key);
    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You find each business's official website. Reply with JSON only, no prose." },
        {
          role: "user",
          content:
            `For each business below, give the domain of its official website — hostname only, no https://, no www, no path. ` +
            (candidates.length
              ? `These domains were cited by AI for this topic; strongly prefer the one that belongs to each business when it matches:\n${candidates.join(", ")}\n\n`
              : "") +
            `Use your knowledge of the real company. Omit a business only if you genuinely do not know its website (a wrong domain is worse than none). ` +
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

  // Last resort for brands ChatGPT didn't resolve: find the official website with a SerpApi search (capped).
  const serpApiKey = body.serpApiKey?.trim() || undefined;
  const unresolved = names.filter((n) => !domains[n]).slice(0, MAX_SERP_LOOKUPS);
  if (unresolved.length) {
    let searches = 0;
    const found = await Promise.all(
      unresolved.map(async (n) => {
        const d = await findOfficialSite(n, { serpApiKey });
        searches++;
        return [n, d] as const;
      })
    );
    for (const [n, d] of found) if (d) domains[n] = d;
    if (searches > 0) await recordSerpSearches(serpApiKey, searches);
  }

  // Fetch each resolved site for its real favicon (parallel; failures fall back to /favicon.ico).
  const favicons: Record<string, string> = {};
  await Promise.all(
    Object.entries(domains).map(async ([name, domain]) => {
      favicons[name] = await faviconUrl(domain);
    })
  );

  return Response.json({ domains, favicons });
}
