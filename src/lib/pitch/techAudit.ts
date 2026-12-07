import Anthropic from "@anthropic-ai/sdk";
import { recordClaudeUsage } from "../claude/usage";
import type { TechAudit, TechAuditCheck } from "./types";

/** The Claude model and price ($/1M tokens) used for the technical audit. */
const MODEL = "claude-opus-5-5";
const PRICE = { input: 4, output: 20 };
const UA = "Mozilla/5.0 (compatible; PitchBot/1.0; +https://ai-brand-mention.vercel.app)";

/** True when no Claude key is available (visitor key or server key), so we return a mock audit. */
export function claudeAuditMock(userKey?: string): boolean {
  return !userKey?.trim() && !process.env.ANTHROPIC_API_KEY?.trim();
}

async function fetchText(url: string, ms = 8000): Promise<{ status: number; text: string } | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(ms), redirect: "follow" });
    return { status: r.status, text: (await r.text()).slice(0, 60000) };
  } catch {
    return null;
  }
}

async function exists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(6000), redirect: "follow" });
    return r.ok;
  } catch {
    return false;
  }
}

const STATUSES = new Set(["good", "warn", "bad", "info"]);
function sanitizeChecks(v: unknown): TechAuditCheck[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      const status = String(o.status ?? "info").toLowerCase();
      return {
        label: String(o.label ?? "").trim().slice(0, 120),
        status: (STATUSES.has(status) ? status : "info") as TechAuditCheck["status"],
        finding: String(o.finding ?? "").trim().slice(0, 600),
        recommendation: o.recommendation ? String(o.recommendation).trim().slice(0, 600) : undefined,
      };
    })
    .filter((c) => c.label && c.finding)
    .slice(0, 16);
}

/** Pull the first JSON object out of a model reply (handles ```json fences and surrounding prose). */
function parseJson(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced ?? text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) return {};
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Fetch the tracked site's signals and have Claude write a basic technical SEO/GEO audit. */
export async function runTechAudit(rawUrl: string, anthropicKey?: string): Promise<TechAudit | null> {
  const clean = (rawUrl || "").trim();
  if (!clean) return null;
  const url = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return null;
  }

  const [home, robots, llms, sitemap] = await Promise.all([
    fetchText(url),
    fetchText(`${origin}/robots.txt`, 6000),
    exists(`${origin}/llms.txt`),
    exists(`${origin}/sitemap.xml`),
  ]);

  if (claudeAuditMock(anthropicKey)) return mockAudit(url);
  if (!home) return { url, summary: "The site couldn't be fetched for the audit (it may block crawlers or be down).", score: null, checks: [], mock: false };

  const head = (home.text.split(/<\/head>/i)[0] ?? home.text).slice(0, 18000);
  const robotsText = robots?.text?.slice(0, 2500) ?? "(no robots.txt found)";
  const client = new Anthropic({ apiKey: anthropicKey?.trim() || process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60_000 });

  const system =
    "You are a senior technical SEO and GEO (generative engine optimisation) auditor. You judge how well a website is " +
    "set up to be found, crawled and cited by search engines and AI answer engines (ChatGPT, Google AI Overviews, Perplexity). " +
    "Base every finding only on the evidence given; never invent pages or tags you cannot see. Reply with JSON only, no prose.";

  const user =
    `Audit the homepage of ${url} for technical SEO and GEO readiness.\n\n` +
    `Site-level facts: robots.txt present=${!!robots}, sitemap.xml reachable=${sitemap}, llms.txt present=${llms}, homepage HTTP status=${home.status}.\n\n` +
    `robots.txt:\n${robotsText}\n\n` +
    `Homepage <head> and start of body:\n${head}\n\n` +
    `Return JSON: {"summary": "2-3 sentences on overall technical/GEO readiness", "score": <0-100 integer>, ` +
    `"checks": [{"label": "...", "status": "good|warn|bad|info", "finding": "what you observed", "recommendation": "a concrete fix (omit if good)"}]}. ` +
    `Produce 8 to 14 checks covering: title tag, meta description, canonical URL, mobile viewport, Open Graph/Twitter cards, ` +
    `structured data (JSON-LD schema.org), heading structure (single H1), robots meta and indexability, robots.txt + XML sitemap, ` +
    `llms.txt for AI crawlers, HTTPS, and content clarity/depth for AI answer engines. Score reflects overall readiness.`;

  try {
    const resp = await client.messages.create({ model: MODEL, max_tokens: 4000, system, messages: [{ role: "user", content: user }] });
    const text = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const inputTokens = resp.usage?.input_tokens ?? 0;
    const outputTokens = resp.usage?.output_tokens ?? 0;
    const costUsd = (inputTokens / 1e6) * PRICE.input + (outputTokens / 1e6) * PRICE.output;
    await recordClaudeUsage(anthropicKey, { inputTokens, outputTokens, costUsd });

    const json = parseJson(text);
    const score = Number(json.score);
    return {
      url,
      summary: String(json.summary ?? "").trim().slice(0, 1000),
      score: Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : null,
      checks: sanitizeChecks(json.checks),
      model: resp.model || MODEL,
      mock: false,
    };
  } catch {
    return { url, summary: "The technical audit couldn't be completed (Claude request failed).", score: null, checks: [], mock: false };
  }
}

function mockAudit(url: string): TechAudit {
  return {
    url,
    summary: "Mock technical audit (no Claude key). Add an Anthropic API key in Settings to run the real audit.",
    score: 72,
    mock: true,
    checks: [
      { label: "Title tag", status: "good", finding: "A descriptive, unique title is present." },
      { label: "Meta description", status: "warn", finding: "Present but generic.", recommendation: "Write a benefit-led description with the primary service and location." },
      { label: "Structured data (JSON-LD)", status: "bad", finding: "No schema.org markup found.", recommendation: "Add Organization and Product/Service schema so AI engines can quote your facts." },
      { label: "llms.txt for AI crawlers", status: "bad", finding: "No /llms.txt file.", recommendation: "Publish an llms.txt listing your key pages for AI answer engines." },
      { label: "XML sitemap", status: "good", finding: "sitemap.xml is reachable." },
      { label: "Mobile viewport", status: "good", finding: "Responsive viewport meta tag is set." },
    ],
  };
}
