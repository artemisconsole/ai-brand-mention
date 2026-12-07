import type { NextRequest } from "next/server";

/**
 * Checks the keys a visitor pastes into the run form, so they get feedback before running: whether the OpenAI key
 * is valid, and how many SerpApi searches the key has left. Keys are used for this request only and never stored
 * or logged (same as the run itself). Runs server-side to avoid CORS and to keep the keys off third-party origins
 * in the browser.
 */
export const runtime = "nodejs";

interface Body {
  openaiKey?: string;
  serpApiKey?: string;
  anthropicKey?: string;
}

export interface OpenAiCheck {
  ok: boolean;
  error?: string;
}
export interface SerpApiCheck {
  ok: boolean;
  searchesLeft?: number;
  plan?: string;
  error?: string;
}

async function checkOpenAi(key: string): Promise<OpenAiCheck> {
  try {
    const res = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${key}` } });
    if (res.ok) return { ok: true };
    if (res.status === 401) return { ok: false, error: "Invalid OpenAI key" };
    if (res.status === 429) return { ok: false, error: "Valid key, but rate-limited or out of quota" };
    return { ok: false, error: `OpenAI returned ${res.status}` };
  } catch {
    return { ok: false, error: "Couldn't reach OpenAI" };
  }
}

async function checkSerpApi(key: string): Promise<SerpApiCheck> {
  try {
    const res = await fetch(`https://serpapi.com/account?api_key=${encodeURIComponent(key)}`);
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !data) {
      const err = data && typeof data.error === "string" ? data.error : `SerpApi returned ${res.status}`;
      return { ok: false, error: err };
    }
    const left =
      typeof data.total_searches_left === "number" ? data.total_searches_left : typeof data.plan_searches_left === "number" ? (data.plan_searches_left as number) : undefined;
    return { ok: true, searchesLeft: left, plan: typeof data.plan_name === "string" ? data.plan_name : undefined };
  } catch {
    return { ok: false, error: "Couldn't reach SerpApi" };
  }
}

async function checkAnthropic(key: string): Promise<OpenAiCheck> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/models", { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } });
    if (res.ok) return { ok: true };
    if (res.status === 401 || res.status === 403) return { ok: false, error: "Invalid Claude key" };
    if (res.status === 429) return { ok: false, error: "Valid key, but rate-limited or out of quota" };
    return { ok: false, error: `Anthropic returned ${res.status}` };
  } catch {
    return { ok: false, error: "Couldn't reach Anthropic" };
  }
}

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const openaiKey = body.openaiKey?.trim();
  const serpApiKey = body.serpApiKey?.trim();
  const anthropicKey = body.anthropicKey?.trim();
  const [openai, serpapi, anthropic] = await Promise.all([
    openaiKey ? checkOpenAi(openaiKey) : Promise.resolve(undefined),
    serpApiKey ? checkSerpApi(serpApiKey) : Promise.resolve(undefined),
    anthropicKey ? checkAnthropic(anthropicKey) : Promise.resolve(undefined),
  ]);
  return Response.json({ openai, serpapi, anthropic });
}
