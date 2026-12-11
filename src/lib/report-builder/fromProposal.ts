/**
 * Report Studio — proposal → document converter.
 *
 * Turns an existing proposal run (the ProposalBundle that renderProposalV2 consumes) into a
 * Studio-native ReportDocument of structured, editable blocks. This is the "Create editable report"
 * entry point: from here the user can reorder / add / remove / edit every box, and Claude can
 * auto-map uploaded CSV/Sheet data onto these same blocks.
 *
 * Isomorphic: imports only types + the document factory. No fs, no React. Safe on client and server.
 */

import type { ProposalData } from "@/components/pitch/proposal/renderProposalV2";
import type { ProposalDataV1 } from "@/components/pitch/proposal/renderProposalV1";
import type { ProposalBundle } from "@/lib/pitch/proposal/fromPitchDetail";
import {
  newReportId,
  newBlockId,
  seriesColor,
  type Block,
  type ReportDocument,
  type TableCell,
} from "./document";

const fmt = (n: number): string => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "0");
const pct = (n: number): string => `${Math.round(n)}%`;
const b = (): string => newBlockId();

export interface ToDocumentOptions {
  id?: string;
  projectId?: string | null;
  brandKey: string;
  /** CTA copy from the brand config (renderProposal brand), optional. */
  cta?: { headline: string; body?: string; buttonLabel?: string; buttonHref?: string };
}

export function proposalToDocument(bundle: ProposalBundle, opts: ToDocumentOptions): ReportDocument {
  const d: ProposalData = bundle.data;
  const v1: ProposalDataV1 = bundle.dataV1;
  const blocks: Block[] = [];

  const m = d.meta;

  /* ---- Executive summary ---------------------------------------------- */
  blocks.push({ id: b(), type: "heading", level: 1, text: "Executive summary", eyebrow: `${m.industry} · ${m.market}` });
  if (d.executive.summary) {
    blocks.push({ id: b(), type: "richtext", html: `<p>${escapeHtml(d.executive.summary)}</p>` });
  }
  if (d.executive.kpis.length) {
    blocks.push({
      id: b(),
      type: "kpiGrid",
      title: "Headline metrics",
      items: d.executive.kpis.map((k) => ({ label: k.label, value: k.value, delta: k.delta || undefined })),
    });
  }
  if (d.executive.keyTakeaway) {
    blocks.push({ id: b(), type: "callout", tone: "info", title: "Key takeaway", body: d.executive.keyTakeaway });
  }

  /* ---- Competitive / GEO snapshot ------------------------------------- */
  const comps = d.geoSnapshot.competitors;
  if (comps.length) {
    blocks.push({ id: b(), type: "heading", level: 2, text: "Where you stand in AI answers" });
    blocks.push({
      id: b(),
      type: "barChart",
      title: "AI visibility by brand",
      unit: "%",
      series: comps.map((c, i) => ({ label: c.name, value: Math.round(c.visibilityPct), color: c.isClient ? "var(--rs-accent)" : seriesColor(i + 1) })),
    });
    const donutSegs = comps.map((c, i) => ({ label: c.name, value: Math.round(c.sovPct), color: c.isClient ? "var(--rs-accent)" : seriesColor(i + 1) }));
    if (d.geoSnapshot.othersSharePct > 0) donutSegs.push({ label: "Others", value: Math.round(d.geoSnapshot.othersSharePct), color: "var(--p-chart-others, #cbd5e1)" });
    blocks.push({ id: b(), type: "donutChart", title: "Share of voice in AI answers", segments: donutSegs });
    blocks.push({
      id: b(),
      type: "table",
      title: "Competitive detail",
      columns: ["Brand", "Role", "Visibility", "Share of voice", "ChatGPT", "Google AI"],
      rows: comps.map((c): TableCell[] => [c.name, c.role, pct(c.visibilityPct), pct(c.sovPct), c.chatgptCount, c.googleAiCount]),
      note: d.geoSnapshot.competitorOpportunityNote || undefined,
    });
  }

  /* ---- Prompt coverage gaps ------------------------------------------- */
  const gaps = d.promptGaps.gaps;
  if (gaps.length) {
    blocks.push({ id: b(), type: "heading", level: 2, text: "Prompt coverage gaps" });
    blocks.push({
      id: b(),
      type: "table",
      title: "Where competitors are cited and you are not",
      columns: ["Prompt", "ChatGPT", "Google AI", "Coverage"],
      rows: gaps.map((g): TableCell[] => [g.query, g.chatgptCited ? "✓" : "—", g.googleAiCited ? "✓" : "—", pct(g.coveragePct)]),
    });
    if (d.promptGaps.opportunities.length) {
      const items = d.promptGaps.opportunities.map((o) => `<li><strong>${escapeHtml(o.title)}:</strong> ${escapeHtml(o.description)}</li>`).join("");
      blocks.push({ id: b(), type: "richtext", html: `<ul>${items}</ul>` });
    }
  }

  /* ---- Keyword visibility matrix -------------------------------------- */
  const km = d.keywordMatrix;
  if (km.rows.length) {
    blocks.push({ id: b(), type: "heading", level: 2, text: "Keyword visibility matrix" });
    const compCols = km.competitors.map((c) => c.shortName || c.name);
    blocks.push({
      id: b(),
      type: "table",
      title: `Organic positions · ${km.searchEngineLabel}`,
      columns: ["Keyword", "Volume", "Intent", ...compCols],
      rows: km.rows.map((r): TableCell[] => [
        r.keyword,
        fmt(r.volume),
        r.intent,
        ...km.competitors.map((c) => {
          const rank = r.ranks[c.id];
          return rank === null || rank === undefined ? null : rank;
        }),
      ]),
    });
  }

  /* ---- Traffic & topic strategy --------------------------------------- */
  const tt = d.trafficAndTopics;
  blocks.push({ id: b(), type: "heading", level: 2, text: "Traffic & topic strategy" });
  blocks.push({
    id: b(),
    type: "kpiGrid",
    title: "Organic baseline",
    items: [
      { label: "Non-brand monthly traffic", value: fmt(tt.baseline.monthlyTrafficNonBrand) },
      { label: "Keywords ranked", value: fmt(tt.baseline.totalKeywordsRanked) },
      { label: "Keywords in top 10", value: fmt(tt.baseline.keywordsInTop10) },
      ...(tt.baseline.totalAddressableDemand ? [{ label: "Addressable demand", value: fmt(tt.baseline.totalAddressableDemand) }] : []),
    ],
  });
  if (tt.topicClusters.length) {
    blocks.push({
      id: b(),
      type: "table",
      title: "Priority topic clusters",
      columns: ["Topic", "Keywords", "Monthly volume", "Allocation", "Conversion fit"],
      rows: tt.topicClusters.map((c): TableCell[] => [c.topic, fmt(c.keywordCount), fmt(c.monthlyVolume), pct(c.allocationPct), c.conversionFit]),
    });
  }

  /* ---- 12-month forecast ---------------------------------------------- */
  const fc = d.forecast;
  if (fc.months.length) {
    blocks.push({ id: b(), type: "heading", level: 2, text: "12-month growth forecast" });
    blocks.push({
      id: b(),
      type: "lineChart",
      title: "Projected monthly sessions",
      xLabels: fc.months.map((mo) => mo.label),
      lines: [
        { label: "Organic", points: fc.months.map((mo) => mo.organic), color: seriesColor(0) },
        { label: "AI search", points: fc.months.map((mo) => mo.aiSearch), color: seriesColor(1) },
      ],
    });
    const last = fc.months[fc.months.length - 1];
    blocks.push({
      id: b(),
      type: "kpiGrid",
      title: "Forecast outcomes",
      items: [
        { label: "Baseline monthly", value: fmt(fc.baselineMonthly) },
        { label: "Month 12 organic", value: fmt(last.organic) },
        { label: "Month 12 AI search", value: fmt(last.aiSearch) },
        { label: "Month 12 enquiries", value: fmt(fc.commercialImpact.month12Enquiries) },
      ],
    });
  }

  /* ---- Technical & GEO audit ------------------------------------------ */
  const ta = d.technicalAudit;
  if (ta.issues.length || ta.score) {
    blocks.push({ id: b(), type: "heading", level: 2, text: "Technical & GEO audit" });
    blocks.push({ id: b(), type: "callout", tone: ta.score >= 70 ? "success" : "warn", title: `Audit score: ${ta.score}/100 · ${ta.statusLabel}`, body: ta.summary });
    if (ta.issues.length) {
      blocks.push({
        id: b(),
        type: "table",
        title: "Priority issues",
        columns: ["Priority", "Issue", "Impact"],
        rows: ta.issues.map((is): TableCell[] => [is.priority, is.title, is.impact]),
      });
    }
  }

  /* ---- Engagement roadmap --------------------------------------------- */
  const roadmap = v1.roadmap;
  if (roadmap && roadmap.length) {
    blocks.push({ id: b(), type: "heading", level: 2, text: "Engagement roadmap" });
    blocks.push({
      id: b(),
      type: "table",
      title: "Phased plan",
      columns: ["Phase", "Timeline", "Focus"],
      rows: roadmap.map((p): TableCell[] => [
        [p.phase, p.title].filter(Boolean).join(" · "),
        p.timeframe ?? "",
        (p.deliverables ?? []).join("; "),
      ]),
    });
  }

  /* ---- CTA ------------------------------------------------------------- */
  blocks.push({
    id: b(),
    type: "cta",
    headline: opts.cta?.headline ?? "Ready to grow your AI visibility?",
    body: opts.cta?.body ?? "Let's turn these findings into a roadmap for the next two quarters.",
    buttonLabel: opts.cta?.buttonLabel ?? "Book a strategy call",
    buttonHref: opts.cta?.buttonHref ?? "#",
  });

  const now = new Date().toISOString();
  return {
    id: opts.id ?? newReportId(),
    version: 1,
    title: `${m.clientName} — AI Visibility & SEO Growth Proposal`,
    subtitle: [m.domain, m.market, m.reportDate].filter(Boolean).join(" · "),
    theme: { brandKey: opts.brandKey },
    blocks,
    projectId: opts.projectId ?? null,
    published: true,
    createdAt: now,
    updatedAt: now,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
