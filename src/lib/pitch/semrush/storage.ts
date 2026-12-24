/**
 * Uploaded files and the sections made from them, kept per owner: a project (shared by all its reports) or a single
 * report that has no project. SERVER ONLY.
 */

import { randomBytes } from "crypto";
import { deleteJson, readJson, writeJson } from "@/lib/blobJson";
import { MAX_FILE_ROWS, rowCount } from "./parse";
import { DATAFORSEO, type DataFile, type DataFileMeta, type FileContent, type FileKind, type FillExtras, type KeywordRow, type SemrushFill, type SortedKeyword } from "./types";

const OWNER_RE = /^(project|report)-[A-Za-z0-9_]{4,60}$/;
export const isOwner = (owner: string) => OWNER_RE.test(owner);
const MAX_FILES = 12;

const indexPath = (owner: string) => `pitch/data/${owner}/_index.json`;
const filePath = (owner: string, id: string) => `pitch/data/${owner}/${id}.json`;
const fillPath = (owner: string) => `pitch/data/${owner}/_fill.json`;
const keywordsPath = (owner: string) => `pitch/data/${owner}/_keywords.json`;
const extrasPath = (owner: string) => `pitch/data/${owner}/_extras.json`;

export const listFiles = async (owner: string) => (await readJson<DataFileMeta[]>(indexPath(owner))) ?? [];
export const getFill = (owner: string) => readJson<SemrushFill>(fillPath(owner));
/** The keyword list is kept beside the sections, so reports don't each carry a copy of it. */
export const saveFill = async (owner: string, fill: SemrushFill, keywords: SortedKeyword[]) => {
  await Promise.all([writeJson(fillPath(owner), fill), writeJson(keywordsPath(owner), keywords)]);
};
export const getKeywords = async (owner: string) => (await readJson<SortedKeyword[]>(keywordsPath(owner))) ?? [];

export async function loadFiles(owner: string): Promise<DataFile[]> {
  const files = await Promise.all((await listFiles(owner)).map((m) => readJson<DataFile>(filePath(owner, m.id))));
  return files.filter((f) => f !== null);
}

const metaOf = (f: DataFile): DataFileMeta => ({ id: f.id, name: f.name, kind: f.kind, tool: f.tool, sites: f.sites, rowCount: f.rowCount, addedAt: f.addedAt });

export class TooManyFiles extends Error {}

const newFile = (name: string, content: FileContent): DataFile => ({ id: randomBytes(8).toString("hex"), name, kind: content.kind, tool: content.tool, sites: content.sites, rowCount: rowCount(content), addedAt: new Date().toISOString(), content });

/**
 * The files one fill may use. Two tools never agree on the same site's traffic, so they aren't mixed: uploads win,
 * because someone chose to add them.
 */
export function oneSource(files: DataFile[]): { files: DataFile[]; fetched: boolean } {
  const uploads = files.filter((f) => f.tool !== DATAFORSEO);
  return uploads.length ? { files: uploads, fetched: false } : { files, fetched: true };
}

export const getExtras = async (owner: string) => (await readJson<FillExtras>(extrasPath(owner))) ?? {};

/** Store what DataForSEO returned, in place of an earlier fetch. Uploads stay. */
export async function saveFetched(owner: string, data: Array<{ name: string; content: FileContent }>, extras: FillExtras): Promise<DataFile[]> {
  const index = await listFiles(owner);
  const files = data.map((d) => newFile(d.name, d.content));
  await Promise.all([...files.map((f) => writeJson(filePath(owner, f.id), f)), writeJson(extrasPath(owner), extras)]);
  await writeJson(indexPath(owner), [...index.filter((m) => m.tool !== DATAFORSEO), ...files.map(metaOf)]);
  await deleteJson(index.filter((m) => m.tool === DATAFORSEO).map((m) => filePath(owner, m.id)));
  return files;
}

export async function addFile(owner: string, name: string, content: FileContent): Promise<DataFileMeta[]> {
  const index = await listFiles(owner);
  // The same export uploaded again replaces the earlier one.
  const old = index.filter((m) => m.name === name);
  const kept = index.filter((m) => m.name !== name);
  if (kept.filter((m) => m.tool !== DATAFORSEO).length >= MAX_FILES) throw new TooManyFiles();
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
  await deleteJson([filePath(owner, id), ...(next.length ? [] : [fillPath(owner), keywordsPath(owner), extrasPath(owner)])]);
  return next;
}

export async function deleteOwnerData(owner: string): Promise<void> {
  if (!isOwner(owner)) return;
  const index = await listFiles(owner);
  await deleteJson([indexPath(owner), fillPath(owner), keywordsPath(owner), extrasPath(owner), ...index.map((m) => filePath(owner, m.id))]);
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
  const competitors = arr(o.competitors).slice(0, 200).flatMap((c) => {
    const { domain, traffic } = (c ?? {}) as Record<string, unknown>;
    return text(domain, 120) && num(traffic) !== null ? [{ domain: text(domain, 120).toLowerCase(), traffic: num(traffic)! }] : [];
  });
  const raw = o.raw as { columns?: unknown; rows?: unknown } | undefined;
  const content: FileContent = {
    kind: o.kind as FileKind,
    // An upload can't pass for data the app fetched itself.
    tool: text(o.tool, 40).replace(DATAFORSEO, "") || null,
    sites,
    keywords,
    competitors,
    ...(raw ? { raw: { columns: arr(raw.columns).slice(0, 40).map((c) => text(c, 120)), rows: arr(raw.rows).slice(0, 2000).map((r) => arr(r).slice(0, 40).map((c) => text(c, 300))) } } : {}),
  };
  return rowCount(content) ? content : null;
}
