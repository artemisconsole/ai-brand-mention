/** One question to Claude, answered as JSON in the given shape. SERVER ONLY. */

import Anthropic from "@anthropic-ai/sdk";
import { UserError } from "../userError";
import { recordClaudeUsage } from "./usage";

/** Same model and pricing as the app's other Claude calls (see techAudit.ts). */
const MODEL = "claude-opus-5-5";
const PRICE = { input: 4, output: 20 };

export type Schema = Record<string, unknown>;
export const object = (properties: Record<string, Schema>): Schema => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
export const array = (items: Schema): Schema => ({ type: "array", items });
export const STRING: Schema = { type: "string" };
export const INTEGER: Schema = { type: "integer" };

export async function askClaude(system: string, user: string, schema: Schema, userKey?: string): Promise<Record<string, unknown>> {
  const apiKey = userKey?.trim() || process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new UserError(400, "Add your Claude API key in Settings first. Claude needs it to sort the keywords.");
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 200_000 });
  let res: Anthropic.Beta.BetaMessage;
  try {
    res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16_000,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new UserError(400, "Claude didn't accept that API key. Check it in Settings.");
    if (e instanceof Anthropic.RateLimitError) throw new UserError(429, "Claude's rate limit is reached. Wait a minute and try again.");
    if (e instanceof Anthropic.APIError && /credit balance/i.test(e.message)) throw new UserError(402, "The Claude account behind this key is out of credit.");
    throw new UserError(502, "Claude couldn't be reached. Your data is saved, so just try again.");
  }
  const inputTokens = res.usage.input_tokens;
  const outputTokens = res.usage.output_tokens;
  await recordClaudeUsage(userKey, { inputTokens, outputTokens, costUsd: (inputTokens * PRICE.input + outputTokens * PRICE.output) / 1e6 });
  if (res.stop_reason !== "end_turn") throw new UserError(502, res.stop_reason === "refusal" ? "Claude declined this request." : "Claude's answer was cut short. Try again, or use fewer keywords.");
  try {
    return JSON.parse(res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).at(-1) ?? "") as Record<string, unknown>;
  } catch {
    throw new UserError(502, "Claude's answer couldn't be read. Try again.");
  }
}
