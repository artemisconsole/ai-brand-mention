import { findOfficialSite } from "../aiOverview";
import { getOpenAIClient, isMockMode } from "../openai";
import { recordSerpSearches } from "../serp/usage";

/** Cap the SerpApi lookups per report so domain resolution can't quietly burn SerpApi credits. */
const MAX_SERP_LOOKUPS = 12;

/**
 * For each brand, find its official website domain: ChatGPT (grounded in the domains the AI cited for this topic),
 * with a SerpApi search as a last resort for brands ChatGPT doesn't know. Empty without a key. SERVER ONLY.
 */
export async function findBrandDomains(names: string[], candidates: string[], key?: string, serpKey?: string): Promise<Record<string, string>> {
  if (!names.length || isMockMode(key)) return {};
  const domains: Record<string, string> = {};
  const clean = (v: string) => v.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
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
      const d = clean(v);
      if (d && d.includes(".") && /^[a-z0-9.-]+$/.test(d)) domains[n] = d;
    }
  } catch {
    // Keep going: the SerpApi fallback below may still resolve some brands.
  }

  // Last resort for brands ChatGPT didn't resolve: find the official website with a SerpApi search (capped).
  const serpApiKey = serpKey?.trim() || undefined;
  const unresolved = names.filter((n) => !domains[n]).slice(0, MAX_SERP_LOOKUPS);
  if (unresolved.length) {
    try {
      let searches = 0;
      const found = await Promise.all(
        unresolved.map(async (n) => {
          const d = await findOfficialSite(n, { serpApiKey });
          searches++;
          return [n, d] as const;
        })
      );
      for (const [n, d] of found) if (d) domains[n] = clean(d);
      if (searches > 0) await recordSerpSearches(serpApiKey, searches);
    } catch {
      // Keep whatever ChatGPT resolved.
    }
  }

  return domains;
}
