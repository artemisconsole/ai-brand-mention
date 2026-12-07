import { claudeUsageView } from "@/lib/claude/usage";

/** Claude (Anthropic) API spend from the technical audit, per day and per key, last 13 months. */
export const runtime = "nodejs";

export async function GET() {
  const view = await claudeUsageView();
  return Response.json(view);
}
