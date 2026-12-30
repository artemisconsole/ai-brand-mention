/**
 * Reads the "Data - …" tabs of a pitch Sheet (made by scripts/pitch-sheet.mjs in the seo-pitching repo, or laid out the
 * same way by hand). Signed in with Google it reads private Sheets; otherwise only link-shared ones. SERVER ONLY.
 */

import { sheetIdFrom } from "@/lib/google/content";
import { googleAccessToken } from "@/lib/google/oauth";
import { workbookFromXlsx } from "@/lib/google/sheetReader";
import { MAX_FILE_ROWS, readRows } from "./parse";
import type { FileContent } from "./types";

/** User-facing; the route maps it to 422. */
export class SyncError extends Error {}

const IS_DATA_TAB = /^data\b/i;
const MAX_TABS = 12;

export interface SheetTables {
  title: string;
  tables: Array<{ tab: string; content: FileContent }>;
  /** Data tabs that hold nothing a report section is made from, such as the history. */
  unused: string[];
}

interface Tab {
  title: string;
  rows: string[][];
}

async function readSignedIn(id: string, token: string): Promise<{ title: string; tabs: Tab[]; count: number }> {
  const get = async (path: string) => {
    const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (!res) throw new SyncError("Google Sheets didn't answer. Try again.");
    if (res.status === 403 || res.status === 404) throw new SyncError("The Google account you're signed in with can't open this Sheet. Ask its owner to share it with you.");
    if (!res.ok) throw new SyncError(`Google Sheets answered with an error (${res.status}). Try again in a minute.`);
    return (await res.json()) as Record<string, unknown>;
  };
  const meta = (await get("?fields=properties.title,sheets.properties(title,sheetType)")) as { properties?: { title?: string }; sheets?: Array<{ properties?: { title?: string; sheetType?: string } }> };
  const grids = (meta.sheets ?? []).filter((s) => s.properties?.sheetType !== "OBJECT").map((s) => s.properties?.title ?? "");
  const names = grids.filter((t) => IS_DATA_TAB.test(t)).slice(0, MAX_TABS);
  // Unformatted, because "302.643" is a different number depending on the Sheet's language.
  const ranges = names.map((t) => `ranges=${encodeURIComponent(`'${t.replace(/'/g, "''")}'!A1:AN${MAX_FILE_ROWS + 1}`)}`).join("&");
  const values = names.length ? ((await get(`/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`)) as { valueRanges?: Array<{ values?: unknown[][] }> }).valueRanges : [];
  return { title: meta.properties?.title ?? "Google Sheet", count: grids.length, tabs: names.map((title, i) => ({ title, rows: (values?.[i]?.values ?? []).map((r) => r.map((v) => String(v ?? "").trim())) })) };
}

async function readShared(id: string): Promise<{ title: string; tabs: Tab[]; count: number }> {
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { redirect: "follow", signal: AbortSignal.timeout(30_000) }).catch(() => null);
  // A private Sheet answers with a sign-in page.
  if (!res?.ok || !/spreadsheetml|octet-stream|zip/.test(res.headers.get("content-type") ?? "")) throw new SyncError("This Sheet is private. Sign in with Google below, or share it as “Anyone with the link”.");
  const name = res.headers.get("content-disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const book = await workbookFromXlsx(await res.arrayBuffer(), MAX_FILE_ROWS + 1);
  let title = "Google Sheet";
  try {
    if (name) title = decodeURIComponent(name).replace(/\.xlsx$/i, "");
  } catch {
    // An odd file name is no reason to stop.
  }
  return { title, count: book.tabs.length, tabs: book.tabs.filter((t) => IS_DATA_TAB.test(t.title)).slice(0, MAX_TABS).map((t) => ({ title: t.title, rows: t.matrix.map((r) => r.map((c) => c.text)) })) };
}

export async function readDataTabs(url: string, clientDomain: string): Promise<SheetTables> {
  const ref = sheetIdFrom(url);
  if (!ref) throw new SyncError("That isn't a Google Sheets link. Copy it from the address bar: it contains /spreadsheets/d/…");
  const token = await googleAccessToken();
  const { title, tabs, count } = token ? await readSignedIn(ref.id, token) : await readShared(ref.id);
  if (!tabs.length) throw new SyncError(`None of the ${count} tabs in this Sheet is named “Data - …”. Name the tabs to read “Data - Traffic”, “Data - Rankings” or “Data - Keywords”.`);
  const tables: SheetTables["tables"] = [];
  const unused: string[] = [];
  for (const tab of tabs) {
    const rows = tab.rows.filter((r) => r.some(Boolean));
    const content = rows.length > 1 ? readRows(rows, clientDomain) : null;
    if (content && content.kind !== "unknown") tables.push({ tab: tab.title, content });
    else unused.push(tab.title);
  }
  if (!tables.length) throw new SyncError(`The data tabs in this Sheet (${unused.join(", ")}) have no keywords, positions or traffic. Each needs one header row at the top.`);
  return { title, tables, unused };
}
