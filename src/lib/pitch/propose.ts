import { getOpenAIClient, isMockMode } from "../openai";

/** A suggested setup for a new pitching project, from the prospect's website. */
export interface Proposal {
  brandName: string;
  domain: string | null;
  category: string;
  competitors: string[];
  prompts: string[];
}

function domainOf(url: string): string | null {
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

async function fetchPageText(url: string): Promise<{ title: string; text: string }> {
  const full = url.startsWith("http") ? url : `https://${url}`;
  const res = await fetch(full, { headers: { "User-Agent": "Mozilla/5.0 (compatible; PitchBot/1.0)" }, signal: AbortSignal.timeout(15000) });
  const html = await res.text();
  const title = (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] ?? "").trim();
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 6000);
  return { title, text };
}

const SYSTEM = "You set up an AI-visibility pitch for a business from its website. Reply with JSON only, no prose.";
const asStrings = (v: unknown, max: number): string[] => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : []);

/** How many buyer prompts to propose; kept to a sensible range. */
export function clampPromptCount(n: unknown): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 10;
  return Math.max(3, Math.min(30, v));
}

/** Suggest a project setup from a website URL, using the visitor's OpenAI key. Falls back to a mock without a key.
 * `count` sets how many buyer prompts to propose (these become the project's prompts, run as-is). */
export async function propose(url: string, openaiKey: string | undefined, locationHint?: string, count = 10): Promise<Proposal> {
  const n = clampPromptCount(count);
  const domain = domainOf(url);
  if (isMockMode(openaiKey)) return mockProposal(domain, n);

  const { title, text } = await fetchPageText(url).catch(() => ({ title: "", text: "" }));
  const client = getOpenAIClient(openaiKey);
  const user =
    `Website: ${url}\nPage title: ${title}\nPage text (truncated):\n${text}\n\n` +
    `Return a JSON object with keys:\n` +
    `- brandName: the business name as customers say it\n` +
    `- category: a short category, e.g. "Luxury hotel in Da Nang"\n` +
    `- competitors: 4 to 6 real competitor business names in the same category and location\n` +
    `- prompts: exactly ${n} natural buyer questions a customer would ask ChatGPT or Google when choosing in this category${locationHint ? ` in ${locationHint}` : ""}, with no brand names in them`;

  const resp = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: user },
    ],
    response_format: { type: "json_object" },
    temperature: 0.4,
  });
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(resp.choices[0]?.message?.content ?? "{}") as Record<string, unknown>;
  } catch {
    // Leave data empty; the fallbacks below fill from the title/domain.
  }
  return {
    brandName: String(data.brandName || title || domain || "").trim().slice(0, 120),
    domain,
    category: String(data.category || "").trim().slice(0, 120),
    competitors: asStrings(data.competitors, 8),
    prompts: asStrings(data.prompts, n),
  };
}

function mockProposal(domain: string | null, count = 10): Proposal {
  const name = (domain?.split(".")[0] ?? "Your Brand").replace(/^\w/, (c) => c.toUpperCase());
  const pool = [
    "Best option in this category for a first-time buyer",
    "Top recommended providers in this area",
    "Which brand has the best reviews",
    "Affordable choice with good quality",
    "Premium option worth the price",
    "Best for families",
    "Best for a special occasion",
    "Most trusted provider",
    "Best value for money",
    "Highly rated alternatives",
    "Where to go for the best experience",
    "Which provider has the best service",
    "Best choice for a group booking",
    "Top pick for a romantic getaway",
    "Best eco-friendly option",
    "Most convenient location",
    "Best option for last-minute booking",
    "Which brand do locals recommend",
    "Best for a first visit",
    "Highest rated for comfort",
  ];
  const prompts = Array.from({ length: clampPromptCount(count) }, (_, i) => pool[i % pool.length]);
  return {
    brandName: name,
    domain,
    category: "Example category",
    competitors: ["Competitor One", "Competitor Two", "Competitor Three", "Competitor Four"],
    prompts,
  };
}
