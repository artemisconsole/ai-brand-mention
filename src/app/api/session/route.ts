import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { newSession, passwordMatches, passwordSet, SESSION_COOKIE, SESSION_DAYS } from "@/lib/teamAuth";

/** Sign in with the team password (POST { password }) or out (DELETE). */
export const runtime = "nodejs";

/** Wrong tries on this server in the last 10 minutes. Slows guessing down; a long password is what stops it. */
let misses: number[] = [];
const MAX_MISSES = 20;

export async function POST(req: NextRequest) {
  if (!passwordSet()) return Response.json({ ok: true });
  misses = misses.filter((t) => t > Date.now() - 600_000);
  if (misses.length >= MAX_MISSES) return Response.json({ error: "Too many wrong tries. Wait 10 minutes." }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
  if (typeof body?.password !== "string" || !passwordMatches(body.password.trim())) {
    misses.push(Date.now());
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: "That's not the team password." }, { status: 401 });
  }
  (await cookies()).set(SESSION_COOKIE, newSession(), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86_400 });
  return Response.json({ ok: true });
}

export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
