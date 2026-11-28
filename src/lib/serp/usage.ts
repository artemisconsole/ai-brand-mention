import { createHash } from "crypto";
import { readJson, writeJson } from "../blobJson";
import { SERVER_KEY_ID, keyIdFromHash, keyLabel } from "../chatgpt/pricing";

/**
 * SerpApi usage: how many searches this tool spent, per API key (by fingerprint, never the key itself) and per UTC
 * day, in one document per month. Mirrors the ChatGPT usage ledger. A "search" is one SerpApi request/credit
 * (a Google AI Overview is one or two). The visitor's own key is identified by a hash prefix + its last 4 chars.
 */
export interface SerpTotals {
  searches: number;
}
interface SerpDay {
  byKey: Record<string, SerpTotals>;
  runs: number;
}
interface SerpMonth {
  month: string;
  days: Record<string, SerpDay>;
}
interface SerpKeyInfo {
  label: string;
  firstSeen: string;
  lastUsed: string;
}
interface SerpSettings {
  keys: Record<string, SerpKeyInfo>;
}

const settingsPath = "serp/settings.json";
const monthPath = (month: string) => `serp/usage/${month}.json`;
const today = () => new Date().toISOString().slice(0, 10);

export function identifySerpKey(userKey?: string): { id: string; label: string } {
  const key = userKey?.trim();
  if (!key) return { id: SERVER_KEY_ID, label: "Server key pool" };
  return { id: keyIdFromHash(createHash("sha256").update(key).digest("hex")), label: keyLabel(key) };
}

/** Adds `searches` to today's total for the key behind `userKey` (or the server pool). Best-effort. */
export async function recordSerpSearches(userKey: string | undefined, searches: number): Promise<void> {
  if (searches <= 0) return;
  try {
    const { id, label } = identifySerpKey(userKey);
    const now = new Date().toISOString();
    const settings = (await readJson<SerpSettings>(settingsPath)) ?? { keys: {} };
    settings.keys[id] = { label, firstSeen: settings.keys[id]?.firstSeen ?? now, lastUsed: now };
    await writeJson(settingsPath, settings);

    const day = today();
    const doc = (await readJson<SerpMonth>(monthPath(day.slice(0, 7)))) ?? { month: day.slice(0, 7), days: {} };
    const d = doc.days[day] ?? { byKey: {}, runs: 0 };
    const t = d.byKey[id] ?? { searches: 0 };
    t.searches += searches;
    d.byKey[id] = t;
    d.runs += 1;
    doc.days[day] = d;
    await writeJson(monthPath(doc.month), doc);
  } catch {
    // A failed usage write must never break the run.
  }
}

export interface SerpKeyRow {
  id: string;
  label: string;
  lastUsed: string | null;
  searchesToday: number;
  searchesTotal: number;
}
export interface SerpUsageView {
  keys: SerpKeyRow[];
  history: Array<{ day: string; searches: number }>;
  searchesToday: number;
}

export async function serpUsageView(months = 13): Promise<SerpUsageView> {
  const now = new Date();
  const ids = Array.from({ length: months }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const docs = await Promise.all(ids.map((m) => readJson<SerpMonth>(monthPath(m))));
  const settings = (await readJson<SerpSettings>(settingsPath)) ?? { keys: {} };
  const day = today();
  const todayByKey: Record<string, number> = {};
  const totalByKey: Record<string, number> = {};
  const history: Array<{ day: string; searches: number }> = [];
  for (const doc of docs) {
    if (!doc) continue;
    for (const [d, dd] of Object.entries(doc.days)) {
      let total = 0;
      for (const [id, t] of Object.entries(dd.byKey)) {
        total += t.searches;
        totalByKey[id] = (totalByKey[id] ?? 0) + t.searches;
        if (d === day) todayByKey[id] = (todayByKey[id] ?? 0) + t.searches;
      }
      history.push({ day: d, searches: total });
    }
  }
  history.sort((a, b) => (a.day < b.day ? -1 : 1));
  const keys: SerpKeyRow[] = Object.entries(settings.keys)
    .map(([id, info]) => ({ id, label: info.label, lastUsed: info.lastUsed ?? null, searchesToday: todayByKey[id] ?? 0, searchesTotal: totalByKey[id] ?? 0 }))
    .sort((a, b) => b.searchesTotal - a.searchesTotal);
  return { keys, history, searchesToday: Object.values(todayByKey).reduce((a, n) => a + n, 0) };
}
