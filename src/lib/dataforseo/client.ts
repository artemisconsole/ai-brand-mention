/**
 * DataForSEO calls: signs in with the server's API login, keeps answers for 30 days so a run that is repeated or picked
 * up again doesn't pay twice, and stops at a daily spending limit. SERVER ONLY.
 */

import { createHash } from "crypto";
import { readJson, writeJson } from "../blobJson";
import { UserError } from "../userError";

/** Their sandbox (https://sandbox.dataforseo.com) can be put here to try things without spending. */
const base = () => (process.env.DATAFORSEO_BASE_URL?.trim() || "https://api.dataforseo.com").replace(/\/+$/, "");
const login = () => process.env.DATAFORSEO_LOGIN?.trim();
const secret = () => process.env.DATAFORSEO_PASSWORD?.trim();
export const dataForSeoReady = () => Boolean(login() && secret());

export const DEFAULT_DAILY_LIMIT_USD = 15;
export function dailyLimitUsd(): number {
  const own = Number(process.env.DATAFORSEO_DAILY_LIMIT_USD);
  return Number.isFinite(own) && own > 0 ? own : DEFAULT_DAILY_LIMIT_USD;
}

interface MonthUsage {
  days: Record<string, { calls: number; costUsd: number }>;
}
const today = () => new Date().toISOString().slice(0, 10);
const usagePath = (day: string) => `dataforseo/usage/${day.slice(0, 7)}.json`;

export async function spentTodayUsd(): Promise<number> {
  const day = today();
  return (await readJson<MonthUsage>(usagePath(day)))?.days[day]?.costUsd ?? 0;
}

/** Calls run side by side but share one document, so their costs are written one after another. */
let ledger: Promise<void> = Promise.resolve();
function recordCost(costUsd: number): Promise<void> {
  ledger = ledger
    .then(async () => {
      const day = today();
      const doc = (await readJson<MonthUsage>(usagePath(day))) ?? { days: {} };
      const was = doc.days[day] ?? { calls: 0, costUsd: 0 };
      doc.days[day] = { calls: was.calls + 1, costUsd: was.costUsd + costUsd };
      await writeJson(usagePath(day), doc);
    })
    .catch(() => undefined);
  return ledger;
}

interface Envelope {
  status_code?: number;
  status_message?: string;
  tasks?: Array<{ id?: string; status_code?: number; status_message?: string; cost?: number; result?: unknown[] | null }>;
}

function problem(http: number, code: number, message: string): UserError {
  if (http === 401 || code === 40100) return new UserError(502, "DataForSEO didn't accept the login. Check DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD on the server: they are the API login and API password from app.dataforseo.com, not the website password.");
  if (http === 402 || code === 40200 || code === 40210) return new UserError(402, "The DataForSEO account is out of credit. Top it up, then try again.");
  if (http === 429 || code === 40202) return new UserError(429, "DataForSEO's rate limit is reached. Wait a minute and try again.");
  return new UserError(502, `DataForSEO couldn't answer: ${message.slice(0, 200) || `error ${code || http}`}`);
}

const NO_RESULTS = 40102;

async function request(path: string, task: object | null): Promise<{ id: string | null; result: unknown[]; costUsd: number }> {
  if (!dataForSeoReady()) throw new UserError(409, "DataForSEO isn't set up on the server yet.");
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    let body: Envelope | null;
    try {
      res = await fetch(`${base()}/v3/${path}`, {
        method: task ? "POST" : "GET",
        headers: { Authorization: `Basic ${Buffer.from(`${login()}:${secret()}`).toString("base64")}`, "Content-Type": "application/json" },
        ...(task ? { body: JSON.stringify([task]) } : {}),
        signal: AbortSignal.timeout(120_000),
      });
      body = (await res.json().catch(() => null)) as Envelope | null;
    } catch {
      if (attempt < 2) continue;
      throw new UserError(502, "DataForSEO couldn't be reached. Try again in a few minutes.");
    }
    const done = body?.tasks?.[0];
    const code = done?.status_code ?? body?.status_code ?? 0;
    if (code === NO_RESULTS) return { id: null, result: [], costUsd: done?.cost ?? 0 };
    if (res.ok && done && code >= 20000 && code < 30000) return { id: done.id ?? null, result: done.result ?? [], costUsd: done.cost ?? 0 };
    if (attempt < 2 && (res.status >= 500 || code >= 50000)) continue;
    throw problem(res.status, code, done?.status_message ?? body?.status_message ?? "");
  }
}

const CACHE_DAYS = 30;

/**
 * One call, boiled down by `reduce` to what the app needs (answers run to megabytes) and kept for 30 days.
 * `reduce` gets an empty list when DataForSEO has nothing for this request. `onCost` hears what a paid call cost.
 */
export async function dataForSeo<T>(path: string, task: object | null, reduce: (result: unknown[]) => T, onCost?: (usd: number) => void): Promise<T> {
  const key = createHash("sha256").update(`${path}\n${JSON.stringify(task)}`).digest("hex").slice(0, 40);
  const cached = await readJson<{ at: string; value: T }>(`dataforseo/cache/${key}.json`);
  if (cached && Date.now() - Date.parse(cached.at) < CACHE_DAYS * 86_400_000) return cached.value;
  const before = task ? await spentTodayUsd() : 0;
  if (before >= dailyLimitUsd()) throw new UserError(429, `Today's DataForSEO limit of $${dailyLimitUsd()} is reached. Raise DATAFORSEO_DAILY_LIMIT_USD on the server, or continue tomorrow.`);
  const { result, costUsd } = await request(path, task);
  onCost?.(costUsd);
  const value = reduce(result);
  await Promise.all([writeJson(`dataforseo/cache/${key}.json`, { at: new Date().toISOString(), value }), costUsd ? recordCost(costUsd) : null]);
  return value;
}

/** Starts a task that runs on their side; the id is for asking after it. Never cached. */
export async function startTask(path: string, task: object, onCost?: (usd: number) => void): Promise<string | null> {
  if ((await spentTodayUsd()) >= dailyLimitUsd()) return null;
  const { id, costUsd } = await request(path, task);
  onCost?.(costUsd);
  if (costUsd) await recordCost(costUsd);
  return id;
}
/** The state of such a task now. Never cached. */
export const readTask = async (path: string): Promise<unknown> => (await request(path, null)).result[0] ?? null;
