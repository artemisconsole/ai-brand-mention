/**
 * Report Studio — server-only persistence.
 *
 * Reports live in the shared blob store alongside projects/runs, so they survive beyond a single browser
 * tab. A published report is also readable through its public link, /r/{shareId}, which never reveals the
 * editor id.
 *
 * SERVER ONLY: imports blobJson (→ fs/Vercel Blob/Supabase). Never import this from a client module,
 * or the storage driver gets pulled into the browser bundle. Client code talks to the REST routes.
 */

// SERVER ONLY. No `server-only` guard package is installed, but this module imports blobJson (→ fs),
// so any accidental client import fails the build loudly — which is the guard we rely on.
import sanitizeHtml from "sanitize-html";
import { readJson, writeJson, deleteJson } from "@/lib/blobJson";
import {
  REPORT_DOCUMENT_VERSION,
  coerceBlocks,
  newReportId,
  newShareId,
  type Block,
  type ReportDocument,
  type ReportKind,
  type ReportTheme,
} from "./document";

/** Rich-text (TipTap) policy: editorial markup only. */
const RICHTEXT_POLICY: sanitizeHtml.IOptions = {
  allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "code", "span"],
  allowedAttributes: { a: ["href", "target", "rel"], span: ["style"] },
  allowedStyles: { span: { color: [/^#[0-9a-f]{3,8}$/i, /^rgb\(/], "font-weight": [/^\d+$/, /^bold$/] } },
  transformTags: { a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer", target: "_blank" }) },
};

/** Legacy-section policy: presentational proposal markup (incl. inline SVG) produced by our renderer. */
const LEGACY_POLICY: sanitizeHtml.IOptions = {
  allowedTags: [
    ...sanitizeHtml.defaults.allowedTags,
    "img", "svg", "g", "path", "circle", "rect", "line", "polyline", "polygon", "text", "tspan", "defs", "linearGradient", "stop", "figure", "figcaption", "section", "header", "footer", "span",
  ],
  allowedAttributes: {
    "*": ["class", "style", "id"],
    a: ["href", "target", "rel"],
    img: ["src", "alt", "width", "height"],
    svg: ["width", "height", "viewbox", "viewBox", "fill", "xmlns", "role", "aria-label", "preserveaspectratio"],
    path: ["d", "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "transform", "stroke-linejoin", "stroke-linecap"],
    circle: ["cx", "cy", "r", "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "transform"],
    rect: ["x", "y", "width", "height", "rx", "fill", "stroke"],
    line: ["x1", "y1", "x2", "y2", "stroke", "stroke-width"],
    polyline: ["points", "fill", "stroke", "stroke-width"],
    polygon: ["points", "fill", "stroke"],
    text: ["x", "y", "fill", "font-size", "font-weight", "text-anchor", "transform"],
    tspan: ["x", "y", "fill"],
    stop: ["offset", "stop-color"],
    linearGradient: ["id", "x1", "y1", "x2", "y2"],
  },
  allowVulnerableTags: true,
};

/** Sanitize any HTML-bearing blocks. Runs server-side at save time so render paths can trust the HTML. */
function sanitizeBlocks(blocks: Block[]): Block[] {
  return blocks.map((bl) => {
    if (bl.type === "richtext") return { ...bl, html: sanitizeHtml(bl.html, RICHTEXT_POLICY) };
    if (bl.type === "legacySection") return { ...bl, html: sanitizeHtml(bl.html, LEGACY_POLICY) };
    return bl;
  });
}

const reportPath = (id: string) => `pitch/reports/${id}.json`;
const sharePath = (shareId: string) => `pitch/reports/shares/${shareId}.json`;
const INDEX_PATH = "pitch/reports/_index.json";
const ID_RE = /^[a-z0-9]+$/i;

/** Lightweight index row so the Studio can list saved reports without reading every document. */
export interface ReportIndexRow {
  id: string;
  shareId?: string;
  title: string;
  kind?: ReportKind;
  projectId?: string | null;
  published: boolean;
  updatedAt: string;
}

async function readIndex(): Promise<ReportIndexRow[]> {
  return (await readJson<ReportIndexRow[]>(INDEX_PATH)) ?? [];
}

/** How stale a row's "updated" time may get before an autosave refreshes it. */
const INDEX_REFRESH_MS = 60_000;

async function writeIndexRow(doc: ReportDocument): Promise<void> {
  const rows = await readIndex();
  const row: ReportIndexRow = {
    id: doc.id,
    shareId: doc.shareId,
    title: doc.title,
    kind: doc.kind,
    projectId: doc.projectId ?? null,
    published: doc.published,
    updatedAt: doc.updatedAt,
  };
  // The index is one shared document, so rewriting it on every autosave would let two people editing different
  // reports overwrite each other's rows. Skip the write when only the timestamp moved, and only slightly.
  const old = rows.find((r) => r.id === doc.id);
  const same =
    old && old.title === row.title && old.published === row.published && old.shareId === row.shareId && old.kind === row.kind && (old.projectId ?? null) === row.projectId;
  if (same && Date.parse(row.updatedAt) - Date.parse(old.updatedAt) < INDEX_REFRESH_MS) return;
  await writeJson(INDEX_PATH, [row, ...rows.filter((r) => r.id !== doc.id)].slice(0, 500));
}

export async function listReports(projectId?: string): Promise<ReportIndexRow[]> {
  // A row without a shareId predates drafts: those reports were marked published by default, not by anyone's choice.
  const rows = (await readIndex()).map((r) => (r.shareId ? r : { ...r, published: false }));
  return projectId ? rows.filter((r) => r.projectId === projectId) : rows;
}

/** Write a document, its public-link pointer (once) and its index row. */
async function persist(doc: ReportDocument): Promise<ReportDocument> {
  const shareId = doc.shareId ?? newShareId();
  const next: ReportDocument = { ...doc, shareId };
  await writeJson(reportPath(next.id), next);
  if (!doc.shareId) await writeJson(sharePath(shareId), { id: next.id });
  await writeIndexRow(next);
  return next;
}

export async function getReport(id: string): Promise<ReportDocument | null> {
  if (!ID_RE.test(id)) return null;
  const doc = await readJson<ReportDocument>(reportPath(id));
  // Reports saved before public links had their own id get one the first time they are opened. They come back as
  // drafts, because "published" was only their default then.
  return doc && !doc.shareId ? persist({ ...doc, published: false }) : doc;
}

/** The report behind a public link, or null when the link is unknown or the report is still a draft. */
export async function getSharedReport(shareId: string): Promise<ReportDocument | null> {
  if (!ID_RE.test(shareId)) return null;
  const pointer = await readJson<{ id: string }>(sharePath(shareId));
  if (!pointer || !ID_RE.test(pointer.id)) return null;
  const doc = await readJson<ReportDocument>(reportPath(pointer.id));
  return doc?.published ? doc : null;
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

function coerceTheme(v: unknown): ReportTheme {
  const t = (v ?? {}) as Record<string, unknown>;
  const brandKey = str(t.brandKey, 40) || "artemis";
  return { brandKey, accent: t.accent ? str(t.accent, 60) : undefined };
}

export interface SaveReportInput {
  title?: unknown;
  subtitle?: unknown;
  theme?: unknown;
  blocks?: unknown;
  projectId?: unknown;
  published?: unknown;
}

/**
 * Save an editor's changes to an existing report. Everything goes through the document-model validators; a field
 * that is left out keeps its stored value. Returns null when the report doesn't exist (e.g. it was deleted).
 */
export async function updateReport(id: string, input: SaveReportInput): Promise<ReportDocument | null> {
  const existing = await getReport(id);
  if (!existing) return null;
  return persist({
    ...existing,
    title: str(input.title, 300) || existing.title,
    subtitle: input.subtitle !== undefined ? str(input.subtitle, 500) || undefined : existing.subtitle,
    theme: input.theme !== undefined ? coerceTheme(input.theme) : existing.theme,
    blocks: input.blocks !== undefined ? sanitizeBlocks(coerceBlocks(input.blocks)) : existing.blocks,
    projectId: input.projectId !== undefined ? str(input.projectId, 60) || null : (existing.projectId ?? null),
    published: input.published !== undefined ? input.published === true : existing.published,
    updatedAt: new Date().toISOString(),
  });
}

export interface NewReport {
  title: string;
  subtitle?: string;
  kind: ReportKind;
  brandKey: string;
  blocks: Block[];
  projectId?: string | null;
}

/** Store a new report. It starts as a draft: nothing is public until someone publishes it. */
export async function createReport(input: NewReport): Promise<ReportDocument> {
  const now = new Date().toISOString();
  return persist({
    id: newReportId(),
    version: REPORT_DOCUMENT_VERSION,
    kind: input.kind,
    title: str(input.title, 300) || "Untitled report",
    subtitle: str(input.subtitle, 500) || undefined,
    theme: coerceTheme({ brandKey: input.brandKey }),
    blocks: sanitizeBlocks(coerceBlocks(input.blocks)),
    projectId: str(input.projectId, 60) || null,
    published: false,
    createdAt: now,
    updatedAt: now,
  });
}

/** Delete a report with its public link and every dataset uploaded to it. */
export async function deleteReport(id: string): Promise<void> {
  if (!ID_RE.test(id)) return;
  const doc = await readJson<ReportDocument>(reportPath(id));
  const datasets = (await readJson<ReportDatasetMeta[]>(datasetIndexPath(id))) ?? [];
  await deleteJson([
    reportPath(id),
    ...(doc?.shareId ? [sharePath(doc.shareId)] : []),
    ...(datasets.length ? [datasetIndexPath(id), ...datasets.map((d) => datasetPath(id, d.id))] : []),
  ]);
  const rows = await readIndex();
  await writeJson(INDEX_PATH, rows.filter((r) => r.id !== id));
}

/* ------------------------------------------------------------------ *
 * Datasets (CSV / published Google Sheet) attached to a report
 * ------------------------------------------------------------------ */

const datasetPath = (reportId: string, datasetId: string) => `pitch/reports/${reportId}/data/${datasetId}.json`;
const datasetIndexPath = (reportId: string) => `pitch/reports/${reportId}/data/_index.json`;

export interface ReportDataset {
  id: string;
  reportId: string;
  /** Where it came from. */
  source: "csv" | "googlesheet";
  name: string;
  /** For googlesheet: the original published URL, kept for re-sync. */
  sourceUrl?: string;
  columns: string[];
  rows: (string | number | null)[][];
  rowCount: number;
  createdAt: string;
}

export interface ReportDatasetMeta {
  id: string;
  source: ReportDataset["source"];
  name: string;
  sourceUrl?: string;
  columns: string[];
  rowCount: number;
  createdAt: string;
}

const toMeta = (d: ReportDataset): ReportDatasetMeta => ({
  id: d.id,
  source: d.source,
  name: d.name,
  sourceUrl: d.sourceUrl,
  columns: d.columns,
  rowCount: d.rowCount,
  createdAt: d.createdAt,
});

export async function saveDataset(d: ReportDataset): Promise<ReportDatasetMeta> {
  await writeJson(datasetPath(d.reportId, d.id), d);
  const idx = (await readJson<ReportDatasetMeta[]>(datasetIndexPath(d.reportId))) ?? [];
  const next = [toMeta(d), ...idx.filter((r) => r.id !== d.id)].slice(0, 50);
  await writeJson(datasetIndexPath(d.reportId), next);
  return toMeta(d);
}

export async function listDatasets(reportId: string): Promise<ReportDatasetMeta[]> {
  if (!ID_RE.test(reportId)) return [];
  return (await readJson<ReportDatasetMeta[]>(datasetIndexPath(reportId))) ?? [];
}

export async function getDataset(reportId: string, datasetId: string): Promise<ReportDataset | null> {
  if (!ID_RE.test(reportId) || !ID_RE.test(datasetId)) return null;
  return readJson<ReportDataset>(datasetPath(reportId, datasetId));
}
