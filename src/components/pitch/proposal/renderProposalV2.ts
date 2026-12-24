/**
 * "Proposal · 4-Act": where you are, what we can do, what success looks like, how we deliver. An act whose data is
 * missing is left out for clients, and the act and page numbers follow.
 */

import type { ProposalData } from "@/lib/pitch/proposal/contract";
import type { Agency } from "@/lib/pitch/shared";
import { PAGE_CSS, scoped } from "./pageCss";
import { proposalCss } from "./proposalCss";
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
  columns,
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
  slug,
  takeaway,
  topicPillarsCard,
  topicsCard,
  topicTotals,
  trafficCard,
  visibilityCard,
  type Card,
  type RenderedProposal,
  type RenderOptions,
} from "./parts";

const OWN_BRAND: Parameters<typeof brandFor>[1] = {
  hop: { ctaSub: "Walk through this 12-month growth proposal and agree your Month-1 kick-off milestones with our hospitality SEO & GEO specialists." },
  artemis: {
    ctaSub: "Walk through this 12-month growth proposal and confirm your Phase-1 launch priorities in a focused strategy session.",
    palette: {
      seo: "#141414",
      seoFill: "rgba(20, 20, 20, 0.08)",
      comps: ["#141414", "#525252", "#808080", "#a8a8a8", "#cccbc9", "#e5e4e2"],
      chatgptBar: "#141414",
      grid: "#eceae8",
      ink: "#111111",
      muted: "#555555",
      topicRamp: ["#e1451d", "#141414", "#525252", "#8a8a8a", "#c2c0bd"],
    },
  },
};

type ActId = "audit" | "gaps" | "results" | "plan";
const ACTS: Array<{ id: ActId; label: string; part: string; title: string }> = [
  { id: "audit", label: "Audit & Overview", part: "Audit & Overview", title: "Here’s where you are today" },
  { id: "gaps", label: "Opportunities & Gaps", part: "Opportunities & Gaps", title: "Here’s what we can help you do" },
  { id: "results", label: "Projected Results", part: "Projected Results", title: "Here’s what success looks like" },
  { id: "plan", label: "Action Timeline", part: "Execution Timeline & Next Steps", title: "How we deliver results across every workstream" },
];

const listed = (parts: Array<string | false | null | undefined | 0>) => {
  const list = parts.filter((p): p is string => Boolean(p));
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : (list[0] ?? "");
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Page {
  act: ActId;
  gap: string;
  body: string;
}

function auditPage(c: Card): string {
  const { d } = c;
  const { p1, p2, p3, passed } = auditByPriority(d);
  return `
  ${pageHeading(c, "audit.page", "Technical website audit: prioritised readiness breakdown", `What is currently holding ${d.meta.domain || d.meta.clientName} back in Google crawling and AI answer extraction, ordered strictly by fix priority.`)}
  ${auditHero(c, "Technical SEO & GEO readiness diagnosis")}
  ${
    p1.length
      ? `
  <div class="card card--compact" style="padding:10px 13px;gap:6px;">
    <div class="audit-group-title" style="margin:0;">
      <div class="audit-group-heading" style="font-size:10.3px;">
        <span class="prio-tag sev--p1">Priority 1 · Critical</span>
        <span${c.own("audit.p1", "Month 1 blockers: resolve immediately to unlock Google rendering & AI citations")}</span>
      </div>
    </div>
    <div class="audit-compact-list">
      ${p1
        .map(
          (i) => `
        <div class="audit-compact-item">
          <div class="audit-compact-item__head">
            <div class="audit-item__left">
              <span class="prio-tag sev--p1">P1</span>
              <span class="audit-item__title" style="font-size:9.8px;"${c.t(`${auditKey(i)}.title`, i.title)}</span>
            </div>
            <span class="impact-tag">${esc(i.impact)}</span>
          </div>
          <div class="audit-compact-item__cols">
            <div class="audit-compact-col">
              <div class="audit-col__label" style="margin-bottom:2px;">Finding</div>
              <p${c.t(`${auditKey(i)}.finding`, i.finding)}</p>
            </div>
            <div class="audit-compact-col audit-compact-col--fix">
              <div class="audit-col__label" style="color:var(--p-primary-text);margin-bottom:2px;">Recommended Fix</div>
              <p${c.t(`${auditKey(i)}.fix`, i.fix)}</p>
            </div>
          </div>
        </div>`,
        )
        .join("")}
    </div>
  </div>`
      : ""
  }
  ${
    p2.length + p3.length
      ? `
  <div class="card card--compact" style="padding:10px 13px;gap:6px;">
    <div class="audit-group-title" style="margin:0;">
      <div class="audit-group-heading" style="font-size:10.3px;">
        <span class="prio-tag sev--p2">Priority 2 · High</span>
        <span class="prio-tag sev--p3">Priority 3 · Medium</span>
        <span${c.own("audit.p2", "Months 1–3 optimisations: speed, AI guidance & site hygiene")}</span>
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
        ${[...p2, ...p3]
          .map(
            (i) => `
            <tr>
              <td>
                <div style="display:flex;align-items:center;gap:5px;margin-bottom:2px;">
                  <span class="prio-tag ${i.priority === "P2" ? "sev--p2" : "sev--p3"}" style="font-size:7.4px;padding:1px 5px;">${i.priority}</span>
                  <strong style="font-size:9px;color:var(--p-ink);"${c.t(`${auditKey(i)}.title`, i.title)}</strong>
                </div>
              </td>
              <td><span class="impact-tag" style="font-size:7.3px;padding:1px 5px;">${esc(i.impact)}</span></td>
              <td style="color:var(--p-ink-muted);"${c.t(`${auditKey(i)}.finding`, i.finding)}</td>
              <td style="color:var(--p-ink);"${c.t(`${auditKey(i)}.fix`, i.fix)}</td>
            </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  </div>`
      : ""
  }
  ${
    passed.length
      ? `
  <div class="card card--compact" style="padding:9px 13px;gap:6px;">
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <h4 class="card-title" style="font-size:10.5px;">Verified technical foundations (${passed.length} passed)</h4>
      <span style="font-size:8.5px;color:var(--p-ink-muted);"${c.own("passed.sub", "Healthy baseline controls already working cleanly")}</span>
    </div>
    <div class="passed-4col">
      ${passed
        .map(
          (p) => `
        <div class="passed-mini">
          <div class="passed-mini__head"><span>✓</span><span${c.t(`${auditKey(p)}.title`, p.title)}</span></div>
          <div class="passed-mini__desc"${c.t(`${auditKey(p)}.finding`, p.detail)}</div>
        </div>`,
        )
        .join("")}
    </div>
  </div>`
      : ""
  }`;
}

function rankingsPage(c: Card): string {
  const m = c.d.keywordMatrix;
  if (!m) return needsData(c, "rankings");
  const { volume } = matrixTotals(m);
  return `
  ${pageHeading(c, "matrix.page", "High-converting Google keyword gaps vs competitors", `Head-to-head Top-10 ranking matrix across ${m.rows.length} buyer-intent keywords${volume ? ` (${fmtNum(volume)} monthly searches)` : ""} showing immediate Page-1 opportunities.`)}
  ${matrixCard(c, m)}
  ${insightsCard(c, m, "Where we capture page-1 demand first", "Actionable SEO plays converting existing search demand into direct enquiries.")}`;
}

function topicsPage(c: Card): string {
  const { topics, volume } = topicTotals(c.d);
  if (!topics) return needsData(c, "topics");
  return `
  ${pageHeading(c, "topics.page", "Non-brand topic architecture & keyword allocation", `How we structure ${topics} topic hub${topics === 1 ? "" : "s"} across ${c.d.meta.domain || "your site"} to capture ${fmtNum(volume)} monthly non-brand searches.`)}
  ${topicsCard(c, "Priority topic clusters & balanced site allocation", "Keyword groups prioritised by search volume, booking intent and commercial value.")}
  ${topicPillarsCard(c)}`;
}

function timelinePage(c: Card): string {
  const { phases, tracks, milestones } = c.d.plan.workstreamTimeline;
  return `
  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title"${c.own("timeline.title", "12-month multi-workstream execution plan")}</h4>
        <p class="card-subtitle"${c.own("timeline.sub", "Parallel actions across all growth workstreams from Month-1 foundation to Year-1 commercial scale.")}</p>
      </div>
    </div>
    <table class="timeline-table">
      <thead>
        <tr>
          <th style="width:112px;background:transparent;border:none;padding-left:2px;">
            <div class="timeline-th-phase">Workstream</div>
            <div class="timeline-th-focus">${tracks.length} Parallel Tracks</div>
          </th>
          ${phases
            .map(
              (p, i) => `
            <th>
              <div class="timeline-th-phase"${c.t(`time.${i + 1}.label`, p.label)}</div>
              <div class="timeline-th-range"${c.t(`time.${i + 1}.range`, p.range)}</div>
              <div class="timeline-th-focus"${c.t(`time.${i + 1}.focus`, p.focus)}</div>
            </th>`,
            )
            .join("")}
        </tr>
      </thead>
      <tbody>
        ${tracks
          .map(
            (tr, i) => `
          <tr>
            <td class="timeline-track-cell">
              <div class="timeline-track-name"${c.t(`track.${i + 1}.name`, tr.name)}</div>
              <span class="timeline-track-tag track-tag--${slug(tr.accent)}"${c.t(`track.${i + 1}.tag`, tr.tag)}</span>
            </td>
            ${tr.cells.map((text, j) => `<td class="timeline-action-cell"${c.t(`track.${i + 1}.cell.${j + 1}`, text)}</td>`).join("")}
          </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  </div>

  <div class="card card--compact">
    <div class="card-header">
      <div>
        <h4 class="card-title"${c.own("milestones.title", "Key delivery & performance checkpoints")}</h4>
        <p class="card-subtitle"${c.own("milestones.sub", "Measurable outcomes we review together at each milestone.")}</p>
      </div>
    </div>
    <div class="milestone-strip">
      ${milestones
        .map(
          (m, i) => `
        <div class="milestone-box">
          <div class="milestone-box__m"${c.t(`milestone.${i + 1}.month`, m.month)}</div>
          <div class="milestone-box__title num"${c.t(`milestone.${i + 1}.title`, m.title)}</div>
          <div class="milestone-box__detail"${c.t(`milestone.${i + 1}.detail`, m.detail)}</div>
        </div>`,
        )
        .join("")}
    </div>
  </div>
  ${closing(c)}`;
}

export function renderProposalV2(agency: Agency, data: ProposalData, options: RenderOptions = {}): RenderedProposal {
  const brand = brandFor(agency, OWN_BRAND);
  const c = cardContext("v2", brand, data, true, options);
  const { meta, plan } = data;
  const n = answers(data);
  const name = meta.clientName;
  const topics = topicTotals(data);
  const shown = (section: unknown) => Boolean(section) || c.editable;

  const geo = data.geoSnapshot;
  /** The sentence under each act's banner. */
  const opening: Record<ActId, string> = {
    audit: `Current baseline across ${listed([geo && `AI Search (${n.names.replace(" + ", " & ")})`, data.trafficAndTopics && "organic search traffic", data.technicalAudit && "technical site readiness"])}.`,
    gaps: `${capital(listed([geo && "closing high-intent AI prompt gaps", data.keywordMatrix && "winning Page-1 buyer keywords", topics.volume ? `capturing ${fmtNum(topics.volume)} monthly non-brand searches` : "earning recurring AI recommendations"]))}.`,
    results: "Conservative 6–12 month monthly traffic growth combining Google Organic Search (SEO) and AI Search (GEO) referrals.",
    plan: "A coordinated 12-month delivery schedule uniting Technical SEO, Content & Topic Hubs, GEO Citations and Conversion Tracking.",
  };

  const pages: Page[] = [
    ...(geo ? [{
      act: "audit" as const,
      gap: "11px",
      body: `
  ${visibilityCard(c, geo, "AI visibility score", `Share of the ${n.total} AI answers (${n.names}) to unbranded buyer prompts that name each brand.`)}
  ${shareOfVoiceCard(c, geo, "Share of voice in AI answers")}
  ${engineCard(c, geo, "Visibility by AI engine", `Your presence vs the top 3 leaders on ${n.namesProse}.`, 3)}`,
    }] : []),
    ...(shown(geo ?? data.trafficAndTopics) ? [{
      act: "audit" as const,
      gap: "12px",
      body: `
  ${pageHeading(c, "standing.page", data.trafficAndTopics ? (geo ? "Competitive baseline: AI Search & Google organic traffic" : "Google organic traffic baseline") : "Competitive baseline in AI Search", `How ${name} currently compares against competitors across ${geo && data.trafficAndTopics ? "both AI mentions and organic acquisition" : geo ? "AI mentions" : "organic acquisition"}.`)}
  ${geo ? rankingCard(c, geo, "AI mention gap:") : needsData(c, "geo")}
  ${trafficCard(c, "Organic traffic baseline: branded vs non-branded split", "Monthly Google organic visits, from searches with and without the brand's own name.", "Non-branded (new visitors)")}`,
    }] : []),
    ...(shown(data.technicalAudit) ? [{ act: "audit" as const, gap: "7.5px", body: data.technicalAudit ? auditPage(c) : needsData(c, "audit") }] : []),
    ...(geo ? [{
      act: "gaps" as const,
      gap: "11px",
      body: `
  ${promptGapsCard(c, "AI prompt coverage gaps", `Buyer prompts where ${name} is absent today and which brands AI engines recommend instead.`)}
  ${citationsCard(c, "Where AI gets its answers (citation targets)", "Domains cited most often across the AI answers, showing where we build brand authority.")}
  ${opportunitiesCard(c, "How we win recurring AI mentions for you", "")}`,
    }] : []),
    ...(shown(data.keywordMatrix) ? [{ act: "gaps" as const, gap: "12px", body: rankingsPage(c) }] : []),
    ...(shown(topics.topics) ? [{ act: "gaps" as const, gap: "13px", body: topicsPage(c) }] : []),
    ...(shown(data.forecast)
      ? [
          {
            act: "results" as const,
            gap: "11px",
            body: data.forecast ? forecastBlocks(c, data.forecast) : needsData(c, "forecast"),
          },
        ]
      : []),
    {
      act: "plan",
      gap: "12px",
      body: timelinePage(c),
    },
  ];

  const acts = ACTS.filter((a) => pages.some((p) => p.act === a.id)).map((a, i) => {
    const at = pages.flatMap((p, j) => (p.act === a.id ? [j + 2] : []));
    return { ...a, num: `0${i + 1}`, pages: at.length > 1 ? `Pages ${at[0]}–${at[at.length - 1]}` : `Page ${at[0]}` };
  });
  const total = pages.length + 1;
  const footer = "SEO & GEO Growth Proposal";
  // The three story pillars and the chapter list follow the acts that are in the document.
  const pillars = plan.pillars.map((p, i) => ({ ...p, id: ACTS[i].id })).filter((p) => acts.some((a) => a.id === p.id));
  const chapters = acts.flatMap((a) => {
    const ch = plan.chapters[ACTS.findIndex((x) => x.id === a.id)];
    return ch ? [{ ...a, title: ch.title, tagline: ch.tagline }] : [];
  });

  const cover = `
<section class="page" style="gap:15px;">
  ${brandBanner(c, "Growth Proposal · SEO & AI Search", "v2-cover-banner")}
  <div class="v2-cover-hero">
    <div class="hero-kicker"${c.own("kicker", "Prepared Proposal · Organic Search (SEO) & AI Search (GEO)")}</div>
    <h2 class="v2-cover-title"><span${c.own("title", plan.headline)}</span> for ${esc(name)}</h2>
    <p class="v2-cover-sub"${c.own("subtitle", plan.subheadline)}</p>
    <div class="v2-prepared-strip">
      <div class="v2-prepared-client">
        ${brandIcon(meta.domain, name, "", true)}
        <span>${joined(name, meta.domain)}</span>
      </div>
      <div>${joined(meta.market, meta.industry)}</div>
    </div>
  </div>

  <div>
    <h3 class="section-heading" style="margin-bottom:8px;"${c.own("pillars.heading", "Proposal executive summary")}</h3>
    <div class="pillar-grid"${columns(pillars.length, 3)}>
      ${pillars
        .map(
          (p) => `
        <div class="pillar-card">
          <div class="pillar-act"${c.own(`pillar.${p.id}.act`, p.act)}</div>
          <h4 class="pillar-title"${c.own(`pillar.${p.id}.title`, p.subtitle)}</h4>
          <div class="pillar-stat num"${c.own(`pillar.${p.id}.stat`, p.headlineStat)}</div>
          <p class="pillar-body"${c.own(`pillar.${p.id}.body`, p.body)}</p>
        </div>`,
        )
        .join("")}
    </div>
  </div>

  <div>
    <h3 class="section-heading" style="margin-bottom:8px;"${c.own("kpis.heading", "Key baseline & target metrics")}</h3>
    ${kpiStrip(c)}
  </div>

  ${takeaway(c, "Why act now:")}

  <div>
    <h3 class="section-heading" style="margin-bottom:8px;"${c.own("chapters.heading", "What this proposal covers")}</h3>
    <div class="chapter-map"${columns(chapters.length, 4)}>
      ${chapters
        .map(
          (ch) => `
        <div class="chapter-map__item">
          <div class="chapter-map__top">
            <span class="chapter-map__num num">Part ${ch.num}</span>
            <span class="chapter-map__pages">${ch.pages}</span>
          </div>
          <div class="chapter-map__title"${c.own(`chapter.${ch.id}.title`, ch.title)}</div>
          <div class="chapter-map__tag"${c.own(`chapter.${ch.id}.tag`, ch.tagline)}</div>
        </div>`,
        )
        .join("")}
    </div>
  </div>
  ${pageFooter(c, footer, 1, total)}
</section>`;

  const inner = pages.map((p, i) => {
    const at = acts.findIndex((a) => a.id === p.act);
    const act = acts[at];
    const opens = pages.findIndex((x) => x.act === p.act) === i;
    return `
<section class="page" style="gap:${p.gap};">
  <header class="act-header">
    <div class="act-stepper">
      ${acts.map((a, j) => `<span class="act-step ${j === at ? "act-step--active" : j < at ? "act-step--done" : ""}">${a.num} · ${esc(a.label)}</span>`).join(`<span class="act-step__sep">›</span>`)}
    </div>
    <div class="running-header__right" style="display:inline-flex;align-items:center;gap:6px;">
      ${brandIcon(meta.domain, name, "sm", true)}
      <span>${esc(name)}</span>
    </div>
  </header>
  ${
    opens
      ? `
  <div class="act-banner">
    <div class="act-banner__left">
      <span class="act-banner__num num">${act.num}</span>
      <div>
        <div class="act-banner__kicker">Part ${act.num} · ${esc(act.part)}</div>
        <h3 class="act-banner__title"${c.own(`act.${act.id}.title`, act.title)}</h3>
        <p class="act-banner__sub"${c.own(`act.${act.id}.sub`, opening[act.id])}</p>
      </div>
    </div>
    <span class="act-banner__pill">${act.pages}</span>
  </div>`
      : ""
  }
  ${p.body}
  ${pageFooter(c, footer, i + 2, total)}
</section>`;
  });

  return { css: scoped(proposalCss(brand.key)) + PAGE_CSS, html: [cover, ...inner].join("\n"), bodyClass: `proposal-root ${brand.bodyClass}` };
}
