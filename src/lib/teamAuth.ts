import { createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * One password for the whole team (TEAM_PASSWORD). While it isn't set the site stays open, as before. A browser signs in
 * once and keeps a signed cookie; the Claude Code skill sends the password as a bearer token. Changing the password
 * signs everyone out. SERVER ONLY.
 */
export const SESSION_COOKIE = "abm_session";
export const SESSION_DAYS = 30;

const password = () => process.env.TEAM_PASSWORD?.trim() || null;
export const passwordSet = () => password() !== null;

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
const sign = (secret: string, text: string) => createHmac("sha256", secret).update(`abm-session:${text}`).digest("hex");

export function passwordMatches(input: string): boolean {
  const secret = password();
  return secret !== null && same(input, secret);
}

export function newSession(now = Date.now()): string {
  const secret = password();
  if (!secret) throw new Error("TEAM_PASSWORD is not set");
  const until = String(now + SESSION_DAYS * 86_400_000);
  return `${until}.${sign(secret, until)}`;
}

function sessionValid(cookie: string | undefined, now = Date.now()): boolean {
  const secret = password();
  const [until, signature] = (cookie ?? "").split(".");
  return Boolean(secret && until && signature) && same(signature, sign(secret!, until)) && Number(until) > now;
}

/** Whether a request may use the site: always while no password is set, else with a valid cookie or bearer token. */
export function signedIn(cookie: string | undefined, authorization: string | null): boolean {
  if (!passwordSet()) return true;
  const bearer = authorization?.match(/^Bearer (.+)$/i)?.[1]?.trim();
  return (bearer !== undefined && passwordMatches(bearer)) || sessionValid(cookie);
}

/** Vercel Cron signs its calls with CRON_SECRET; the cron routes check it again themselves. */
export function isCron(authorization: string | null): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret && authorization) && same(authorization!, `Bearer ${secret}`);
}
