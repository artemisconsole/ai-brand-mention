/**
 * The first Studio's report format: a list of blocks. Nothing creates these any more; the types and helpers stay so
 * reports made with it, and the links already sent to clients, can still be read.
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

/** What a report was built as; drives its label in lists. */
export type ReportKind = "proposal" | "geo" | "blank";
export const REPORT_KIND_LABEL: Record<ReportKind, string> = { proposal: "Proposal", geo: "GEO snapshot", blank: "Custom" };

export interface ReportDocument {
  id: string;
  version: 1;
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
