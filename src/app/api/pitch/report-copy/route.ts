import type { NextRequest } from "next/server";
import { isMockMode } from "@/lib/openai";
import { createChatCompletion } from "@/lib/execute";
import { isReasoningModel } from "@/lib/chatgpt/pricing";

/** Writes the report's prose — the opening summary, the headline insight, and the opportunities — from the computed
 * facts, using GPT-5.5. Returns {} without a key (mock); the report then falls back to its computed template text. */
export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = "gpt-5.5";

export async function POST(req: NextRequest) {
  let body: { facts?: unknown; openaiKey?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const facts = body.facts;
  if (!facts || typeof facts !== "object") return Response.json({});

  const key = body.openaiKey?.trim() || undefined;
  if (isMockMode(key)) return Response.json({});

  try {
    const reasoning = isReasoningModel(MODEL);
    const completion = await createChatCompletion(
      {
        model: MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are a senior GEO (generative engine optimisation) analyst writing a client-facing AI-visibility pitch report. " +
              "Write in clear, confident British English, third person, no hype, no em-dashes, no markdown. Use only the numbers given — never invent figures, brands, prompts or citations. Reply with JSON only.",
          },
          {
            role: "user",
            content:
              "Here are the computed facts of one run (percentages are already rounded strings where given):\n\n" +
              JSON.stringify(facts, null, 2) +
              "\n\nReturn JSON with exactly these keys:\n" +
              `- "summary": 2 to 3 sentences. First sentence: across how many buyer prompts on which engines (and location/date if given), the brand was named in X% of the AI answers, and how that ranks. Then how it compares to the leaders and its share of voice.\n` +
              `- "insight": 1 to 2 sentences naming the single most important takeaway (its rank, the gap to the leader, the weakest engine, or the prompt themes where it is absent and who wins them instead).\n` +
              `- "opportunities": an array of exactly 3 concrete, specific actions, each 1 to 2 sentences, grounded in the gaps and the most-cited sites. Reference the real prompt themes, competitor names and citation domains from the facts.`,
          },
        ],
        response_format: { type: "json_object" },
        ...(reasoning ? { reasoning_effort: "low" as const } : { temperature: 0.4 }),
        max_tokens: 2500,
      },
      key
    );
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(completion.choices[0]?.message?.content ?? "{}") as Record<string, unknown>;
    } catch {
      data = {};
    }
    const summary = typeof data.summary === "string" ? data.summary.trim() : "";
    const insight = typeof data.insight === "string" ? data.insight.trim() : "";
    const opportunities = Array.isArray(data.opportunities)
      ? data.opportunities.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
      : [];
    return Response.json({ summary, insight, opportunities });
  } catch {
    return Response.json({});
  }
}
