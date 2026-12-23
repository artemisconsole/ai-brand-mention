/**
 * Report Studio: sections → an editable block document.
 *
 * Two shapes: the short GEO snapshot (AI answers only) and the full proposal. A proposal section with no data
 * becomes empty blocks with a note on what to add; empty blocks never reach the client (see visibleBlocks).
 * Isomorphic.
 */

import { THEMES } from "@/lib/pitch/themes";
import type { Agency } from "@/lib/pitch/shared";
import { newBlockId, seriesColor, type Block, type ReportKind, type TableCell } from "./document";
import { count, pct1, type GeoSection, type PromptState, type StudioSections } from "./sections";
import type { NewReport } from "./storage";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const paragraphs = (s: string) => s.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
const cell = (n: number | null | undefined): TableCell => (n === null || n === undefined ? null : count(n));

// A block without its id: the builders below add it.
type Draft<T = Block> = T extends Block ? Omit<T, "id"> : never;
const make = (b: Draft): Block => ({ ...b, id: newBlockId() }) as Block;
const heading = (text: string, level: 1 | 2 = 2, eyebrow?: string): Block => make({ type: "heading", level, text, eyebrow });

const STATE_LABEL: Record<PromptState, string> = { named: "Named", "not-named": "Not named", "no-answer": "No answer" };

/** The strongest brands, always with the client, for charts that can't show everyone. */
function topBrands(geo: GeoSection, max: number) {
  const top = geo.brands.slice(0, max);
  const client = geo.brands.find((b) => b.isClient);
  return client && !top.includes(client) ? [...top.slice(0, max - 1), client] : top;
}

function headline(s: StudioSections): Block[] {
  const blocks: Block[] = [];
  if (s.summary) blocks.push(make({ type: "richtext", html: paragraphs(s.summary) }));
  return blocks;
}

function geoKpis(s: StudioSections): Block | null {
  const geo = s.geo;
  const client = geo?.brands.find((b) => b.isClient);
  if (!geo || !client) return null;
  const rank = geo.brands.filter((b) => b.visibilityPct > client.visibilityPct).length + 1;
  const named = Math.round((client.visibilityPct / 100) * geo.totalAnswers);
  return make({
    type: "kpiGrid",
    title: "AI visibility",
    items: [
      { label: "Visibility", value: pct1(client.visibilityPct), hint: `Named in ${named} of ${geo.totalAnswers} AI answers` },
      { label: "Share of voice", value: pct1(client.sovPct), hint: "Share of all brand mentions" },
      { label: "Rank", value: `#${rank}`, hint: `Of ${geo.brandsNamed} brands named` },
      ...(client.listedFirst !== null ? [{ label: "Listed first", value: String(client.listedFirst), hint: "Answers that name the brand first" }] : []),
    ],
    source: s.sources.geo,
  });
}

function geoBlocks(s: StudioSections, geo: GeoSection): Block[] {
  const source = s.sources.geo;
  const bars = topBrands(geo, 8);
  const slices = topBrands(geo, 6);
  const others = 100 - slices.reduce((n, b) => n + b.sovPct, 0);
  const colour = (isClient: boolean, i: number) => (isClient ? "var(--rs-accent)" : seriesColor(i + 1));
  const blocks: Block[] = [
    heading("Who AI recommends"),
    make({
      type: "barChart",
      title: "Visibility: share of AI answers naming each brand",
      unit: "%",
      series: bars.map((b, i) => ({ label: b.name, value: b.visibilityPct, color: colour(b.isClient, i) })),
      source,
    }),
    make({
      type: "donutChart",
      title: "Share of voice",
      segments: [
        ...slices.map((b, i) => ({ label: b.name, value: b.sovPct, color: colour(b.isClient, i) })),
        ...(others > 0.5 ? [{ label: "Others", value: Number(others.toFixed(1)), color: "var(--p-chart-others, #cbd5e1)" }] : []),
      ],
      source,
    }),
  ];
  const engines = geo.engines.filter((e) => e.visibilityPct !== null);
  if (engines.length > 1) {
    blocks.push(
      make({
        type: "barChart",
        title: `${s.client} by AI engine`,
        unit: "%",
        series: engines.map((e, i) => ({ label: `${e.name} (${e.answers} answer${e.answers === 1 ? "" : "s"})`, value: e.visibilityPct!, color: seriesColor(i) })),
        source,
      }),
    );
  }
  blocks.push(
    make({
      type: "table",
      title: "Competitor ranking",
      columns: ["Brand", "Visibility", "Share of voice", "Listed first"],
      rows: geo.brands.slice(0, 10).map((b): TableCell[] => [b.isClient ? `${b.name} (you)` : b.name, pct1(b.visibilityPct), pct1(b.sovPct), b.listedFirst]),
      source,
    }),
  );
  if (geo.promptRows.length) {
    const asked = geo.engines.filter((e) => geo.promptRows.some((p) => e.id in p.states));
    blocks.push(
      heading("Buyer questions and who gets named"),
      make({
        type: "table",
        title: "Prompt coverage, lowest first",
        columns: ["Buyer question", ...asked.map((e) => e.name), "Named instead", "Coverage"],
        rows: [...geo.promptRows]
          .sort((a, b) => (a.coveragePct ?? 101) - (b.coveragePct ?? 101))
          .map((p): TableCell[] => [
            p.query,
            ...asked.map((e) => STATE_LABEL[p.states[e.id] ?? "no-answer"]),
            p.namedInstead.join(", ") || null,
            p.coveragePct === null ? null : `${p.coveragePct}%`,
          ]),
        note: `Coverage is the share of engines with an answer that name ${s.client}.`,
        source,
      }),
    );
  }
  if (geo.citations.length) {
    blocks.push(
      heading("Where AI gets its answers"),
      make({
        type: "barChart",
        title: "Sites cited most, by number of answers",
        series: geo.citations.slice(0, 8).map((c, i) => ({ label: c.domain, value: c.answers, color: c.domain === s.domain ? "var(--rs-accent)" : seriesColor(i + 1) })),
        source,
      }),
    );
  }
  if (geo.opportunities.length) {
    blocks.push(heading("What to do next"), make({ type: "richtext", html: `<ol>${geo.opportunities.map((o) => `<li>${escapeHtml(o)}</li>`).join("")}</ol>` }));
  }
  return blocks;
}

function keywordBlocks(s: StudioSections): Block[] {
  const k = s.keywords;
  const hasVolume = !k || k.rows.some((r) => r.volume !== null);
  const hasIntent = !k || k.rows.some((r) => r.intent);
  return [
    heading("Google rankings for buyer keywords"),
    make({
      type: "table",
      title: "Google position by site",
      columns: ["Keyword", ...(hasVolume ? ["Searches/mo"] : []), ...(hasIntent ? ["Intent"] : []), ...(k?.sites ?? [s.client])],
      rows: (k?.rows ?? []).map((r): TableCell[] => [r.keyword, ...(hasVolume ? [cell(r.volume)] : []), ...(hasIntent ? [r.intent || null] : []), ...r.ranks]),
      note: k ? "A dash means the site isn't in the results checked." : undefined,
      source: s.sources.keywords,
      needs: "Paste a Semrush Organic Positions export in the project setup, or upload it as a CSV in the Data tab.",
    }),
  ];
}

function trafficBlocks(s: StudioSections): Block[] {
  const t = s.traffic;
  const value = (n: number | null | undefined) => (n === null || n === undefined ? "" : count(n));
  return [
    heading("Organic search today"),
    make({
      type: "kpiGrid",
      title: "Organic baseline",
      items: [
        { label: "Non-brand visits a month", value: value(t?.nonBrandMonthly) },
        { label: "Keywords ranked", value: value(t?.keywordsRanked) },
        { label: "Keywords in the top 10", value: value(t?.keywordsTop10) },
        { label: "Searches a month to win", value: value(t?.addressableDemand) },
      ],
      source: s.sources.traffic,
      needs: "Upload a Semrush or DataForSEO domain overview in the Data tab, or type the figures in the Block panel.",
    }),
    make({
      type: "table",
      title: "Priority topics",
      columns: ["Topic", "Keywords", "Searches/mo", "Effort share", "Why it converts"],
      rows: (t?.topics ?? []).map((x): TableCell[] => [x.topic, cell(x.keywords), cell(x.volume), x.allocationPct === null ? null : `${Math.round(x.allocationPct)}%`, x.fit || null]),
      source: s.sources.traffic,
      needs: "Upload your keyword list grouped by topic in the Data tab.",
    }),
  ];
}

function forecastBlocks(s: StudioSections): Block[] {
  const f = s.forecast;
  const last = f?.months[f.months.length - 1];
  const blocks: Block[] = [
    heading("12-month forecast"),
    make({
      type: "lineChart",
      title: "Projected visits a month",
      xLabels: f?.months.map((m) => m.label) ?? [],
      lines: f
        ? [
            { label: "Organic search", points: f.months.map((m) => m.organic), color: seriesColor(0) },
            { label: "AI search", points: f.months.map((m) => m.aiSearch), color: seriesColor(1) },
          ]
        : [],
      source: s.sources.forecast,
      needs: "The forecast needs a measured traffic baseline and search demand.",
    }),
  ];
  if (f && last) {
    blocks.push(
      make({
        type: "kpiGrid",
        title: "Where that leads",
        items: [
          ...(f.baselineMonthly !== null ? [{ label: "Visits a month today", value: count(f.baselineMonthly) }] : []),
          { label: `Organic visits, ${last.label}`, value: count(last.organic) },
          { label: `AI search visits, ${last.label}`, value: count(last.aiSearch) },
          ...(f.month12Enquiries !== null ? [{ label: `Enquiries, ${last.label}`, value: count(f.month12Enquiries) }] : []),
        ],
        source: s.sources.forecast,
      }),
    );
  }
  return blocks;
}

function auditBlocks(s: StudioSections): Block[] {
  const a = s.audit;
  return [
    heading("Technical health"),
    ...(a?.summary
      ? [make({ type: "callout", tone: a.score !== null && a.score >= 70 ? "success" : "warn", title: a.score !== null ? `Score ${a.score}/100${a.statusLabel ? `: ${a.statusLabel}` : ""}` : a.statusLabel || undefined, body: a.summary })]
      : []),
    make({
      type: "table",
      title: "Issues to fix",
      columns: ["Priority", "Issue", "What we found", "How to fix it"],
      rows: (a?.issues ?? []).map((i): TableCell[] => [i.priority, i.title, i.finding || null, i.fix || null]),
      source: s.sources.audit,
      needs: "Run the project with a website and a Claude API key, or upload a Screaming Frog issues export in the Data tab.",
    }),
  ];
}

export function buildReport(s: StudioSections, kind: Exclude<ReportKind, "blank">, agency: Agency, projectId?: string | null): NewReport {
  const theme = THEMES[agency];
  const eyebrow = [s.industry, s.market].filter(Boolean).join(" · ") || undefined;
  const kpis = geoKpis(s);
  const proposal = kind === "proposal";

  const blocks: Block[] = [
    heading("Summary", 1, eyebrow),
    ...headline(s),
    ...(kpis ? [kpis] : []),
    ...(s.takeaway ? [make({ type: "callout", tone: "info", title: "Key takeaway", body: s.takeaway })] : []),
    ...(s.geo ? geoBlocks(s, s.geo) : []),
    ...(proposal ? [...keywordBlocks(s), ...trafficBlocks(s), ...forecastBlocks(s), ...auditBlocks(s)] : []),
    ...(proposal && s.roadmap?.length
      ? [heading("How we'd work"), make({ type: "table", title: "Delivery plan", columns: ["Phase", "When", "Focus"], rows: s.roadmap.map((r): TableCell[] => [r.phase, r.timeframe, r.focus]) })]
      : []),
    ...(s.methodology ? [heading("How this was measured"), make({ type: "richtext", html: paragraphs(s.methodology) })] : []),
    make({
      type: "cta",
      headline: proposal ? "Let's turn this into a plan" : "Want AI to recommend you more often?",
      body: `${theme.fullName} can walk you through these findings and what to do first.`,
      buttonLabel: "Book a call",
      buttonHref: `https://${theme.contact.website}`,
    }),
  ];

  return {
    title: proposal ? `${s.client}: SEO & GEO growth proposal` : `${s.client}: GEO visibility snapshot`,
    subtitle: [s.domain, s.market, s.reportDate].filter(Boolean).join(" · ") || undefined,
    kind,
    brandKey: agency,
    blocks,
    projectId: projectId ?? null,
  };
}
