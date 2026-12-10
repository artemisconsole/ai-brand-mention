// Faithful TypeScript port of docs/proposal-pitching-spec/templates/build-proposal.mjs.
// Emits the exact reference 8-page thematic "SEO & GEO Growth Proposal" markup as an HTML string,
// so the in-app V1 report matches the reference PDFs in output/ 1:1. The only changes from the .mjs
// are the three filesystem touch-points, which have no place in the browser:
//   - favicons:  local PNG data-URIs  -> Google's favicon service URL
//   - CSS:       fs.readFileSync       -> the generated proposalCssV1 module (brand tokens + theme + base, NO v2)
//   - brand logo: PNG data-URI         -> a /public asset URL (Artemis) / text wordmark (HOP)
// Everything else — the DOM, the SVG charts, the class names, the computed figures — is a line-for-line port.
//
// Shared data-contract interfaces and the Agency/RenderedProposal shapes are reused from renderProposalV2.ts.

import type { Agency } from "@/lib/pitch/shared";
import { proposalCssV1 } from "./proposalCss";
import type {
  ProposalData,
  ProposalMeta,
  ProposalForecastPhase,
  ProposalAuditIssue,
  RenderedProposal,
} from "./renderProposalV2";

// ============================================================================
// V1-specific data contract: the 8-page thematic layout adds a `roadmap` block
// (Page 8 "Proposed execution roadmap") that the 4-act V2 layout does not use.
// ============================================================================

export interface ProposalRoadmapPhase {
  phase: string;
  timeframe: string;
  title: string;
  deliverables: string[];
}

/** V1 page 1 additionally reads reportTitle + promptCount from meta. */
export interface ProposalMetaV1 extends ProposalMeta {
  reportTitle: string;
  promptCount: number;
}

export interface ProposalDataV1 extends ProposalData {
  meta: ProposalMetaV1;
  roadmap: ProposalRoadmapPhase[];
}

/** Reference Page-6 phase strip (build-proposal.mjs hardcodes these three boxes). */
const FORECAST_PHASES_V1_DEFAULT: ProposalForecastPhase[] = [
  {
    kicker: "Months 1–3 · Foundation",
    text: "Technical fixes, JSON-LD entity graph & initial quick-win pages lift visits to ~142/mo.",
  },
  {
    kicker: "Months 4–6 · Topic Hubs",
    text: "Bali, Java & Raja Ampat hubs enter Top 10; AI citations begin compounding to 640/mo.",
  },
  {
    kicker: "Months 7–12 · Authority Scale",
    text: "Top 5–10 stability across 145 keywords + 55% AI visibility reaches 1,680 visits/mo.",
  },
];

// ============================================================================
// Brand configuration (ported from BRANDS — V1 palettes differ from V2 for Artemis)
// ============================================================================

interface BrandConfigV1 {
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

const BRANDS: Record<"hop" | "artemis", BrandConfigV1> = {
  hop: {
    key: "hop",
    id: "heads-on-pillows",
    name: "Heads on Pillows",
    tagline: "We're here to increase direct bookings.",
    bodyClass: "brand-hop",
    ctaTitle: "Ready to turn AI and organic search into direct bookings?",
    ctaSub:
      "Walk through these findings and a tailored 90-day rollout plan with our hospitality SEO & GEO specialists.",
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
    ctaSub:
      "Review these audit findings and our 90-day SEO & GEO execution roadmap in a focused strategy session.",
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

/** Browser replacement for getFaviconDataUri: Google's favicon service. */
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

function renderRunningHeader(num: string, label: string, data: ProposalData): string {
  return `
    <header class="running-header">
      <div class="running-header__left">
        <span class="section-tag">${esc(num)}</span>
        <span class="running-header__title">${esc(label)}</span>
      </div>
      <div class="running-header__right" style="display:inline-flex;align-items:center;gap:6px;">
        ${renderBrandIcon(data.meta.domain, data.meta.clientName, "sm", true)}
        <span>${esc(data.meta.clientName)} · ${esc(data.meta.domain)}</span>
      </div>
    </header>`;
}

function renderFooter(brand: BrandConfigV1, data: ProposalData, pageNum: number, totalPages: number): string {
  return `
    <footer class="page-footer">
      <div><strong>${esc(brand.name)}</strong> · ${esc(brand.tagline)}</div>
      <div>Confidential SEO &amp; GEO Proposal · ${esc(data.meta.reportDate)}</div>
      <div class="num">Page <strong>${pageNum}</strong> of ${totalPages}</div>
    </footer>`;
}

function renderDonutSvg(
  slices: Array<{ name: string; domain: string | null; pct: number; color: string; isClient: boolean }>,
  clientSovPct: number,
  brand: BrandConfigV1,
): string {
  const r = 52;
  const cx = 72;
  const cy = 72;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const circles = slices
    .map((s) => {
      const len = (s.pct / 100) * circ;
      const gap = len > 3 ? 1.5 : 0;
      const dash = `${Math.max(0, len - gap).toFixed(2)} ${(circ - Math.max(0, len - gap)).toFixed(2)}`;
      const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="19" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += len;
      return el;
    })
    .join("\n");

  return `
    <svg viewBox="0 0 144 144" width="144" height="144" aria-label="Share of voice chart">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${brand.palette.grid}" stroke-width="19"/>
      ${circles}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="21" font-weight="700" fill="${brand.palette.client}">${fmtPct(clientSovPct)}</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="9" font-weight="500" fill="${brand.palette.muted}">Your share</text>
    </svg>`;
}

function renderForecastSvg(forecast: ProposalData["forecast"], brand: BrandConfigV1): string {
  const W = 656;
  const H = 236;
  const padL = 44;
  const padR = 72;
  const padT = 26;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const months = forecast.months;
  const totals = months.map((m) => m.organic + m.aiSearch);
  const maxRaw = Math.max(...totals, 100);
  const yMax = Math.ceil(maxRaw / 300) * 300;

  const xAt = (i: number) => padL + (i / (months.length - 1)) * plotW;
  const yAt = (v: number) => padT + plotH - (v / yMax) * plotH;

  function smoothPath(pts: Array<{ x: number; y: number }>): string {
    if (pts.length < 2) return "";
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

  const seoPtsRev = [...seoPts].reverse();
  const seoRevCurve = smoothPath(seoPtsRev).replace(/^M /, "L ");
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
      return `<text x="${x}" y="${H - 10}" text-anchor="middle" font-size="9.2" font-weight="${isMilestone ? "700" : "500"}" fill="${isMilestone ? brand.palette.ink : brand.palette.muted}">${esc(m.label)}</text>`;
    })
    .join("\n");

  const baseY = yAt(forecast.baselineMonthly).toFixed(1);

  const m6Idx = 5;
  const m6X = xAt(m6Idx);
  const m6Tot = totals[m6Idx];

  const labelIndices = [2, 5, 8, 11];
  const dotsAndLabels = months
    .map((m, i) => {
      const tot = m.organic + m.aiSearch;
      const x = xAt(i);
      const yT = yAt(tot);
      const yS = yAt(m.organic);
      const showLabel = labelIndices.includes(i);
      const isEnd = i === 11;
      return `
      <circle cx="${x.toFixed(1)}" cy="${yS.toFixed(1)}" r="${showLabel ? 3 : 2}" fill="#ffffff" stroke="${brand.palette.seo}" stroke-width="1.8"/>
      <circle cx="${x.toFixed(1)}" cy="${yT.toFixed(1)}" r="${showLabel ? 3.5 : 2.3}" fill="${brand.palette.ai}" stroke="#ffffff" stroke-width="1.3"/>
      ${showLabel ? `<text x="${x.toFixed(1)}" y="${(yT - 9).toFixed(1)}" text-anchor="middle" font-size="${isEnd ? 10 : 9}" font-weight="700" fill="${brand.palette.ink}">${fmtNum(tot)}</text>` : ""}`;
    })
    .join("\n");

  const m12 = months[11];
  const m12TotY = yAt(m12.organic + m12.aiSearch);
  const m12SeoY = yAt(m12.organic);

  return `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" style="display:block;" aria-label="12-month traffic growth forecast">
      ${gridSvg}
      <line x1="${m6X.toFixed(1)}" y1="${padT}" x2="${m6X.toFixed(1)}" y2="${padT + plotH}" stroke="${brand.palette.muted}" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>
      <rect x="${(m6X - 38).toFixed(1)}" y="4" width="76" height="16" rx="8" fill="${brand.palette.client}"/>
      <text x="${m6X.toFixed(1)}" y="15" text-anchor="middle" font-size="8.2" font-weight="700" fill="#ffffff">6M · ${fmtNum(m6Tot)}/mo</text>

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

function renderAuditGaugeSvg(score: number, brand: BrandConfigV1): string {
  const r = 36;
  const cx = 48;
  const cy = 48;
  const circ = 2 * Math.PI * r;
  const filled = (score / 100) * circ;
  return `
    <svg viewBox="0 0 96 96" width="96" height="96" aria-label="Technical audit score ${score} of 100">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${brand.palette.grid}" stroke-width="8"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${brand.palette.client}" stroke-width="8"
        stroke-dasharray="${filled.toFixed(1)} ${(circ - filled).toFixed(1)}"
        stroke-linecap="round"
        transform="rotate(-90 ${cx} ${cy})"/>
      <text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="24" font-weight="700" fill="${brand.palette.ink}">${score}</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="8.5" font-weight="600" fill="${brand.palette.muted}">of 100</text>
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

function renderAuditIssueCard(issue: ProposalAuditIssue): string {
  const sevClass = issue.priority === "P1" ? "sev--p1" : issue.priority === "P2" ? "sev--p2" : "sev--p3";
  const sevName = issue.priority === "P1" ? "P1 · Critical" : issue.priority === "P2" ? "P2 · High" : "P3 · Medium";
  return `
    <div class="audit-item">
      <div class="audit-item__head">
        <div class="audit-item__left">
          <span class="prio-tag ${sevClass}">${sevName}</span>
          <span class="audit-item__title">${esc(issue.title)}</span>
        </div>
        <span class="impact-tag">${esc(issue.impact)}</span>
      </div>
      <div class="audit-item__cols">
        <div class="audit-col">
          <div class="audit-col__label">Finding</div>
          <p class="audit-col__text">${esc(issue.finding)}</p>
        </div>
        <div class="audit-col audit-col--fix">
          <div class="audit-col__label">Recommended Fix</div>
          <p class="audit-col__text">${esc(issue.fix)}</p>
        </div>
      </div>
    </div>`;
}

// ============================================================================
// Body builder (ported from buildHtml — the 8 <section class="page"> elements)
// ============================================================================

function buildBody(brand: BrandConfigV1, data: ProposalDataV1): string {
  const totalPages = 8;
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

  const sovSlices = [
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

  // Page 2 Engine Breakdown: Client first + Top 4 leaders
  const engineBrands = [clientGeo, ...comps.filter((c) => !c.isClient).slice(0, 4)];

  // Page 3 (GEO) Citations max
  const maxCitations = Math.max(...data.promptGaps.citationSources.map((s) => s.answersCount), 1);

  // Page 4 (SEO) Keyword Matrix computed competitor stats & missed demand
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

  // Page 5 (SEO) Benchmark max traffic
  const benchList = data.trafficAndTopics.marketBenchmark;
  const maxBench = Math.max(...benchList.map((b) => b.brandedTraffic + b.nonBrandedTraffic), 1);
  const totalTopicVol = data.trafficAndTopics.topicClusters.reduce((s, t) => s + t.monthlyVolume, 0);
  const totalTopicKws = data.trafficAndTopics.topicClusters.reduce((s, t) => s + t.keywordCount, 0);

  // Page 6 Forecast milestones
  const fMonths = data.forecast.months;
  const m6 = fMonths[5];
  const m12 = fMonths[11];
  const m6Tot = m6.organic + m6.aiSearch;
  const m12Tot = m12.organic + m12.aiSearch;
  const cumOrg = fMonths.reduce((s, m) => s + m.organic, 0);
  const cumAi = fMonths.reduce((s, m) => s + m.aiSearch, 0);
  const cumTot = cumOrg + cumAi;
  const addressableSub = Math.round(
    data.forecast.assumptions.addressableVolume * (data.forecast.assumptions.targetTop10CoveragePct / 100),
  );
  const forecastPhases = data.forecast.phases && data.forecast.phases.length ? data.forecast.phases : FORECAST_PHASES_V1_DEFAULT;

  // Pages 7-8 Technical Audit groups
  const p1Issues = data.technicalAudit.issues.filter((i) => i.priority === "P1");
  const p2Issues = data.technicalAudit.issues.filter((i) => i.priority === "P2");
  const p3Issues = data.technicalAudit.issues.filter((i) => i.priority === "P3");
  const passedChecks = data.technicalAudit.passedChecks;

  const chatgptIcon = renderBrandIcon("chatgpt.com", "ChatGPT", "xs", false);
  const googleAiIcon = renderBrandIcon("google.com", "Google AI Overview", "xs", false);
  const arrowSvg = `<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const insightIconSvg = `<svg class="callout-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9v4M10 6.5h.01"/></svg>`;

  return `
<!-- ======================================================================
     PAGE 1: Executive Summary & Part 1 (GEO) Visibility Snapshot
     ====================================================================== -->
<section class="page">
  <div class="brand-banner">
    ${renderBannerArt(brand.id)}
    <div class="brand-banner__left">
      ${logoUri ? `<img class="brand-logo-img" src="${logoUri}" alt="${esc(brand.name)}">` : `<h1 class="brand-wordmark">${esc(brand.name)}</h1>`}
    </div>
    <div class="brand-banner__right">
      <div class="brand-banner__doc">SEO &amp; GEO Growth Proposal</div>
      <div class="brand-banner__date">${esc(data.meta.reportDate)}</div>
    </div>
  </div>

  <div class="hero-block">
    <div class="hero-kicker">Executive AI &amp; Search Visibility</div>
    <div class="hero-title-row">
      ${renderBrandIcon(data.meta.domain, data.meta.clientName, "hero", true)}
      <div>
        <h2 class="hero-title">${esc(data.meta.clientName)}: ${esc(data.meta.reportTitle)}</h2>
        <div class="hero-meta">${esc(data.meta.domain)} · ${esc(data.meta.market)} · ${esc(data.meta.industry)}</div>
      </div>
    </div>
    <p class="hero-summary">${esc(data.executive.summary)}</p>
  </div>

  <!-- Uniform, Baseline-Aligned 4-Card KPI Strip -->
  <div class="kpi-grid">
    ${data.executive.kpis
      .map(
        (k) => `
      <div class="kpi-card">
        <div class="kpi-label">${esc(k.label)}</div>
        <div class="kpi-value num">${esc(k.value)}</div>
        <div class="kpi-delta">${esc(k.delta)}</div>
      </div>`,
      )
      .join("")}
  </div>

  <div class="callout-box">
    ${insightIconSvg}
    <p class="callout-text"><strong>Strategic takeaway:</strong> ${esc(data.executive.keyTakeaway)}</p>
  </div>

  <div>
    <h3 class="section-heading">1. GEO visibility snapshot</h3>
    <p class="section-lead">How often AI search engines recommend your brand versus competitors across ${data.meta.promptCount} unbranded buyer prompts.</p>
  </div>

  <!-- Visibility Score Card -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Visibility score</h4>
        <p class="card-subtitle">Share of AI answers (ChatGPT + Google AI Overview) that name each brand.</p>
      </div>
      <div class="big-stat-row">
        <span class="big-stat num" style="color:${brand.palette.client}">${fmtPct(clientGeo.visibilityPct)}</span>
        <span class="big-stat-caption">Your visibility</span>
      </div>
    </div>
    <div class="hbar-list">
      ${top6Geo
        .map(
          (c) => `
        <div class="hbar-row">
          <div class="hbar-label ${c.isClient ? "hbar-label--client" : ""}">
            ${renderBrandIcon(c.domain, c.name, "", c.isClient)}
            <span>${esc(c.name)}</span>
            ${c.isClient ? `<span class="you-badge">You</span>` : ""}
          </div>
          <div class="hbar-track">
            <div class="hbar-fill" style="width:${c.visibilityPct}%; background:${geoColorMap.get(c.name)};"></div>
          </div>
          <div class="hbar-val num" style="${c.isClient ? `color:${brand.palette.client};font-weight:700;` : ""}">${fmtPct(c.visibilityPct)}</div>
        </div>`,
        )
        .join("")}
      <div class="hbar-axis">
        <div></div>
        <div class="hbar-axis__ticks num"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
        <div></div>
      </div>
    </div>
  </div>

  <!-- Share of Voice Card -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Share of voice</h4>
        <p class="card-subtitle">Each brand's share of all ${data.geoSnapshot.totalMentions} brand mentions across ${data.geoSnapshot.totalBrandsNamed} named operators.</p>
      </div>
    </div>
    <div class="sov-layout">
      <div>${renderDonutSvg(sovSlices, clientGeo.sovPct, brand)}</div>
      <div class="sov-legend">
        ${sovSlices
          .map(
            (s) => `
          <div class="sov-legend-row" style="${s.isClient ? "font-weight:700;" : ""}">
            <div class="sov-legend-left">
              <span class="legend-dot" style="background:${s.color};"></span>
              ${s.domain ? renderBrandIcon(s.domain, s.name, "sm", s.isClient) : `<span style="width:16px;display:inline-block;"></span>`}
              <span>${esc(s.name)}</span>
              ${s.isClient ? `<span class="you-badge">You</span>` : ""}
            </div>
            <div class="num" style="${s.isClient ? `color:${brand.palette.client};` : ""}">${fmtPct(s.pct)}</div>
          </div>`,
          )
          .join("")}
      </div>
    </div>
  </div>

  ${renderFooter(brand, data, 1, totalPages)}
</section>

<!-- ======================================================================
     PAGE 2: GEO — Visibility by Engine & Redesigned Competitor Ranking
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("01 · GEO", "AI Visibility & Competitive Landscape", data)}

  <div>
    <h3 class="section-heading">AI engine breakdown &amp; competitor ranking</h3>
    <p class="section-lead">Comparing brand presence across ChatGPT and Google AI Overview to expose where AI mentions are won.</p>
  </div>

  <!-- Visibility by Engine -->
  <div class="card">
    <div class="card-header">
      <div>
        <h4 class="card-title">Visibility by engine</h4>
        <p class="card-subtitle">Share of each AI engine's answers that name the brand.</p>
      </div>
      <div class="engine-legend">
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.chatgptBar};"></span>${chatgptIcon} ChatGPT (10 answers)</span>
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.googleAiBar};"></span>${googleAiIcon} Google AI Overview (10 answers)</span>
      </div>
    </div>
    <div class="engine-group">
      ${engineBrands
        .map((c) => {
          const chatPct = (c.chatgptCount / 10) * 100;
          const gaiPct = (c.googleAiCount / 10) * 100;
          return `
          <div class="engine-brand">
            <div class="engine-brand__name">
              ${renderBrandIcon(c.domain, c.name, "", c.isClient)}
              <span>${esc(c.name)}</span>
              ${c.isClient ? `<span class="you-badge">You</span>` : `<span class="role-pill">${esc(c.role)}</span>`}
            </div>
            <div class="engine-bar-row">
              <div class="engine-bar-track"><div class="engine-bar-fill" style="width:${chatPct}%; background:${c.isClient ? brand.palette.client : brand.palette.chatgptBar};"></div></div>
              <div class="engine-bar-val num">${fmtPct(chatPct)}</div>
            </div>
            <div class="engine-bar-row">
              <div class="engine-bar-track"><div class="engine-bar-fill" style="width:${gaiPct}%; background:${c.isClient ? brand.palette.ai : brand.palette.googleAiBar}; opacity:${c.isClient ? "0.7" : "1"};"></div></div>
              <div class="engine-bar-val num">${fmtPct(gaiPct)}</div>
            </div>
          </div>`;
        })
        .join("")}
    </div>
  </div>

  <!-- Redesigned Competitor Ranking -->
  <div class="card">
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
      <strong>AI mention opportunity:</strong> ${esc(data.geoSnapshot.competitorOpportunityNote)}
    </div>
  </div>

  ${renderFooter(brand, data, 2, totalPages)}
</section>

<!-- ======================================================================
     PAGE 3: GEO — Prompt & Model Gaps, AI Citation Sources & Opportunities
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("02 · GEO", "Prompt Gaps, Citations & GEO Opportunities", data)}

  <div>
    <h3 class="section-heading">Prompt coverage gaps &amp; AI citation landscape</h3>
    <p class="section-lead">Exact buyer prompts where ${esc(data.meta.clientName)} is absent, the third-party domains AI engines rely on, and priority GEO actions.</p>
  </div>

  <!-- Query Coverage Gaps -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Query coverage gaps</h4>
        <p class="card-subtitle">High-intent prompts where ${esc(data.meta.clientName)} is missing or under-represented, and which brands AI recommends instead.</p>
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
          </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <!-- Where AI Gets Its Answers -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Where AI gets its answers</h4>
        <p class="card-subtitle">Domains cited most frequently across ChatGPT and Google AI Overview answers.</p>
      </div>
    </div>
    <div>
      ${data.promptGaps.citationSources
        .map((src) => {
          const w = Math.round((src.answersCount / maxCitations) * 100);
          return `
          <div class="citation-row">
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

  <!-- Opportunities -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Priority GEO opportunities</h4>
        <p class="card-subtitle">Three highest-leverage actions to close prompt gaps and earn recurring AI recommendations.</p>
      </div>
    </div>
    <div class="opp-list">
      ${data.promptGaps.opportunities
        .map(
          (opp, idx) => `
        <div class="opp-item">
          <div class="opp-num num">${idx + 1}</div>
          <div>
            <h5 class="opp-title">${esc(opp.title)}</h5>
            <p class="opp-desc">${esc(opp.description)}</p>
          </div>
        </div>`,
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 3, totalPages)}
</section>

<!-- ======================================================================
     PAGE 4: SEO — Google Organic Keyword Rankings Heatmap Matrix
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("03 · SEO", "Keyword Rankings (Google Organic Search)", data)}

  <div>
    <h3 class="section-heading">Position in Google organic results</h3>
    <p class="section-lead">Head-to-head Top-10 ranking matrix across ${kmRows.length} high-converting buyer keywords (${fmtNum(totalHeadVol)} monthly searches).</p>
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
            </th>`,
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
      <div class="num"><strong style="color:var(--p-primary-text);">${fmtNum(missedVol)} searches/mo</strong> currently captured by competitors</div>
    </div>
  </div>

  <!-- Key Conversion Takeaways -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">High-conversion ranking opportunities</h4>
        <p class="card-subtitle">Where targeted SEO investment converts existing competitor demand directly into enquiries.</p>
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
        </div>`,
        )
        .join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 4, totalPages)}
</section>

<!-- ======================================================================
     PAGE 5: SEO — Brand vs Non-Brand Benchmark & Topic Architecture
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("04 · SEO", "Organic Traffic Benchmark & Topic Architecture", data)}

  <div>
    <h3 class="section-heading">Brand vs non-brand benchmark &amp; topic strategy</h3>
    <p class="section-lead">Quantifying market search volume captured by competitors via non-branded queries, and structuring priority topic hubs across your site.</p>
  </div>

  <!-- Brand vs Non-Brand Market Benchmark -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Organic traffic split: branded vs non-branded</h4>
        <p class="card-subtitle">Monthly organic traffic comparison against direct local operators and adventure OTAs.</p>
      </div>
      <div class="engine-legend">
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.ink};"></span>Branded</span>
        <span class="engine-legend-item"><span class="legend-dot" style="background:${brand.palette.client};"></span>Non-branded (acquisition)</span>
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
          <div class="baseline-tile__sub">Market avg: 16% branded</div>
        </div>
        <div class="baseline-tile">
          <div class="baseline-tile__label">Non-Brand Visits / Mo</div>
          <div class="baseline-tile__val num" style="color:var(--p-crit-ink);">${fmtNum(data.trafficAndTopics.baseline.monthlyTrafficNonBrand)}</div>
          <div class="baseline-tile__sub">Local peer avg: 4,070/mo</div>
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

  <!-- Priority Topic Clusters & Keyword Density Allocation -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Priority non-brand topic clusters &amp; site allocation</h4>
        <p class="card-subtitle">Balanced keyword architecture aligning search volume, content allocation and commercial booking value.</p>
      </div>
      <span class="card-badge num">${totalTopicKws} KWs · ${fmtNum(totalTopicVol)} vol/mo</span>
    </div>

    <div style="display:flex;flex-direction:column;gap:5px;">
      <div class="alloc-bar">
        ${data.trafficAndTopics.topicClusters
          .map(
            (t, idx) => `
          <div style="width:${t.allocationPct}%; background:${brand.palette.topicRamp[idx % brand.palette.topicRamp.length]};" title="${esc(t.topic)}: ${t.allocationPct}%"></div>`,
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

  ${renderFooter(brand, data, 5, totalPages)}
</section>

<!-- ======================================================================
     PAGE 6: Combined Forecast — 6-12 Month Traffic Growth (SEO + AI Search)
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("05 · Forecast", "Traffic Growth Forecast (SEO + AI Search)", data)}

  <div>
    <h3 class="section-heading">6–12 month projected traffic growth</h3>
    <p class="section-lead">Conservative traffic ramp modelled from verified keyword search volume multiplied by achievable Top 5–10 CTR, plus incremental AI Search citations.</p>
  </div>

  <!-- Uniform, Baseline-Aligned 3-Card Milestone Strip -->
  <div class="kpi-grid kpi-grid--3">
    <div class="kpi-card">
      <div class="kpi-label">Current Baseline (M0)</div>
      <div class="kpi-value num">${fmtNum(data.forecast.baselineMonthly)} / mo</div>
      <div class="kpi-delta">9 Organic Search · 0 AI Search</div>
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

  <!-- Centerpiece Dual-Channel Growth Chart -->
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
          (p) => `
      <div class="phase-box">
        <div class="phase-box__kicker">${esc(p.kicker)}</div>
        <div class="phase-box__text">${esc(p.text)}</div>
      </div>`,
        )
        .join("")}
    </div>
  </div>

  <!-- Bottom Split: Formula & Commercial Impact -->
  <div class="forecast-bottom">
    <div class="card card--compact">
      <div>
        <h4 class="card-title">Forecast formula &amp; CTR assumptions</h4>
        <p class="card-subtitle">Transparent methodology grounded in achievable Top 5–10 positions.</p>
      </div>

      <div class="formula-box">
        <div class="formula-line num">SEO = ${fmtNum(data.forecast.assumptions.addressableVolume)} Vol × ${data.forecast.assumptions.targetTop10CoveragePct}% Scope (${fmtNum(addressableSub)}) × ${data.forecast.assumptions.blendedCtrPct.toFixed(1)}% CTR ≈ ${fmtNum(m12.organic)}/mo</div>
        <div style="font-size:8.8px;color:var(--p-ink-muted);">${esc(data.forecast.assumptions.aiCaptureNote)}</div>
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
              <td>${esc(t.position)}</td>
              <td class="right num">${esc(t.ctr)}</td>
              <td style="color:var(--p-ink-muted);">${esc(t.role)}</td>
            </tr>`,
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

  ${renderFooter(brand, data, 6, totalPages)}
</section>

<!-- ======================================================================
     PAGE 7: Technical Website Audit — Priority P1 & P2
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("06 · Technical", "Technical Website Audit (SEO & GEO Readiness)", data)}

  <div>
    <h3 class="section-heading">Technical website audit: priority action matrix</h3>
    <p class="section-lead">Streamlined severity breakdown of technical factors impacting Google crawling, Core Web Vitals and AI answer extraction.</p>
  </div>

  <!-- Executive Readiness Summary Card -->
  <div class="card card--compact">
    <div class="audit-hero">
      <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
        ${renderAuditGaugeSvg(data.technicalAudit.score, brand)}
        <span class="prio-tag sev--p1" style="margin-top:-2px;">${esc(data.technicalAudit.statusLabel)}</span>
      </div>
      <div>
        <h4 class="card-title" style="margin-bottom:4px;">How ready ${esc(data.meta.domain)} is for search and AI</h4>
        <p style="margin:0;font-size:10px;line-height:1.48;color:var(--p-ink);">${esc(data.technicalAudit.summary)}</p>
      </div>
      <div class="severity-counts">
        <div class="sev-chip sev--p1"><span class="sev-chip__num num">${p1Issues.length}</span><span class="sev-chip__label">Critical (P1)</span></div>
        <div class="sev-chip sev--p2"><span class="sev-chip__num num">${p2Issues.length}</span><span class="sev-chip__label">High (P2)</span></div>
        <div class="sev-chip sev--p3"><span class="sev-chip__num num">${p3Issues.length}</span><span class="sev-chip__label">Medium (P3)</span></div>
        <div class="sev-chip sev--pass"><span class="sev-chip__num num">${passedChecks.length}</span><span class="sev-chip__label">Passed</span></div>
      </div>
    </div>
  </div>

  <!-- P1 Critical Issues -->
  <div class="card card--compact">
    <div class="audit-group-title">
      <div class="audit-group-heading">
        <span class="prio-tag sev--p1">Priority 1 · Critical</span>
        <span>Resolve in Month 1 — direct blockers to Google rendering &amp; AI citations</span>
      </div>
    </div>
    <div class="audit-list">
      ${p1Issues.map(renderAuditIssueCard).join("")}
    </div>
  </div>

  <!-- P2 High Issues -->
  <div class="card card--compact">
    <div class="audit-group-title">
      <div class="audit-group-heading">
        <span class="prio-tag sev--p2">Priority 2 · High</span>
        <span>Resolve in Months 1–2 — strengthens AI discoverability &amp; page speed</span>
      </div>
    </div>
    <div class="audit-list">
      ${p2Issues.map(renderAuditIssueCard).join("")}
    </div>
  </div>

  ${renderFooter(brand, data, 7, totalPages)}
</section>

<!-- ======================================================================
     PAGE 8: Remaining Audit Items, Passed Foundations, 90-Day Roadmap & CTA
     ====================================================================== -->
<section class="page">
  ${renderRunningHeader("07 · Roadmap", "Audit Summary, 90-Day Roadmap & Next Steps", data)}

  <!-- P3 Medium Issues -->
  <div class="card card--compact">
    <div class="audit-group-title">
      <div class="audit-group-heading">
        <span class="prio-tag sev--p3">Priority 3 · Medium</span>
        <span>Optimise in Months 2–3 — reinforces topical authority &amp; crawl efficiency</span>
      </div>
    </div>
    <div class="audit-list">
      ${p3Issues.map(renderAuditIssueCard).join("")}
    </div>
  </div>

  <!-- Compact Passed Foundations Grid -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Verified technical foundations (${passedChecks.length} passed)</h4>
        <p class="card-subtitle">Healthy baseline controls already in place — no rework required.</p>
      </div>
    </div>
    <div class="passed-grid">
      ${passedChecks
        .map(
          (p) => `
        <div class="passed-tile">
          <span class="passed-check">✓</span>
          <div>
            <div class="passed-tile__title">${esc(p.title)}</div>
            <div class="passed-tile__desc">${esc(p.detail)}</div>
          </div>
        </div>`,
        )
        .join("")}
    </div>
  </div>

  <!-- 90-Day Implementation Roadmap -->
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Proposed execution roadmap</h4>
        <p class="card-subtitle">Sequenced delivery linking technical fixes, non-brand topic hubs and AI citation growth.</p>
      </div>
    </div>
    <div class="roadmap-grid">
      ${data.roadmap
        .map(
          (r) => `
        <div class="roadmap-card">
          <div class="roadmap-phase">
            <span>${esc(r.phase)}</span>
            <span>${esc(r.timeframe)}</span>
          </div>
          <h5 class="roadmap-title">${esc(r.title)}</h5>
          <ul class="roadmap-list">
            ${r.deliverables.map((d) => `<li>${esc(d)}</li>`).join("")}
          </ul>
        </div>`,
        )
        .join("")}
    </div>
  </div>

  <!-- Brand CTA Band -->
  <div class="cta-band">
    <div>
      <h4 class="cta-band__title">${esc(brand.ctaTitle)}</h4>
      <p class="cta-band__sub">${esc(brand.ctaSub)}</p>
    </div>
    <span class="cta-btn">${esc(brand.ctaButton)} ${arrowSvg}</span>
  </div>

  <!-- Methodology Note -->
  <div class="methodology-box">
    <strong>How this was measured.</strong> ${esc(data.methodology.text)}<br>
    <span style="display:inline-block;margin-top:3px;"><strong>Data &amp; analysis framework:</strong> ${esc(data.methodology.dataSourceCredit)} · Prepared by <strong>${esc(brand.name)}</strong>.</span>
  </div>

  ${renderFooter(brand, data, 8, totalPages)}
</section>`;
}

/** Render the V1 (8-page thematic) proposal for one agency from the reference data contract. */
export function renderProposalV1(agency: Agency, data: ProposalDataV1): RenderedProposal {
  const brand = BRANDS[agency];
  return {
    css: proposalCssV1(brand.key),
    html: buildBody(brand, data),
    bodyClass: brand.bodyClass,
  };
}
