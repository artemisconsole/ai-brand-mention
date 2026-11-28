import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { loadNotoFonts } from "../export/fonts";
import type { GeoReport } from "./geoReport";

/**
 * Renders the Executive AI visibility report as a portrait A4 PDF, in the style of the GEO visibility snapshot:
 * headline + summary, KPI tiles, a visibility bar chart, the competitor ranking, the prompt gaps and the
 * opportunities. Noto Sans is embedded so Vietnamese brand names and prompts print correctly.
 */

const PAGE = { w: 595, h: 842, margin: 40 };
const CONTENT = PAGE.w - PAGE.margin * 2;
const BLUE: RGB = [42, 120, 214];
const INK: RGB = [11, 11, 11];
const MUTED: RGB = [90, 89, 86];
const GRID: RGB = [223, 222, 215];
const CLIENT_FILL: RGB = [231, 241, 252];
const TRACK: RGB = [237, 236, 231];
const WHITE: RGB = [255, 255, 255];

type RGB = [number, number, number];

const fmtPct = (v: number): string => `${Math.round(v * 100)}%`;
/** Noto covers accents, but a few decorative glyphs still fail; swap them for plain text. */
const clean = (s: string): string => s.replace(/≈/g, "~").replace(/[▲]/g, "+").replace(/[▼]/g, "-").replace(/[✓]/g, "yes").replace(/[✕]/g, "x");

export async function toGeoPdf(report: GeoReport): Promise<Blob> {
  const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const fonts = await loadNotoFonts();
  let font = "helvetica";
  if (fonts) {
    pdf.addFileToVFS("NotoSans-Regular.ttf", fonts.regular);
    pdf.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
    pdf.addFileToVFS("NotoSans-Bold.ttf", fonts.bold);
    pdf.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
    font = "NotoSans";
  }
  pdf.setProperties({ title: `${report.brand} - GEO visibility snapshot`, creator: "AI Brand Mention Tracker" });

  const text = (s: string, x: number, y: number, opts?: { size?: number; bold?: boolean; color?: RGB; align?: "left" | "center" | "right"; maxWidth?: number }) => {
    pdf.setFont(font, opts?.bold ? "bold" : "normal");
    pdf.setFontSize(opts?.size ?? 10);
    pdf.setTextColor(...(opts?.color ?? INK));
    pdf.text(clean(s), x, y, { align: opts?.align ?? "left", maxWidth: opts?.maxWidth });
  };
  const wrapped = (s: string, x: number, y: number, maxWidth: number, opts?: { size?: number; bold?: boolean; color?: RGB; lh?: number }): number => {
    pdf.setFont(font, opts?.bold ? "bold" : "normal");
    pdf.setFontSize(opts?.size ?? 10);
    pdf.setTextColor(...(opts?.color ?? INK));
    const lines = pdf.splitTextToSize(clean(s), maxWidth) as string[];
    const lh = opts?.lh ?? (opts?.size ?? 10) * 1.4;
    lines.forEach((ln, i) => pdf.text(ln, x, y + i * lh));
    return y + lines.length * lh;
  };

  let y = PAGE.margin;
  const ensure = (h: number) => {
    if (y + h > PAGE.h - PAGE.margin) {
      pdf.addPage();
      y = PAGE.margin;
    }
  };
  const sectionHeading = (title: string) => {
    ensure(40);
    y += 8;
    pdf.setDrawColor(...GRID);
    pdf.setLineWidth(0.8);
    pdf.line(PAGE.margin, y, PAGE.w - PAGE.margin, y);
    y += 16;
    text(title, PAGE.margin, y, { size: 13, bold: true });
    y += 16;
  };

  // Top accent + eyebrow + title.
  pdf.setFillColor(...BLUE);
  pdf.rect(0, 0, PAGE.w, 6, "F");
  text("EXECUTIVE AI VISIBILITY", PAGE.margin, y + 4, { size: 8, bold: true, color: BLUE });
  y += 20;
  y = wrapped(`${report.brand}: GEO visibility snapshot`, PAGE.margin, y, CONTENT, { size: 20, bold: true, lh: 24 });
  y += 4;
  const sub = [report.locations.join(", "), report.engines.join(" + "), report.runDate ? new Date(report.runDate).toLocaleDateString("en-US", { dateStyle: "medium" }) : ""].filter(Boolean).join("  ·  ");
  if (sub) {
    text(sub, PAGE.margin, y, { size: 9, color: MUTED });
    y += 14;
  }
  if (report.prompt) {
    y = wrapped(`Seed prompt: "${report.prompt}"`, PAGE.margin, y + 2, CONTENT, { size: 8.5, color: MUTED, lh: 12 });
  }
  y += 10;

  // Summary + analysis paragraphs.
  y = wrapped(report.summaryParagraph, PAGE.margin, y, CONTENT, { size: 10.5, lh: 15 });
  y += 8;
  y = wrapped(report.analysisParagraph, PAGE.margin, y, CONTENT, { size: 9.5, color: MUTED, lh: 14 });
  y += 6;

  // Executive snapshot: KPI tiles.
  sectionHeading("Executive snapshot");
  const tiles: Array<{ label: string; value: string; sub: string }> = [
    { label: "Visibility score", value: fmtPct(report.clientVisibility), sub: "of AI answers name you" },
    { label: "Share of voice", value: fmtPct(report.clientSov), sub: "of all brand mentions" },
    { label: "Rank", value: report.clientRank ? `#${report.clientRank}` : "—", sub: `of ${report.brandsNamed} brands named` },
  ];
  const gap = 12;
  const tileW = (CONTENT - gap * (tiles.length - 1)) / tiles.length;
  const tileH = 64;
  ensure(tileH + 8);
  tiles.forEach((t, i) => {
    const x = PAGE.margin + i * (tileW + gap);
    pdf.setDrawColor(...GRID);
    pdf.setLineWidth(0.8);
    pdf.setFillColor(...WHITE);
    pdf.roundedRect(x, y, tileW, tileH, 6, 6, "FD");
    text(t.label.toUpperCase(), x + 12, y + 16, { size: 7.5, bold: true, color: MUTED });
    text(t.value, x + 12, y + 42, { size: 24, bold: true, color: BLUE });
    text(t.sub, x + 12, y + 56, { size: 7.5, color: MUTED });
  });
  y += tileH + 16;

  // Visibility score bar chart (top brands), client highlighted.
  const topVis = report.ranking.filter((r) => r.mentionCount > 0 || r.isClient).slice(0, 8);
  if (topVis.length) {
    text("Visibility score", PAGE.margin, y, { size: 10, bold: true });
    text("share of AI answers that name each brand", PAGE.margin + pdf.getTextWidth("Visibility score ") + 6, y, { size: 8, color: MUTED });
    y += 14;
    const labelW = 150;
    const valueW = 42;
    const barX = PAGE.margin + labelW;
    const barMax = CONTENT - labelW - valueW;
    const maxVis = Math.max(1e-9, ...topVis.map((r) => r.visibility));
    const rowH = 18;
    ensure(topVis.length * rowH + 8);
    topVis.forEach((r) => {
      const ry = y + 4;
      text(r.name.slice(0, 30) + (r.isClient ? "  (You)" : ""), PAGE.margin, ry + 6, { size: 8.5, color: r.isClient ? INK : MUTED, bold: r.isClient });
      pdf.setFillColor(...TRACK);
      pdf.roundedRect(barX, ry, barMax, 9, 2, 2, "F");
      const w = (r.visibility / maxVis) * barMax;
      pdf.setFillColor(...(r.isClient ? BLUE : ([150, 160, 170] as RGB)));
      if (w > 0) pdf.roundedRect(barX, ry, Math.max(2, w), 9, 2, 2, "F");
      text(fmtPct(r.visibility), PAGE.margin + CONTENT, ry + 7, { size: 8, align: "right", color: INK });
      y += rowH;
    });
    y += 8;
  }

  // Competitive landscape: ranking table.
  sectionHeading("Competitive landscape");
  text("Competitor ranking — by visibility and share of voice", PAGE.margin, y, { size: 9, color: MUTED });
  y += 8;
  const rankRows = report.ranking.slice(0, 12);
  const clientBody = rankRows.findIndex((r) => r.isClient);
  autoTable(pdf, {
    startY: y,
    head: [["#", "Brand", "Visibility", "SOV"]],
    body: rankRows.map((r, i) => [String(i + 1), clean(r.name) + (r.isClient ? "  (You)" : ""), fmtPct(r.visibility), fmtPct(r.sov)]),
    styles: { font, fontSize: 9, cellPadding: 4, textColor: INK, lineColor: GRID, lineWidth: 0.5 },
    headStyles: { fillColor: BLUE, textColor: WHITE, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 28, halign: "right" }, 2: { halign: "right", cellWidth: 70 }, 3: { halign: "right", cellWidth: 60 } },
    margin: { left: PAGE.margin, right: PAGE.margin },
    didParseCell: (data) => {
      if (data.section === "body" && data.row.index === clientBody) {
        data.cell.styles.fillColor = CLIENT_FILL;
        data.cell.styles.fontStyle = "bold";
      }
    },
  });
  y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;

  // Prompt & model gaps.
  if (report.gaps.length) {
    sectionHeading("Prompt & model gaps");
    text(`Prompts where ${report.brand} is not named, and who is named instead`, PAGE.margin, y, { size: 9, color: MUTED });
    y += 8;
    autoTable(pdf, {
      startY: y,
      head: [["Query", "Named instead"]],
      body: report.gaps.map((g) => [clean(g.query), g.namedInstead.length ? clean(g.namedInstead.slice(0, 4).join(", ")) : "—"]),
      styles: { font, fontSize: 8.5, cellPadding: 4, textColor: INK, lineColor: GRID, lineWidth: 0.5, overflow: "linebreak", valign: "top" },
      headStyles: { fillColor: BLUE, textColor: WHITE, fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: CONTENT * 0.58 }, 1: { cellWidth: CONTENT * 0.42, textColor: MUTED } },
      margin: { left: PAGE.margin, right: PAGE.margin },
    });
    y = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;
  }

  // Opportunities.
  if (report.opportunities.length) {
    sectionHeading("Opportunities");
    report.opportunities.forEach((op, i) => {
      ensure(30);
      pdf.setFillColor(...BLUE);
      pdf.circle(PAGE.margin + 5, y - 2, 8, "F");
      text(String(i + 1), PAGE.margin + 5, y + 1, { size: 8, bold: true, color: WHITE, align: "center" });
      y = wrapped(op, PAGE.margin + 22, y, CONTENT - 22, { size: 9.5, lh: 13 });
      y += 8;
    });
  }

  // Footer on every page.
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(...GRID);
    pdf.setLineWidth(0.5);
    pdf.line(PAGE.margin, PAGE.h - 26, PAGE.w - PAGE.margin, PAGE.h - 26);
    text(`${report.brand} · Executive AI visibility`, PAGE.margin, PAGE.h - 14, { size: 7.5, color: MUTED });
    text(`${p} / ${pages}`, PAGE.w - PAGE.margin, PAGE.h - 14, { size: 7.5, color: MUTED, align: "right" });
  }

  return pdf.output("blob");
}
