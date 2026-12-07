import { createHash } from "crypto";
import { readJson, writeJson } from "../blobJson";
import { SERVER_KEY_ID, keyIdFromHash, keyLabel } from "../chatgpt/pricing";

/**
 * Claude (Anthropic) API usage: what the technical-audit calls spent, per API key (by fingerprint, never the key
 * itself) and per UTC day, one document per month. Mirrors the SerpApi and ChatGPT usage ledgers so the Proposal
 * Pitching Usage view can show Claude budget alongside them.
 */
export interface ClaudeTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}
interface ClaudeDay {
  byKey: Record<string, ClaudeTotals>;
}
interface ClaudeMonth {
  month: string;
  days: Record<string, ClaudeDay>;
}
interface ClaudeKeyInfo {
  label: string;
  firstSeen: string;
  lastUsed: string;
}
interface ClaudeSettings {
  keys: Record<string, ClaudeKeyInfo>;
}

const settingsPath = "claude/settings.json";
const monthPath = (month: string) => `claude/usage/${month}.json`;
const today = () => new Date().toISOString().slice(0, 10);

export function identifyClaudeKey(userKey?: string): { id: string; label: string } {
  const key = userKey?.trim();
  if (!key) return { id: SERVER_KEY_ID, label: "Server key" };
  return { id: keyIdFromHash(createHash("sha256").update(key).digest("hex")), label: keyLabel(key) };
}

/** Adds one call's token usage and cost to today's total for the key behind `userKey`. Best-effort. */
export async function recordClaudeUsage(userKey: string | undefined, u: { inputTokens: number; outputTokens: number; costUsd: number }): Promise<void> {
  try {
    const { id, label } = identifyClaudeKey(userKey);
    const now = new Date().toISOString();
    const settings = (await readJson<ClaudeSettings>(settingsPath)) ?? { keys: {} };
    settings.keys[id] = { label, firstSeen: settings.keys[id]?.firstSeen ?? now, lastUsed: now };
    await writeJson(settingsPath, settings);

    const day = today();
    const doc = (await readJson<ClaudeMonth>(monthPath(day.slice(0, 7)))) ?? { month: day.slice(0, 7), days: {} };
    const d = doc.days[day] ?? { byKey: {} };
    const t = d.byKey[id] ?? { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };
    t.calls += 1;
    t.inputTokens += u.inputTokens;
    t.outputTokens += u.outputTokens;
    t.costUsd += u.costUsd;
    d.byKey[id] = t;
    doc.days[day] = d;
    await writeJson(monthPath(doc.month), doc);
  } catch {
    // A failed usage write must never break the run.
  }
}

export interface ClaudeKeyRow {
  id: string;
  label: string;
  lastUsed: string | null;
  callsToday: number;
  costToday: number;
  costTotal: number;
}
export interface ClaudeUsageView {
  keys: ClaudeKeyRow[];
  costToday: number;
}

export async function claudeUsageView(months = 13): Promise<ClaudeUsageView> {
  const now = new Date();
  const ids = Array.from({ length: months }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const docs = await Promise.all(ids.map((m) => readJson<ClaudeMonth>(monthPath(m))));
  const settings = (await readJson<ClaudeSettings>(settingsPath)) ?? { keys: {} };
  const day = today();
  const todayCall: Record<string, number> = {};
  const todayCost: Record<string, number> = {};
  const totalCost: Record<string, number> = {};
  for (const doc of docs) {
    if (!doc) continue;
    for (const [d, dd] of Object.entries(doc.days)) {
      for (const [id, t] of Object.entries(dd.byKey)) {
        totalCost[id] = (totalCost[id] ?? 0) + t.costUsd;
        if (d === day) {
          todayCall[id] = (todayCall[id] ?? 0) + t.calls;
          todayCost[id] = (todayCost[id] ?? 0) + t.costUsd;
        }
      }
    }
  }
  const keys: ClaudeKeyRow[] = Object.entries(settings.keys)
    .map(([id, info]) => ({ id, label: info.label, lastUsed: info.lastUsed ?? null, callsToday: todayCall[id] ?? 0, costToday: todayCost[id] ?? 0, costTotal: totalCost[id] ?? 0 }))
    .sort((a, b) => b.costTotal - a.costTotal);
  return { keys, costToday: Object.values(todayCost).reduce((a, n) => a + n, 0) };
}
