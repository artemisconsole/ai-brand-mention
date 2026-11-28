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

/** Suggest a project setup from a website URL, using the visitor's OpenAI key. Falls back to a mock without a key. */
export async function propose(url: string, openaiKey: string | undefined, locationHint?: string): Promise<Proposal> {
  const domain = domainOf(url);
  if (isMockMode(openaiKey)) return mockProposal(domain);

  const { title, text } = await fetchPageText(url).catch(() => ({ title: "", text: "" }));
  const client = getOpenAIClient(openaiKey);
  const user =
    `Website: ${url}\nPage title: ${title}\nPage text (truncated):\n${text}\n\n` +
    `Return a JSON object with keys:\n` +
    `- brandName: the business name as customers say it\n` +
    `- category: a short category, e.g. "Luxury hotel in Da Nang"\n` +
    `- competitors: 4 to 6 real competitor business names in the same category and location\n` +
    `- prompts: 10 natural buyer questions a customer would ask ChatGPT or Google when choosing in this category${locationHint ? ` in ${locationHint}` : ""}, with no brand names in them`;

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
    prompts: asStrings(data.prompts, 15),
  };
}

function mockProposal(domain: string | null): Proposal {
  const name = (domain?.split(".")[0] ?? "Your Brand").replace(/^\w/, (c) => c.toUpperCase());
  return {
    brandName: name,
    domain,
    category: "Example category",
    competitors: ["Competitor One", "Competitor Two", "Competitor Three", "Competitor Four"],
    prompts: [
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
    ],
  };
}
