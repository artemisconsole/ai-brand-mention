/**
 * Report Studio — theme CSS.
 *
 * Self-contained so a report renders identically in the editor, the public /r/{id} view, the embed
 * iframe, and the printed PDF — none of which can rely on the main app's global stylesheet being
 * present. We reuse each brand's `--p-*` design tokens (for brand color fidelity) and additionally
 * pin an explicit `--series-1..6` palette + studio layout vars with concrete fallbacks.
 *
 * Isomorphic: proposalCss is a plain string module (no fs/react), so this is safe in both bundles.
 */

import { BRAND_TOKENS } from "@/components/pitch/proposal/proposalCss";

type KnownBrand = "hop" | "artemis";
function brandKeyOf(brandKey: string): KnownBrand {
  return brandKey === "hop" ? "hop" : "artemis";
}

/** Concrete series palette (hex) — the var() fallbacks so charts have color even with no brand CSS. */
export const STUDIO_SERIES_HEX = ["#4f46e5", "#0ea5e9", "#14b8a6", "#f59e0b", "#ec4899", "#8b5cf6"] as const;

/** The CSS variable a chart series N should use (brand token first, studio fallback second). */
export function studioSeriesVar(i: number): string {
  const n = (i % STUDIO_SERIES_HEX.length) + 1;
  return `var(--series-${n})`;
}

/**
 * Full theme stylesheet for a report document. Scoped under `.rs-root` so it never leaks into a host
 * page (important for the embed iframe and when mounted inside the app shell).
 */
export function studioThemeCss(brandKey: string): string {
  const brandTokens = BRAND_TOKENS[brandKeyOf(brandKey)] ?? BRAND_TOKENS.artemis;
  const series = STUDIO_SERIES_HEX.map((hex, i) => `    --series-${i + 1}: ${hex};`).join("\n");
  // brandTokens defines --p-* under :root; re-scope by also exposing them on .rs-root via inheritance
  // (brandTokens' own :root block applies document-wide, which is fine — the vars are harmless).
  return `${brandTokens}

.rs-root {
${series}
  --rs-ink: var(--p-ink, #1a1a2e);
  --rs-muted: var(--p-ink-muted, #6b7280);
  --rs-surface: var(--p-surface, #ffffff);
  --rs-surface-subtle: var(--p-surface-subtle, #f6f7fb);
  --rs-border: var(--p-border, #e5e7eb);
  --rs-accent: var(--p-chart-ai, var(--series-1));
  --rs-radius: 14px;
  --rs-font: var(--p-font, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
  color: var(--rs-ink);
  font-family: var(--rs-font);
}
`;
}

/**
 * Presentational CSS for the rendered blocks. Shared by every surface. Kept separate from the theme
 * (which only sets variables) so the editor can load the theme per-brand without duplicating layout.
 */
export const STUDIO_LAYOUT_CSS = `
.rs-root { line-height: 1.5; }
.rs-doc { max-width: 820px; margin: 0 auto; padding: 32px 28px 72px; display: flex; flex-direction: column; gap: 22px; }
.rs-doc-head { border-bottom: 2px solid var(--rs-accent); padding-bottom: 16px; margin-bottom: 4px; }
.rs-doc-title { font-size: 30px; font-weight: 800; letter-spacing: -0.02em; margin: 0; color: var(--rs-ink); }
.rs-doc-subtitle { font-size: 15px; color: var(--rs-muted); margin: 6px 0 0; }
.rs-block { position: relative; }
.rs-block h2.rs-h1 { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; margin: 8px 0 0; }
.rs-block h3.rs-h2 { font-size: 19px; font-weight: 700; margin: 4px 0 0; }
.rs-block h4.rs-h3 { font-size: 15px; font-weight: 700; margin: 2px 0 0; text-transform: uppercase; letter-spacing: 0.04em; color: var(--rs-muted); }
.rs-eyebrow { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--rs-accent); margin: 0 0 4px; }
.rs-richtext { font-size: 14.5px; color: var(--rs-ink); }
.rs-richtext p { margin: 0 0 10px; }
.rs-richtext ul, .rs-richtext ol { margin: 0 0 10px 22px; padding: 0; }
.rs-richtext ul { list-style: disc; } .rs-richtext ol { list-style: decimal; }
.rs-richtext li { margin-bottom: 6px; }
.rs-richtext h2 { font-size: 19px; font-weight: 700; margin: 14px 0 6px; } .rs-richtext h3 { font-size: 16px; font-weight: 700; margin: 12px 0 4px; }
.rs-richtext a { color: var(--rs-accent); }
.rs-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.rs-kpi { background: var(--rs-surface-subtle); border: 1px solid var(--rs-border); border-radius: var(--rs-radius); padding: 16px; }
.rs-kpi-value { font-size: 26px; font-weight: 800; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.rs-kpi-label { font-size: 12px; color: var(--rs-muted); margin-top: 3px; }
.rs-kpi-delta { font-size: 12px; font-weight: 700; margin-top: 6px; }
.rs-kpi-delta.up { color: #15803d; } .rs-kpi-delta.down { color: #b91c1c; }
.rs-card { background: var(--rs-surface); border: 1px solid var(--rs-border); border-radius: var(--rs-radius); padding: 18px 18px 16px; }
.rs-card-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--rs-muted); margin: 0 0 14px; }
.rs-bar-row { display: grid; grid-template-columns: minmax(90px, 190px) 1fr 54px; align-items: center; gap: 10px; margin-bottom: 9px; }
.rs-bar-label { font-size: 12.5px; color: var(--rs-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rs-bar-track { height: 16px; background: var(--rs-surface-subtle); border-radius: 8px; overflow: hidden; display: block; }
.rs-bar-fill { display: block; height: 100%; min-width: 2px; border-radius: 8px; }
.rs-bar-val { font-size: 12.5px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
.rs-donut-wrap { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
.rs-legend { display: flex; flex-direction: column; gap: 7px; font-size: 12.5px; }
.rs-legend-row { display: flex; align-items: center; gap: 8px; }
.rs-swatch { width: 11px; height: 11px; border-radius: 3px; flex: 0 0 auto; }
.rs-table-wrap { overflow-x: auto; }
.rs-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
.rs-table th { text-align: left; font-weight: 700; color: var(--rs-muted); border-bottom: 2px solid var(--rs-border); padding: 7px 9px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; }
.rs-table td { padding: 7px 9px; border-bottom: 1px solid var(--rs-border); font-variant-numeric: tabular-nums; }
.rs-table tr:last-child td { border-bottom: none; }
.rs-table td { vertical-align: top; }
.rs-table td.rs-short { white-space: nowrap; }
.rs-source { font-size: 11px; color: var(--rs-muted); margin: 6px 2px 0; }
.rs-note { font-size: 11.5px; color: var(--rs-muted); margin-top: 8px; }
.rs-callout { border-radius: var(--rs-radius); padding: 14px 16px; border-left: 4px solid; }
.rs-callout.info { background: #eff6ff; border-color: #3b82f6; }
.rs-callout.success { background: #ecfdf5; border-color: #10b981; }
.rs-callout.warn { background: #fffbeb; border-color: #f59e0b; }
.rs-callout-title { font-weight: 700; font-size: 13.5px; margin: 0 0 3px; }
.rs-callout-body { font-size: 13px; margin: 0; }
.rs-cta { background: var(--p-cta-bg, var(--rs-accent)); color: var(--p-cta-ink, #fff); border-radius: var(--rs-radius); padding: 26px; text-align: center; }
.rs-cta-headline { font-size: 22px; font-weight: 800; margin: 0 0 6px; }
.rs-cta-body { font-size: 14px; opacity: 0.92; margin: 0 0 16px; }
.rs-cta-btn { display: inline-block; background: var(--p-cta-btn-bg, #fff); color: var(--p-cta-btn-ink, var(--rs-accent)); font-weight: 700; font-size: 13.5px; padding: 11px 22px; border-radius: 10px; text-decoration: none; }
.rs-img { width: 100%; border-radius: var(--rs-radius); display: block; }
.rs-img-cap { font-size: 11.5px; color: var(--rs-muted); text-align: center; margin-top: 6px; }
.rs-divider { border: none; border-top: 1px solid var(--rs-border); margin: 4px 0; }
.rs-spacer-sm { height: 8px; } .rs-spacer-md { height: 20px; } .rs-spacer-lg { height: 40px; }
@media (max-width: 560px) {
  .rs-doc { padding: 24px 16px 48px; }
  .rs-doc-title { font-size: 25px; }
  .rs-bar-row { grid-template-columns: minmax(70px, 110px) 1fr 48px; }
}
@media print {
  @page { size: A4; margin: 14mm; }
  .rs-root, .rs-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rs-doc { max-width: none; padding: 0; }
  .rs-no-print { display: none !important; }
  .rs-kpi-grid, .rs-callout, .rs-cta, .rs-bar-row, .rs-donut-wrap, .rs-card svg, .rs-img, .rs-table tr { break-inside: avoid; }
  .rs-root h1, .rs-root h2, .rs-root h3, .rs-root h4, .rs-card-title { break-after: avoid; }
  .rs-source { break-before: avoid; }
  .rs-table-wrap { overflow: visible; }
}
`;
