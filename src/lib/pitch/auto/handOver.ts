import type { NextRequest } from "next/server";

/** Asks this same site to go on with a run in a fresh function. If that fails, the next look at the run restarts it. */
export const handOver = (req: NextRequest, projectId: string) => async (): Promise<void> => {
  const password = process.env.TEAM_PASSWORD?.trim();
  await fetch(new URL(`/api/pitch/auto/${projectId}`, req.nextUrl.origin), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(password ? { Authorization: `Bearer ${password}` } : {}) },
    body: JSON.stringify({ action: "continue" }),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => undefined);
};
