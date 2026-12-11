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

export type Block =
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

export interface ReportTheme {
  /** Brand key understood by proposalCss (e.g. "hop", "artemis", "trek"). Drives tokens + CSS. */
  brandKey: string;
  /** Optional accent override (CSS color). */
  accent?: string;
}

export const REPORT_DOCUMENT_VERSION = 1 as const;

export interface ReportDocument {
  id: string;
  version: typeof REPORT_DOCUMENT_VERSION;
  title: string;
  subtitle?: string;
  theme: ReportTheme;
  blocks: Block[];
  /** The project this report was generated from, if any (for data ingest + re-sync). */
  projectId?: string | null;
  /** Whether the public /r/{id} + embed links should resolve. "Fully public" MVP: no token gating. */
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ *
 * ID + factory helpers (isomorphic)
 * ------------------------------------------------------------------ */

/** URL-safe, reasonably unguessable id. Used for both the document id and the public share path. */
export function newReportId(): string {
  const rand = () => Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}${rand()}`;
}

export function newBlockId(): string {
  return `b_${Math.random().toString(36).slice(2, 10)}`;
}

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];

/** The palette token for the Nth series item — used by the registry and by factories. */
export function seriesColor(i: number): string {
  return SERIES[i % SERIES.length];
}

/** A sensible empty block of the given type, for the "add block" menu. */
export function emptyBlock(type: BlockType): Block {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type, level: 2, text: "New section" };
    case "richtext":
      return { id, type, html: "<p>Write something…</p>" };
    case "kpiGrid":
      return {
        id,
        type,
        title: "Key metrics",
        items: [
          { label: "Metric", value: "0" },
          { label: "Metric", value: "0" },
          { label: "Metric", value: "0" },
        ],
      };
    case "barChart":
      return {
        id,
        type,
        title: "Comparison",
        series: [
          { label: "A", value: 60, color: seriesColor(0) },
          { label: "B", value: 40, color: seriesColor(1) },
        ],
      };
    case "donutChart":
      return {
        id,
        type,
        title: "Breakdown",
        segments: [
          { label: "A", value: 50, color: seriesColor(0) },
          { label: "B", value: 30, color: seriesColor(1) },
          { label: "C", value: 20, color: seriesColor(2) },
        ],
      };
    case "lineChart":
      return {
        id,
        type,
        title: "Trend",
        xLabels: ["M1", "M2", "M3", "M4", "M5", "M6"],
        lines: [{ label: "Series", points: [10, 18, 27, 39, 52, 68], color: seriesColor(0) }],
      };
    case "table":
      return {
        id,
        type,
        title: "Table",
        columns: ["Column A", "Column B"],
        rows: [
          ["Row 1", ""],
          ["Row 2", ""],
        ],
      };
    case "callout":
      return { id, type, tone: "info", title: "Note", body: "Add a short callout." };
    case "cta":
      return { id, type, headline: "Ready to grow?", body: "Let's talk.", buttonLabel: "Book a call", buttonHref: "#" };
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
 * Validation / coercion (server trusts nothing from the client)
 * ------------------------------------------------------------------ */

const str = (v: unknown, max = 20000): string => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function coerceChartData(v: unknown): ChartDatum[] {
  return arr<Record<string, unknown>>(v)
    .map((d) => ({ label: str(d?.label, 200), value: num(d?.value), color: d?.color ? str(d.color, 60) : undefined }))
    .slice(0, 40);
}

/** Coerce one untrusted block into a valid Block, or null to drop it. */
export function coerceBlock(input: unknown): Block | null {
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
          .map((ln) => ({ label: str(ln?.label, 200), points: arr<unknown>(ln?.points).map(num).slice(0, 60), color: ln?.color ? str(ln.color, 60) : undefined }))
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
        buttonHref: b.buttonHref ? str(b.buttonHref, 1000) : undefined,
      };
    case "image":
      return { id, type, src: str(b.src, 500000), alt: b.alt ? str(b.alt, 300) : undefined, caption: b.caption ? str(b.caption, 400) : undefined };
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
