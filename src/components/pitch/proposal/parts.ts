/**
 * The building blocks of the HOP and Artemis proposal templates: brand settings, page furniture and one function per
 * card. A template (renderProposalV1, renderProposalV2) picks cards and lays them out over A4 pages.
 *
 * Everything returns an HTML string in the class names of proposalCss. Rules every card follows:
 *  - Text a person may want to change goes through c.t(key, text), or c.own(key, text) when the wording belongs to this
 *    template. Everything else goes through esc().
 *  - Figures come from the data. A section nobody has data for is null; the card then returns needsData(), which asks
 *    for it in the Studio and is empty everywhere else, so a made-up figure can never reach a client.
 *
 * The markup started as a port of docs/proposal-pitching-spec/templates.
 */

import type { Agency } from "@/lib/pitch/shared";
import type { ProposalAuditIssue, ProposalData, ProposalForecast, ProposalGeoSnapshot, ProposalKeywordMatrix } from "@/lib/pitch/proposal/contract";
import { escapeHtml as esc, slug, textWriter, type TextEdits, type TextWriter } from "@/lib/pitch/textEdits";

export { esc, slug };

/* ------------------------------------------------------------------ *
 * Brands
 * ------------------------------------------------------------------ */

interface Palette {
  client: string;
  ai: string;
  seo: string;
  seoFill: string;
  aiFill: string;
  comps: string[];
  chatgptBar: string;
  googleAiBar: string;
  grid: string;
  ink: string;
  muted: string;
  topicRamp: string[];
}
export interface Brand {
  key: Agency;
  name: string;
  tagline: string;
  bodyClass: string;
  ctaTitle: string;
  ctaSub: string;
  ctaButton: string;
  logoUrl: string;
  palette: Palette;
}

const HOP_PALETTE: Palette = {
  client: "#2e18cb",
  ai: "#8411eb",
  seo: "#2e18cb",
  seoFill: "rgba(46, 24, 203, 0.13)",
  aiFill: "rgba(132, 17, 235, 0.15)",
  comps: ["#111111", "#6858d6", "#9b90e3", "#b9b1ee", "#d4cef7", "#e8e6f2"],
  chatgptBar: "#111111",
  googleAiBar: "#9b90e3",
  grid: "#e8e5f6",
  ink: "#111111",
  muted: "#5a5870",
  topicRamp: ["#2e18cb", "#5b3be0", "#8411eb", "#a496f0", "#cfc7f7"],
};

const BRANDS: Record<Agency, Brand> = {
  hop: {
    key: "hop",
    name: "Heads on Pillows",
    tagline: "We're here to increase direct bookings.",
    bodyClass: "brand-hop",
    ctaTitle: "Ready to turn AI and organic search into direct bookings?",
    ctaSub: "Walk through these findings and a tailored 90-day rollout plan with our hospitality SEO & GEO specialists.",
    ctaButton: "Get your free consultation",
    logoUrl: "/brand/heads-on-pillows-wordmark-white.png",
    palette: HOP_PALETTE,
  },
  artemis: {
    key: "artemis",
    name: "Artemis Digital",
    tagline: "Dedicated & Tailored digital marketing",
    bodyClass: "brand-artemis",
    ctaTitle: "Turn untapped search demand into qualified bookings.",
    ctaSub: "Review these audit findings and our 90-day SEO & GEO execution roadmap in a focused strategy session.",
    ctaButton: "Book a strategy session",
    logoUrl: "/brand/proposal-artemis-white.png",
    palette: {
      client: "#e1451d",
      ai: "#e1451d",
      seo: "#000000",
      seoFill: "rgba(0, 0, 0, 0.08)",
      aiFill: "rgba(225, 69, 29, 0.15)",
      comps: ["#000000", "#4d4d4d", "#7a7a7a", "#a3a3a3", "#c7c7c7", "#e3e3e3"],
      chatgptBar: "#000000",
      googleAiBar: "#9e9e9e",
      grid: "#e6e6e6",
      ink: "#000000",
      muted: "#4d4d4d",
      topicRamp: ["#e1451d", "#000000", "#4d4d4d", "#858585", "#bcbcbc"],
    },
  },
};

/** An agency's settings, with a template's own wording or colours over them. */
export function brandFor(agency: Agency, over: Partial<Record<Agency, Partial<Omit<Brand, "palette">> & { palette?: Partial<Palette> }>> = {}): Brand {
  const base = BRANDS[agency];
  const own = over[agency] ?? {};
  return { ...base, ...own, palette: { ...base.palette, ...own.palette } };
}

/* ------------------------------------------------------------------ *
 * What every card is given
 * ------------------------------------------------------------------ */

export interface RenderedProposal {
  /** Full brand stylesheet: tokens, theme, layout. */
  css: string;
  /** The <section class="page"> elements, to go inside a `.${bodyClass}` wrapper. */
  html: string;
  bodyClass: string;
}

export interface RenderOptions {
  edits?: TextEdits;
  /** In the Studio: text carries its key, and sections without data say what they need. */
  editable?: boolean;
}

export interface Card {
  brand: Brand;
  d: ProposalData;
  /** The tighter spacing of the 4-Act design. */
  dense: boolean;
  editable: boolean;
  /** Text that means the same in every template: an edit shows in all of them. */
  t: TextWriter;
  /** Wording that belongs to this template only. */
  own: TextWriter;
}

export function cardContext(template: string, brand: Brand, d: ProposalData, dense: boolean, { edits = {}, editable = false }: RenderOptions): Card {
  const t = textWriter(edits, editable);
  return { brand, d, dense, editable, t, own: (key, text) => t(`${template}.${key}`, text) };
}

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

export const fmtNum = (n: number) => Number(n).toLocaleString("en-US");
export const fmtPct = (n: number, digits = 1) => `${Number(n).toFixed(digits)}%`;
const pctOf = (n: number, total: number) => (total > 0 ? Math.min(100, (n / total) * 100) : 0);
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const when = (cond: unknown, html: string) => (cond ? html : "");
/** Spreads a row of cards evenly when there are fewer than its design has. */
export const columns = (count: number, usual: number) => (count === usual ? "" : ` style="grid-template-columns:repeat(${Math.max(1, count)}, minmax(0, 1fr));"`);
const dense = (c: Card, style: string) => when(c.dense, ` style="${style}"`);

export const ARROW_SVG = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const INSIGHT_SVG = `<svg class="callout-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9v4M10 6.5h.01"/></svg>`;

function faviconUrl(domain: string | null | undefined): string | null {
  const clean = String(domain ?? "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  return clean ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean)}&sz=64` : null;
}

export function brandIcon(domain: string | null | undefined, label = "", size = "", isClient = false): string {
  const uri = faviconUrl(domain);
  const classes = ["brand-icon", size && `brand-icon--${size}`, isClient && "brand-icon--client"].filter(Boolean).join(" ");
  const title = esc(label || domain);
  if (uri) return `<span class="${classes}" title="${title}"><img src="${uri}" alt="${title}" referrerpolicy="no-referrer"></span>`;
  const initials = label.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2).toUpperCase();
  if (initials) return `<span class="${classes} brand-icon--fallback" title="${title}">${esc(initials)}</span>`;
  return `<span class="${classes}" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 13V9M6.5 13V6M11 13V3M14 13H2"/></svg></span>`;
}
const CHATGPT_ICON = brandIcon("chatgpt.com", "ChatGPT", "xs");
const GOOGLE_AI_ICON = brandIcon("google.com", "Google AI Overview", "xs");
const YOU = `<span class="you-badge">You</span>`;

/** Real answers per engine. Google is zero when the run had no key for it, and then no card mentions it. */
export function answers(d: ProposalData) {
  const of = (test: RegExp) => d.meta.engines.find((e) => test.test(e.id))?.answersCount ?? 0;
  const chatgpt = of(/chatgpt/i);
  const google = of(/google|overview/i);
  return { chatgpt, google, total: chatgpt + google, names: google > 0 ? "ChatGPT + Google AI Overview" : "ChatGPT", namesProse: google > 0 ? "ChatGPT and Google AI Overview" : "ChatGPT" };
}

const clientOf = (geo: ProposalGeoSnapshot) => geo.competitors.find((c) => c.isClient) ?? geo.competitors[0];

/** The six brands in the charts: the leaders, always with the client among them. */
function chartBrands(c: Card, geo: ProposalGeoSnapshot) {
  const top = geo.competitors.slice(0, 6);
  const shown = top.some((b) => b.isClient) ? top : [...top.slice(0, 5), clientOf(geo)];
  let next = 0;
  return shown.map((b) => ({ ...b, colour: b.isClient ? c.brand.palette.client : c.brand.palette.comps[next++ % c.brand.palette.comps.length] }));
}

/** Which data a section needs. The Studio opens the matching help when its box is clicked. */
export type Need = "geo" | "rankings" | "traffic" | "topics" | "forecast" | "audit";
const NEED_TEXT: Record<Need, [string, string]> = {
  geo: ["AI visibility", "This file has no AI answers in it. Run the project, or import a file that includes the GEO snapshot."],
  rankings: ["Google rankings", "Add a Semrush Keyword Gap CSV, or Organic Positions CSVs for this site and its competitors."],
  traffic: ["Organic traffic", "Add a Semrush Organic Positions CSV for this site. Add the same file for each competitor to compare them."],
  topics: ["Topics and search demand", "Add any Semrush keyword CSV. Claude picks the relevant keywords and groups them into topics."],
  forecast: ["Traffic forecast", "Calculated once there is organic traffic, and more search demand than the site already wins."],
  audit: ["Technical audit", "Run the project again with a website URL and a Claude API key."],
};
export function needsData(c: Card, need: Need): string {
  if (!c.editable) return "";
  const [title, help] = NEED_TEXT[need];
  return `<button type="button" class="needs-data" data-need="${need}"><strong>${esc(title)}: no data yet</strong><span>${esc(help)} Until then, clients don't see this section.</span></button>`;
}
const estimateBadge = (on: boolean | undefined) => when(on, `<span class="card-badge">AI estimate</span>`);

/* ------------------------------------------------------------------ *
 * Page furniture
 * ------------------------------------------------------------------ */

export function bannerArt(brand: Brand): string {
  if (brand.key === "hop") {
    return `
      <svg class="brand-banner__art" viewBox="0 0 220 80" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <rect x="44" y="-12" width="76" height="36" rx="18" fill="#8411eb"/>
        <rect x="130" y="-12" width="96" height="36" rx="18" fill="#ffffff"/>
        <rect x="18" y="32" width="60" height="18" rx="9" fill="#ffffff"/>
        <rect x="86" y="32" width="60" height="18" rx="9" fill="#8411eb"/>
        <rect x="154" y="32" width="60" height="18" rx="9" fill="#ffffff"/>
        <rect x="52" y="56" width="60" height="18" rx="9" fill="#ffffff"/>
        <rect x="120" y="56" width="60" height="18" rx="9" fill="#8411eb"/>
        <rect x="188" y="56" width="60" height="18" rx="9" fill="#ffffff"/>
      </svg>`;
  }
  return `
    <svg class="brand-banner__art" viewBox="0 0 220 80" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <path d="M 96 80 A 124 124 0 0 1 220 -44" fill="none" stroke="#e1451d" stroke-width="10"/>
      <path d="M 146 80 A 74 74 0 0 1 220 6" fill="none" stroke="#ffffff" stroke-width="10"/>
      <line x1="20" y1="40" x2="220" y2="40" stroke="#e1451d" stroke-width="8"/>
    </svg>`;
}

export function brandBanner(c: Card, docTitle: string, className = ""): string {
  const { brand, d } = c;
  return `
  <div class="brand-banner ${className}">
    ${bannerArt(brand)}
    <div class="brand-banner__left">
      <img class="brand-logo-img" src="${brand.logoUrl}" alt="${esc(brand.name)}">
    </div>
    <div class="brand-banner__right">
      <div class="brand-banner__doc"${c.own("banner", docTitle)}</div>
      <div class="brand-banner__date">${esc(d.meta.reportDate)}</div>
    </div>
  </div>`;
}

export function pageFooter(c: Card, label: string, page: number, total: number): string {
  return `
    <footer class="page-footer">
      <div><strong>${esc(c.brand.name)}</strong> · ${esc(c.brand.tagline)}</div>
      <div><span${c.own("footer", label)}</span> · ${esc(c.d.meta.reportDate)}</div>
      <div class="num">Page <strong>${page}</strong> of ${total}</div>
    </footer>`;
}

export const pageHeading = (c: Card, key: string, title: string, lead: string) => `
  <div>
    <h3 class="section-heading"${c.own(`${key}.heading`, title)}</h3>
    <p class="section-lead"${c.own(`${key}.lead`, lead)}</p>
  </div>`;

const cardHead = (c: Card, key: string, title: string, sub: string, aside = "") => `
    <div class="card-header">
      <div>
        <h4 class="card-title"${c.own(`${key}.title`, title)}</h4>
        ${when(sub, `<p class="card-subtitle"${c.own(`${key}.sub`, sub)}</p>`)}
      </div>
      ${aside}
    </div>`;

export const kpiStrip = (c: Card) => `
  <div class="kpi-grid"${columns(c.d.executive.kpis.length, 4)}>
    ${c.d.executive.kpis
      .map((k) => {
        const id = k.id ?? slug(k.label);
        return `
      <div class="kpi-card">
        <div class="kpi-label"${c.t(`kpi.${id}.label`, k.label)}</div>
        <div class="kpi-value num"${c.t(`kpi.${id}.value`, k.value)}</div>
        <div class="kpi-delta"${c.t(`kpi.${id}.delta`, k.delta)}</div>
      </div>`;
      })
      .join("")}
  </div>`;

export const takeaway = (c: Card, label: string) => `
  <div class="callout-box">
    ${INSIGHT_SVG}
    <p class="callout-text"><strong${c.own("takeaway.label", label)}</strong> <span${c.t("takeaway", c.d.executive.keyTakeaway)}</span></p>
  </div>`;

/* ------------------------------------------------------------------ *
 * AI search (GEO)
 * ------------------------------------------------------------------ */

export function visibilityCard(c: Card, geo: ProposalGeoSnapshot, title: string, sub: string): string {
  const { palette } = c.brand;
  const client = clientOf(geo);
  return `
  <div class="card card--compact">
    ${cardHead(
      c,
      "visibility",
      title,
      sub,
      `<div class="big-stat-row">
        <span class="big-stat num" style="color:${palette.client}${when(c.dense, ";font-size:23px")}">${fmtPct(client.visibilityPct)}</span>
        <span class="big-stat-caption"${c.t("visibility.caption", "Your visibility")}</span>
      </div>`,
    )}
    <div class="hbar-list"${dense(c, "gap:6.5px;")}>
      ${chartBrands(c, geo)
        .map(
          (b) => `
        <div class="hbar-row">
          <div class="hbar-label ${when(b.isClient, "hbar-label--client")}">
            ${brandIcon(b.domain, b.name, "", b.isClient)}
            <span class="hbar-name">${esc(b.name)}</span>
            ${when(b.isClient, YOU)}
          </div>
          <div class="hbar-track"${dense(c, "height:13px;")}>
            <div class="hbar-fill" style="width:${b.visibilityPct}%; background:${b.colour};"></div>
          </div>
          <div class="hbar-val num" style="${when(b.isClient, `color:${palette.client};font-weight:700;`)}">${fmtPct(b.visibilityPct)}</div>
        </div>`,
        )
        .join("")}
      <div class="hbar-axis">
        <div></div>
        <div class="hbar-axis__ticks num"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
        <div></div>
      </div>
    </div>
  </div>`;
}

function donut(c: Card, slices: Array<{ pct: number; colour: string }>, centre: number): string {
  const { palette } = c.brand;
  const g = c.dense ? { r: 46, mid: 64, ring: 17, big: 19, small: 8.5, gap: 13 } : { r: 52, mid: 72, ring: 19, big: 21, small: 9, gap: 14 };
  const circ = 2 * Math.PI * g.r;
  let offset = 0;
  const rings = slices
    .map((s) => {
      const len = (s.pct / 100) * circ;
      const drawn = Math.max(0, len - (len > 3 ? 1.5 : 0));
      const el = `<circle cx="${g.mid}" cy="${g.mid}" r="${g.r}" fill="none" stroke="${s.colour}" stroke-width="${g.ring}" stroke-dasharray="${drawn.toFixed(2)} ${(circ - drawn).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${g.mid} ${g.mid})" />`;
      offset += len;
      return el;
    })
    .join("\n");
  const size = g.mid * 2;
  return `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Share of voice: ${fmtPct(centre)}">
      <circle cx="${g.mid}" cy="${g.mid}" r="${g.r}" fill="none" stroke="${palette.grid}" stroke-width="${g.ring}"/>
      ${rings}
      <text x="${g.mid}" y="${g.mid - 2}" text-anchor="middle" font-size="${g.big}" font-weight="700" fill="${palette.client}">${fmtPct(centre)}</text>
      <text x="${g.mid}" y="${g.mid + g.gap}" text-anchor="middle" font-size="${g.small}" font-weight="500" fill="${palette.muted}">Your share</text>
    </svg>`;
}

export function shareOfVoiceCard(c: Card, geo: ProposalGeoSnapshot, title: string): string {
  const { palette } = c.brand;
  const { totalMentions, totalBrandsNamed } = geo;
  const shown = chartBrands(c, geo);
  const rest = Math.max(0, 100 - sum(shown.map((b) => b.sovPct)));
  const others = Math.max(0, totalBrandsNamed - shown.length);
  const slices = [
    ...shown.map((b) => ({ name: b.name, domain: b.domain as string | null, pct: b.sovPct, colour: b.colour, isClient: b.isClient })),
    ...(others > 0 && rest >= 0.05 ? [{ name: `Others (${others} brand${others === 1 ? "" : "s"})`, domain: null, pct: rest, colour: palette.comps[5], isClient: false }] : []),
  ];
  return `
  <div class="card card--compact">
    ${cardHead(c, "sov", title, `Each brand's share of all ${fmtNum(totalMentions)} brand mentions across ${fmtNum(totalBrandsNamed)} named brands.`)}
    <div class="sov-layout"${dense(c, "grid-template-columns:138px 1fr;gap:16px;")}>
      <div>${donut(c, slices, clientOf(geo).sovPct)}</div>
      <div class="sov-legend"${dense(c, "gap:4.5px;")}>
        ${slices
          .map(
            (s) => `
          <div class="sov-legend-row" style="${when(s.isClient, "font-weight:700;")}${when(c.dense, "font-size:10px;")}">
            <div class="sov-legend-left">
              <span class="legend-dot" style="background:${s.colour};"></span>
              ${s.domain === null ? `<span style="width:16px;display:inline-block;"></span>` : brandIcon(s.domain, s.name, "sm", s.isClient)}
              <span>${esc(s.name)}</span>
              ${when(s.isClient, YOU)}
            </div>
            <div class="num" style="${when(s.isClient, `color:${palette.client};`)}">${fmtPct(s.pct)}</div>
          </div>`,
          )
          .join("")}
      </div>
    </div>
  </div>`;
}

const legend = (colour: string, label: string) => `<span class="engine-legend-item"><span class="legend-dot" style="background:${colour};"></span>${label}</span>`;

export function engineCard(c: Card, geo: ProposalGeoSnapshot, title: string, sub: string, rivals: number): string {
  const { palette } = c.brand;
  const n = answers(c.d);
  const brands = [clientOf(geo), ...geo.competitors.filter((b) => !b.isClient).slice(0, rivals)];
  const bar = (pct: number, colour: string, opacity = "") => `
            <div class="engine-bar-row">
              <div class="engine-bar-track"${dense(c, "height:7px;")}><div class="engine-bar-fill" style="width:${pct}%; background:${colour};${opacity}"></div></div>
              <div class="engine-bar-val num"${dense(c, "font-size:9px;")}>${fmtPct(pct)}</div>
            </div>`;
  const unit = c.dense ? "" : " answers";
  return `
  <div class="card ${when(c.dense, "card--compact")}">
    ${cardHead(
      c,
      "engines",
      title,
      sub,
      `<div class="engine-legend">
        ${legend(palette.chatgptBar, `${CHATGPT_ICON} ChatGPT (${n.chatgpt}${unit})`)}
        ${when(n.google, legend(palette.googleAiBar, `${GOOGLE_AI_ICON} Google AI${c.dense ? "" : " Overview"} (${n.google}${unit})`))}
      </div>`,
    )}
    <div class="engine-group"${dense(c, "gap:7px;")}>
      ${brands
        .map(
          (b) => `
          <div class="engine-brand"${dense(c, "gap:3px;")}>
            <div class="engine-brand__name"${dense(c, "font-size:10px;")}>
              ${brandIcon(b.domain, b.name, c.dense ? "sm" : "", b.isClient)}
              <span>${esc(b.name)}</span>
              ${b.isClient ? YOU : `<span class="role-pill">${esc(b.role)}</span>`}
            </div>
            ${bar(pctOf(b.chatgptCount, n.chatgpt), b.isClient ? palette.client : palette.chatgptBar)}
            ${when(n.google, bar(pctOf(b.googleAiCount, n.google), b.isClient ? palette.ai : palette.googleAiBar, ` opacity:${b.isClient ? "0.7" : "1"};`))}
          </div>`,
        )
        .join("")}
    </div>
  </div>`;
}

export function rankingCard(c: Card, geo: ProposalGeoSnapshot, noteLabel: string): string {
  const { palette } = c.brand;
  const n = answers(c.d);
  const { competitors, totalBrandsNamed, competitorOpportunityNote } = geo;
  const rank = geo.clientRank ?? competitors.findIndex((b) => b.isClient) + 1;
  const chip = (icon: string, count: number, total: number) => `<span class="engine-chip ${when(count === 0, "engine-chip--muted")}">${icon} ${count}/${total}</span>`;
  return `
  <div class="card ${when(c.dense, "card--compact")}">
    ${cardHead(
      c,
      "ranking",
      "Competitor ranking in AI Search",
      `Brand visibility, ${n.google ? "ChatGPT vs Google AI mention split, " : ""}share of voice and first-listed authority.`,
      `<span class="card-badge">You rank #${rank} of ${fmtNum(Math.max(totalBrandsNamed, competitors.length))}</span>`,
    )}
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:30px;">#</th>
          <th>Brand &amp; Category</th>
          <th style="width:142px;">AI Visibility</th>
          <th class="center" style="width:136px;">${n.google ? "ChatGPT · Google AI" : "ChatGPT"}</th>
          <th class="right" style="width:54px;">SOV</th>
          <th class="right" style="width:64px;">Listed 1st</th>
        </tr>
      </thead>
      <tbody>
        ${competitors
          .map((b, i) => {
            const place = b.isClient ? rank : i + 1;
            const fill = b.isClient ? palette.client : i < 3 ? palette.ink : palette.muted;
            return `
            <tr class="${when(b.isClient, "client-row")}">
              <td><span class="rank-num ${b.isClient ? "rank-num--client" : i < 3 ? "rank-num--top" : ""} num">${place}</span></td>
              <td>
                <div class="brand-cell">
                  ${brandIcon(b.domain, b.name, "", b.isClient)}
                  <div class="brand-cell__meta">
                    <div>${esc(b.name)}${when(b.isClient, YOU)}</div>
                    ${when(!b.isClient, `<span class="brand-cell__sub">${esc(b.role)}</span>`)}
                  </div>
                </div>
              </td>
              <td>
                <div class="inline-meter">
                  <div class="inline-meter__track">
                    <div class="inline-meter__fill" style="width:${b.visibilityPct}%; background:${fill};"></div>
                  </div>
                  <span class="inline-meter__val num" style="${when(b.isClient, `color:${palette.client};`)}">${fmtPct(b.visibilityPct)}</span>
                </div>
              </td>
              <td class="center">
                <div class="engine-split num">
                  ${chip(CHATGPT_ICON, b.chatgptCount, n.chatgpt)}
                  ${when(n.google, chip(GOOGLE_AI_ICON, b.googleAiCount, n.google))}
                </div>
              </td>
              <td class="right num">${fmtPct(b.sovPct)}</td>
              <td class="right num" style="${b.listedFirst > 0 ? "font-weight:700;" : "color:var(--p-ink-muted);"}">${b.listedFirst > 0 ? `${b.listedFirst}×` : "–"}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>
    <div class="opp-footer-strip">
      <strong${c.own("ranking.note.label", noteLabel)}</strong> <span${c.t("ranking.note", competitorOpportunityNote)}</span>
    </div>
  </div>`;
}

export function promptGapsCard(c: Card, title: string, sub: string): string {
  const gaps = c.d.promptGaps?.gaps ?? [];
  if (!gaps.length) return "";
  const n = answers(c.d);
  const pill = (icon: string, name: string, cited: boolean | null) =>
    `<span class="engine-status-pill ${cited ? "engine-status-pill--yes" : "engine-status-pill--no"}"${when(cited === null, ` style="opacity:.55" title="${name} gave no answer"`)}><span class="engine-status-pill__left">${icon} ${name}</span><span>${cited === null ? "–" : cited ? "✓" : "✕"}</span></span>`;
  return `
  <div class="card card--compact">
    ${cardHead(c, "gaps", title, sub)}
    <table class="data-table">
      <thead>
        <tr>
          <th>Buyer Prompt</th>
          <th style="width:108px;">Engines</th>
          <th style="width:118px;">Named instead</th>
          <th class="right" style="width:58px;">Coverage</th>
        </tr>
      </thead>
      <tbody>
        ${gaps
          .map(
            (g) => `
          <tr>
            <td style="font-weight:500;">${esc(g.query)}</td>
            <td>
              <div class="engine-pill-stack">
                ${pill(CHATGPT_ICON, "ChatGPT", g.chatgptCited)}
                ${when(n.google, pill(GOOGLE_AI_ICON, "Google AI", g.googleAiCited))}
              </div>
            </td>
            <td>
              <div class="avatar-cluster">
                ${g.namedInstead.map((b) => (typeof b === "string" ? brandIcon(null, b) : brandIcon(b.domain, b.name))).join("")}
                ${when(g.extraCount > 0, `<span style="font-size:8.8px;color:var(--p-ink-muted);margin-left:2px;">+${g.extraCount}</span>`)}
              </div>
            </td>
            <td class="right num" style="font-weight:700;color:${g.coveragePct === 0 ? "var(--p-crit-ink)" : g.coveragePct < 100 ? "var(--p-primary-text)" : "var(--p-pass-ink)"};">${g.coveragePct}%</td>
          </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  </div>`;
}

export function citationsCard(c: Card, title: string, sub: string): string {
  const sources = c.d.promptGaps?.citationSources ?? [];
  if (!sources.length) return "";
  const { palette } = c.brand;
  const max = Math.max(...sources.map((s) => s.answersCount), 1);
  return `
  <div class="card card--compact">
    ${cardHead(c, "citations", title, sub)}
    <div>
      ${sources
        .map(
          (s) => `
          <div class="citation-row"${dense(c, "padding:3.8px 0;")}>
            <div class="citation-domain">
              ${brandIcon(s.domain, s.domain, "sm", s.isClient)}
              <span>${esc(s.domain)}</span>
              ${when(s.isClient, YOU)}
            </div>
            <div class="citation-cat"${c.t(`citation.${slug(s.domain)}.category`, s.category)}</div>
            <div class="hbar-track" style="height:8px;">
              <div class="hbar-fill" style="width:${Math.round((s.answersCount / max) * 100)}%; background:${s.isClient ? palette.client : palette.muted}; opacity:${s.isClient ? "1" : "0.45"};"></div>
            </div>
            <div class="right num" style="text-align:right;font-weight:600;color:${s.isClient ? palette.client : "var(--p-ink-muted)"};">${s.answersCount} answer${s.answersCount === 1 ? "" : "s"}</div>
          </div>`,
        )
        .join("")}
    </div>
  </div>`;
}

export function opportunitiesCard(c: Card, title: string, sub: string): string {
  const list = c.d.promptGaps?.opportunities ?? [];
  if (!list.length) return "";
  return `
  <div class="card card--compact">
    ${cardHead(c, "opps", title, sub)}
    <div class="opp-list"${dense(c, "gap:8px;")}>
      ${list
        .map(
          (o, i) => `
        <div class="opp-item">
          <div class="opp-num num">${i + 1}</div>
          <div>
            <h5 class="opp-title"${c.t(`opp.${i + 1}.title`, o.title)}</h5>
            <p class="opp-desc"${c.t(`opp.${i + 1}.body`, o.description)}</p>
          </div>
        </div>`,
        )
        .join("")}
    </div>
  </div>`;
}

/* ------------------------------------------------------------------ *
 * Google rankings
 * ------------------------------------------------------------------ */

const rankClass = (r: number | null | undefined) => `rank-cell--${!r ? "miss" : r === 1 ? "t1" : r <= 3 ? "t2" : r <= 6 ? "t3" : "t4"}`;
function intentClass(intent: string): string {
  const key = intent.toLowerCase();
  const hit = [["transact", "transactional"], ["pack", "package"], ["comm", "commercial"], ["local", "local"]].find(([part]) => key.includes(part));
  return hit ? `intent-tag--${hit[1]}` : "";
}

/** What the matrix adds up to. "Missed" keywords are ones the client isn't in the top 10 for. */
export function matrixTotals(m: ProposalKeywordMatrix) {
  const client = m.competitors.find((s) => s.isClient)?.id ?? "client";
  const missed = m.rows.filter((r) => !r.ranks[client]);
  const heldByOthers = missed.filter((r) => m.competitors.some((s) => !s.isClient && r.ranks[s.id]));
  const volume = (rows: typeof m.rows) => sum(rows.map((r) => r.volume ?? 0));
  return { missed: missed.length, heldByOthers: heldByOthers.length, heldVolume: volume(heldByOthers), volume: volume(m.rows) };
}

export function matrixCard(c: Card, m: ProposalKeywordMatrix): string {
  const totals = matrixTotals(m);
  const sites = m.competitors.map((s) => {
    const ranks = m.rows.map((r) => r.ranks[s.id]).filter((v): v is number => typeof v === "number");
    return { ...s, ranked: ranks.length, avg: ranks.length ? (sum(ranks) / ranks.length).toFixed(1) : null };
  });
  return `
  <div class="card">
    ${cardHead(c, "matrix", "Buyer keyword ranking matrix", `${m.searchEngineLabel} · Highlighted buyer terms, colour-coded intent & SERP positions.`, `<span class="card-badge">${totals.missed} of ${m.rows.length} buyer keywords missed</span>`)}
    <table class="matrix-table">
      <thead>
        <tr>
          <th style="text-align:left; width:184px; font-size:9px; color:var(--p-ink-muted);">Keyword &amp; Intent</th>
          <th style="text-align:right; width:44px; font-size:9px; color:var(--p-ink-muted); padding-right:6px;">Vol/mo</th>
          ${sites
            .map(
              (s, i) => `
            <th style="width:67px;">
              <div class="matrix-col-head">
                <span class="matrix-badge ${s.isClient ? "matrix-badge--you" : "matrix-badge--comp"}">${s.isClient ? "You" : `#${i}`}</span>
                ${brandIcon(s.domain, s.name, "sm", s.isClient)}
                <span class="matrix-site-name">${esc(s.shortName)}</span>
                <span class="matrix-site-stat num">${s.ranked}/${m.rows.length}${when(s.avg, ` · avg #${s.avg}`)}</span>
              </div>
            </th>`,
            )
            .join("")}
        </tr>
      </thead>
      <tbody>
        ${m.rows
          .map(
            (row) => `
          <tr>
            <td class="matrix-kw-cell">
              <div class="matrix-kw-name">${esc(row.keyword)}</div>
              <div class="matrix-kw-meta">
                <span class="intent-tag ${intentClass(row.intent)}"><span class="intent-dot"></span>${esc(row.intent)}</span>
              </div>
            </td>
            <td class="matrix-vol num">${row.volume === null ? "–" : fmtNum(row.volume)}</td>
            ${sites.map((s) => `<td><div class="rank-cell ${rankClass(row.ranks[s.id])} num">${row.ranks[s.id] ? `#${row.ranks[s.id]}` : "–"}</div></td>`).join("")}
          </tr>`,
          )
          .join("")}
      </tbody>
    </table>
    <div class="matrix-legend-bar">
      <div class="matrix-legend-swatches">
        <strong style="color:var(--p-ink);">Ranking</strong>
        <span class="swatch-item"><span class="swatch-box rank-cell--t1"></span>#1</span>
        <span class="swatch-item"><span class="swatch-box rank-cell--t2"></span>#2–3</span>
        <span class="swatch-item"><span class="swatch-box rank-cell--t3"></span>#4–6</span>
        <span class="swatch-item"><span class="swatch-box rank-cell--t4"></span>#7–10</span>
        <span class="swatch-item"><span class="swatch-box rank-cell--miss"></span>Not in top 10</span>
      </div>
      ${when(totals.heldVolume, `<div class="num"><strong style="color:var(--p-primary-text);">${fmtNum(totals.heldVolume)} searches/mo</strong> currently captured by competitors</div>`)}
    </div>
  </div>`;
}

const threeCards = (c: Card, prefix: string, items: Array<{ kicker: string; title: string; body: string }>) => `
    <div class="insights-3col">
      ${items
        .map(
          (it, i) => `
        <div class="insight-mini">
          <div class="hero-kicker" style="font-size:8.2px;">${esc(it.kicker)}</div>
          <h5 class="insight-mini__title"${c.t(`${prefix}.${i + 1}.title`, it.title)}</h5>
          <p class="insight-mini__body"${c.t(`${prefix}.${i + 1}.body`, it.body)}</p>
        </div>`,
        )
        .join("")}
    </div>`;

export function insightsCard(c: Card, m: ProposalKeywordMatrix, title: string, sub: string): string {
  if (!m.insights.length) return "";
  return `
  <div class="card card--compact">
    ${cardHead(c, "insights", title, sub)}
    ${threeCards(c, "insight", m.insights.map((x, i) => ({ kicker: `0${i + 1} · Opportunity`, ...x })))}
  </div>`;
}

export const topicPillarsCard = (c: Card) => `
  <div class="card card--compact">
    ${cardHead(c, "pillars", "How we turn topic demand into direct bookings", "Three integrated deliverables we build across every topic hub.")}
    ${threeCards(c, "pillar", c.d.plan.topicExecutionPillars.map((p) => ({ kicker: `Pillar ${p.step}`, title: p.title, body: p.body })))}
  </div>`;

/* ------------------------------------------------------------------ *
 * Organic traffic and topics
 * ------------------------------------------------------------------ */

export const topicTotals = (d: ProposalData) => {
  const topics = d.trafficAndTopics?.topicClusters ?? [];
  return { topics: topics.length, volume: sum(topics.map((t) => t.monthlyVolume)), keywords: sum(topics.map((t) => t.keywordCount)) };
};

export function trafficCard(c: Card, title: string, sub: string, nonBrandLabel: string): string {
  const tt = c.d.trafficAndTopics;
  const sites = tt?.marketBenchmark ?? [];
  const b = tt?.baseline;
  if (!tt || !b || (b.monthlyTrafficNonBrand === null && !sites.length)) return needsData(c, "traffic");
  const { palette } = c.brand;
  const max = Math.max(...sites.map((s) => s.brandedTraffic + s.nonBrandedTraffic), 1);
  const peer = sites.find((s) => s.isBenchmarkAvg);
  const peerTotal = peer ? peer.brandedTraffic + peer.nonBrandedTraffic : 0;
  const totals = topicTotals(c.d);
  const crit = "color:var(--p-crit-ink);";
  const tiles: Array<[string, string, string, string] | null> = [
    b.brandedSharePct === null ? null : ["Current Branded Share", `${b.brandedSharePct}%`, peerTotal ? `Peer avg: ${Math.round((peer!.brandedTraffic / peerTotal) * 100)}% branded` : "Of organic visits", crit],
    b.monthlyTrafficNonBrand === null ? null : ["Non-Brand Visits / Mo", fmtNum(b.monthlyTrafficNonBrand), peerTotal ? `Peer avg: ${fmtNum(peer!.nonBrandedTraffic)}/mo` : "From searches without the brand name", crit],
    b.totalKeywordsRanked === null ? null : ["Keywords Ranked", fmtNum(b.totalKeywordsRanked), b.keywordsInTop10 === null ? "" : `${fmtNum(b.keywordsInTop10)} in Top 10`, ""],
    totals.volume ? ["Addressable Demand", `${fmtNum(totals.volume)}/mo`, `${fmtNum(totals.keywords)} target non-brand KWs`, "color:var(--p-primary-text);"] : null,
  ];
  return `
  <div class="card card--compact">
    ${cardHead(
      c,
      "traffic",
      title,
      sub,
      `<div class="engine-legend">
        ${legend(palette.ink, "Branded")}
        ${legend(palette.client, esc(nonBrandLabel))}
        ${estimateBadge(tt.estimated)}
      </div>`,
    )}
    <div class="benchmark-split">
      <div>
        ${sites
          .map((s) => {
            const total = s.brandedTraffic + s.nonBrandedTraffic;
            const share = total > 0 ? Math.round((s.nonBrandedTraffic / total) * 100) : 0;
            const branded = Math.max(s.brandedTraffic > 0 ? 1.5 : 0, (s.brandedTraffic / max) * 100);
            return `
            <div class="stack-row">
              <div class="stack-name" style="${when(s.isClient, `color:${palette.client};`)}">
                ${brandIcon(s.domain, s.isBenchmarkAvg ? "" : s.name, "sm", s.isClient)}
                <span class="hbar-name">${esc(s.name)}${when(s.isClient, " (You)")}</span>
              </div>
              <div class="stack-track">
                <div class="stack-seg-brand" style="width:${branded.toFixed(1)}%;"></div>
                <div class="stack-seg-nonbrand" style="width:${((s.nonBrandedTraffic / max) * 100).toFixed(1)}%;${s.unsplit ? ` background:${palette.muted}; opacity:0.45;` : ` opacity:${s.isBenchmarkAvg ? "0.65" : "1"};`}"></div>
              </div>
              <div class="stack-total num">
                ${fmtNum(total)}/mo
                <div style="font-size:7.6px;font-weight:500;color:var(--p-ink-muted);">${s.unsplit ? "total only" : `${share}% non-brand`}</div>
              </div>
            </div>`;
          })
          .join("")}
      </div>
      <div class="baseline-grid">
        ${tiles
          .filter((x) => x !== null)
          .map(
            ([label, value, note, style]) => `
        <div class="baseline-tile">
          <div class="baseline-tile__label">${esc(label)}</div>
          <div class="baseline-tile__val num" style="${style}">${esc(value)}</div>
          <div class="baseline-tile__sub">${esc(note)}</div>
        </div>`,
          )
          .join("")}
      </div>
    </div>
    ${when(
      tt.markets?.length,
      `<div class="opp-footer-strip"><strong${c.t("traffic.markets", "Organic visits a month by country:")}</strong> <span class="num">${(tt.markets ?? []).map((m) => `${esc(m.country)} ${fmtNum(m.brandedTraffic + m.nonBrandedTraffic)} (${fmtNum(m.nonBrandedTraffic)} non-brand)`).join(" · ")}</span></div>`,
    )}
  </div>`;
}

export function topicsCard(c: Card, title: string, sub: string): string {
  const tt = c.d.trafficAndTopics;
  if (!tt?.topicClusters.length) return needsData(c, "topics");
  const { topicRamp } = c.brand.palette;
  const totals = topicTotals(c.d);
  const colour = (i: number) => topicRamp[i % topicRamp.length];
  return `
  <div class="card ${when(!c.dense, "card--compact")}">
    ${cardHead(c, "topics", title, sub, `<span style="display:inline-flex;gap:6px;">${estimateBadge(tt.estimated)}<span class="card-badge num">${fmtNum(totals.keywords)} KWs · ${fmtNum(totals.volume)} vol/mo</span></span>`)}
    <div style="display:flex;flex-direction:column;gap:5px;">
      <div class="alloc-bar">
        ${tt.topicClusters.map((t, i) => `<div style="width:${t.allocationPct}%; background:${colour(i)};" title="${esc(t.topic)}: ${t.allocationPct}%"></div>`).join("")}
      </div>
      <div class="alloc-legend">
        ${tt.topicClusters
          .map(
            (t, i) => `
          <span class="engine-legend-item">
            <span class="legend-dot" style="background:${colour(i)};"></span>
            <span><span${c.t(`topic.${slug(t.topic)}.short`, t.shortLabel || t.topic.split(" ")[0])}</span> (${t.allocationPct}%)</span>
          </span>`,
          )
          .join("")}
      </div>
    </div>
    <table class="topic-table">
      <thead>
        <tr>
          <th style="width:78px;">Priority</th>
          <th style="width:152px;">Topic Cluster &amp; Hub</th>
          <th>Representative Non-Brand Keywords (Vol/mo)</th>
          <th class="right" style="width:66px;text-align:right;">Vol · KWs</th>
          <th class="right" style="width:52px;text-align:right;">Share</th>
        </tr>
      </thead>
      <tbody>
        ${tt.topicClusters
          .map((t) => {
            const key = `topic.${slug(t.topic)}`;
            const level = t.priority.match(/^P([123])/)?.[1] ?? "3";
            return `
            <tr>
              <td>
                <span class="prio-pill prio-pill--p${level}"${c.t(`${key}.priority`, t.priority)}</span>
                <div style="font-size:7.6px;color:var(--p-ink-muted);margin-top:3px;"${c.t(`${key}.fit`, t.conversionFit)}</div>
              </td>
              <td>
                <div style="font-weight:700;color:var(--p-ink);line-height:1.25;"${c.t(`${key}.name`, t.topic)}</div>
                <div class="hub-path"${c.t(`${key}.path`, t.hubPath)}</div>
              </td>
              <td>
                <div class="kw-chips">
                  ${t.sampleKeywords.map((k) => `<span class="kw-chip">${esc(k.term)} <span class="num">${fmtNum(k.volume)}</span></span>`).join("")}
                </div>
              </td>
              <td style="text-align:right;" class="num">
                <div style="font-weight:700;">${fmtNum(t.monthlyVolume)}</div>
                <div style="font-size:8px;color:var(--p-ink-muted);">${fmtNum(t.keywordCount)} KWs</div>
              </td>
              <td style="text-align:right;font-weight:700;color:var(--p-primary-text);" class="num">${t.allocationPct}%</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>
  </div>`;
}

/* ------------------------------------------------------------------ *
 * Forecast
 * ------------------------------------------------------------------ */

function forecastChart(c: Card, f: ProposalForecast): string {
  const { palette } = c.brand;
  const growth = Boolean(f.growth);
  const g = c.dense
    ? { H: 220, top: 24, bottom: 28, label: 8, axis: 9, end: 9.8, mid: 8.8, tag: 3, tagText: 14, up: 8 }
    : { H: 236, top: 26, bottom: 30, label: 10, axis: 9.2, end: 10, mid: 9, tag: 4, tagText: 15, up: 9 };
  const W = 656;
  const left = 44;
  const plotW = W - left - 72;
  const plotH = g.H - g.top - g.bottom;
  const floor = g.top + plotH;
  const totals = f.months.map((m) => m.organic + m.aiSearch);
  const today = f.months.map((m) => m.baseline ?? 0);
  const best = f.months.map((m) => m.optimistic ?? 0);
  const highest = Math.max(...totals, ...best, ...today, 100);
  const step = growth && highest > 6000 ? 4 * 10 ** (Math.floor(Math.log10(highest)) - 1) : 300;
  const yMax = Math.ceil(highest / step) * step;
  const x = (i: number) => left + (i / (f.months.length - 1)) * plotW;
  const y = (v: number) => floor - (v / yMax) * plotH;
  const clampY = (v: number) => Math.min(floor, Math.max(g.top, v));

  type Pt = { x: number; y: number };
  const curve = (pts: Pt[]) =>
    pts.slice(0, -1).reduce((path, p1, i) => {
      const p0 = pts[Math.max(0, i - 1)];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      return `${path} C ${(p1.x + (p2.x - p0.x) / 6).toFixed(1)} ${clampY(p1.y + (p2.y - p0.y) / 6).toFixed(1)}, ${(p2.x - (p3.x - p1.x) / 6).toFixed(1)} ${clampY(p2.y - (p3.y - p1.y) / 6).toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }, `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`);
  const seo = f.months.map((m, i) => ({ x: x(i), y: y(m.organic) }));
  const all = totals.map((v, i) => ({ x: x(i), y: y(v) }));
  const seoLine = curve(seo);
  const allLine = curve(all);
  const line = (values: number[]) => curve(values.map((v, i) => ({ x: x(i), y: y(v) })));

  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((part) => {
      const v = Math.round(part * yMax);
      return `
      <line x1="${left}" y1="${y(v).toFixed(1)}" x2="${left + plotW}" y2="${y(v).toFixed(1)}" stroke="${palette.grid}" stroke-width="1"/>
      <text x="${left - 8}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="${palette.muted}">${fmtNum(v)}</text>`;
    })
    .join("\n");
  const months = f.months
    .map((m, i) => {
      const milestone = i === 5 || i === 11;
      return `<text x="${x(i).toFixed(1)}" y="${g.H - g.label}" text-anchor="middle" font-size="${g.axis}" font-weight="${milestone ? 700 : 500}" fill="${milestone ? palette.ink : palette.muted}">${esc(m.month ?? m.label)}</text>`;
    })
    .join("\n");
  const dots = totals
    .map((v, i) => {
      const labelled = i % 3 === 2;
      return `
      <circle cx="${x(i).toFixed(1)}" cy="${seo[i].y.toFixed(1)}" r="${labelled ? 3 : 2}" fill="#ffffff" stroke="${palette.seo}" stroke-width="1.8"/>
      <circle cx="${x(i).toFixed(1)}" cy="${all[i].y.toFixed(1)}" r="${labelled ? 3.5 : 2.3}" fill="${palette.ai}" stroke="#ffffff" stroke-width="1.3"/>
      ${when(labelled, `<text x="${x(i).toFixed(1)}" y="${(all[i].y - g.up).toFixed(1)}" text-anchor="middle" font-size="${i === 11 ? g.end : g.mid}" font-weight="700" fill="${palette.ink}">${fmtNum(v)}</text>`)}`;
    })
    .join("\n");
  const m6 = x(5);
  const base = y(f.baselineMonthly);
  const end = f.months[11];
  const side = left + plotW + 8;
  // In a growth forecast the three levels can end close together, so their labels are kept a line apart.
  const ends = [
    { v: best[11], text: `Best ${fmtNum(best[11])}`, colour: palette.muted },
    { v: totals[11], text: `Plan ${fmtNum(totals[11])}`, colour: palette.ai },
    { v: today[11], text: `As is ${fmtNum(today[11])}`, colour: "#b91c3c" },
  ].reduce<Array<{ text: string; colour: string; at: number }>>((list, e) => [...list, { ...e, at: Math.max(y(e.v) + 3, (list.at(-1)?.at ?? 0) + 12) }], []);
  const over = Math.max(0, (ends.at(-1)?.at ?? 0) - floor);

  return `
    <svg viewBox="0 0 ${W} ${g.H}" width="100%" style="display:block;" role="img" aria-label="12-month traffic growth forecast">
      ${grid}
      <line x1="${m6.toFixed(1)}" y1="${g.top}" x2="${m6.toFixed(1)}" y2="${floor}" stroke="${palette.muted}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>
      <rect x="${(m6 - 38).toFixed(1)}" y="${g.tag}" width="76" height="16" rx="8" fill="${palette.client}"/>
      <text x="${m6.toFixed(1)}" y="${g.tagText}" text-anchor="middle" font-size="8.2" font-weight="700" fill="#ffffff">${growth ? `M6 · +${fmtNum(totals[5] - today[5])}` : `6M · ${fmtNum(totals[5])}/mo`}</text>
      <path d="${seoLine} L ${x(11).toFixed(1)} ${floor.toFixed(1)} L ${x(0).toFixed(1)} ${floor.toFixed(1)} Z" fill="${palette.seoFill}"/>
      <path d="${allLine} ${curve([...seo].reverse()).replace(/^M /, "L ")} Z" fill="${palette.aiFill}"/>
      ${growth ? `<path d="${line(best)}" fill="none" stroke="${palette.muted}" stroke-width="1.6" stroke-dasharray="5 3"/>
      <path d="${line(today)}" fill="none" stroke="#b91c3c" stroke-width="1.4" stroke-dasharray="4 3"/>` : `<line x1="${left}" y1="${base.toFixed(1)}" x2="${left + plotW}" y2="${base.toFixed(1)}" stroke="#b91c3c" stroke-width="1.2" stroke-dasharray="4 3"/>
      <text x="${left + plotW - 6}" y="${(base - 6).toFixed(1)}" text-anchor="end" font-size="8.4" font-weight="600" fill="#b91c3c">Current baseline (${fmtNum(f.baselineMonthly)}/mo)</text>`}
      <path d="${seoLine}" fill="none" stroke="${palette.seo}" stroke-width="2.2"/>
      <path d="${allLine}" fill="none" stroke="${palette.ai}" stroke-width="2.4"/>
      ${dots}
      ${growth ? ends.map((e) => `<text x="${side}" y="${(e.at - over).toFixed(1)}" font-size="8.8" font-weight="700" fill="${e.colour}">${e.text}</text>`).join("") : `<text x="${side}" y="${(all[11].y + 3).toFixed(1)}" font-size="8.8" font-weight="700" fill="${palette.ai}">Total ${fmtNum(totals[11])}</text>
      <text x="${side}" y="${(all[11].y + 14).toFixed(1)}" font-size="8" font-weight="600" fill="${palette.muted}">(+${fmtNum(end.aiSearch)} AI)</text>
      <text x="${side}" y="${(seo[11].y + 4).toFixed(1)}" font-size="8.8" font-weight="700" fill="${palette.seo}">SEO ${fmtNum(end.organic)}</text>`}
      ${months}
    </svg>`;
}

/** The whole forecast: milestones, chart, formula and commercial impact. */
export function forecastBlocks(c: Card, f: ProposalForecast): string {
  const { palette } = c.brand;
  const a = f.assumptions;
  const g = f.growth;
  const [m1, m6, m12] = [f.months[0], f.months[5], f.months[11]];
  const organic = sum(f.months.map((m) => m.organic));
  const ai = sum(f.months.map((m) => m.aiSearch));
  const scope = Math.round((a.addressableVolume * a.targetTop10CoveragePct) / 100);
  const cell = when(c.dense, "padding:5.5px 8px;");
  const milestone = (key: string, label: string, value: number | string, delta: string) => `
    <div class="kpi-card">
      <div class="kpi-label"${c.t(`forecast.${key}.label`, label)}</div>
      <div class="kpi-value num">${typeof value === "string" ? value : `${fmtNum(value)} / mo`}</div>
      <div class="kpi-delta">${delta}</div>
    </div>`;
  const metric = (label: string, value: string, accent = false) => `
        <div class="impact-metric-row">
          <span class="impact-metric-label">${label}</span>
          <span class="impact-metric-val ${when(accent, "impact-metric-val--accent")} num">${value}</span>
        </div>`;
  return `
  <div class="kpi-grid kpi-grid--3">
    ${g ? `
    ${milestone("now", "Organic Visits Now", f.baselineMonthly, "Average month, brand and non-brand searches")}
    ${milestone("low", "Year One · Conservative", `+${fmtNum(g.conservative.yearExtra)} visits`, `${fmtNum(g.conservative.yearTotal)} in 12 months, against ${fmtNum(g.yearBaseline)} without changes`)}
    ${milestone("high", "Year One · Optimistic", `+${fmtNum(g.optimistic.yearExtra)} visits`, `${fmtNum(g.optimistic.yearTotal)} in 12 months`)}` : `
    ${milestone("m0", "Current Baseline (M0)", f.baselineMonthly, `${fmtNum(m1.organic)} Organic Search · ${fmtNum(m1.aiSearch)} AI Search`)}
    ${milestone("m6", "6-Month Milestone (M6)", m6.organic + m6.aiSearch, `${fmtNum(m6.organic)} Organic + ${fmtNum(m6.aiSearch)} AI Search`)}
    ${milestone("m12", "12-Month Run Rate (M12)", m12.organic + m12.aiSearch, `${fmtNum(m12.organic)} Organic + ${fmtNum(m12.aiSearch)} AI Search`)}`}
  </div>

  <div class="card card--compact">
    ${cardHead(
      c,
      "forecast.chart",
      "Projected monthly visits: Organic + AI Search",
      g ? `Coloured area: conservative plan.${g.seasonal ? " All lines follow how search interest moves through the year." : ""}` : "Stacked monthly visit trajectory from current baseline across Months 1–12.",
      `<div class="engine-legend">
        ${legend(palette.seo, "Organic Search (SEO)")}
        ${legend(palette.ai, "AI Search (GEO)")}
        ${when(g, `${legend(palette.muted, "Optimistic")}${legend("#b91c3c", "Without changes")}`)}
        ${when(f.estimated, `<span class="card-badge">From an AI estimate</span>`)}
      </div>`,
    )}
    <div>${forecastChart(c, f)}</div>
    <div class="phase-strip">
      ${f.phases
        .map(
          (p, i) => `
      <div class="phase-box">
        <div class="phase-box__kicker"${c.t(`phase.${i + 1}.title`, p.kicker)}</div>
        <div class="phase-box__text"${c.t(`phase.${i + 1}.body`, p.text)}</div>
      </div>`,
        )
        .join("")}
    </div>
  </div>

  <div class="forecast-bottom">
    <div class="card card--compact">
      <div>
        <h4 class="card-title"${c.t("forecast.formula.title", "Forecast formula & CTR assumptions")}</h4>
        <p class="card-subtitle"${c.t("forecast.formula.sub", g ? "Current traffic plus searches where the site isn't in Google's top 10 yet." : "Transparent methodology grounded in achievable Top 5–10 positions.")}</p>
      </div>
      <div class="formula-box">
        <div class="formula-line num">${g ? `New SEO visits = ${fmtNum(a.addressableVolume)} searches × ${a.targetTop10CoveragePct}% × ${a.blendedCtrPct.toFixed(1)}% ≈ ${fmtNum(Math.round((scope * a.blendedCtrPct) / 100))}/mo by M12` : `SEO = ${fmtNum(a.addressableVolume)} Vol × ${a.targetTop10CoveragePct}% Scope (${fmtNum(scope)}) × ${a.blendedCtrPct.toFixed(1)}% CTR ≈ ${fmtNum(Math.round((scope * a.blendedCtrPct) / 100))}/mo`}</div>
        <div style="font-size:${c.dense ? 8.6 : 8.8}px;color:var(--p-ink-muted);"${c.t("forecast.ai-note", a.aiCaptureNote)}</div>
      </div>
      <table class="data-table">
        <thead>
          <tr>
            <th>${g ? "Scenario" : "SERP Position Tier"}</th>
            <th class="right">${g ? "Click Rate" : "CTR Model"}</th>
            <th>${g ? "What It Assumes" : "Role in Forecast"}</th>
          </tr>
        </thead>
        <tbody>
          ${a.ctrTiers
            .map(
              (t, i) => `
            <tr style="${when(!g && i === a.ctrTiers.length - 1, "font-weight:700;background:var(--p-surface-subtle);")}">
              <td style="${cell}">${esc(t.position)}</td>
              <td class="right num" style="${cell}">${esc(t.ctr)}</td>
              <td style="color:var(--p-ink-muted);${cell}">${esc(t.role)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <div class="card card--compact">
      <div>
        <h4 class="card-title"${c.t("forecast.impact.title", "Expected 12-month commercial impact")}</h4>
        <p class="card-subtitle"${c.t("forecast.impact.sub", "Translating projected organic & AI visits into qualified booking demand.")}</p>
      </div>
      <div>
        ${g ? `
        ${metric("Visits in 12 months, without changes", fmtNum(g.yearBaseline))}
        ${metric("Conservative plan", `${fmtNum(g.conservative.yearTotal)} (+${fmtNum(g.conservative.yearExtra)})`)}
        ${metric("Optimistic", `${fmtNum(g.optimistic.yearTotal)} (+${fmtNum(g.optimistic.yearExtra)})`)}
        ${metric(`Extra enquiries in month 12 (at ${f.commercialImpact.enquiryConversionRatePct}% CVR)`, `~${fmtNum(f.commercialImpact.month12Enquiries)} / mo`, true)}` : `
        ${metric("Cumulative 12-month visits", fmtNum(organic + ai))}
        ${metric("Organic Search cumulative (SEO)", fmtNum(organic))}
        ${metric("AI Search cumulative (GEO)", fmtNum(ai))}
        ${metric(`Month-12 booking enquiries (at ${f.commercialImpact.enquiryConversionRatePct}% CVR)`, `~${fmtNum(f.commercialImpact.month12Enquiries)} / mo`, true)}`}
      </div>
      <div class="opp-footer-strip" style="margin-top:auto;">
        <strong${c.t("forecast.guardrails.label", "Conservative guardrails:")}</strong> <span${c.t("forecast.guardrails", f.commercialImpact.notes)}</span>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------------------------ *
 * Technical audit
 * ------------------------------------------------------------------ */

export function auditGauge(c: Card, score: number): string {
  const { palette } = c.brand;
  const g = c.dense ? { r: 32, mid: 42, ring: 7, big: 22, small: 8, gap: 15 } : { r: 36, mid: 48, ring: 8, big: 24, small: 8.5, gap: 16 };
  const circ = 2 * Math.PI * g.r;
  const filled = (score / 100) * circ;
  const size = g.mid * 2;
  return `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Technical audit score ${score} of 100">
      <circle cx="${g.mid}" cy="${g.mid}" r="${g.r}" fill="none" stroke="${palette.grid}" stroke-width="${g.ring}"/>
      <circle cx="${g.mid}" cy="${g.mid}" r="${g.r}" fill="none" stroke="${palette.client}" stroke-width="${g.ring}"
        stroke-dasharray="${filled.toFixed(1)} ${(circ - filled).toFixed(1)}" stroke-linecap="round" transform="rotate(-90 ${g.mid} ${g.mid})"/>
      <text x="${g.mid}" y="${g.mid + 3}" text-anchor="middle" font-size="${g.big}" font-weight="700" fill="${palette.ink}">${score}</text>
      <text x="${g.mid}" y="${g.mid + g.gap}" text-anchor="middle" font-size="${g.small}" font-weight="600" fill="${palette.muted}">of 100</text>
    </svg>`;
}

export const auditKey = (i: { title: string }) => `audit.${slug(i.title)}`;
export const auditByPriority = (d: ProposalData) => {
  const issues = d.technicalAudit?.issues ?? [];
  const of = (p: ProposalAuditIssue["priority"]) => issues.filter((i) => i.priority === p);
  return { p1: of("P1"), p2: of("P2"), p3: of("P3"), passed: d.technicalAudit?.passedChecks ?? [] };
};

/** Score, summary and how many issues of each priority. */
export function auditHero(c: Card, title: string): string {
  const audit = c.d.technicalAudit!;
  const n = auditByPriority(c.d);
  const chip = (cls: string, count: number, label: string) => `<div class="sev-chip sev--${cls}"><span class="sev-chip__num num">${count}</span><span class="sev-chip__label">${label}</span></div>`;
  const columns = audit.score === null ? "1fr 165px" : c.dense ? "92px 1fr 164px" : "102px 1fr 165px";
  return `
  <div class="card card--compact"${dense(c, "padding:8px 13px;")}>
    <div class="audit-hero" style="grid-template-columns:${columns};${when(c.dense, "gap:14px;")}">
      ${when(
        audit.score !== null,
        `<div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
        ${auditGauge(c, audit.score ?? 0)}
        ${when(audit.statusLabel, `<span class="prio-tag sev--p1" style="margin-top:-2px;"${c.t("audit.status", audit.statusLabel)}</span>`)}
      </div>`,
      )}
      <div>
        <h4 class="card-title" style="margin-bottom:${c.dense ? 3 : 4}px;"${c.own("audit.title", title)}</h4>
        <p style="margin:0;font-size:${c.dense ? "9.3px;line-height:1.44" : "10px;line-height:1.48"};color:var(--p-ink);"${c.t("audit.summary", audit.summary || `${n.p1.length + n.p2.length + n.p3.length} issues found, ordered by how much they hold the site back.`)}</p>
      </div>
      <div class="severity-counts">
        ${chip("p1", n.p1.length, "Critical (P1)")}
        ${chip("p2", n.p2.length, "High (P2)")}
        ${chip("p3", n.p3.length, "Medium (P3)")}
        ${chip("pass", n.passed.length, "Passed")}
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------------------------ *
 * Closing
 * ------------------------------------------------------------------ */

/** Call to action and how it was measured. The call to action is the agency's own, so an edit stays with that agency. */
export function closing(c: Card): string {
  const { brand, d } = c;
  const cta = (key: string, text: string) => c.t(`cta-${brand.key}.${key}`, text);
  return `
  <div class="cta-band">
    <div>
      <h4 class="cta-band__title"${cta("title", brand.ctaTitle)}</h4>
      <p class="cta-band__sub"${cta("sub", brand.ctaSub)}</p>
    </div>
    <span class="cta-btn"><span${cta("button", brand.ctaButton)}</span> ${ARROW_SVG}</span>
  </div>

  <div class="methodology-box">
    <strong${c.t("method.label", "How this was measured.")}</strong> <span${c.t("method", d.methodology.text)}</span><br>
    <span style="display:inline-block;margin-top:3px;"><strong>Data &amp; analysis framework:</strong> <span${c.t("method.credit", d.methodology.dataSourceCredit)}</span> · Prepared by <strong>${esc(brand.name)}</strong>.</span>
  </div>`;
}

/** Joins the parts of the page that exist: a missing market or industry leaves no stray separator. */
export const joined = (...parts: Array<string | null | undefined>) => parts.filter((p) => p?.trim() && p !== "—").map(esc).join(" · ");
