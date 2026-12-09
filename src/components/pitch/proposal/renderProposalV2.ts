// Faithful TypeScript port of docs/proposal-pitching-spec/templates/build-proposal-v2.mjs.
// Emits the exact reference 9-page "SEO & GEO Growth Proposal — V2 (4-Act)" markup as an HTML string,
// so the in-app report matches the reference PDFs 1:1. The only changes from the .mjs are the three
// filesystem touch-points, which have no place in the browser:
//   - favicons:  local PNG data-URIs  -> Google's favicon service URL
//   - CSS:       fs.readFileSync       -> the generated proposalCss module
//   - brand logo: PNG data-URI         -> a /public asset URL (Artemis) / text wordmark (HOP)
// Everything else — the DOM, the SVG charts, the class names, the computed figures — is a line-for-line port.

import type { Agency } from "@/lib/pitch/shared";
import { proposalCss } from "./proposalCss";

// ============================================================================
// Reference data contract (mirrors schema/proposal-data.schema.json + v2-addon)
// ============================================================================

export interface ProposalMeta {
  clientName: string;
  clientMonogram?: string;
  domain: string;
  market: string;
  industry: string;
  reportDate: string;
}
export interface ProposalKpi {
  label: string;
  value: string;
  delta: string;
  tone?: string;
}
export interface ProposalExecutive {
  summary?: string;
  keyTakeaway: string;
  kpis: ProposalKpi[];
}
export interface ProposalCompetitor {
  name: string;
  domain: string;
  isClient: boolean;
  role: string;
  visibilityPct: number;
  sovPct: number;
  chatgptCount: number;
  googleAiCount: number;
  listedFirst: number;
}
export interface ProposalGeoSnapshot {
  totalMentions: number;
  totalBrandsNamed: number;
  othersSharePct: number;
  competitorOpportunityNote: string;
  competitors: ProposalCompetitor[];
}
export interface ProposalNamedBrand {
  name: string;
  domain: string;
}
export interface ProposalGap {
  query: string;
  chatgptCited: boolean;
  googleAiCited: boolean;
  namedInstead: Array<ProposalNamedBrand | string>;
  extraCount: number;
  coveragePct: number;
}
export interface ProposalCitationSource {
  domain: string;
  answersCount: number;
  category: string;
  isClient: boolean;
}
export interface ProposalOpportunity {
  title: string;
  description: string;
}
export interface ProposalPromptGaps {
  gaps: ProposalGap[];
  citationSources: ProposalCitationSource[];
  opportunities: ProposalOpportunity[];
}
export interface ProposalKmCompetitor {
  id: string;
  name: string;
  shortName: string;
  domain: string;
  isClient: boolean;
}
export interface ProposalKmRow {
  keyword: string;
  volume: number;
  intent: string;
  ranks: Record<string, number | null>;
}
export interface ProposalKeywordMatrix {
  searchEngineLabel: string;
  competitors: ProposalKmCompetitor[];
  rows: ProposalKmRow[];
  insights: Array<{ title: string; body: string }>;
}
export interface ProposalBaseline {
  brandedSharePct: number;
  nonBrandedSharePct?: number;
  monthlyTrafficTotal?: number;
  monthlyTrafficNonBrand: number;
  totalKeywordsRanked: number;
  keywordsInTop10: number;
  totalAddressableDemand?: number;
}
export interface ProposalBenchmarkRow {
  name: string;
  domain: string | null;
  isClient: boolean;
  isBenchmarkAvg?: boolean;
  brandedTraffic: number;
  nonBrandedTraffic: number;
}
export interface ProposalTopicCluster {
  priority: string;
  topic: string;
  shortLabel?: string;
  hubPath: string;
  keywordCount: number;
  monthlyVolume: number;
  allocationPct: number;
  conversionFit: string;
  sampleKeywords: Array<{ term: string; volume: number }>;
}
export interface ProposalTrafficAndTopics {
  baseline: ProposalBaseline;
  marketBenchmark: ProposalBenchmarkRow[];
  topicClusters: ProposalTopicCluster[];
}
export interface ProposalForecastMonth {
  label: string;
  organic: number;
  aiSearch: number;
}
export interface ProposalForecastPhase {
  kicker: string;
  text: string;
}
export interface ProposalForecast {
  baselineMonthly: number;
  assumptions: {
    addressableVolume: number;
    targetTop10CoveragePct: number;
    blendedCtrPct: number;
    aiCaptureNote: string;
    ctrTiers: Array<{ position: string; ctr: string; role: string }>;
  };
  months: ProposalForecastMonth[];
  commercialImpact: {
    enquiryConversionRatePct: number;
    month12Enquiries: number;
    notes: string;
  };
  /** Page-8 phase strip (optional; defaults to the reference three boxes). */
  phases?: ProposalForecastPhase[];
}
export interface ProposalAuditIssue {
  priority: "P1" | "P2" | "P3";
  title: string;
  impact: string;
  finding: string;
  fix: string;
}
export interface ProposalTechnicalAudit {
  score: number;
  statusLabel: string;
  summary: string;
  issues: ProposalAuditIssue[];
  passedChecks: Array<{ title: string; detail: string }>;
}
export interface ProposalMethodology {
  text: string;
  dataSourceCredit: string;
}
export interface ProposalData {
  meta: ProposalMeta;
  executive: ProposalExecutive;
  geoSnapshot: ProposalGeoSnapshot;
  promptGaps: ProposalPromptGaps;
  keywordMatrix: ProposalKeywordMatrix;
  trafficAndTopics: ProposalTrafficAndTopics;
  forecast: ProposalForecast;
  technicalAudit: ProposalTechnicalAudit;
  methodology: ProposalMethodology;
  /** Optional lead/banner copy overrides (defaults match the reference). */
  copy?: {
    competitiveLead?: string;
    opportunitiesBannerSub?: string;
  };
}
export interface ProposalV2 {
  proposalMeta: {
    headline: string;
    subheadline: string;
    pillars: Array<{ act: string; subtitle: string; headlineStat: string; body: string }>;
    chapters: Array<{ num: string; title: string; tagline: string; pages: string }>;
    topicExecutionPillars: Array<{ step: string; title: string; body: string }>;
    workstreamTimeline: {
      phases: Array<{ id?: string; label: string; range: string; focus: string }>;
      tracks: Array<{ name: string; tag: string; accent: string; cells: string[] }>;
      milestones: Array<{ month: string; title: string; detail: string }>;
    };
  };
}

// ============================================================================
// Brand configuration (ported from BRANDS)
// ============================================================================

interface BrandConfig {
  key: "hop" | "artemis";
  id: string;
  name: string;
  tagline: string;
  bodyClass: string;
  ctaTitle: string;
  ctaSub: string;
  ctaButton: string;
  logoUrl: string | null;
  palette: {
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
  };
}

const BRANDS: Record<"hop" | "artemis", BrandConfig> = {
  hop: {
    key: "hop",
    id: "heads-on-pillows",
    name: "Heads on Pillows",
    tagline: "We're here to increase direct bookings.",
    bodyClass: "brand-hop",
    ctaTitle: "Ready to turn AI and organic search into direct bookings?",
    ctaSub: "Walk through this 12-month growth proposal and agree your Month-1 kick-off milestones with our hospitality SEO & GEO specialists.",
    ctaButton: "Get your free consultation",
    logoUrl: null, // reference BRANDS["heads-on-pillows"] has no logoRelPath -> text wordmark
    palette: {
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
    },
  },
  artemis: {
    key: "artemis",
    id: "artemis-digital",
    name: "Artemis Digital",
    tagline: "Dedicated & Tailored digital marketing",
    bodyClass: "brand-artemis",
    ctaTitle: "Turn untapped search demand into qualified bookings.",
    ctaSub: "Walk through this 12-month growth proposal and confirm your Phase-1 launch priorities in a focused strategy session.",
    ctaButton: "Book a strategy session",
    logoUrl: "/brand/proposal-artemis-white.png",
    palette: {
      client: "#e1451d",
      ai: "#e1451d",
      seo: "#141414",
      seoFill: "rgba(20, 20, 20, 0.08)",
      aiFill: "rgba(225, 69, 29, 0.15)",
      comps: ["#141414", "#525252", "#808080", "#a8a8a8", "#cccbc9", "#e5e4e2"],
      chatgptBar: "#141414",
      googleAiBar: "#9e9e9e",
      grid: "#eceae8",
      ink: "#111111",
      muted: "#555555",
      topicRamp: ["#e1451d", "#141414", "#525252", "#8a8a8a", "#c2c0bd"],
    },
  },
};

// ============================================================================
// Helpers (ported verbatim, except the favicon source)
// ============================================================================

function esc(str: unknown): string {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fmtNum(n: number | string): string {
  return Number(n).toLocaleString("en-US");
}

function fmtPct(n: number | string, digits = 1): string {
  return `${Number(n).toFixed(digits)}%`;
}

/** Browser replacement for getFaviconDataUri: Google's favicon service, served through the same CDN the app already uses. */
function faviconUrl(domain: string | null | undefined): string | null {
  if (!domain) return null;
  const clean = String(domain).toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  if (!clean) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(clean)}&sz=64`;
}

function renderBrandIcon(domain: string | null | undefined, label = "", sizeMod = "", isClient = false): string {
  const uri = faviconUrl(domain);
  const classes = ["brand-icon", sizeMod ? `brand-icon--${sizeMod}` : "", isClient ? "brand-icon--client" : ""]
    .filter(Boolean)
    .join(" ");
  if (uri) {
    return `<span class="${classes}" title="${esc(label || domain)}"><img src="${uri}" alt="${esc(label || domain)}" loading="lazy" referrerpolicy="no-referrer"></span>`;
  }
  if (!domain) {
    return `<span class="${classes}" title="${esc(label)}" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 13V9M6.5 13V6M11 13V3M14 13H2"/></svg></span>`;
  }
  const initials = (label || domain).replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
  return `<span class="${classes} brand-icon--fallback" title="${esc(label || domain)}">${esc(initials)}</span>`;
}

function renderBannerArt(brandId: string): string {
  if (brandId === "heads-on-pillows") {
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

function renderActHeader(activeActIndex: number, data: ProposalData): string {
  const steps = [
    { num: "01", label: "Audit & Overview" },
    { num: "02", label: "Opportunities & Gaps" },
    { num: "03", label: "Projected Results" },
    { num: "04", label: "Action Timeline" },
  ];
  return `
    <header class="act-header">
      <div class="act-stepper">
        ${steps
          .map((s, idx) => {
            const stClass = idx === activeActIndex ? "act-step--active" : idx < activeActIndex ? "act-step--done" : "";
            const sep = idx < steps.length - 1 ? `<span class="act-step__sep">›</span>` : "";
            return `<span class="act-step ${stClass}">${s.num} · ${s.label}</span>${sep}`;
          })
          .join("")}
      </div>
      <div class="running-header__right" style="display:inline-flex;align-items:center;gap:6px;">
        ${renderBrandIcon(data.meta.domain, data.meta.clientName, "sm", true)}
        <span>${esc(data.meta.clientName)}</span>
      </div>
    </header>`;
}

function renderActBanner(num: string, kicker: string, title: string, subtitle: string, pillText: string): string {
  return `
    <div class="act-banner">
      <div class="act-banner__left">
        <span class="act-banner__num num">${esc(num)}</span>
        <div>
          <div class="act-banner__kicker">${esc(kicker)}</div>
          <h3 class="act-banner__title">${esc(title)}</h3>
          <p class="act-banner__sub">${esc(subtitle)}</p>
        </div>
      </div>
      <span class="act-banner__pill">${esc(pillText)}</span>
    </div>`;
}

function renderFooter(brand: BrandConfig, data: ProposalData, pageNum: number, totalPages: number): string {
  return `
    <footer class="page-footer">
      <div><strong>${esc(brand.name)}</strong> · ${esc(brand.tagline)}</div>
      <div>SEO &amp; GEO Growth Proposal · ${esc(data.meta.reportDate)}</div>
      <div class="num">Page <strong>${pageNum}</strong> of ${totalPages}</div>
    </footer>`;
}

interface DonutSlice {
  name: string;
  domain: string | null;
  pct: number;
  color: string;
  isClient: boolean;
}

function renderDonutSvg(slices: DonutSlice[], clientSovPct: number, brand: BrandConfig): string {
  const r = 46;
  const cx = 64;
  const cy = 64;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const circles = slices
    .map((s) => {
      const len = (s.pct / 100) * circ;
      const gap = len > 3 ? 1.5 : 0;
      const dash = `${Math.max(0, len - gap).toFixed(2)} ${(circ - Math.max(0, len - gap)).toFixed(2)}`;
      const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="17" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += len;
      return el;
    })
    .join("\n");

  return `
    <svg viewBox="0 0 128 128" width="128" height="128" aria-label="Share of voice chart">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${brand.palette.grid}" stroke-width="17"/>
      ${circles}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="19" font-weight="700" fill="${brand.palette.client}">${fmtPct(clientSovPct)}</text>
      <text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="8.5" font-weight="500" fill="${brand.palette.muted}">Your share</text>
    </svg>`;
}

function renderForecastSvg(forecast: ProposalForecast, brand: BrandConfig): string {
  const W = 656;
  const H = 220;
  const padL = 44;
  const padR = 72;
  const padT = 24;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const months = forecast.months;
  const totals = months.map((m) => m.organic + m.aiSearch);
  const yMax = Math.ceil(Math.max(...totals, 100) / 300) * 300;

  const xAt = (i: number) => padL + (i / (months.length - 1)) * plotW;
  const yAt = (v: number) => padT + plotH - (v / yMax) * plotH;

  function smoothPath(pts: Array<{ x: number; y: number }>): string {
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = Math.min(padT + plotH, Math.max(padT, p1.y + (p2.y - p0.y) / 6));
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = Math.min(padT + plotH, Math.max(padT, p2.y - (p3.y - p1.y) / 6));
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  const seoPts = months.map((m, i) => ({ x: xAt(i), y: yAt(m.organic) }));
  const totPts = months.map((m, i) => ({ x: xAt(i), y: yAt(m.organic + m.aiSearch) }));
  const seoLine = smoothPath(seoPts);
  const totLine = smoothPath(totPts);
  const seoArea = `${seoLine} L ${xAt(months.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const seoRevCurve = smoothPath([...seoPts].reverse()).replace(/^M /, "L ");
  const aiArea = `${totLine} ${seoRevCurve} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * yMax));
  const gridSvg = yTicks
    .map((val) => {
      const y = yAt(val).toFixed(1);
      return `
      <line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="${brand.palette.grid}" stroke-width="1"/>
      <text x="${padL - 8}" y="${(Number(y) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="${brand.palette.muted}">${fmtNum(val)}</text>`;
    })
    .join("\n");

  const xLabelsSvg = months
    .map((m, i) => {
      const x = xAt(i).toFixed(1);
      const isMilestone = i === 5 || i === 11;
      return `<text x="${x}" y="${H - 8}" text-anchor="middle" font-size="9" font-weight="${isMilestone ? "700" : "500"}" fill="${isMilestone ? brand.palette.ink : brand.palette.muted}">${esc(m.label)}</text>`;
    })
    .join("\n");

  const baseY = yAt(forecast.baselineMonthly).toFixed(1);
  const m6X = xAt(5);
  const m6Tot = totals[5];
  const labelIndices = [2, 5, 8, 11];
  const dotsAndLabels = months
    .map((m, i) => {
      const tot = m.organic + m.aiSearch;
      const x = xAt(i);
      const yT = yAt(tot);
      const yS = yAt(m.organic);
      const showLabel = labelIndices.includes(i);
      return `
      <circle cx="${x.toFixed(1)}" cy="${yS.toFixed(1)}" r="${showLabel ? 3 : 2}" fill="#ffffff" stroke="${brand.palette.seo}" stroke-width="1.8"/>
      <circle cx="${x.toFixed(1)}" cy="${yT.toFixed(1)}" r="${showLabel ? 3.5 : 2.3}" fill="${brand.palette.ai}" stroke="#ffffff" stroke-width="1.3"/>
      ${showLabel ? `<text x="${x.toFixed(1)}" y="${(yT - 8).toFixed(1)}" text-anchor="middle" font-size="${i === 11 ? 9.8 : 8.8}" font-weight="700" fill="${brand.palette.ink}">${fmtNum(tot)}</text>` : ""}`;
    })
    .join("\n");

  const m12 = months[11];
  const m12TotY = yAt(m12.organic + m12.aiSearch);
  const m12SeoY = yAt(m12.organic);

  return `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" style="display:block;" aria-label="12-month traffic growth forecast">
      ${gridSvg}
      <line x1="${m6X.toFixed(1)}" y1="${padT}" x2="${m6X.toFixed(1)}" y2="${padT + plotH}" stroke="${brand.palette.muted}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>
      <rect x="${(m6X - 38).toFixed(1)}" y="3" width="76" height="16" rx="8" fill="${brand.palette.client}"/>
      <text x="${m6X.toFixed(1)}" y="14" text-anchor="middle" font-size="8.2" font-weight="700" fill="#ffffff">6M · ${fmtNum(m6Tot)}/mo</text>
      <path d="${seoArea}" fill="${brand.palette.seoFill}"/>
      <path d="${aiArea}" fill="${brand.palette.aiFill}"/>
      <line x1="${padL}" y1="${baseY}" x2="${padL + plotW}" y2="${baseY}" stroke="#b91c3c" stroke-width="1.2" stroke-dasharray="4 3"/>
      <text x="${(padL + plotW - 6).toFixed(1)}" y="${(Number(baseY) - 6).toFixed(1)}" text-anchor="end" font-size="8.4" font-weight="600" fill="#b91c3c">Current baseline (${fmtNum(forecast.baselineMonthly)}/mo)</text>
      <path d="${seoLine}" fill="none" stroke="${brand.palette.seo}" stroke-width="2.2"/>
      <path d="${totLine}" fill="none" stroke="${brand.palette.ai}" stroke-width="2.4"/>
      ${dotsAndLabels}
      <text x="${(padL + plotW + 8).toFixed(1)}" y="${(m12TotY + 3).toFixed(1)}" font-size="8.8" font-weight="700" fill="${brand.palette.ai}">Total ${fmtNum(m12.organic + m12.aiSearch)}</text>
      <text x="${(padL + plotW + 8).toFixed(1)}" y="${(m12TotY + 14).toFixed(1)}" font-size="8" font-weight="600" fill="${brand.palette.muted}">(+${fmtNum(m12.aiSearch)} AI)</text>
      <text x="${(padL + plotW + 8).toFixed(1)}" y="${(m12SeoY + 4).toFixed(1)}" font-size="8.8" font-weight="700" fill="${brand.palette.seo}">SEO ${fmtNum(m12.organic)}</text>
      ${xLabelsSvg}
    </svg>`;
}

function renderAuditGaugeSvg(score: number, brand: BrandConfig): string {
  const r = 32;
  const cx = 42;
  const cy = 42;
  const circ = 2 * Math.PI * r;
  const filled = (score / 100) * circ;
  return `
    <svg viewBox="0 0 84 84" width="84" height="84" aria-label="Technical audit score ${score} of 100">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${brand.palette.grid}" stroke-width="7"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${brand.palette.client}" stroke-width="7"
        stroke-dasharray="${filled.toFixed(1)} ${(circ - filled).toFixed(1)}"
        stroke-linecap="round"
        transform="rotate(-90 ${cx} ${cy})"/>
      <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="22" font-weight="700" fill="${brand.palette.ink}">${score}</text>
      <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="8" font-weight="600" fill="${brand.palette.muted}">of 100</text>
    </svg>`;
}

function rankCellClass(rank: number | null | undefined): string {
  if (rank === null || rank === undefined) return "rank-cell--miss";
  if (rank === 1) return "rank-cell--t1";
  if (rank <= 3) return "rank-cell--t2";
  if (rank <= 6) return "rank-cell--t3";
  return "rank-cell--t4";
}

function intentTagClass(intent: string): string {
  const key = String(intent || "").toLowerCase();
  if (key.includes("transact")) return "intent-tag--transactional";
  if (key.includes("pack")) return "intent-tag--package";
  if (key.includes("comm")) return "intent-tag--commercial";
  if (key.includes("local")) return "intent-tag--local";
  return "";
}

const FORECAST_PHASES_DEFAULT: ProposalForecastPhase[] = [
  { kicker: "Months 1–3 · Foundation", text: "Technical fixes, JSON-LD entity graph & initial quick-win pages lift visits to ~142/mo." },
  { kicker: "Months 4–6 · Topic Hubs", text: "Bali, Java & Raja Ampat hubs enter Top 10; AI citations compound to 640/mo." },
  { kicker: "Months 7–12 · Authority Scale", text: "Top 5–10 stability across 145 keywords + 55% AI visibility reaches 1,680 visits/mo." },
];

// ============================================================================
// buildHtml (ported) — returns the <body> inner markup for the 9 pages.
// ============================================================================

function buildBody(brand: BrandConfig, data: ProposalData, v2: ProposalV2): string {
  const totalPages = 9;
  const logoUri = brand.logoUrl;
  const comps = data.geoSnapshot.competitors;
  const clientGeo = comps.find((c) => c.isClient) || comps[0];

  const top6Geo = comps.slice(0, 6);
  let compColorIdx = 0;
  const geoColorMap = new Map<string, string>();
  top6Geo.forEach((c) => {
    if (c.isClient) {
      geoColorMap.set(c.name, brand.palette.client);
    } else {
      geoColorMap.set(c.name, brand.palette.comps[compColorIdx % brand.palette.comps.length]);
      compColorIdx++;
    }
  });

  const sovSlices: DonutSlice[] = [
    ...top6Geo.map((c) => ({
      name: c.name,
      domain: c.domain,
      pct: c.sovPct,
      color: geoColorMap.get(c.name)!,
      isClient: c.isClient,
    })),
    {
      name: `Others (${data.geoSnapshot.totalBrandsNamed - top6Geo.length} brands)`,
      domain: null,
      pct: data.geoSnapshot.othersSharePct,
      color: brand.palette.comps[5],
      isClient: false,
    },
  ];

  const engineBrands = [clientGeo, ...comps.filter((c) => !c.isClient).slice(0, 3)];

  const maxCitations = Math.max(...data.promptGaps.citationSources.map((s) => s.answersCount), 1);

  const kmRows = data.keywordMatrix.rows;
  const kmComps = data.keywordMatrix.competitors;
  const kmStats = kmComps.map((c) => {
    const ranks = kmRows.map((r) => r.ranks[c.id]).filter((v): v is number => v !== null && v !== undefined);
    const avg = ranks.length ? (ranks.reduce((a, b) => a + b, 0) / ranks.length).toFixed(1) : "–";
    return { ...c, rankedCount: ranks.length, total: kmRows.length, avg };
  });
  const clientKmId = kmComps.find((c) => c.isClient)?.id || "client";
  const missedRows = kmRows.filter((r) => !r.ranks[clientKmId]);
  const missedVol = missedRows.reduce((s, r) => s + r.volume, 0);
  const totalHeadVol = kmRows.reduce((s, r) => s + r.volume, 0);

  const benchList = data.trafficAndTopics.marketBenchmark;
  const maxBench = Math.max(...benchList.map((b) => b.brandedTraffic + b.nonBrandedTraffic), 1);
  const benchAvg = benchList.find((b) => b.isBenchmarkAvg);
  const benchAvgTotal = benchAvg ? benchAvg.brandedTraffic + benchAvg.nonBrandedTraffic : 0;
  const benchAvgBrandedPct = benchAvgTotal > 0 ? Math.round((benchAvg!.brandedTraffic / benchAvgTotal) * 100) : 0;
  const benchAvgNonBrand = benchAvg ? benchAvg.nonBrandedTraffic : 0;
  const totalTopicVol = data.trafficAndTopics.topicClusters.reduce((s, t) => s + t.monthlyVolume, 0);
  const totalTopicKws = data.trafficAndTopics.topicClusters.reduce((s, t) => s + t.keywordCount, 0);

  const fMonths = data.forecast.months;
  const m6 = fMonths[5];
  const m12 = fMonths[11];
  const m6Tot = m6.organic + m6.aiSearch;
  const m12Tot = m12.organic + m12.aiSearch;
  const cumOrg = fMonths.reduce((s, m) => s + m.organic, 0);
  const cumAi = fMonths.reduce((s, m) => s + m.aiSearch, 0);
  const cumTot = cumOrg + cumAi;
  const addressableSub = Math.round(data.forecast.assumptions.addressableVolume * (data.forecast.assumptions.targetTop10CoveragePct / 100));
  const m0 = fMonths[0];

  const p1Issues = data.technicalAudit.issues.filter((i) => i.priority === "P1");
  const p2Issues = data.technicalAudit.issues.filter((i) => i.priority === "P2");
  const p3Issues = data.technicalAudit.issues.filter((i) => i.priority === "P3");
  const passedChecks = data.technicalAudit.passedChecks;

  const chatgptIcon = renderBrandIcon("chatgpt.com", "ChatGPT", "xs", false);
  const googleAiIcon = renderBrandIcon("google.com", "Google AI Overview", "xs", false);
  const arrowSvg = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const insightIconSvg = `<svg class="callout-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9v4M10 6.5h.01"/></svg>`;

  const pm = v2.proposalMeta;
  const competitiveLead =
    data.copy?.competitiveLead ??
    `How ${esc(data.meta.clientName)} currently compares against direct local operators and global OTAs across both AI mentions and organic acquisition.`;
  const oppsBannerSub =
    data.copy?.opportunitiesBannerSub ??
    `Closing high-intent AI prompt gaps, winning Page-1 buyer keywords and capturing ${fmtNum(totalTopicVol)} monthly non-brand searches.`;
  const forecastPhases = data.forecast.phases ?? FORECAST_PHASES_DEFAULT;

  return `
<!-- ======================================================================
     PAGE 1: EXECUTIVE PROPOSAL BRIEF
     ====================================================================== -->
<section class="page" style="gap:15px;">
  <div class="brand-banner v2-cover-banner">
    ${renderBannerArt(brand.id)}
    <div class="brand-banner__left">
      ${logoUri ? `<img class="brand-logo-img" src="${logoUri}" alt="${esc(brand.name)}">` : `<h1 class="brand-wordmark">${esc(brand.name)}</h1>`}
    </div>
    <div class="brand-banner__right">
      <div class="brand-banner__doc">Growth Proposal · SEO &amp; AI Search</div>
      <div class="brand-banner__date">${esc(data.meta.reportDate)}</div>
    </div>
  </div>

  <div class="v2-cover-hero">
    <div class="hero-kicker">Prepared Proposal · Organic Search (SEO) &amp; AI Search (GEO)</div>
    <h2 class="v2-cover-title">${esc(pm.headline)} for ${esc(data.meta.clientName)}</h2>
    <p class="v2-cover-sub">${esc(pm.subheadline)}</p>
    <div class="v2-prepared-strip">
      <div class="v2-prepared-client">
        ${renderBrandIcon(data.meta.domain, data.meta.clientName, "", true)}
        <span>${esc(data.meta.clientName)} · ${esc(data.meta.domain)}</span>
      </div>
      <div>${esc(data.meta.market)} · ${esc(data.meta.industry)}</div>
    </div>
  </div>

  <div>
    <h3 class="section-heading" style="margin-bottom:8px;">Proposal executive summary</h3>
    <div class="pillar-grid">
      ${pm.pillars
        .map(
          (p) => `
        <div class="pillar-card">
          <div class="pillar-act">${esc(p.act)}</div>
          <h4 class="pillar-title">${esc(p.subtitle)}</h4>
          <div class="pillar-stat num">${esc(p.headlineStat)}</div>
          <p class="pillar-body">${esc(p.body)}</p>
        </div>`
        )
        .join("")}
    </div>
  </div>

  <div>
    <h3 class="section-heading" style="margin-bottom:8px;">Key baseline &amp; target metrics</h3>
    <div class="kpi-grid">
      ${data.executive.kpis
        .map(
          (k) => `
        <div class="kpi-card">
          <div class="kpi-label">${esc(k.label)}</div>
          <div class="kpi-value num">${esc(k.value)}</div>
          <div class="kpi-delta">${esc(k.delta)}</div>
        </div>`
        )
        .join("")}
    </div>
  </div>

  <div class="callout-box">
    ${insightIconSvg}
    <p class="callout-text"><strong>Why act now:</strong> ${esc(data.executive.keyTakeaway)}</p>
  </div>

  <div>
    <h3 class="section-heading" style="margin-bottom:8px;">What this proposal covers</h3>
    <div class="chapter-map">
      ${pm.chapters
        .map(
          (ch) => `
        <div class="chapter-map__item">
          <div class="chapter-map__top">
            <span class="chapter-map__num num">Part ${esc(ch.num)}</span>
            <span class="chapter-map__pages">${esc(ch.pages)}</span>
          </div>
          <div class="chapter-map__title">${esc(ch.title)}</div>
          <div class="chapter-map__tag">${esc(ch.tagline)}</div>
        </div>`
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 1, totalPages)}
</section>

<!-- PAGE 2: PART 01 · AUDIT & OVERVIEW -->
<section class="page" style="gap:11px;">
  ${renderActHeader(0, data)}

  ${renderActBanner(
    "01",
    "Part 01 · Audit & Overview",
    "Here’s where you are today",
    "Current baseline across AI Search (ChatGPT & Google AI Overview), organic search traffic and technical site readiness.",
    "Pages 2–4"
  )}

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">AI visibility score</h4>
        <p class="card-subtitle">Share of 20 unbranded buyer prompts (ChatGPT + Google AI Overview) naming each brand.</p>
      </div>
      <div class="big-stat-row">
        <span class="big-stat num" style="color:${brand.palette.client};font-size:23px;">${fmtPct(clientGeo.visibilityPct)}</span>
        <span class="big-stat-caption">Your visibility</span>
      </div>
    </div>
    <div class="hbar-list" style="gap:6.5px;">
      ${top6Geo
        .map(
          (c) => `
        <div class="hbar-row">
          <div class="hbar-label ${c.isClient ? "hbar-label--client" : ""}">
            ${renderBrandIcon(c.domain, c.name, "", c.isClient)}
            <span>${esc(c.name)}</span>
            ${c.isClient ? `<span class="you-badge">You</span>` : ""}
          </div>
          <div class="hbar-track" style="height:13px;">
            <div class="hbar-fill" style="width:${c.visibilityPct}%; background:${geoColorMap.get(c.name)};"></div>
          </div>
          <div class="hbar-val num" style="${c.isClient ? `color:${brand.palette.client};font-weight:700;` : ""}">${fmtPct(c.visibilityPct)}</div>
        </div>`
        )
        .join("")}
      <div class="hbar-axis">
        <div></div>
        <div class="hbar-axis__ticks num"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
        <div></div>
      </div>
    </div>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Share of voice in AI answers</h4>
        <p class="card-subtitle">Each brand's share of all ${data.geoSnapshot.totalMentions} brand mentions across ${data.geoSnapshot.totalBrandsNamed} named operators.</p>
      </div>
    </div>
    <div class="sov-layout" style="grid-template-columns:138px 1fr;gap:16px;">
      <div>${renderDonutSvg(sovSlices, clientGeo.sovPct, brand)}</div>
      <div class="sov-legend" style="gap:4.5px;">
        ${sovSlices
          .map(
            (s) => `
          <div class="sov-legend-row" style="${s.isClient ? "font-weight:700;" : ""}font-size:10px;">
            <div class="sov-legend-left">
              <span class="legend-dot" style="background:${s.color};"></span>
              ${s.domain ? renderBrandIcon(s.domain, s.name, "sm", s.isClient) : `<span style="width:16px;display:inline-block;"></span>`}
              <span>${esc(s.name)}</span>
              ${s.isClient ? `<span class="you-badge">You</span>` : ""}
            </div>
            <div class="num" style="${s.isClient ? `color:${brand.palette.client};` : ""}">${fmtPct(s.pct)}</div>
          </div>`
          )
          .join("")}
      </div>
    </div>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Visibility by AI engine</h4>
        <p class="card-subtitle">Your presence vs top 3 leaders on ChatGPT and Google AI Overview.</p>
      </div>
      <div class="engine-legend">
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.chatgptBar};"></span>${chatgptIcon} ChatGPT (10)</span>
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.googleAiBar};"></span>${googleAiIcon} Google AI (10)</span>
      </div>
    </div>
    <div class="engine-group" style="gap:7px;">
      ${engineBrands
        .map((c) => {
          const chatPct = (c.chatgptCount / 10) * 100;
          const gaiPct = (c.googleAiCount / 10) * 100;
          return `
          <div class="engine-brand" style="gap:3px;">
            <div class="engine-brand__name" style="font-size:10px;">
              ${renderBrandIcon(c.domain, c.name, "sm", c.isClient)}
              <span>${esc(c.name)}</span>
              ${c.isClient ? `<span class="you-badge">You</span>` : `<span class="role-pill">${esc(c.role)}</span>`}
            </div>
            <div class="engine-bar-row">
              <div class="engine-bar-track" style="height:7px;"><div class="engine-bar-fill" style="width:${chatPct}%; background:${c.isClient ? brand.palette.client : brand.palette.chatgptBar};"></div></div>
              <div class="engine-bar-val num" style="font-size:9px;">${fmtPct(chatPct)}</div>
            </div>
            <div class="engine-bar-row">
              <div class="engine-bar-track" style="height:7px;"><div class="engine-bar-fill" style="width:${gaiPct}%; background:${c.isClient ? brand.palette.ai : brand.palette.googleAiBar}; opacity:${c.isClient ? "0.7" : "1"};"></div></div>
              <div class="engine-bar-val num" style="font-size:9px;">${fmtPct(gaiPct)}</div>
            </div>
          </div>`;
        })
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 2, totalPages)}
</section>

<!-- PAGE 3: PART 01 · Competitive Standing -->
<section class="page" style="gap:12px;">
  ${renderActHeader(0, data)}

  <div>
    <h3 class="section-heading">Competitive baseline: AI Search &amp; Google organic traffic</h3>
    <p class="section-lead">${competitiveLead}</p>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Competitor ranking in AI Search</h4>
        <p class="card-subtitle">Brand visibility, ChatGPT vs Google AI mention split, share of voice and first-listed authority.</p>
      </div>
      <span class="card-badge">You rank #${comps.findIndex((c) => c.isClient) + 1} of ${comps.length}</span>
    </div>

    <table class="data-table">
      <thead>
        <tr>
          <th style="width:30px;">#</th>
          <th>Brand &amp; Category</th>
          <th style="width:142px;">AI Visibility</th>
          <th class="center" style="width:136px;">ChatGPT · Google AI</th>
          <th class="right" style="width:54px;">SOV</th>
          <th class="right" style="width:64px;">Listed 1st</th>
        </tr>
      </thead>
      <tbody>
        ${comps
          .map((c, idx) => {
            const rankClass = c.isClient ? "rank-num--client" : idx < 3 ? "rank-num--top" : "";
            const fillCol = c.isClient ? brand.palette.client : idx < 3 ? brand.palette.ink : brand.palette.muted;
            return `
            <tr class="${c.isClient ? "client-row" : ""}">
              <td><span class="rank-num ${rankClass} num">${idx + 1}</span></td>
              <td>
                <div class="brand-cell">
                  ${renderBrandIcon(c.domain, c.name, "", c.isClient)}
                  <div class="brand-cell__meta">
                    <div>${esc(c.name)}${c.isClient ? `<span class="you-badge">You</span>` : ""}</div>
                    ${c.isClient ? "" : `<span class="brand-cell__sub">${esc(c.role)}</span>`}
                  </div>
                </div>
              </td>
              <td>
                <div class="inline-meter">
                  <div class="inline-meter__track">
                    <div class="inline-meter__fill" style="width:${c.visibilityPct}%; background:${fillCol};"></div>
                  </div>
                  <span class="inline-meter__val num" style="${c.isClient ? `color:${brand.palette.client};` : ""}">${fmtPct(c.visibilityPct)}</span>
                </div>
              </td>
              <td class="center">
                <div class="engine-split num">
                  <span class="engine-chip ${c.chatgptCount === 0 ? "engine-chip--muted" : ""}">${chatgptIcon} ${c.chatgptCount}/10</span>
                  <span class="engine-chip ${c.googleAiCount === 0 ? "engine-chip--muted" : ""}">${googleAiIcon} ${c.googleAiCount}/10</span>
                </div>
              </td>
              <td class="right num">${fmtPct(c.sovPct)}</td>
              <td class="right num" style="${c.listedFirst > 0 ? "font-weight:700;" : "color:var(--p-ink-muted);"}">${c.listedFirst > 0 ? `${c.listedFirst}×` : "–"}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>

    <div class="opp-footer-strip">
      <strong>AI mention gap:</strong> ${esc(data.geoSnapshot.competitorOpportunityNote)}
    </div>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Organic traffic baseline: branded vs non-branded split</h4>
        <p class="card-subtitle">Monthly Google organic visits compared against local trekking competitors and adventure OTAs.</p>
      </div>
      <div class="engine-legend">
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.ink};"></span>Branded</span>
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.client};"></span>Non-branded (new travellers)</span>
      </div>
    </div>

    <div class="benchmark-split">
      <div>
        ${benchList
          .map((b) => {
            const tot = b.brandedTraffic + b.nonBrandedTraffic;
            const nbPct = tot > 0 ? Math.round((b.nonBrandedTraffic / tot) * 100) : 0;
            const brW = Math.max(tot > 0 && b.brandedTraffic > 0 ? 1.5 : 0, (b.brandedTraffic / maxBench) * 100);
            const nbW = (b.nonBrandedTraffic / maxBench) * 100;
            return `
            <div class="stack-row">
              <div class="stack-name" style="${b.isClient ? `color:${brand.palette.client};` : ""}">
                ${renderBrandIcon(b.domain, b.name, "sm", b.isClient)}
                <span>${esc(b.name)}${b.isClient ? " (You)" : ""}</span>
              </div>
              <div class="stack-track">
                <div class="stack-seg-brand" style="width:${brW.toFixed(1)}%;"></div>
                <div class="stack-seg-nonbrand" style="width:${nbW.toFixed(1)}%; opacity:${b.isBenchmarkAvg ? "0.65" : "1"};"></div>
              </div>
              <div class="stack-total num">
                ${fmtNum(tot)}/mo
                <div style="font-size:7.6px;font-weight:500;color:var(--p-ink-muted);">${nbPct}% non-brand</div>
              </div>
            </div>`;
          })
          .join("")}
      </div>

      <div class="baseline-grid">
        <div class="baseline-tile">
          <div class="baseline-tile__label">Current Branded Share</div>
          <div class="baseline-tile__val num" style="color:var(--p-crit-ink);">${data.trafficAndTopics.baseline.brandedSharePct}%</div>
          <div class="baseline-tile__sub">Market avg: ${benchAvgBrandedPct}% branded</div>
        </div>
        <div class="baseline-tile">
          <div class="baseline-tile__label">Non-Brand Visits / Mo</div>
          <div class="baseline-tile__val num" style="color:var(--p-crit-ink);">${fmtNum(data.trafficAndTopics.baseline.monthlyTrafficNonBrand)}</div>
          <div class="baseline-tile__sub">Local peer avg: ${fmtNum(benchAvgNonBrand)}/mo</div>
        </div>
        <div class="baseline-tile">
          <div class="baseline-tile__label">Keywords Ranked</div>
          <div class="baseline-tile__val num">${fmtNum(data.trafficAndTopics.baseline.totalKeywordsRanked)}</div>
          <div class="baseline-tile__sub">Only ${data.trafficAndTopics.baseline.keywordsInTop10} in Top 10</div>
        </div>
        <div class="baseline-tile">
          <div class="baseline-tile__label">Addressable Demand</div>
          <div class="baseline-tile__val num" style="color:var(--p-primary-text);">${fmtNum(totalTopicVol)}/mo</div>
          <div class="baseline-tile__sub">${totalTopicKws} target non-brand KWs</div>
        </div>
      </div>
    </div>
  </div>

  ${renderFooter(brand, data, 3, totalPages)}
</section>

<!-- PAGE 4: Technical Audit -->
<section class="page" style="gap:7.5px;">
  ${renderActHeader(0, data)}

  <div>
    <h3 class="section-heading">Technical website audit: prioritised readiness breakdown</h3>
    <p class="section-lead">What is currently holding ${esc(data.meta.domain)} back in Google crawling and AI answer extraction — ordered strictly by fix priority.</p>
  </div>

  <div class="card card--compact" style="padding:8px 13px;">
    <div class="audit-hero" style="grid-template-columns:92px 1fr 164px;gap:14px;">
      <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
        ${renderAuditGaugeSvg(data.technicalAudit.score, brand)}
        <span class="prio-tag sev--p1" style="margin-top:-2px;">${esc(data.technicalAudit.statusLabel)}</span>
      </div>
      <div>
        <h4 class="card-title" style="margin-bottom:3px;">Technical SEO &amp; GEO readiness diagnosis</h4>
        <p style="margin:0;font-size:9.3px;line-height:1.44;color:var(--p-ink);">${esc(data.technicalAudit.summary)}</p>
      </div>
      <div class="severity-counts">
        <div class="sev-chip sev--p1"><span class="sev-chip__num num">${p1Issues.length}</span><span class="sev-chip__label">Critical (P1)</span></div>
        <div class="sev-chip sev--p2"><span class="sev-chip__num num">${p2Issues.length}</span><span class="sev-chip__label">High (P2)</span></div>
        <div class="sev-chip sev--p3"><span class="sev-chip__num num">${p3Issues.length}</span><span class="sev-chip__label">Medium (P3)</span></div>
        <div class="sev-chip sev--pass"><span class="sev-chip__num num">${passedChecks.length}</span><span class="sev-chip__label">Passed</span></div>
      </div>
    </div>
  </div>

  <div class="card card--compact" style="padding:10px 13px;gap:6px;">
    <div class="audit-group-title" style="margin:0;">
      <div class="audit-group-heading" style="font-size:10.3px;">
        <span class="prio-tag sev--p1">Priority 1 · Critical</span>
        <span>Month 1 blockers — resolve immediately to unlock Google rendering &amp; AI citations</span>
      </div>
    </div>
    <div class="audit-compact-list">
      ${p1Issues
        .map(
          (issue) => `
        <div class="audit-compact-item">
          <div class="audit-compact-item__head">
            <div class="audit-item__left">
              <span class="prio-tag sev--p1">P1</span>
              <span class="audit-item__title" style="font-size:9.8px;">${esc(issue.title)}</span>
            </div>
            <span class="impact-tag">${esc(issue.impact)}</span>
          </div>
          <div class="audit-compact-item__cols">
            <div class="audit-compact-col">
              <div class="audit-col__label" style="margin-bottom:2px;">Finding</div>
              <p>${esc(issue.finding)}</p>
            </div>
            <div class="audit-compact-col audit-compact-col--fix">
              <div class="audit-col__label" style="color:var(--p-primary-text);margin-bottom:2px;">Recommended Fix</div>
              <p>${esc(issue.fix)}</p>
            </div>
          </div>
        </div>`
        )
        .join("")}
    </div>
  </div>

  <div class="card card--compact" style="padding:10px 13px;gap:6px;">
    <div class="audit-group-title" style="margin:0;">
      <div class="audit-group-heading" style="font-size:10.3px;">
        <span class="prio-tag sev--p2">Priority 2 · High</span>
        <span class="prio-tag sev--p3">Priority 3 · Medium</span>
        <span>Months 1–3 optimisations — speed, AI guidance &amp; site hygiene</span>
      </div>
    </div>
    <table class="audit-compact-table">
      <thead>
        <tr>
          <th style="width:146px;">Check &amp; Priority</th>
          <th style="width:70px;">Impact</th>
          <th style="width:200px;">Finding</th>
          <th>Recommended Fix</th>
        </tr>
      </thead>
      <tbody>
        ${[...p2Issues, ...p3Issues]
          .map((issue) => {
            const cls = issue.priority === "P2" ? "sev--p2" : "sev--p3";
            return `
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:5px;margin-bottom:2px;">
                  <span class="prio-tag ${cls}" style="font-size:7.4px;padding:1px 5px;">${esc(issue.priority)}</span>
                  <strong style="font-size:9px;color:var(--p-ink);">${esc(issue.title)}</strong>
                </div>
              </td>
              <td><span class="impact-tag" style="font-size:7.3px;padding:1px 5px;">${esc(issue.impact)}</span></td>
              <td style="color:var(--p-ink-muted);">${esc(issue.finding)}</td>
              <td style="color:var(--p-ink);">${esc(issue.fix)}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="card card--compact" style="padding:9px 13px;gap:6px;">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <h4 class="card-title" style="font-size:10.5px;">Verified technical foundations (${passedChecks.length} passed)</h4>
      <span style="font-size:8.5px;color:var(--p-ink-muted);">Healthy baseline controls already working cleanly</span>
    </div>
    <div class="passed-4col">
      ${passedChecks
        .map(
          (p) => `
        <div class="passed-mini">
          <div class="passed-mini__head"><span>✓</span><span>${esc(p.title)}</span></div>
          <div class="passed-mini__desc">${esc(p.detail)}</div>
        </div>`
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 4, totalPages)}
</section>

<!-- PAGE 5: PART 02 · Prompt Gaps & Citations -->
<section class="page" style="gap:11px;">
  ${renderActHeader(1, data)}

  ${renderActBanner(
    "02",
    "Part 02 · Opportunities & Gaps",
    "Here’s what we can help you do",
    oppsBannerSub,
    "Pages 5–7"
  )}

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">AI prompt coverage gaps</h4>
        <p class="card-subtitle">Buyer prompts where ${esc(data.meta.clientName)} is absent today and which brands AI engines recommend instead.</p>
      </div>
    </div>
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
        ${data.promptGaps.gaps
          .map(
            (g) => `
          <tr>
            <td style="font-weight:500;">${esc(g.query)}</td>
            <td>
              <div class="engine-pill-stack">
                <span class="engine-status-pill ${g.chatgptCited ? "engine-status-pill--yes" : "engine-status-pill--no"}"><span class="engine-status-pill__left">${chatgptIcon} ChatGPT</span><span>${g.chatgptCited ? "✓" : "✕"}</span></span>
                <span class="engine-status-pill ${g.googleAiCited ? "engine-status-pill--yes" : "engine-status-pill--no"}"><span class="engine-status-pill__left">${googleAiIcon} Google AI</span><span>${g.googleAiCited ? "✓" : "✕"}</span></span>
              </div>
            </td>
            <td>
              <div class="avatar-cluster">
                ${g.namedInstead.map((b) => renderBrandIcon(typeof b === "string" ? null : b.domain, typeof b === "string" ? b : b.name, "", false)).join("")}
                ${g.extraCount > 0 ? `<span style="font-size:8.8px;color:var(--p-ink-muted);margin-left:2px;">+${g.extraCount}</span>` : ""}
              </div>
            </td>
            <td class="right num" style="font-weight:700;color:${g.coveragePct === 0 ? "var(--p-crit-ink)" : g.coveragePct < 100 ? "var(--p-primary-text)" : "var(--p-pass-ink)"};">${g.coveragePct}%</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Where AI gets its answers (citation targets)</h4>
        <p class="card-subtitle">Domains cited most frequently across ChatGPT and Google AI Overview — showing where we build brand authority.</p>
      </div>
    </div>
    <div>
      ${data.promptGaps.citationSources
        .map((src) => {
          const w = Math.round((src.answersCount / maxCitations) * 100);
          return `
          <div class="citation-row" style="padding:3.8px 0;">
            <div class="citation-domain">
              ${renderBrandIcon(src.domain, src.domain, "sm", src.isClient)}
              <span>${esc(src.domain)}</span>
              ${src.isClient ? `<span class="you-badge">You</span>` : ""}
            </div>
            <div class="citation-cat">${esc(src.category)}</div>
            <div class="hbar-track" style="height:8px;">
              <div class="hbar-fill" style="width:${w}%; background:${src.isClient ? brand.palette.client : brand.palette.muted}; opacity:${src.isClient ? "1" : "0.45"};"></div>
            </div>
            <div class="right num" style="text-align:right;font-weight:600;color:${src.isClient ? brand.palette.client : "var(--p-ink-muted)"};">${src.answersCount} answers</div>
          </div>`;
        })
        .join("")}
    </div>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">How we win recurring AI mentions for you</h4>
      </div>
    </div>
    <div class="opp-list" style="gap:8px;">
      ${data.promptGaps.opportunities
        .map(
          (opp, idx) => `
        <div class="opp-item">
          <div class="opp-num num">${idx + 1}</div>
          <div>
            <h5 class="opp-title">${esc(opp.title)}</h5>
            <p class="opp-desc">${esc(opp.description)}</p>
          </div>
        </div>`
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 5, totalPages)}
</section>

<!-- PAGE 6: PART 02 · Keyword Matrix -->
<section class="page" style="gap:12px;">
  ${renderActHeader(1, data)}

  <div>
    <h3 class="section-heading">High-converting Google keyword gaps vs competitors</h3>
    <p class="section-lead">Head-to-head Top-10 ranking matrix across ${kmRows.length} buyer-intent keywords (${fmtNum(totalHeadVol)} monthly searches) showing immediate Page-1 opportunities.</p>
  </div>

  <div class="card">
    <div class="card-header">
      <div>
        <h4 class="card-title">Buyer keyword ranking matrix</h4>
        <p class="card-subtitle">${esc(data.keywordMatrix.searchEngineLabel)} · Highlighted buyer terms, colour-coded intent &amp; live SERP positions.</p>
      </div>
      <span class="card-badge">${missedRows.length} of ${kmRows.length} buyer keywords missed</span>
    </div>

    <table class="matrix-table">
      <thead>
        <tr>
          <th style="text-align:left; width:184px; font-size:9px; color:var(--p-ink-muted);">Keyword &amp; Intent</th>
          <th style="text-align:right; width:44px; font-size:9px; color:var(--p-ink-muted); padding-right:6px;">Vol/mo</th>
          ${kmStats
            .map(
              (c, idx) => `
            <th style="width:67px;">
              <div class="matrix-col-head">
                <span class="matrix-badge ${c.isClient ? "matrix-badge--you" : "matrix-badge--comp"}">${c.isClient ? "You" : `#${idx}`}</span>
                ${renderBrandIcon(c.domain, c.name, "sm", c.isClient)}
                <span class="matrix-site-name">${esc(c.shortName)}</span>
                <span class="matrix-site-stat num">${c.rankedCount}/${c.total} · avg #${c.avg}</span>
              </div>
            </th>`
            )
            .join("")}
        </tr>
      </thead>
      <tbody>
        ${kmRows
          .map(
            (row) => `
          <tr>
            <td class="matrix-kw-cell">
              <div class="matrix-kw-name">${esc(row.keyword)}</div>
              <div class="matrix-kw-meta">
                <span class="intent-tag ${intentTagClass(row.intent)}"><span class="intent-dot"></span>${esc(row.intent)}</span>
              </div>
            </td>
            <td class="matrix-vol num">${fmtNum(row.volume)}</td>
            ${kmStats
              .map((c) => {
                const r = row.ranks[c.id];
                return `<td><div class="rank-cell ${rankCellClass(r)} num">${r ? `#${r}` : "–"}</div></td>`;
              })
              .join("")}
          </tr>`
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
      <div class="num"><strong style="color:var(--p-primary-text);">${fmtNum(missedVol)} searches/mo</strong> currently captured by competitors</div>
    </div>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Where we capture page-1 demand first</h4>
        <p class="card-subtitle">Actionable SEO plays converting existing search demand into direct tour enquiries.</p>
      </div>
    </div>
    <div class="insights-3col">
      ${data.keywordMatrix.insights
        .map(
          (ins, i) => `
        <div class="insight-mini">
          <div class="hero-kicker" style="font-size:8.2px;">0${i + 1} · Opportunity</div>
          <h5 class="insight-mini__title">${esc(ins.title)}</h5>
          <p class="insight-mini__body">${esc(ins.body)}</p>
        </div>`
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 6, totalPages)}
</section>

<!-- PAGE 7: PART 02 · Topic Architecture -->
<section class="page" style="gap:13px;">
  ${renderActHeader(1, data)}

  <div>
    <h3 class="section-heading">Non-brand topic architecture &amp; keyword allocation</h3>
    <p class="section-lead">How we structure five commercial destination hubs across ${esc(data.meta.domain)} to capture ${fmtNum(totalTopicVol)} monthly non-brand searches.</p>
  </div>

  <div class="card">
    <div class="card-header">
      <div>
        <h4 class="card-title">Priority topic clusters &amp; balanced site allocation</h4>
        <p class="card-subtitle">Keyword groups prioritised by search volume, booking intent and revenue margin.</p>
      </div>
      <span class="card-badge num">${totalTopicKws} KWs · ${fmtNum(totalTopicVol)} vol/mo</span>
    </div>

    <div style="display:flex;flex-direction:column;gap:5px;">
      <div class="alloc-bar">
        ${data.trafficAndTopics.topicClusters
          .map(
            (t, idx) => `
          <div style="width:${t.allocationPct}%; background:${brand.palette.topicRamp[idx % brand.palette.topicRamp.length]};" title="${esc(t.topic)}: ${t.allocationPct}%"></div>`
          )
          .join("")}
      </div>
      <div class="alloc-legend">
        ${data.trafficAndTopics.topicClusters
          .map(
            (t, idx) => `
          <span class="engine-legend-item">
            <span class="legend-dot" style="background:${brand.palette.topicRamp[idx % brand.palette.topicRamp.length]};"></span>
            <span>${esc(t.shortLabel || t.topic.split(" ")[0])} (${t.allocationPct}%)</span>
          </span>`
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
        ${data.trafficAndTopics.topicClusters
          .map((t) => {
            const pClass = t.priority.startsWith("P1") ? "prio-pill--p1" : t.priority.startsWith("P2") ? "prio-pill--p2" : "prio-pill--p3";
            return `
            <tr>
              <td>
                <span class="prio-pill ${pClass}">${esc(t.priority)}</span>
                <div style="font-size:7.6px;color:var(--p-ink-muted);margin-top:3px;">${esc(t.conversionFit)}</div>
              </td>
              <td>
                <div style="font-weight:700;color:var(--p-ink);line-height:1.25;">${esc(t.topic)}</div>
                <div class="hub-path">${esc(t.hubPath)}</div>
              </td>
              <td>
                <div class="kw-chips">
                  ${t.sampleKeywords.map((kw) => `<span class="kw-chip">${esc(kw.term)} <span class="num">${fmtNum(kw.volume)}</span></span>`).join("")}
                </div>
              </td>
              <td style="text-align:right;" class="num">
                <div style="font-weight:700;">${fmtNum(t.monthlyVolume)}</div>
                <div style="font-size:8px;color:var(--p-ink-muted);">${t.keywordCount} KWs</div>
              </td>
              <td style="text-align:right;font-weight:700;color:var(--p-primary-text);" class="num">${t.allocationPct}%</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">How we turn topic demand into direct bookings</h4>
        <p class="card-subtitle">Three integrated deliverables we build across every regional hub.</p>
      </div>
    </div>
    <div class="insights-3col">
      ${pm.topicExecutionPillars
        .map(
          (tp) => `
        <div class="insight-mini">
          <div class="hero-kicker" style="font-size:8.2px;">Pillar ${esc(tp.step)}</div>
          <h5 class="insight-mini__title">${esc(tp.title)}</h5>
          <p class="insight-mini__body">${esc(tp.body)}</p>
        </div>`
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 7, totalPages)}
</section>

<!-- PAGE 8: PART 03 · Projected Results -->
<section class="page" style="gap:11px;">
  ${renderActHeader(2, data)}

  ${renderActBanner(
    "03",
    "Part 03 · Projected Results",
    "Here’s what success looks like",
    "Conservative 6–12 month monthly traffic growth combining Google Organic Search (SEO) and AI Search (GEO) referrals.",
    "Page 8"
  )}

  <div class="kpi-grid kpi-grid--3">
    <div class="kpi-card">
      <div class="kpi-label">Current Baseline (M0)</div>
      <div class="kpi-value num">${fmtNum(data.forecast.baselineMonthly)} / mo</div>
      <div class="kpi-delta">${fmtNum(m0.organic)} Organic Search · ${fmtNum(m0.aiSearch)} AI Search</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">6-Month Milestone (M6)</div>
      <div class="kpi-value num">${fmtNum(m6Tot)} / mo</div>
      <div class="kpi-delta">${fmtNum(m6.organic)} Organic + ${fmtNum(m6.aiSearch)} AI Search</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">12-Month Run Rate (M12)</div>
      <div class="kpi-value num">${fmtNum(m12Tot)} / mo</div>
      <div class="kpi-delta">${fmtNum(m12.organic)} Organic + ${fmtNum(m12.aiSearch)} AI Search</div>
    </div>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Projected monthly visits: Organic + AI Search</h4>
        <p class="card-subtitle">Stacked monthly visit trajectory from current baseline across Months 1–12.</p>
      </div>
      <div class="engine-legend">
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.seo};"></span>Organic Search (SEO)</span>
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.ai};"></span>AI Search (GEO)</span>
      </div>
    </div>

    <div>${renderForecastSvg(data.forecast, brand)}</div>

    <div class="phase-strip">
      ${forecastPhases
        .map(
          (ph) => `
      <div class="phase-box">
        <div class="phase-box__kicker">${esc(ph.kicker)}</div>
        <div class="phase-box__text">${esc(ph.text)}</div>
      </div>`
        )
        .join("")}
    </div>
  </div>

  <div class="forecast-bottom">
    <div class="card card--compact">
      <div>
        <h4 class="card-title">Forecast formula &amp; CTR assumptions</h4>
        <p class="card-subtitle">Transparent methodology grounded in achievable Top 5–10 positions.</p>
      </div>

      <div class="formula-box">
        <div class="formula-line num">SEO = ${fmtNum(data.forecast.assumptions.addressableVolume)} Vol × ${data.forecast.assumptions.targetTop10CoveragePct}% Scope (${fmtNum(addressableSub)}) × ${data.forecast.assumptions.blendedCtrPct.toFixed(1)}% CTR ≈ ${fmtNum(m12.organic)}/mo</div>
        <div style="font-size:8.6px;color:var(--p-ink-muted);">${esc(data.forecast.assumptions.aiCaptureNote)}</div>
      </div>

      <table class="data-table">
        <thead>
          <tr>
            <th>SERP Position Tier</th>
            <th class="right">CTR Model</th>
            <th>Role in Forecast</th>
          </tr>
        </thead>
        <tbody>
          ${data.forecast.assumptions.ctrTiers
            .map(
              (t, idx) => `
            <tr style="${idx === data.forecast.assumptions.ctrTiers.length - 1 ? "font-weight:700;background:var(--p-surface-subtle);" : ""}">
              <td style="padding:5.5px 8px;">${esc(t.position)}</td>
              <td class="right num" style="padding:5.5px 8px;">${esc(t.ctr)}</td>
              <td style="color:var(--p-ink-muted);padding:5.5px 8px;">${esc(t.role)}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>

    <div class="card card--compact">
      <div>
        <h4 class="card-title">Expected 12-month commercial impact</h4>
        <p class="card-subtitle">Translating projected organic &amp; AI visits into qualified booking demand.</p>
      </div>

      <div>
        <div class="impact-metric-row">
          <span class="impact-metric-label">Cumulative 12-month visits</span>
          <span class="impact-metric-val num">${fmtNum(cumTot)}</span>
        </div>
        <div class="impact-metric-row">
          <span class="impact-metric-label">Organic Search cumulative (SEO)</span>
          <span class="impact-metric-val num">${fmtNum(cumOrg)}</span>
        </div>
        <div class="impact-metric-row">
          <span class="impact-metric-label">AI Search cumulative (GEO)</span>
          <span class="impact-metric-val num">${fmtNum(cumAi)}</span>
        </div>
        <div class="impact-metric-row">
          <span class="impact-metric-label">Month-12 booking enquiries (at ${data.forecast.commercialImpact.enquiryConversionRatePct}% CVR)</span>
          <span class="impact-metric-val impact-metric-val--accent num">~${data.forecast.commercialImpact.month12Enquiries} / mo</span>
        </div>
      </div>

      <div class="opp-footer-strip" style="margin-top:auto;">
        <strong>Conservative guardrails:</strong> ${esc(data.forecast.commercialImpact.notes)}
      </div>
    </div>
  </div>

  ${renderFooter(brand, data, 8, totalPages)}
</section>

<!-- PAGE 9: PART 04 · Timeline & Next Steps -->
<section class="page" style="gap:12px;">
  ${renderActHeader(3, data)}

  ${renderActBanner(
    "04",
    "Part 04 · Execution Timeline & Next Steps",
    "How we deliver results across every workstream",
    "A coordinated 12-month delivery schedule uniting Technical SEO, Content & Topic Hubs, GEO Citations and Conversion Tracking.",
    "Page 9"
  )}

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">12-month multi-workstream execution plan</h4>
        <p class="card-subtitle">Parallel actions across all four growth workstreams from Month-1 foundation to Year-1 commercial scale.</p>
      </div>
    </div>

    <table class="timeline-table">
      <thead>
        <tr>
          <th style="width:112px;background:transparent;border:none;padding-left:2px;">
            <div class="timeline-th-phase">Workstream</div>
            <div class="timeline-th-focus">4 Parallel Tracks</div>
          </th>
          ${pm.workstreamTimeline.phases
            .map(
              (ph) => `
            <th>
              <div class="timeline-th-phase">${esc(ph.label)}</div>
              <div class="timeline-th-range">${esc(ph.range)}</div>
              <div class="timeline-th-focus">${esc(ph.focus)}</div>
            </th>`
            )
            .join("")}
        </tr>
      </thead>
      <tbody>
        ${pm.workstreamTimeline.tracks
          .map(
            (tr) => `
          <tr>
            <td class="timeline-track-cell">
              <div class="timeline-track-name">${esc(tr.name)}</div>
              <span class="timeline-track-tag track-tag--${esc(tr.accent)}">${esc(tr.tag)}</span>
            </td>
            ${tr.cells.map((txt) => `<td class="timeline-action-cell">${esc(txt)}</td>`).join("")}
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Key delivery &amp; performance checkpoints</h4>
        <p class="card-subtitle">Measurable outcomes we review together at each milestone.</p>
      </div>
    </div>
    <div class="milestone-strip">
      ${pm.workstreamTimeline.milestones
        .map(
          (ms) => `
        <div class="milestone-box">
          <div class="milestone-box__m">${esc(ms.month)}</div>
          <div class="milestone-box__title num">${esc(ms.title)}</div>
          <div class="milestone-box__detail">${esc(ms.detail)}</div>
        </div>`
        )
        .join("")}
    </div>
  </div>

  <div class="cta-band">
    <div>
      <h4 class="cta-band__title">${esc(brand.ctaTitle)}</h4>
      <p class="cta-band__sub">${esc(brand.ctaSub)}</p>
    </div>
    <span class="cta-btn">${esc(brand.ctaButton)} ${arrowSvg}</span>
  </div>

  <div class="methodology-box">
    <strong>How this was measured.</strong> ${esc(data.methodology.text)}<br>
    <span style="display:inline-block;margin-top:3px;"><strong>Data &amp; analysis framework:</strong> ${esc(data.methodology.dataSourceCredit)} · Prepared by <strong>${esc(brand.name)}</strong>.</span>
  </div>

  ${renderFooter(brand, data, 9, totalPages)}
</section>`;
}

export interface RenderedProposal {
  /** Full brand stylesheet (brand tokens + theme + base + v2). */
  css: string;
  /** The 9 <section class="page"> elements, to drop into a `.${bodyClass}` wrapper. */
  html: string;
  /** body class the reference applies (`brand-hop` / `brand-artemis`). */
  bodyClass: string;
}

/** Render the V2 proposal for one agency from the reference data contract. */
export function renderProposalV2(agency: Agency, data: ProposalData, v2: ProposalV2): RenderedProposal {
  const brand = BRANDS[agency];
  return {
    css: proposalCss(brand.key),
    html: buildBody(brand, data, v2),
    bodyClass: brand.bodyClass,
  };
}
