/**
 * Report Studio — document model.
 *
 * A report is no longer a throwaway HTML string handed between tabs via localStorage; it is a
 * persisted, block-structured document stored in the shared blob store. This module is the single
 * shared contract that both the browser (editor + live view) and the server (persistence +
 * Claude auto-mapping) build against.
 *
 * IMPORTANT: keep this file isomorphic — no `fs`, no React, no SDK imports. Anything heavier belongs
 * in storage.ts (server-only) or the block registry (client components). Pulling a server/browser-only
 * dependency in here would leak it into the other bundle.
 */

export type BlockType =
  | "heading"
  | "richtext"
  | "kpiGrid"
  | "barChart"
  | "donutChart"
  | "lineChart"
  | "table"
  | "callout"
  | "cta"
  | "image"
  | "divider"
  | "spacer"
  | "legacySection";

export interface HeadingBlock {
  id: string;
  type: "heading";
  level: 1 | 2 | 3;
  text: string;
  eyebrow?: string;
}

export interface RichTextBlock {
  id: string;
  type: "richtext";
  /** Sanitized HTML produced by the TipTap editor. Always run through sanitize-html before render. */
  html: string;
}

export interface KpiItem {
  label: string;
  value: string;
  /** Optional signed change, e.g. "+32%". */
  delta?: string;
  hint?: string;
}

export interface KpiGridBlock {
  id: string;
  type: "kpiGrid";
  title?: string;
  items: KpiItem[];
}

export interface ChartDatum {
  label: string;
  value: number;
  /** Optional explicit color token; when omitted the registry assigns from the series palette. */
  color?: string;
}

export interface BarChartBlock {
  id: string;
  type: "barChart";
  title?: string;
  unit?: string;
  /** Horizontal bars — reads well for "share of voice" / visibility comparisons. */
  series: ChartDatum[];
}

export interface DonutChartBlock {
  id: string;
  type: "donutChart";
  title?: string;
  segments: ChartDatum[];
  centerLabel?: string;
}

export interface ChartLine {
  label: string;
  points: number[];
  color?: string;
}

export interface LineChartBlock {
  id: string;
  type: "lineChart";
  title?: string;
  xLabels: string[];
  lines: ChartLine[];
  unit?: string;
}

export type TableCell = string | number | null;

export interface TableBlock {
  id: string;
  type: "table";
  title?: string;
  columns: string[];
  rows: TableCell[][];
  note?: string;
}

export interface CalloutBlock {
  id: string;
  type: "callout";
  tone: "info" | "success" | "warn";
  title?: string;
  body: string;
}

export interface CtaBlock {
  id: string;
  type: "cta";
  headline: string;
  body?: string;
  buttonLabel?: string;
  buttonHref?: string;
}

export interface ImageBlock {
  id: string;
  type: "image";
  src: string;
  alt?: string;
  caption?: string;
}

export interface DividerBlock {
  id: string;
  type: "divider";
}

export interface SpacerBlock {
  id: string;
  type: "spacer";
  size: "sm" | "md" | "lg";
}

/**
 * Wraps a chunk of the existing high-fidelity proposal markup (a V1/V2 `<section>`), so the
 * converter can preserve the polished report verbatim while still making it reorderable /
 * removable / duplicable. Edited as rich HTML rather than structured fields.
 */
export interface LegacySectionBlock {
  id: string;
  type: "legacySection";
  html: string;
  label: string;
}

/** Shared by every block type. */
export interface BlockMeta {
  /** Where the block's numbers come from, printed under it ("Semrush export", "AI estimate, not measured"). */
  source?: string;
  /** For a data block that is still empty: what the user should add to fill it (shown in the editor only). */
  needs?: string;
}

type AnyBlock =
  | HeadingBlock
  | RichTextBlock
  | KpiGridBlock
  | BarChartBlock
  | DonutChartBlock
  | LineChartBlock
  | TableBlock
  | CalloutBlock
  | CtaBlock
  | ImageBlock
  | DividerBlock
  | SpacerBlock
  | LegacySectionBlock;

export type Block = AnyBlock & BlockMeta;

export interface ReportTheme {
  /** Brand key understood by proposalCss (e.g. "hop", "artemis", "trek"). Drives tokens + CSS. */
  brandKey: string;
  /** Optional accent override (CSS color). */
  accent?: string;
}

export const REPORT_DOCUMENT_VERSION = 1 as const;

/** What a report was built as; drives its label in lists. */
export type ReportKind = "proposal" | "geo" | "blank";
export const REPORT_KIND_LABEL: Record<ReportKind, string> = { proposal: "Proposal", geo: "GEO snapshot", blank: "Custom" };

export interface ReportDocument {
  id: string;
  version: typeof REPORT_DOCUMENT_VERSION;
  title: string;
  subtitle?: string;
  theme: ReportTheme;
  blocks: Block[];
  /** The project this report was generated from, if any (for data ingest + re-sync). */
  projectId?: string | null;
  kind?: ReportKind;
  /**
   * The id in the public link (/r/{shareId}). Separate from `id`, which opens the editor: whoever receives the
   * public link can read the report but can't derive the id that edits or deletes it.
   */
  shareId?: string;
  /** Whether the public /r/{shareId} + embed links resolve. New reports start as drafts. */
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ *
 * ID + factory helpers (isomorphic)
 * ------------------------------------------------------------------ */

/** Lowercase alphanumeric characters from the platform's secure random source (Node and browsers). */
function randomId(length: number): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** The editor id of a report (also used for datasets). Knowing it is what grants edit access, so it is unguessable. */
export function newReportId(): string {
  return `${Date.now().toString(36)}${randomId(16)}`;
}

/** The id in a report's public link. */
export function newShareId(): string {
  return randomId(20);
}

export function newBlockId(): string {
  return `b_${Math.random().toString(36).slice(2, 10)}`;
}

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];

/** The palette token for the Nth series item — used by the registry and by factories. */
export function seriesColor(i: number): string {
  return SERIES[i % SERIES.length];
}

const NEEDS_DATA = "Add values in the Block panel, or map a dataset in the Data tab.";

/**
 * A new block for the "add block" menu. Data blocks start empty rather than with sample figures, so a report can
 * never go out with placeholder numbers in it.
 */
export function emptyBlock(type: BlockType): Block {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type, level: 2, text: "New section" };
    case "richtext":
      return { id, type, html: "<p></p>" };
    case "kpiGrid":
      return { id, type, title: "Key metrics", items: [{ label: "Metric", value: "" }], needs: NEEDS_DATA };
    case "barChart":
      return { id, type, title: "Comparison", series: [], needs: NEEDS_DATA };
    case "donutChart":
      return { id, type, title: "Breakdown", segments: [], needs: NEEDS_DATA };
    case "lineChart":
      return { id, type, title: "Trend", xLabels: [], lines: [], needs: NEEDS_DATA };
    case "table":
      return { id, type, title: "Table", columns: ["Column A", "Column B"], rows: [], needs: NEEDS_DATA };
    case "callout":
      return { id, type, tone: "info", title: "Note", body: "" };
    case "cta":
      return { id, type, headline: "Ready to grow?" };
    case "image":
      return { id, type, src: "", alt: "" };
    case "divider":
      return { id, type };
    case "spacer":
      return { id, type, size: "md" };
    case "legacySection":
      return { id, type, html: "", label: "Section" };
  }
}

/* ------------------------------------------------------------------ *
 * What a reader sees
 * ------------------------------------------------------------------ */

const filled = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";

/** True for a KPI grid, chart or table that holds no values yet. */
export function isEmptyDataBlock(b: Block): boolean {
  switch (b.type) {
    case "kpiGrid":
      return !b.items.some((i) => filled(i.value));
    case "barChart":
      return b.series.length === 0;
    case "donutChart":
      return !b.segments.some((s) => s.value > 0);
    case "lineChart":
      return !b.lines.some((l) => l.points.length > 0);
    case "table":
      return !b.rows.some((r) => r.some(filled));
    default:
      return false;
  }
}

/** The blocks a client sees: empty data blocks are left out, and so is a heading whose whole section is empty. */
export function visibleBlocks(blocks: Block[]): Block[] {
  return blocks.filter((b, i) => {
    if (isEmptyDataBlock(b)) return false;
    if (b.type !== "heading") return true;
    const rest = blocks.slice(i + 1);
    const next = rest.findIndex((x) => x.type === "heading" && x.level <= b.level);
    const section = next === -1 ? rest : rest.slice(0, next);
    const content = section.filter((x) => x.type !== "heading" && x.type !== "spacer" && x.type !== "divider");
    return content.length === 0 || content.some((x) => !isEmptyDataBlock(x));
  });
}

/* ------------------------------------------------------------------ *
 * Validation / coercion (server trusts nothing from the client)
 * ------------------------------------------------------------------ */

const str = (v: unknown, max = 20000): string => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** A hex colour or one of our own CSS variables; anything else falls back to the series palette. */
const color = (v: unknown): string | undefined => {
  const c = str(v, 80).trim();
  return /^#[0-9a-f]{3,8}$/i.test(c) || /^var\(--[a-z0-9-]+(,\s*#[0-9a-f]{3,8})?\)$/i.test(c) ? c : undefined;
};

/** A link a client can safely click: web, mail, phone or in-page. */
const href = (v: unknown): string | undefined => {
  const u = str(v, 1000).trim();
  if (/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(u)) return u;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(u) ? `https://${u}` : undefined;
};

/** Longest image data URL we store. A longer one is dropped: cutting it would leave a broken picture. */
export const MAX_IMAGE_CHARS = 700_000;
const imageSrc = (v: unknown): string => {
  const u = typeof v === "string" ? v.trim() : "";
  if (u.length > MAX_IMAGE_CHARS) return "";
  return /^(https?:\/\/|\/(?!\/)|data:image\/(png|jpe?g|gif|webp|avif);base64,)/i.test(u) ? u : "";
};

function coerceChartData(v: unknown): ChartDatum[] {
  return arr<Record<string, unknown>>(v)
    .map((d) => ({ label: str(d?.label, 200), value: num(d?.value), color: color(d?.color) }))
    .slice(0, 40);
}

/** Coerce one untrusted block into a valid Block, or null to drop it. */
export function coerceBlock(input: unknown): Block | null {
  const block = coerceShape(input);
  if (!block) return null;
  const meta = input as BlockMeta;
  if (meta.source) block.source = str(meta.source, 300);
  if (meta.needs) block.needs = str(meta.needs, 300);
  return block;
}

function coerceShape(input: unknown): Block | null {
  const b = input as Record<string, unknown>;
  if (!b || typeof b !== "object") return null;
  const type = b.type as BlockType;
  const id = typeof b.id === "string" && b.id ? b.id.slice(0, 40) : newBlockId();
  switch (type) {
    case "heading": {
      const level = b.level === 1 || b.level === 3 ? b.level : 2;
      return { id, type, level: level as 1 | 2 | 3, text: str(b.text, 400), eyebrow: b.eyebrow ? str(b.eyebrow, 200) : undefined };
    }
    case "richtext":
      return { id, type, html: str(b.html, 100000) };
    case "kpiGrid":
      return {
        id,
        type,
        title: b.title ? str(b.title, 200) : undefined,
        items: arr<Record<string, unknown>>(b.items)
          .map((it) => ({ label: str(it?.label, 200), value: str(it?.value, 80), delta: it?.delta ? str(it.delta, 40) : undefined, hint: it?.hint ? str(it.hint, 200) : undefined }))
          .slice(0, 12),
      };
    case "barChart":
      return { id, type, title: b.title ? str(b.title, 200) : undefined, unit: b.unit ? str(b.unit, 20) : undefined, series: coerceChartData(b.series) };
    case "donutChart":
      return { id, type, title: b.title ? str(b.title, 200) : undefined, segments: coerceChartData(b.segments), centerLabel: b.centerLabel ? str(b.centerLabel, 60) : undefined };
    case "lineChart":
      return {
        id,
        type,
        title: b.title ? str(b.title, 200) : undefined,
        unit: b.unit ? str(b.unit, 20) : undefined,
        xLabels: arr<unknown>(b.xLabels).map((x) => str(x, 40)).slice(0, 60),
        lines: arr<Record<string, unknown>>(b.lines)
          .map((ln) => ({ label: str(ln?.label, 200), points: arr<unknown>(ln?.points).map(num).slice(0, 60), color: color(ln?.color) }))
          .slice(0, 8),
      };
    case "table":
      return {
        id,
        type,
        title: b.title ? str(b.title, 200) : undefined,
        columns: arr<unknown>(b.columns).map((c) => str(c, 200)).slice(0, 24),
        rows: arr<unknown>(b.rows)
          .map((row) => arr<unknown>(row).map((c) => (c === null ? null : typeof c === "number" ? c : str(c, 400))).slice(0, 24))
          .slice(0, 500),
        note: b.note ? str(b.note, 400) : undefined,
      };
    case "callout": {
      const tone = b.tone === "success" || b.tone === "warn" ? b.tone : "info";
      return { id, type, tone: tone as "info" | "success" | "warn", title: b.title ? str(b.title, 200) : undefined, body: str(b.body, 2000) };
    }
    case "cta":
      return {
        id,
        type,
        headline: str(b.headline, 300),
        body: b.body ? str(b.body, 1000) : undefined,
        buttonLabel: b.buttonLabel ? str(b.buttonLabel, 80) : undefined,
        buttonHref: href(b.buttonHref),
      };
    case "image":
      return { id, type, src: imageSrc(b.src), alt: b.alt ? str(b.alt, 300) : undefined, caption: b.caption ? str(b.caption, 400) : undefined };
    case "divider":
      return { id, type };
    case "spacer": {
      const size = b.size === "sm" || b.size === "lg" ? b.size : "md";
      return { id, type, size: size as "sm" | "md" | "lg" };
    }
    case "legacySection":
      return { id, type, html: str(b.html, 500000), label: str(b.label, 200) };
    default:
      return null;
  }
}

export function coerceBlocks(input: unknown): Block[] {
  return arr<unknown>(input)
    .map(coerceBlock)
    .filter((b): b is Block => b !== null)
    .slice(0, 300);
}
