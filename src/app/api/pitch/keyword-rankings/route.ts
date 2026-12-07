import type { NextRequest } from "next/server";
import { serpOrganic } from "@/lib/aiOverview";
import { recordSerpSearches } from "@/lib/serp/usage";
import type { KeywordRankRow, KeywordRankings } from "@/lib/pitch/types";

/** Google organic (SEO) ranking for a project's service/conversion keywords, via SerpApi: for each keyword it scans
 * the top results and builds a ranking leaderboard of the sites that show up, marking the tracked site and the known
 * competitors. Capped at 10 keywords; each keyword is one SerpApi search, recorded in the usage ledger. */
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_KEYWORDS = 10;

/** The registrable domain, collapsing subdomains and handling two-part TLDs (co.uk, com.au, com.vn, ...). */
function registrable(domain: string): string {
  const d = (domain || "").toLowerCase().replace(/^www\./, "");
  const p = d.split(".");
  if (p.length <= 2) return d;
  const sld = p[p.length - 2];
  if (["co", "com", "org", "net", "gov", "edu", "ac"].includes(sld)) return p.slice(-3).join(".");
  return p.slice(-2).join(".");
}

export async function POST(req: NextRequest) {
  let body: {
    keywords?: unknown;
    targetDomain?: string;
    targetName?: string;
    competitors?: Array<{ name?: string; domain?: string }>;
    serpApiKey?: string;
    country?: string;
    language?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const keywords = Array.isArray(body.keywords)
    ? [...new Set(body.keywords.map((k) => String(k).trim()).filter(Boolean))].slice(0, MAX_KEYWORDS)
    : [];
  if (!keywords.length) return Response.json({ rankings: null });

  const serpApiKey = body.serpApiKey?.trim() || undefined;
  const targetDomain = body.targetDomain ? registrable(body.targetDomain) : "";
  const compByDomain = new Map<string, string>();
  for (const c of body.competitors ?? []) {
    const d = c.domain ? registrable(c.domain) : "";
    if (d && c.name) compByDomain.set(d, c.name.trim());
  }

  // For each keyword, fetch organic results and keep each site's best position.
  const results = await Promise.all(keywords.map((kw) => serpOrganic(kw, { serpApiKey, country: body.country, language: body.language })));
  await recordSerpSearches(serpApiKey, keywords.length);

  let depth = 0;
  // domain -> best position per keyword index
  const byDomain = new Map<string, Array<number | null>>();
  results.forEach((res, ki) => {
    depth = Math.max(depth, res.length);
    const bestThisKw = new Map<string, number>();
    for (const r of res) {
      const d = registrable(r.domain);
      if (!d) continue;
      const cur = bestThisKw.get(d);
      if (cur === undefined || r.position < cur) bestThisKw.set(d, r.position);
    }
    for (const [d, pos] of bestThisKw) {
      if (!byDomain.has(d)) byDomain.set(d, keywords.map(() => null));
      byDomain.get(d)![ki] = pos;
    }
  });

  const rows: KeywordRankRow[] = [...byDomain.entries()].map(([domain, positions]) => {
    const ranked = positions.filter((p): p is number => p != null);
    const isTarget = !!targetDomain && domain === targetDomain;
    return {
      name: isTarget ? body.targetName?.trim() || domain : compByDomain.get(domain) ?? domain,
      domain,
      isTarget,
      isCompetitor: compByDomain.has(domain),
      keywordsRanked: ranked.length,
      top3: ranked.filter((p) => p <= 3).length,
      top10: ranked.filter((p) => p <= 10).length,
      bestPosition: ranked.length ? Math.min(...ranked) : null,
      avgPosition: ranked.length ? Math.round((ranked.reduce((a, n) => a + n, 0) / ranked.length) * 10) / 10 : null,
      positions,
    };
  });

  // Rank by coverage then average position; keep the top sites but always include the tracked one.
  rows.sort((a, b) => b.keywordsRanked - a.keywordsRanked || (a.avgPosition ?? 999) - (b.avgPosition ?? 999) || (a.bestPosition ?? 999) - (b.bestPosition ?? 999));
  const top = rows.slice(0, 15);
  const target = rows.find((r) => r.isTarget);
  if (target && !top.includes(target)) top.push(target);

  const rankings: KeywordRankings = {
    keywords,
    location: (body.country || "").toUpperCase() || null,
    depth,
    rows: top,
  };
  return Response.json({ rankings });
}
