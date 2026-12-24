/**
 * "Proposal · Thematic": GEO, then SEO, forecast, audit and roadmap, each on its own page. A page whose section has no
 * data is left out for clients, and the page and section numbers follow.
 */

import type { ProposalAuditIssue, ProposalData } from "@/lib/pitch/proposal/contract";
import type { Agency } from "@/lib/pitch/shared";
import { PAGE_CSS, scoped } from "./pageCss";
import { proposalCssV1 } from "./proposalCss";
import {
  answers,
  auditByPriority,
  auditHero,
  auditKey,
  brandBanner,
  brandFor,
  brandIcon,
  cardContext,
  citationsCard,
  closing,
  engineCard,
  esc,
  fmtNum,
  forecastBlocks,
  insightsCard,
  joined,
  kpiStrip,
  matrixCard,
  matrixTotals,
  needsData,
  opportunitiesCard,
  pageFooter,
  pageHeading,
  promptGapsCard,
  rankingCard,
  shareOfVoiceCard,
  takeaway,
  topicsCard,
  trafficCard,
  visibilityCard,
  type Card,
  type RenderedProposal,
  type RenderOptions,
} from "./parts";

const PRIORITY = {
  P1: { cls: "sev--p1", name: "P1 · Critical", tag: "Priority 1 · Critical", plan: "Resolve in Month 1: direct blockers to Google rendering & AI citations" },
  P2: { cls: "sev--p2", name: "P2 · High", tag: "Priority 2 · High", plan: "Resolve in Months 1–2: strengthens AI discoverability & page speed" },
  P3: { cls: "sev--p3", name: "P3 · Medium", tag: "Priority 3 · Medium", plan: "Optimise in Months 2–3: reinforces topical authority & crawl efficiency" },
} as const;

function issueCard(c: Card, issue: ProposalAuditIssue): string {
  const p = PRIORITY[issue.priority];
  const key = auditKey(issue);
  return `
    <div class="audit-item">
      <div class="audit-item__head">
        <div class="audit-item__left">
          <span class="prio-tag ${p.cls}">${p.name}</span>
          <span class="audit-item__title"${c.t(`${key}.title`, issue.title)}</span>
        </div>
        <span class="impact-tag">${esc(issue.impact)}</span>
      </div>
      <div class="audit-item__cols">
        <div class="audit-col">
          <div class="audit-col__label">Finding</div>
          <p class="audit-col__text"${c.t(`${key}.finding`, issue.finding)}</p>
        </div>
        <div class="audit-col audit-col--fix">
          <div class="audit-col__label">Recommended Fix</div>
          <p class="audit-col__text"${c.t(`${key}.fix`, issue.fix)}</p>
        </div>
      </div>
    </div>`;
}

function issueGroup(c: Card, priority: keyof typeof PRIORITY, issues: ProposalAuditIssue[]): string {
  if (!issues.length) return "";
  const p = PRIORITY[priority];
  return `
  <div class="card card--compact">
    <div class="audit-group-title">
      <div class="audit-group-heading">
        <span class="prio-tag ${p.cls}">${p.tag}</span>
        <span${c.own(`audit.${priority.toLowerCase()}`, p.plan)}</span>
      </div>
    </div>
    <div class="audit-list">${issues.map((i) => issueCard(c, i)).join("")}</div>
  </div>`;
}

function cover(c: Card): string {
  const { meta, executive, geoSnapshot: geo } = c.d;
  const n = answers(c.d);
  return `
  ${brandBanner(c, "SEO & GEO Growth Proposal")}
  <div class="hero-block">
    <div class="hero-kicker"${c.own("kicker", "Executive AI & Search Visibility")}</div>
    <div class="hero-title-row">
      ${brandIcon(meta.domain, meta.clientName, "hero", true)}
      <div>
        <h2 class="hero-title">${esc(meta.clientName)}: <span${c.own("title", meta.reportTitle)}</span></h2>
        <div class="hero-meta">${joined(meta.domain, meta.market, meta.industry)}</div>
      </div>
    </div>
    <p class="hero-summary"${c.t("summary", executive.summary ?? "")}</p>
  </div>
  ${kpiStrip(c)}
  ${takeaway(c, "Strategic takeaway:")}
  ${
    geo
      ? `
  ${pageHeading(c, "geo", "1. GEO visibility snapshot", `How often AI search engines recommend your brand versus competitors across ${meta.promptCount} unbranded buyer prompts.`)}
  ${visibilityCard(c, geo, "Visibility score", `Share of AI answers (${n.names}) that name each brand.`)}
  ${shareOfVoiceCard(c, geo, "Share of voice")}`
      : needsData(c, "geo")
  }`;
}

function rankingsPage(c: Card): string {
  const m = c.d.keywordMatrix;
  if (!m) return needsData(c, "rankings");
  const { volume } = matrixTotals(m);
  return `
  ${pageHeading(c, "matrix.page", "Position in Google organic results", `Head-to-head Top-10 ranking matrix across ${m.rows.length} buyer keywords${volume ? ` (${fmtNum(volume)} monthly searches)` : ""}.`)}
  ${matrixCard(c, m)}
  ${insightsCard(c, m, "High-conversion ranking opportunities", "Where targeted SEO investment converts existing competitor demand directly into enquiries.")}`;
}

function auditPage(c: Card): string {
  if (!c.d.technicalAudit) return needsData(c, "audit");
  const issues = auditByPriority(c.d);
  return `
  ${pageHeading(c, "audit.page", "Technical website audit: priority action matrix", "Severity breakdown of the technical factors affecting Google crawling, Core Web Vitals and AI answer extraction.")}
  ${auditHero(c, `How ready ${c.d.meta.domain || c.d.meta.clientName} is for search and AI`)}
  ${issueGroup(c, "P1", issues.p1)}
  ${issueGroup(c, "P2", issues.p2)}`;
}

function roadmapPage(c: Card): string {
  const { p3, passed } = auditByPriority(c.d);
  return `
  ${issueGroup(c, "P3", p3)}
  ${
    passed.length
      ? `
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title">Verified technical foundations (${passed.length} passed)</h4>
        <p class="card-subtitle"${c.own("passed.sub", "Healthy baseline controls already in place, no rework required.")}</p>
      </div>
    </div>
    <div class="passed-grid">
      ${passed
        .map(
          (p) => `
        <div class="passed-tile">
          <span class="passed-check">✓</span>
          <div>
            <div class="passed-tile__title"${c.t(`${auditKey(p)}.title`, p.title)}</div>
            <div class="passed-tile__desc"${c.t(`${auditKey(p)}.finding`, p.detail)}</div>
          </div>
        </div>`,
        )
        .join("")}
    </div>
  </div>`
      : ""
  }
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title"${c.own("roadmap.title", "Proposed execution roadmap")}</h4>
        <p class="card-subtitle"${c.own("roadmap.sub", "Sequenced delivery linking technical fixes, non-brand topic hubs and AI citation growth.")}</p>
      </div>
    </div>
    <div class="roadmap-grid">
      ${c.d.roadmap
        .map((r, i) => {
          const key = `roadmap.${i + 1}`;
          return `
        <div class="roadmap-card">
          <div class="roadmap-phase">
            <span${c.t(`${key}.phase`, r.phase)}</span>
            <span${c.t(`${key}.time`, r.timeframe)}</span>
          </div>
          <h5 class="roadmap-title"${c.t(`${key}.title`, r.title)}</h5>
          <ul class="roadmap-list">
            ${r.deliverables.map((d, j) => `<li${c.t(`${key}.item.${j + 1}`, d)}</li>`).join("")}
          </ul>
        </div>`;
        })
        .join("")}
    </div>
  </div>
  ${closing(c)}`;
}

function geoGapsPage(c: Card): string {
  const name = c.d.meta.clientName;
  return `
  ${pageHeading(c, "gaps.page", "Prompt coverage gaps & AI citation landscape", `Exact buyer prompts where ${name} is absent, the third-party domains AI engines rely on, and priority GEO actions.`)}
  ${promptGapsCard(c, "Query coverage gaps", `High-intent prompts where ${name} is missing or under-represented, and which brands AI recommends instead.`)}
  ${citationsCard(c, "Where AI gets its answers", "Domains cited most often across the AI answers.")}
  ${opportunitiesCard(c, "Priority GEO opportunities", "The highest-leverage actions to close prompt gaps and earn recurring AI recommendations.")}`;
}

export function renderProposalV1(agency: Agency, data: ProposalData, options: RenderOptions = {}): RenderedProposal {
  const brand = brandFor(agency);
  const c = cardContext("v1", brand, data, false, options);
  const { meta } = data;
  const shown = (section: unknown) => Boolean(section) || c.editable;
  const traffic = data.trafficAndTopics;

  const geo = data.geoSnapshot;
  const pages: Array<{ area: string; label: string; body: string }> = [
    ...(geo
      ? [
          {
            area: "GEO",
            label: "AI Visibility & Competitive Landscape",
            body: `
  ${pageHeading(c, "engines.page", "AI engine breakdown & competitor ranking", `Comparing brand presence across ${answers(data).namesProse} to expose where AI mentions are won.`)}
  ${engineCard(c, geo, "Visibility by engine", "Share of each AI engine's answers that name the brand.", 4)}
  ${rankingCard(c, geo, "AI mention opportunity:")}`,
          },
          { area: "GEO", label: "Prompt Gaps, Citations & GEO Opportunities", body: geoGapsPage(c) },
        ]
      : []),
    ...(shown(data.keywordMatrix) ? [{ area: "SEO", label: "Keyword Rankings (Google Organic Search)", body: rankingsPage(c) }] : []),
    ...(shown(traffic)
      ? [
          {
            area: "SEO",
            label: "Organic Traffic Benchmark & Topic Architecture",
            body: `
  ${pageHeading(c, "traffic.page", "Brand vs non-brand benchmark & topic strategy", "Quantifying the search demand competitors win through non-branded queries, and structuring priority topic hubs across your site.")}
  ${trafficCard(c, "Organic traffic split: branded vs non-branded", "Monthly organic visits, from searches with and without the brand's own name.", "Non-branded (acquisition)")}
  ${topicsCard(c, "Priority non-brand topic clusters & site allocation", "Keyword architecture aligning search volume, content allocation and commercial booking value.")}`,
          },
        ]
      : []),
    ...(shown(data.forecast)
      ? [
          {
            area: "Forecast",
            label: "Traffic Growth Forecast (SEO + AI Search)",
            body: data.forecast
              ? `
  ${pageHeading(c, "forecast.page", "6–12 month projected traffic growth", data.forecast.growth ? "Current organic traffic plus new visits from keywords the site doesn't rank for yet, in a conservative and an optimistic case." : "Conservative traffic ramp modelled from keyword search volume multiplied by achievable Top 5–10 CTR, plus incremental AI Search citations.")}
  ${forecastBlocks(c, data.forecast)}`
              : needsData(c, "forecast"),
          },
        ]
      : []),
    ...(shown(data.technicalAudit) ? [{ area: "Technical", label: "Technical Website Audit (SEO & GEO Readiness)", body: auditPage(c) }] : []),
    { area: "Roadmap", label: "Roadmap & Next Steps", body: roadmapPage(c) },
  ];

  const total = pages.length + 1;
  const footer = "Confidential SEO & GEO Proposal";
  const html = [
    `<section class="page">${cover(c)}${pageFooter(c, footer, 1, total)}</section>`,
    ...pages.map(
      (p, i) => `
<section class="page">
  <header class="running-header">
    <div class="running-header__left">
      <span class="section-tag">0${i + 1} · ${p.area}</span>
      <span class="running-header__title">${esc(p.label)}</span>
    </div>
    <div class="running-header__right" style="display:inline-flex;align-items:center;gap:6px;">
      ${brandIcon(meta.domain, meta.clientName, "sm", true)}
      <span>${joined(meta.clientName, meta.domain)}</span>
    </div>
  </header>
  ${p.body}
  ${pageFooter(c, footer, i + 2, total)}
</section>`,
    ),
  ].join("\n");
  return { css: scoped(proposalCssV1(brand.key)) + PAGE_CSS, html, bodyClass: `proposal-root ${brand.bodyClass}` };
}
