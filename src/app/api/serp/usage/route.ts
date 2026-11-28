import { serpUsageView } from "@/lib/serp/usage";

/** SerpApi usage (Google AI Overview searches) per day and per key, last 13 months. */
export const runtime = "nodejs";

export async function GET() {
  const view = await serpUsageView();
  return Response.json(view);
}
