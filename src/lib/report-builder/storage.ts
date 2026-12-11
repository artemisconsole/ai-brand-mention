/**
 * Report Studio — server-only persistence.
 *
 * Reports live in the shared blob store alongside projects/runs, so a live share link resolves for
 * anyone (the "fully public" MVP) and the data survives beyond a single browser tab.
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
  type Block,
  type ReportDocument,
  type ReportTheme,
} from "./document";

/** Rich-text (TipTap) policy: editorial markup only. */
const RICHTEXT_POLICY: sanitizeHtml.IOptions = {
  allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "h3", "h4", "blockquote", "code", "span"],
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
const INDEX_PATH = "pitch/reports/_index.json";

/** Lightweight index row so the Studio can list saved reports without reading every document. */
export interface ReportIndexRow {
  id: string;
  title: string;
  projectId?: string | null;
  published: boolean;
  updatedAt: string;
}

async function readIndex(): Promise<ReportIndexRow[]> {
  return (await readJson<ReportIndexRow[]>(INDEX_PATH)) ?? [];
}

async function writeIndexRow(doc: ReportDocument): Promise<void> {
  const rows = await readIndex();
  const row: ReportIndexRow = {
    id: doc.id,
    title: doc.title,
    projectId: doc.projectId ?? null,
    published: doc.published,
    updatedAt: doc.updatedAt,
  };
  const next = [row, ...rows.filter((r) => r.id !== doc.id)].slice(0, 500);
  await writeJson(INDEX_PATH, next);
}

export async function listReports(projectId?: string): Promise<ReportIndexRow[]> {
  const rows = await readIndex();
  return projectId ? rows.filter((r) => r.projectId === projectId) : rows;
}

export async function getReport(id: string): Promise<ReportDocument | null> {
  if (!id || !/^[a-z0-9]+$/i.test(id)) return null;
  return readJson<ReportDocument>(reportPath(id));
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

function coerceTheme(v: unknown): ReportTheme {
  const t = (v ?? {}) as Record<string, unknown>;
  const brandKey = str(t.brandKey, 40) || "artemis";
  return { brandKey, accent: t.accent ? str(t.accent, 60) : undefined };
}

export interface SaveReportInput {
  id?: string;
  title?: unknown;
  subtitle?: unknown;
  theme?: unknown;
  blocks?: unknown;
  projectId?: unknown;
  published?: unknown;
}

/**
 * Create or update a report from untrusted client input. Everything is coerced through the
 * document-model validators; nothing from the request is trusted verbatim.
 */
export async function saveReport(input: SaveReportInput): Promise<ReportDocument> {
  const now = new Date().toISOString();
  const existingId = typeof input.id === "string" && /^[a-z0-9]+$/i.test(input.id) ? input.id : null;
  const existing = existingId ? await getReport(existingId) : null;

  const blocks: Block[] = sanitizeBlocks(coerceBlocks(input.blocks));
  const doc: ReportDocument = {
    id: existing?.id ?? existingId ?? newReportId(),
    version: REPORT_DOCUMENT_VERSION,
    title: str(input.title, 300) || existing?.title || "Untitled report",
    subtitle: input.subtitle !== undefined ? str(input.subtitle, 500) || undefined : existing?.subtitle,
    theme: input.theme !== undefined ? coerceTheme(input.theme) : existing?.theme ?? coerceTheme(null),
    blocks: blocks.length ? blocks : existing?.blocks ?? [],
    projectId:
      input.projectId !== undefined
        ? str(input.projectId, 60) || null
        : existing?.projectId ?? null,
    published: input.published !== undefined ? Boolean(input.published) : existing?.published ?? true,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await writeJson(reportPath(doc.id), doc);
  await writeIndexRow(doc);
  return doc;
}

/** Persist a fully-formed document (used by the proposal→document converter / auto-map). */
export async function putReport(doc: ReportDocument): Promise<ReportDocument> {
  const next: ReportDocument = { ...doc, blocks: sanitizeBlocks(doc.blocks), updatedAt: new Date().toISOString() };
  await writeJson(reportPath(next.id), next);
  await writeIndexRow(next);
  return next;
}

export async function deleteReport(id: string): Promise<void> {
  if (!id || !/^[a-z0-9]+$/i.test(id)) return;
  await deleteJson([reportPath(id)]);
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
  if (!/^[a-z0-9]+$/i.test(reportId)) return [];
  return (await readJson<ReportDatasetMeta[]>(datasetIndexPath(reportId))) ?? [];
}

export async function getDataset(reportId: string, datasetId: string): Promise<ReportDataset | null> {
  if (!/^[a-z0-9]+$/i.test(reportId) || !/^[a-z0-9]+$/i.test(datasetId)) return null;
  return readJson<ReportDataset>(datasetPath(reportId, datasetId));
}
