import Anthropic from "@anthropic-ai/sdk";
import { recordClaudeUsage } from "../claude/usage";
import type { CrawlFacts } from "../dataforseo/labs";
import type { TechAudit, TechAuditCheck, TechImpact, TechPriority } from "./types";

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
const PRIORITIES = new Set<TechPriority>(["P1", "P2", "P3", "passed"]);
const IMPACTS = new Set<TechImpact>(["SEO + GEO", "GEO", "SEO", "GEO + UX"]);

/** Legacy status → severity bucket (bad=blocker, warn=high, info=medium, good=verified). */
export function priorityFromStatus(status: TechAuditCheck["status"]): TechPriority {
  return status === "bad" ? "P1" : status === "warn" ? "P2" : status === "info" ? "P3" : "passed";
}
function statusFromPriority(p: TechPriority): TechAuditCheck["status"] {
  return p === "P1" ? "bad" : p === "P2" ? "warn" : p === "P3" ? "info" : "good";
}

function sanitizeChecks(v: unknown): TechAuditCheck[] {
  if (!Array.isArray(v)) return [];
  const checks = v
    .map((c) => {
      const o = (c ?? {}) as Record<string, unknown>;
      const rawPriority = String(o.priority ?? "").trim() as TechPriority;
      const rawStatus = String(o.status ?? "").toLowerCase();
      // Prefer an explicit priority; otherwise derive it from the legacy status; keep both in sync.
      const priority: TechPriority = PRIORITIES.has(rawPriority)
        ? rawPriority
        : priorityFromStatus((STATUSES.has(rawStatus) ? rawStatus : "info") as TechAuditCheck["status"]);
      const status = STATUSES.has(rawStatus) ? (rawStatus as TechAuditCheck["status"]) : statusFromPriority(priority);
      const rawImpact = String(o.impact ?? "").trim() as TechImpact;
      const impact = IMPACTS.has(rawImpact) ? rawImpact : undefined;
      return {
        label: String(o.label ?? o.title ?? "").trim().slice(0, 120),
        status,
        priority,
        impact,
        finding: String(o.finding ?? "").trim().slice(0, 600),
        recommendation: (o.recommendation ?? o.fix) ? String(o.recommendation ?? o.fix).trim().slice(0, 600) : undefined,
      } as TechAuditCheck;
    })
    .filter((c) => c.label && c.finding)
    .slice(0, 16);
  // Stable priority ordering for the UI: P1 → P2 → P3 → passed.
  const rank: Record<TechPriority, number> = { P1: 0, P2: 1, P3: 2, passed: 3 };
  return checks.sort((a, b) => rank[a.priority ?? priorityFromStatus(a.status)] - rank[b.priority ?? priorityFromStatus(b.status)]);
}

/** Short status label under the readiness gauge. */
export function statusLabelFromScore(score: number | null): string {
  if (score == null) return "Unknown";
  if (score < 60) return "Action Required";
  if (score < 80) return "Needs Work";
  return "Search & AI Ready";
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

/** Fetch the tracked site's signals and have Claude write a basic technical SEO/GEO audit, with a crawl's findings if there was one. */
export async function runTechAudit(rawUrl: string, anthropicKey?: string, crawl?: CrawlFacts | null): Promise<TechAudit | null> {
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
  const client = new Anthropic({ apiKey: anthropicKey?.trim() || process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: crawl ? 150_000 : 60_000 });

  const system =
    "You are a senior technical SEO and GEO (generative engine optimisation) auditor. You judge how well a website is " +
    "set up to be found, crawled and cited by search engines and AI answer engines (ChatGPT, Google AI Overviews, Perplexity). " +
    "Base every finding only on the evidence given; never invent pages or tags you cannot see. Reply with JSON only, no prose.";

  const user =
    `Audit the homepage of ${url} for technical SEO and GEO readiness.\n\n` +
    `Site-level facts: robots.txt present=${!!robots}, sitemap.xml reachable=${sitemap}, llms.txt present=${llms}, homepage HTTP status=${home.status}.\n\n` +
    `robots.txt:\n${robotsText}\n\n` +
    `Homepage <head> and start of body:\n${head}\n\n` +
    (crawl
      ? `Crawl of ${crawl.pages} pages${crawl.finished ? "" : " (still going, so partial)"}. counts = how many pages or links show each thing; a name that describes something good (canonical, is_https) counts the pages that have it. site = checks on the whole site.\n${JSON.stringify({ counts: crawl.counts, site: crawl.site })}\nUse these figures in the findings where they matter, always as "x of ${crawl.pages} pages crawled".\n\n`
      : "") +
    `Return JSON: {"summary": "2-3 sentences on overall technical/GEO readiness", "score": <0-100 integer>, ` +
    `"checks": [{"label": "short check name", "priority": "P1|P2|P3|passed", "impact": "SEO + GEO|GEO|SEO|GEO + UX", ` +
    `"finding": "1-2 sentences on what you observed", "recommendation": "1-2 sentence concrete fix (omit when priority is passed)"}]}. ` +
    `priority: "P1" = critical blocker to resolve in month 1 (direct blocker to Google rendering or AI citation), ` +
    `"P2" = high priority (strengthens discoverability/speed), "P3" = medium optimisation, "passed" = already healthy (no fix needed). ` +
    `impact: which channels the issue affects. Keep findings and fixes concise (max 1-2 sentences each). ` +
    `Produce 8 to 14 checks covering: structured data (JSON-LD schema.org entity graph), crawlable copy & heading hierarchy (single H1), ` +
    `robots.txt asset/parameter blocking, llms.txt for AI crawlers, Open Graph/social entity signals, Core Web Vitals & page weight, ` +
    `internal linking/topic silos, XML sitemap & canonical hygiene, HTTPS/SSL, robots meta & snippet permissions, mobile viewport, and title/meta baseline. ` +
    `Include a realistic mix of P1/P2/P3 issues and genuinely-passed checks. Score reflects overall readiness.`;

  try {
    const resp = await client.messages.create({ model: MODEL, max_tokens: crawl ? 12_000 : 4000, system, messages: [{ role: "user", content: user }] });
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
    const finalScore = Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : null;
    return {
      url,
      summary: String(json.summary ?? "").trim().slice(0, 1000),
      statusLabel: statusLabelFromScore(finalScore),
      score: finalScore,
      checks: sanitizeChecks(json.checks),
      model: resp.model || MODEL,
      mock: false,
    };
  } catch {
    return { url, summary: "The technical audit couldn't be completed (Claude request failed).", score: null, checks: [], mock: false };
  }
}

function mockAudit(url: string): TechAudit {
  const score = 54;
  return {
    url,
    summary:
      "Core HTTPS, mobile viewport and indexability tags are intact, but three high-impact blockers restrict Google and AI retrieval: missing structured data, thin client-rendered copy with weak H1/H2 hierarchy, and overly broad robots.txt asset blocks.",
    statusLabel: statusLabelFromScore(score),
    score,
    mock: true,
    checks: [
      { label: "Structured Data (JSON-LD Entity Graph)", status: "bad", priority: "P1", impact: "SEO + GEO", finding: "Generic WebPage markup with no Organization/Product/Offer or FAQPage entities, so LLMs cannot reliably parse your services, pricing or FAQs.", recommendation: "Deploy connected Organization schema on the homepage and Product/Service + Offer + FAQPage JSON-LD across hub and detail pages." },
      { label: "Crawlable Copy & Heading Hierarchy (H1/H2)", status: "bad", priority: "P1", impact: "SEO + GEO", finding: "Key page copy is minimal or injected dynamically, and several pages lack a single descriptive H1 targeting non-brand intent.", recommendation: "Set one keyword-aligned H1 per hub page, then semantic H2 sections for highlights, options and direct Q&A facts." },
      { label: "robots.txt Asset & Parameter Blocking", status: "bad", priority: "P1", impact: "SEO", finding: "Wildcard rules disallow theme/plugin directories and all query strings, preventing Googlebot from rendering versioned CSS/JS.", recommendation: "Allow static CSS/JS directories, replace broad '/*?' with targeted rules, and verify the rendered DOM in Search Console." },
      { label: "llms.txt & AI Crawler Guidance", status: "warn", priority: "P2", impact: "GEO", finding: "No /llms.txt at the domain root, so AI crawlers have no curated index of flagship pages, credentials or terms.", recommendation: "Publish a clean /llms.txt summarising positioning and linking to the key hub, FAQ and enquiry pages." },
      { label: "Open Graph & Social Entity Signals", status: "warn", priority: "P2", impact: "GEO + UX", finding: "Missing og:image previews and mismatched locale tags weaken third-party citation snippets.", recommendation: "Define 1200x630 og:image tags with descriptive alt text per hub and standardise locale metadata." },
      { label: "Core Web Vitals & Page Weight", status: "warn", priority: "P2", impact: "SEO", finding: "Uncompressed gallery imagery and duplicate tracking tags push mobile LCP above 4s on landing pages.", recommendation: "Convert heroes to WebP with responsive srcset, consolidate tracking, and target mobile LCP under 2.5s." },
      { label: "Internal Linking & Topic Hub Silos", status: "info", priority: "P3", impact: "SEO + GEO", finding: "Detail pages sit isolated from topic hubs, diluting topical authority across clusters.", recommendation: "Implement hub-and-spoke breadcrumbs and contextual cross-links between hubs and supporting pages." },
      { label: "XML Sitemap & Canonical Hygiene", status: "info", priority: "P3", impact: "SEO", finding: "The sitemap includes thin tag/archive URLs alongside core pages, wasting crawl budget.", recommendation: "Noindex thin archives, prune low-value URLs and enforce self-referencing HTTPS canonicals." },
      { label: "HTTPS & SSL Security", status: "good", priority: "passed", impact: "SEO", finding: "Primary URLs serve HTTP 200 over HTTPS with clean redirects." },
      { label: "Robots Meta & Snippet Permissions", status: "good", priority: "passed", impact: "GEO", finding: "index, follow, max-snippet:-1 and max-image-preview:large allow full rich snippets and AI previews." },
      { label: "Mobile Viewport Configuration", status: "good", priority: "passed", impact: "SEO", finding: "A responsive viewport meta tag is implemented site-wide." },
      { label: "Core Brand Title & Meta Baseline", status: "good", priority: "passed", impact: "SEO", finding: "Brand title and meta description tags are present without truncation." },
    ],
  };
}
