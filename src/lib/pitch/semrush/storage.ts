/**
 * Uploaded files and the sections made from them, kept per owner: a project (shared by all its reports) or a single
 * report that has no project. SERVER ONLY.
 */

import { randomBytes } from "crypto";
import { deleteJson, readJson, writeJson } from "@/lib/blobJson";
import type { SemrushPlan } from "./guide";
import { MAX_FILE_ROWS, rowCount } from "./parse";
import type { DataFile, DataFileMeta, DomainTotals, FileContent, FileKind, KeywordRow, LinkedSheet, SemrushFill } from "./types";

const OWNER_RE = /^(project|report)-[A-Za-z0-9_]{4,60}$/;
export const isOwner = (owner: string) => OWNER_RE.test(owner);
const MAX_FILES = 12;

const indexPath = (owner: string) => `pitch/data/${owner}/_index.json`;
const filePath = (owner: string, id: string) => `pitch/data/${owner}/${id}.json`;
const fillPath = (owner: string) => `pitch/data/${owner}/_fill.json`;
const planPath = (owner: string) => `pitch/data/${owner}/_plan.json`;
const sheetPath = (owner: string) => `pitch/data/${owner}/_sheet.json`;

export const listFiles = async (owner: string) => (await readJson<DataFileMeta[]>(indexPath(owner))) ?? [];
export const getFill = (owner: string) => readJson<SemrushFill>(fillPath(owner));
export const saveFill = (owner: string, fill: SemrushFill) => writeJson(fillPath(owner), fill);

export const getPlan = (owner: string) => readJson<SemrushPlan>(planPath(owner));
export const savePlan = (owner: string, plan: SemrushPlan) => writeJson(planPath(owner), plan);

export const getSheet = (owner: string) => readJson<LinkedSheet>(sheetPath(owner));

export async function loadFiles(owner: string): Promise<DataFile[]> {
  const files = await Promise.all((await listFiles(owner)).map((m) => readJson<DataFile>(filePath(owner, m.id))));
  return files.filter((f) => f !== null);
}

const metaOf = (f: DataFile): DataFileMeta => ({ id: f.id, name: f.name, kind: f.kind, tool: f.tool, sites: f.sites, rowCount: f.rowCount, addedAt: f.addedAt, ...(f.synced ? { synced: true as const } : {}) });

export class TooManyFiles extends Error {}

const newFile = (name: string, content: FileContent): DataFile => ({ id: randomBytes(8).toString("hex"), name, kind: content.kind, tool: content.tool, sites: content.sites, rowCount: rowCount(content), addedAt: new Date().toISOString(), content });

/** Take over the tables of the linked Sheet. A tab that didn't change keeps its file, so the sections stay up to date. */
export async function syncFiles(owner: string, tables: Array<{ tab: string; content: FileContent }>, sheet: LinkedSheet): Promise<{ files: DataFileMeta[]; sheet: LinkedSheet; changed: number }> {
  const index = await listFiles(owner);
  const before = index.filter((m) => m.synced);
  const others = index.filter((m) => !m.synced);
  if (others.length + tables.length > MAX_FILES) throw new TooManyFiles();
  const saved = await Promise.all(before.map((m) => readJson<DataFile>(filePath(owner, m.id))));
  const same = (a: FileContent, b: FileContent) => JSON.stringify(a) === JSON.stringify(b);
  const files = tables.map(({ tab, content }) => {
    const old = saved.find((f) => f?.name === tab && same(f.content, content));
    return old ? { file: old, isNew: false } : { file: { ...newFile(tab, content), synced: true as const }, isNew: true };
  });
  await Promise.all(files.filter((f) => f.isNew).map(({ file }) => writeJson(filePath(owner, file.id), file)));
  const next = [...others, ...files.map(({ file }) => metaOf(file))];
  await Promise.all([writeJson(indexPath(owner), next), writeJson(sheetPath(owner), sheet)]);
  const gone = before.filter((m) => !next.some((n) => n.id === m.id));
  if (gone.length) await deleteJson(gone.map((m) => filePath(owner, m.id)));
  return { files: next, sheet, changed: files.filter((f) => f.isNew).length };
}

export async function addFile(owner: string, name: string, content: FileContent): Promise<DataFileMeta[]> {
  const index = await listFiles(owner);
  // The same export uploaded again replaces the earlier one.
  const old = index.filter((m) => m.name === name);
  const kept = index.filter((m) => m.name !== name);
  if (kept.length >= MAX_FILES) throw new TooManyFiles();
  const file = newFile(name, content);
  await writeJson(filePath(owner, file.id), file);
  const next = [...kept, metaOf(file)];
  await writeJson(indexPath(owner), next);
  if (old.length) await deleteJson(old.map((m) => filePath(owner, m.id)));
  return next;
}

/** Store files Claude has since recognised. */
export async function updateFiles(owner: string, files: DataFile[]): Promise<void> {
  const index = await listFiles(owner);
  const changed = files.filter((f) => index.some((m) => m.id === f.id && m.kind !== f.kind));
  if (!changed.length) return;
  await Promise.all(changed.map((f) => writeJson(filePath(owner, f.id), f)));
  await writeJson(
    indexPath(owner),
    index.map((m) => {
      const f = changed.find((x) => x.id === m.id);
      return f ? metaOf(f) : m;
    }),
  );
}

export async function removeFile(owner: string, id: string): Promise<DataFileMeta[]> {
  const index = await listFiles(owner);
  if (!index.some((m) => m.id === id)) return index;
  const next = index.filter((m) => m.id !== id);
  await writeJson(indexPath(owner), next);
  // Without files there is nothing left to back the figures up.
  await deleteJson([filePath(owner, id), ...(next.length ? [] : [fillPath(owner)])]);
  return next;
}

export async function deleteOwnerData(owner: string): Promise<void> {
  if (!isOwner(owner)) return;
  const index = await listFiles(owner);
  await deleteJson([indexPath(owner), fillPath(owner), planPath(owner), sheetPath(owner), ...index.map((m) => filePath(owner, m.id))]);
}

/** A file's content as sent by the browser, checked value by value. Null when it isn't one. */
export function coerceContent(v: unknown): FileContent | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : null);
  const arr = (x: unknown) => (Array.isArray(x) ? x : []);
  if (!["positions", "gap", "keywords", "competitors", "unknown"].includes(o.kind as string)) return null;
  const sites = arr(o.sites).slice(0, 12).map((s) => text(s, 120).toLowerCase());
  const keywords = arr(o.keywords)
    .slice(0, MAX_FILE_ROWS)
    .flatMap((r): KeywordRow[] => {
      const [keyword, volume, intent, traffic, ranks] = arr(r);
      return text(keyword, 120) ? [[text(keyword, 120), num(volume), text(intent, 60), num(traffic), sites.map((_, i) => num(arr(ranks)[i]))]] : [];
    });
  const competitors = arr(o.competitors).slice(0, 200).flatMap((c): DomainTotals[] => {
    const { domain, traffic, ...rest } = (c ?? {}) as Record<string, unknown>;
    const more = Object.fromEntries((["nonBrand", "keywords", "top10"] as const).flatMap((k) => (num(rest[k]) === null ? [] : [[k, num(rest[k])!]])));
    return text(domain, 120) && num(traffic) !== null ? [{ domain: text(domain, 120).toLowerCase(), traffic: num(traffic)!, ...more }] : [];
  });
  const raw = o.raw as { columns?: unknown; rows?: unknown } | undefined;
  const content: FileContent = {
    kind: o.kind as FileKind,
    tool: text(o.tool, 40) || null,
    sites,
    keywords,
    competitors,
    ...(text(o.source, 300) ? { source: text(o.source, 300) } : {}),
    ...(raw ? { raw: { columns: arr(raw.columns).slice(0, 40).map((c) => text(c, 120)), rows: arr(raw.rows).slice(0, 2000).map((r) => arr(r).slice(0, 40).map((c) => text(c, 300))) } } : {}),
  };
  return rowCount(content) ? content : null;
}
