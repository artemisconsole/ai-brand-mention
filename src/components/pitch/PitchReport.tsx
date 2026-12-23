"use client";

// The one-page GEO pitch (docs/seo-console-v2/PITCHING.md): the same report in the app and on its public link, in the
// agency's colours and Figtree, with the agency's logo, each site's and engine's favicon, and charts that draw
// themselves the first time they scroll into view. It prints to A4 (the "Download PDF" button opens the browser's
// Save as PDF), where every chart is shown complete.

import { useId, useState, type CSSProperties, type ReactNode } from "react";
import type { PitchDetail, KeywordRankings } from "@/lib/pitch/types";
import type { BrandScore, Gap } from "@/lib/pitch/metrics";
import { ENGINE_LABEL, type Engine } from "@/lib/pitch/shared";
import { THEMES, type PitchTheme } from "@/lib/pitch/themes";
import { pct, summarySentences } from "@/lib/pitch/summary";
import { figtree } from "./figtree";
import { ProposalCoverPage, ProposalThankYouPage } from "./ProposalPages";
import { Bar, BrandMark, Card, EngineMark, niceMax, v } from "./primitives";
import {
  CompetitorRankingSection,
  KeywordMatrixSection,
  TrafficTopicsSection,
  TrafficForecastSection,
  TechnicalAuditSection,
  ExecutiveBriefSection,
  ActStepper,
  PartOpenerBanner,
  WorkstreamTimelineSection,
  type BriefKpi,
} from "./sections";
import { buildProposalPlan } from "@/lib/pitch/proposalPlan";

/** "geo" is the one-page GEO visibility snapshot: measured AI answers only, no SEO, forecast or audit sections. */
export type ReportLayout = "geo" | "v1" | "v2";

const dateOf = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function colourMap(brands: BrandScore[], theme: PitchTheme): Map<string, string> {
  const m = new Map<string, string>();
  let i = 0;
  for (const b of brands) m.set(b.name, b.isTarget ? theme.you : (theme.series[i++] ?? theme.other));
  return m;
}

function VisibilityBars({ rows, colours }: { rows: BrandScore[]; colours: Map<string, string> }) {
  const max = niceMax(Math.max(0.01, ...rows.map((r) => r.visibility)));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  return (
    <div>
      <ul className="space-y-3.5">
        {rows.map((r, i) => (
          <li key={r.name} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <BrandMark name={r.name} domain={r.domain} favicon={r.favicon} colour={colours.get(r.name)!} />
              <span className={`truncate ${r.isTarget ? "font-semibold" : "text-[var(--pr-muted)]"}`} title={r.name}>
                {r.name}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="relative h-6 flex-1">
                <Bar width={`max(${(r.visibility / max) * 100}%, ${r.visibility > 0 ? 3 : 0}px)`} colour={colours.get(r.name)!} i={i} className="rounded-r-md" />
              </span>
              <span className={`w-12 text-right tabular-nums ${r.isTarget ? "font-semibold" : ""}`}>{pct(r.visibility)}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-2 grid grid-cols-[minmax(0,10rem)_1fr] gap-3 text-[11px] text-[var(--pr-muted)]">
        <span />
        <span className="mr-14 flex justify-between tabular-nums">
          {ticks.map((t) => (
            <span key={t}>{Math.round(t * 100)}%</span>
          ))}
        </span>
      </div>
    </div>
  );
}

function Donut({ slices, centre, label }: { slices: Array<{ name: string; value: number; colour: string }>; centre: string; label: string }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const r = 52;
  const c = 2 * Math.PI * r;
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((a, s) => a + (s.value / total) * c, 0));
  const maskId = `pr-donut-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 140 140" className="h-40 w-40 shrink-0" role="img" aria-label={`${label}: ${centre}`}>
      <defs>
        {/* Sweeps the ring in, clockwise from the top, when the card comes into view. */}
        <mask id={maskId}>
          <circle cx="70" cy="70" r={r} fill="none" stroke="#fff" strokeWidth="24" strokeDasharray={`${c} ${c}`} className="pr-sweep" style={{ "--pr-c": `${c}px` } as CSSProperties} transform="rotate(-90 70 70)" />
        </mask>
      </defs>
      <g transform="rotate(-90 70 70)" mask={`url(#${maskId})`}>
        {slices.map((s, i) => {
          const len = (s.value / total) * c;
          return <circle key={s.name} cx="70" cy="70" r={r} fill="none" stroke={s.colour} strokeWidth="22" strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-starts[i]} className="pr-ink" />;
        })}
      </g>
      <text x="70" y="68" textAnchor="middle" className="fill-current" style={{ fontSize: 20, fontWeight: 600 }}>
        {centre}
      </text>
      <text x="70" y="86" textAnchor="middle" style={{ fontSize: 9, fill: v("muted") }}>
        {label}
      </text>
    </svg>
  );
}

function EngineBars({ rows, theme, answered, colours }: { rows: BrandScore[]; theme: PitchTheme; answered: Record<Engine, number>; colours: Map<string, string> }) {
  const max = niceMax(Math.max(0.01, ...rows.flatMap((r) => [r.byEngine.chatgpt, r.byEngine.google_ai])));
  const engines: Array<{ e: Engine; colour: string }> = [
    { e: "chatgpt", colour: theme.chatgpt },
    { e: "google_ai", colour: theme.googleAi },
  ];
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-[var(--pr-muted)]">
        {engines.map(({ e, colour }) => (
          <span key={e} className="flex items-center gap-1.5">
            <span className="pr-ink inline-block h-2.5 w-2.5 rounded-sm" style={{ background: colour }} />
            <EngineMark engine={e} />
            {ENGINE_LABEL[e]} ({answered[e]} answers)
          </span>
        ))}
      </div>
      <ul className="space-y-4">
        {rows.map((r, i) => (
          <li key={r.name} className="text-[13px]">
            <span className="flex min-w-0 items-center gap-2">
              <BrandMark name={r.name} domain={r.domain} favicon={r.favicon} colour={colours.get(r.name) ?? theme.other} size={16} />
              <span className={`truncate ${r.isTarget ? "font-semibold" : "text-[var(--pr-muted)]"}`}>{r.name}</span>
            </span>
            {engines.map(({ e, colour }, j) => (
              <span key={e} className="mt-1 flex items-center gap-2">
                <span className="relative h-2.5 flex-1">
                  <Bar width={answered[e] ? `max(${(r.byEngine[e] / max) * 100}%, ${r.byEngine[e] > 0 ? 2 : 0}px)` : "0"} colour={colour} i={i * 2 + j} className="rounded-r" />
                </span>
                <span className="w-12 text-right text-xs tabular-nums">{answered[e] ? pct(r.byEngine[e]) : "–"}</span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EngineChip({ engine, state }: { engine: Engine; state: Gap["engines"][number]["state"] }) {
  const label = engine === "chatgpt" ? "ChatGPT" : "Google AI";
  const text = state === "named" ? "named" : state === "not-named" ? "not named" : engine === "google_ai" ? "no overview" : "no answer";
  const cls =
    state === "named"
      ? "border-[var(--pr-you)] text-[var(--pr-you)]"
      : state === "not-named"
        ? "border-[var(--pr-ink)] text-[var(--pr-ink)]"
        : "border-dashed border-[var(--pr-line)] text-[var(--pr-muted)]";
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] ${cls}`} title={`${ENGINE_LABEL[engine]}: ${text}`}>
      <EngineMark engine={engine} size={12} off={state !== "named"} />
      {label} {state === "named" ? "✓" : state === "not-named" ? "✕" : "–"}
    </span>
  );
}

type PromptView = "gap" | "all";

/** The prompt table: "GAP" (where the prospect is named least) or "All Prompts" (every prompt, in the order asked). */
function PromptTable({ pitch, gaps, all, colours, theme }: { pitch: PitchDetail; gaps: Gap[]; all: Gap[] | null; colours: Map<string, string>; theme: PitchTheme }) {
  const [view, setView] = useState<PromptView>(gaps.length ? "gap" : "all");
  const rows = view === "all" && all ? all : gaps;
  const brand = pitch.brandName;
  const toggle = all ? (
    <div className="pr-noprint inline-flex rounded-full border border-[var(--pr-line)] p-0.5 text-xs" role="radiogroup" aria-label="Prompts shown">
      {(
        [
          ["gap", `GAP (${gaps.length})`],
          ["all", `All Prompts (${all.length})`],
        ] as Array<[PromptView, string]>
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={view === id}
          onClick={() => setView(id)}
          className="rounded-full px-3 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pr-you)]"
          style={view === id ? { background: theme.you, color: theme.onYou } : { color: theme.muted }}
        >
          {label}
        </button>
      ))}
    </div>
  ) : null;
  return (
    <Card
      title={view === "all" ? "All prompts" : "Query coverage gaps"}
      note={
        view === "all"
          ? `Every prompt asked, in order, and who each engine named. Coverage = share of engines with an answer that name ${brand}.`
          : `Prompts where ${brand} is named least, and who is named instead. Coverage = share of engines with an answer that name ${brand}.`
      }
      actions={toggle}
    >
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-xs text-[var(--pr-muted)]">
            {view === "all" && <th className="w-7 pb-2 font-medium">#</th>}
            <th className="pb-2 font-medium">Query</th>
            <th className="pb-2 font-medium">Engines</th>
            <th className="pb-2 font-medium">{view === "all" ? "Others named" : "Named instead"}</th>
            <th className="pb-2 text-right font-medium">Coverage</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g.idx} className={`pr-keep border-t border-[var(--pr-line)] align-middle ${view === "all" && g.coverage === 1 ? "bg-[var(--pr-soft)]" : ""}`}>
              {view === "all" && <td className="py-3.5 pr-2 tabular-nums text-[var(--pr-muted)]">{g.idx + 1}</td>}
              <td className="py-3.5 pr-3">{g.prompt}</td>
              <td className="py-3.5 pr-3">
                <span className="flex flex-col gap-1">
                  {g.engines.map((e) => (
                    <EngineChip key={e.engine} engine={e.engine} state={e.state} />
                  ))}
                </span>
              </td>
              <td className="py-3.5 pr-3">
                {g.named.length ? (
                  <span className="flex items-center gap-1" title={g.named.map((n) => n.name).join(", ")}>
                    {g.named.map((n) => (
                      <BrandMark key={n.name} name={n.name} domain={n.domain} favicon={n.favicon} colour={colours.get(n.name) ?? theme.other} size={22} />
                    ))}
                    {g.more > 0 && <span className="text-xs text-[var(--pr-muted)]">+{g.more}</span>}
                  </span>
                ) : (
                  <span className="text-[var(--pr-muted)]">–</span>
                )}
              </td>
              <td className="py-3.5 text-right font-semibold tabular-nums" style={g.coverage === 1 ? { color: theme.you } : undefined}>
                {g.coverage < 0 ? <span className="font-normal text-[var(--pr-muted)]">no answer</span> : `${Math.round(g.coverage * 100)}%`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function AgencyLogo({ theme }: { theme: PitchTheme }) {
  if (theme.agency === "artemis") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/brand/artemis-digital-white.png" alt="Artemis Digital" width={151} height={52} style={{ height: 52, width: "auto" }} />;
  }
  // The HOP wordmark in white, from the logo square: the band is the square's HOP Blue.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/heads-on-pillows-wordmark-white.png" alt="Heads On Pillows" width={102} height={44} style={{ height: 44, width: "auto" }} />;
}

/** Google organic (SEO) keyword ranking leaderboard, alongside the GEO visibility. */
function KeywordRankingsSection({ rankings, colours, theme }: { rankings: KeywordRankings; colours: Map<string, string>; theme: PitchTheme }) {
  const n = rankings.keywords.length;
  const pos = (p: number | null) => (p == null ? <span className="text-[var(--pr-muted)]">–</span> : `#${p}`);
  return (
    <>
      <h2 className="text-lg font-semibold">Keyword rankings (Google SEO)</h2>
      <Card
        title="Who ranks for the service keywords"
        note={`Google organic ranking across ${n} buyer keyword${n === 1 ? "" : "s"} (top ${rankings.depth} results scanned): ${rankings.keywords.slice(0, 6).map((k) => `“${k}”`).join(", ")}${rankings.keywords.length > 6 ? "…" : ""}.`}
      >
        <table className="w-full text-[13px]">
          <thead>
            <tr className="text-left text-xs text-[var(--pr-muted)]">
              <th className="w-8 pb-2 font-medium">#</th>
              <th className="pb-2 font-medium">Site</th>
              <th className="pb-2 text-right font-medium">Keywords</th>
              <th className="pb-2 text-right font-medium">Top 10</th>
              <th className="pb-2 text-right font-medium">Best</th>
              <th className="pb-2 pl-3 text-right font-medium">Avg pos</th>
            </tr>
          </thead>
          <tbody>
            {rankings.rows.map((r, i) => (
              <tr key={r.domain} className={`border-t border-[var(--pr-line)] ${r.isTarget ? "bg-[var(--pr-soft)] font-semibold" : ""}`}>
                <td className="py-3.5 tabular-nums text-[var(--pr-muted)]">{i + 1}</td>
                <td className="py-3.5">
                  <span className="flex items-center gap-2">
                    <BrandMark name={r.name} domain={r.domain} colour={colours.get(r.name) ?? theme.other} />
                    <span className="truncate">{r.name}</span>
                    {r.isTarget ? (
                      <span className="rounded-full bg-[var(--pr-paper)] px-2 py-0.5 text-[10px] font-medium text-[var(--pr-muted)]">You</span>
                    ) : r.isCompetitor ? (
                      <span className="rounded-full border border-[var(--pr-line)] px-2 py-0.5 text-[10px] font-medium text-[var(--pr-muted)]">Competitor</span>
                    ) : null}
                  </span>
                </td>
                <td className="py-3.5 text-right tabular-nums">
                  {r.keywordsRanked}/{n}
                </td>
                <td className="py-3.5 text-right tabular-nums">{r.top10 || <span className="text-[var(--pr-muted)]">–</span>}</td>
                <td className="py-3.5 text-right tabular-nums" style={r.bestPosition != null && r.bestPosition <= 3 ? { color: theme.you } : undefined}>
                  {pos(r.bestPosition)}
                </td>
                <td className="py-3.5 pl-3 text-right tabular-nums">{r.avgPosition != null ? r.avgPosition : <span className="text-[var(--pr-muted)]">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

export function PitchReport({ pitch, actions, layout = "v1" }: { pitch: PitchDetail; actions?: ReactNode; layout?: ReportLayout }) {
  const report = pitch.report;
  if (!report) return null;
  const theme = THEMES[pitch.agency];
  const m = report.metrics;
  const colours = colourMap(m.brands, theme);
  const date = dateOf(report.finishedAt);
  const countries = (pitch.profile.countries ?? [pitch.profile.market.location]).join(", ");
  // V2 4-Act proposal plan: use the explicit one if provided, else derive it deterministically from the facts.
  const plan = layout === "v2" ? (pitch.proposalPlan ?? buildProposalPlan(pitch)) : pitch.proposalPlan ?? null;
  const coverSubheadline =
    plan?.subheadline ||
    pitch.proposalPlan?.subheadline ||
    `A plan to grow ${pitch.brandName}'s visibility across organic search (SEO) and AI search (GEO), and turn that demand into enquiries.`;

  // V2 executive-brief KPI strip + "why act now", all derived from the computed facts.
  const fc = pitch.forecast;
  const fcM12 = fc?.months[fc.months.length - 1];
  const demand = pitch.trafficAndTopics?.baseline.totalAddressableDemand ?? 0;
  const briefKpis: BriefKpi[] = [
    { value: pct(m.target.visibility), label: "AI search visibility" },
    { value: demand ? `${Math.round(demand).toLocaleString("en-US")}` : "—", label: "Untapped searches/mo" },
    { value: fcM12 ? `${Math.round(fcM12.organic + fcM12.aiSearch).toLocaleString("en-US")}` : "—", label: "Projected visits/mo (M12)" },
    { value: fc ? `~${fc.commercialImpact.month12Enquiries}` : "—", label: "Enquiries/mo (M12)" },
  ];
  const leaderName = m.brands[0]?.isTarget ? null : m.brands[0]?.name;
  const whyActNow = `${leaderName ? `${leaderName} and other competitors are already named by the AI engines and rank for the buyer keywords you don't. ` : ""}Every month without the technical fixes, topic hubs and AI-citation work is non-brand demand compounding to them, not ${pitch.brandName}. Starting now captures it while the AI-search landscape is still forming.`;
  const top = m.brands.slice(0, 6);
  const chartRows = top.some((b) => b.isTarget) ? top : [...top.slice(0, 5), m.target];
  const engineRows = (chartRows.length > 5 ? [...chartRows.filter((b) => !b.isTarget).slice(0, 4), m.target] : chartRows).sort((a, b) => b.mentions - a.mentions);
  const others = m.brands.filter((b) => !chartRows.includes(b)).reduce((a, b) => a + b.shareOfVoice, 0);
  const slices = [
    ...chartRows.map((b) => ({ name: b.name, value: b.shareOfVoice, colour: colours.get(b.name)!, domain: b.domain as string | null | undefined, favicon: b.favicon as string | null | undefined })),
    ...(others > 0 ? [{ name: "Others", value: others, colour: theme.other, domain: undefined, favicon: undefined }] : []),
  ];
  const table = m.brands.slice(0, 10);
  if (!table.some((b) => b.isTarget)) table.push(m.target);
  // Shared content blocks, used by both the V1 continuous layout and the V2 4-Act layout.
  const summaryInsight = (
    <>
      <p className="whitespace-pre-line text-[15px] leading-relaxed">{report.summary || summarySentences(m, countries, date)}</p>
      {report.insight.insight && (
        <div className="mt-4 flex gap-3 rounded-xl bg-[var(--pr-soft)] p-4 text-[14px] leading-relaxed">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke={theme.you} strokeWidth="1.6" aria-hidden>
            <path d="M7.5 15h5M8 17.5h4M10 2.5a5.5 5.5 0 0 0-3.2 10c.5.4.7.9.7 1.5h5c0-.6.2-1.1.7-1.5A5.5 5.5 0 0 0 10 2.5z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p>{report.insight.insight}</p>
        </div>
      )}
    </>
  );
  const geoSnapshot = (
    <>
      <Card title="Visibility score" note="Share of AI answers that name each brand.">
        <p className="-mt-1 mb-4 text-[32px] font-semibold tabular-nums tracking-[-0.01em]">{pct(m.target.visibility)}</p>
        <VisibilityBars rows={chartRows} colours={colours} />
      </Card>
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Share of voice" note="Each brand's share of all brand mentions in the answers.">
          <div className="flex flex-wrap items-center gap-5">
            <Donut slices={slices} centre={pct(m.target.shareOfVoice)} label="Share of voice" />
            <ul className="min-w-0 flex-1 space-y-2 text-[13px]">
              {slices.map((s) => (
                <li key={s.name} className="flex items-center gap-2">
                  <span className="pr-ink inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.colour }} />
                  {s.domain !== undefined && <BrandMark name={s.name} domain={s.domain} favicon={s.favicon} colour={s.colour} size={16} />}
                  <span className={`min-w-0 flex-1 truncate ${s.name === m.target.name ? "font-semibold" : ""}`}>{s.name}</span>
                  <span className="tabular-nums">{pct(s.value)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="Visibility by engine" note="Share of each engine's answers that name the brand.">
          <EngineBars rows={engineRows} theme={theme} answered={m.answered} colours={colours} />
        </Card>
      </div>
    </>
  );
  const promptGaps =
    m.gaps.length > 0 || (m.allPrompts?.length ?? 0) > 0 ? (
      <>
        <h2 className="text-lg font-semibold">Prompt and model gaps</h2>
        <PromptTable pitch={pitch} gaps={m.gaps} all={m.allPrompts ?? null} colours={colours} theme={theme} />
      </>
    ) : null;
  const oppsSources = (
    <div className="grid gap-6 md:grid-cols-2">
      {report.insight.opportunities.length > 0 && (
        <Card title="Opportunities">
          <ol className="space-y-3 text-[13px] leading-relaxed">
            {report.insight.opportunities.map((o, i) => (
              <li key={i} className="flex gap-3">
                <span className="pr-ink flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold" style={{ background: theme.you, color: theme.onYou }}>
                  {i + 1}
                </span>
                <span>{o}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}
      {report.topSources.length > 0 && (
        <Card title="Where AI gets its answers" note="Sites cited most often across the answers.">
          <ul className="space-y-2 text-[13px]">
            {report.topSources.map((s) => (
              <li key={s.domain} className="flex items-center gap-2">
                <BrandMark name={s.domain} domain={s.domain} colour={theme.other} size={18} />
                <span className="min-w-0 flex-1 truncate">{s.domain}</span>
                <span className="tabular-nums text-[var(--pr-muted)]">{s.count} answers</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
  const keywordMatrixBlock = pitch.keywordMatrix && pitch.keywordMatrix.rows.length > 0 ? <KeywordMatrixSection matrix={pitch.keywordMatrix} theme={theme} /> : null;
  const keywordRankingsBlock = pitch.keywordRankings && pitch.keywordRankings.rows.length > 0 ? <KeywordRankingsSection rankings={pitch.keywordRankings} colours={colours} theme={theme} /> : null;
  const trafficTopicsBlock = pitch.trafficAndTopics ? <TrafficTopicsSection data={pitch.trafficAndTopics} theme={theme} /> : null;
  const forecastBlock = pitch.forecast ? <TrafficForecastSection forecast={pitch.forecast} theme={theme} /> : null;
  const techAuditBlock = pitch.techAudit && pitch.techAudit.checks.length > 0 ? <TechnicalAuditSection audit={pitch.techAudit} theme={theme} /> : null;
  const competitorRankingBlock = <CompetitorRankingSection brands={table} target={m.target} colours={colours} answered={m.answered} theme={theme} />;

  // V2 4-Act proposal body (built only when a plan is available, i.e. in the V2 layout).
  const v2Body = plan ? (
    <>
      <div>
        <ExecutiveBriefSection plan={plan} kpis={briefKpis} whyActNow={whyActNow} theme={theme} />
      </div>

      <div className="pr-actbreak space-y-6">
        <ActStepper chapters={plan.chapters} active={1} theme={theme} />
        <PartOpenerBanner num="01" title="Audit & Overview" tagline="Here’s where you are" theme={theme} />
        <div className="pr-keep">{summaryInsight}</div>
        {geoSnapshot}
        {competitorRankingBlock}
        {techAuditBlock}
      </div>

      <div className="pr-actbreak space-y-6">
        <ActStepper chapters={plan.chapters} active={2} theme={theme} />
        <PartOpenerBanner num="02" title="Opportunities & Gaps" tagline="What we can help you do" theme={theme} />
        {keywordMatrixBlock}
        {keywordRankingsBlock}
        {promptGaps}
        {oppsSources}
        {trafficTopicsBlock}
      </div>

      <div className="pr-actbreak space-y-6">
        <ActStepper chapters={plan.chapters} active={3} theme={theme} />
        <PartOpenerBanner num="03" title="Projected Results" tagline="What success looks like" theme={theme} />
        {forecastBlock ?? <p className="text-[13px] text-[var(--pr-muted)]">A traffic baseline is needed to generate the 12-month forecast.</p>}
      </div>

      <div className="pr-actbreak space-y-6">
        <ActStepper chapters={plan.chapters} active={4} theme={theme} />
        <PartOpenerBanner num="04" title="Action Timeline" tagline="How we deliver together" theme={theme} />
        {plan.workstreamTimeline ? <WorkstreamTimelineSection timeline={plan.workstreamTimeline} theme={theme} /> : null}
      </div>
    </>
  ) : null;

  const style = {
    "--pr-you": theme.you,
    "--pr-ink": theme.ink,
    "--pr-muted": theme.muted,
    "--pr-line": theme.line,
    "--pr-soft": theme.soft,
    "--pr-paper": theme.paper,
    color: theme.ink,
    background: theme.soft,
    fontFamily: "var(--font-figtree), ui-sans-serif, system-ui, sans-serif",
  } as CSSProperties;

  return (
    <div className={`${figtree.variable} pr-root`} style={style}>
      <style>{`
        .pr-root { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .pr-grow { transform: scaleX(0); transform-origin: left center; transition: transform 900ms cubic-bezier(.2,.8,.2,1) var(--pr-delay, 0ms); }
        .pr-in .pr-grow { transform: scaleX(1); }
        .pr-sweep { stroke-dashoffset: var(--pr-c); transition: stroke-dashoffset 1200ms cubic-bezier(.3,.7,.2,1) 150ms; }
        .pr-in .pr-sweep { stroke-dashoffset: 0; }
        @media (prefers-reduced-motion: reduce) {
          .pr-grow, .pr-sweep { transition: none; }
        }
        .pr-ink { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .pr-frame { width: 100%; border-collapse: collapse; }
        /* Direct children only: the report's own tables sit inside this frame and keep their headers and padding. */
        .pr-frame > * > tr > td { padding: 0; }
        .pr-frame > thead, .pr-frame > tfoot { display: none; }
        @media print {
          /* Margin 0 stops the browser printing its date, page title and address on each page; the frame's repeating
             header and footer rows give every page its top and bottom margin instead, the root its side margins. */
          @page { size: A4; margin: 0; }
          html, body { background: #fff !important; }
          body * { visibility: hidden; }
          .pr-root, .pr-root * { visibility: visible; }
          .pr-root { position: absolute; left: 0; top: 0; width: 100%; box-sizing: border-box; padding: 0 10mm; }
          .pr-frame > thead { display: table-header-group; }
          .pr-frame > tfoot { display: table-footer-group; }
          .pr-noprint { display: none !important; }
          .pr-card, .pr-keep { break-inside: avoid; }
          .pr-root { background: #fff !important; }
          .pr-sheet { box-shadow: none !important; border: 0 !important; max-width: none !important; margin: 0 !important; zoom: 0.8; }
          .pr-root h2 { break-after: avoid; }
          .pr-grow { transform: none !important; transition: none !important; }
          .pr-sweep { stroke-dashoffset: 0 !important; transition: none !important; }
          /* Full-bleed brand pages: cancel the root's 10mm side padding, fill the A4 page, no card chrome. */
          .pr-page { margin: 0 -10mm !important; max-width: none !important; border-radius: 0 !important; aspect-ratio: auto !important;
                     height: 296mm; box-sizing: border-box; padding: 22mm 20mm !important; overflow: hidden;
                     -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .pr-cover { break-after: page; }
          .pr-thankyou { break-before: page; }
          /* V2: each act (Part 01-04) starts on a fresh A4 page. */
          .pr-actbreak { break-before: page; }
        }
      `}</style>
      {actions && <div className="pr-noprint mx-auto flex max-w-[880px] flex-wrap items-center justify-end gap-2 px-4 pt-4">{actions}</div>}
      {layout === "geo" ? null : <ProposalCoverPage
        theme={theme}
        logo={<AgencyLogo theme={theme} />}
        clientName={pitch.brandName}
        clientDomain={pitch.domain}
        market={countries}
        industry={pitch.profile.category}
        subheadline={coverSubheadline}
        date={date}
      />}
      <table className="pr-frame">
        <thead aria-hidden>
          <tr>
            <td style={{ height: "10mm" }} />
          </tr>
        </thead>
        <tfoot aria-hidden>
          <tr>
            <td style={{ height: "10mm" }} />
          </tr>
        </tfoot>
        <tbody>
          <tr>
            <td>
            <article className="pr-sheet mx-auto my-4 max-w-[880px] overflow-hidden rounded-2xl bg-[var(--pr-paper)] shadow-[0_1px_2px_rgba(0,0,0,.05)]">
              <header className={`pr-ink flex items-center justify-between gap-4 px-8 py-4`} style={{ background: theme.band, color: theme.onBand }}>
                <AgencyLogo theme={theme} />
                <span className="text-right text-xs leading-snug opacity-90">
                  {layout === "v2" ? "SEO & GEO Growth Proposal" : "AI visibility snapshot"}
                  <br />
                  {date}
                </span>
              </header>

              <div className="space-y-6 px-8 py-7">
                {layout === "v2" ? v2Body : (
                <>
                <div className="pr-keep">
                  <p className="text-sm font-semibold text-[var(--pr-you)]">Executive AI visibility</p>
                  <h1 className="mt-1 flex items-center gap-3 text-[28px] font-bold leading-tight tracking-[-0.01em]">
                    <BrandMark name={pitch.brandName} domain={pitch.domain} favicon={m.target.favicon} colour={theme.you} size={32} />
                    <span>{pitch.brandName}: GEO visibility snapshot</span>
                  </h1>
                  <p className="mt-1 text-xs text-[var(--pr-muted)]">
                    {[pitch.domain, countries, pitch.profile.category].filter(Boolean).join(" · ")}
                  </p>
                  <hr className="my-4 border-[var(--pr-line)]" />
                  <p className="whitespace-pre-line text-[15px] leading-relaxed">{report.summary || summarySentences(m, countries, date)}</p>
                  {report.insight.insight && (
                    <div className="mt-4 flex gap-3 rounded-xl bg-[var(--pr-soft)] p-4 text-[14px] leading-relaxed">
                      <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke={theme.you} strokeWidth="1.6" aria-hidden>
                        <path d="M7.5 15h5M8 17.5h4M10 2.5a5.5 5.5 0 0 0-3.2 10c.5.4.7.9.7 1.5h5c0-.6.2-1.1.7-1.5A5.5 5.5 0 0 0 10 2.5z" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <p>{report.insight.insight}</p>
                    </div>
                  )}
                </div>

                <h2 className="text-lg font-semibold">Executive snapshot</h2>
                <Card title="Visibility score" note="Share of AI answers that name each brand.">
                  <p className="-mt-1 mb-4 text-[32px] font-semibold tabular-nums tracking-[-0.01em]">{pct(m.target.visibility)}</p>
                  <VisibilityBars rows={chartRows} colours={colours} />
                </Card>

                <div className="grid gap-6 md:grid-cols-2">
                  <Card title="Share of voice" note="Each brand's share of all brand mentions in the answers.">
                    <div className="flex flex-wrap items-center gap-5">
                      <Donut slices={slices} centre={pct(m.target.shareOfVoice)} label="Share of voice" />
                      <ul className="min-w-0 flex-1 space-y-2 text-[13px]">
                        {slices.map((s) => (
                          <li key={s.name} className="flex items-center gap-2">
                            <span className="pr-ink inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.colour }} />
                            {s.domain !== undefined && <BrandMark name={s.name} domain={s.domain} favicon={s.favicon} colour={s.colour} size={16} />}
                            <span className={`min-w-0 flex-1 truncate ${s.name === m.target.name ? "font-semibold" : ""}`}>{s.name}</span>
                            <span className="tabular-nums">{pct(s.value)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Card>
                  <Card title="Visibility by engine" note="Share of each engine's answers that name the brand.">
                    <EngineBars rows={engineRows} theme={theme} answered={m.answered} colours={colours} />
                  </Card>
                </div>

                <CompetitorRankingSection brands={table} target={m.target} colours={colours} answered={m.answered} theme={theme} />

                {layout !== "geo" && pitch.keywordRankings && pitch.keywordRankings.rows.length > 0 ? (
                  <KeywordRankingsSection rankings={pitch.keywordRankings} colours={colours} theme={theme} />
                ) : null}

                {layout !== "geo" && pitch.keywordMatrix && pitch.keywordMatrix.rows.length > 0 ? <KeywordMatrixSection matrix={pitch.keywordMatrix} theme={theme} /> : null}

                {(m.gaps.length > 0 || (m.allPrompts?.length ?? 0) > 0) && (
                  <>
                    <h2 className="text-lg font-semibold">Prompt and model gaps</h2>
                    <PromptTable pitch={pitch} gaps={m.gaps} all={m.allPrompts ?? null} colours={colours} theme={theme} />
                  </>
                )}

                <div className="grid gap-6 md:grid-cols-2">
                  {report.insight.opportunities.length > 0 && (
                    <Card title="Opportunities">
                      <ol className="space-y-3 text-[13px] leading-relaxed">
                        {report.insight.opportunities.map((o, i) => (
                          <li key={i} className="flex gap-3">
                            <span className="pr-ink flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold" style={{ background: theme.you, color: theme.onYou }}>
                              {i + 1}
                            </span>
                            <span>{o}</span>
                          </li>
                        ))}
                      </ol>
                    </Card>
                  )}
                  {report.topSources.length > 0 && (
                    <Card title="Where AI gets its answers" note="Sites cited most often across the answers.">
                      <ul className="space-y-2 text-[13px]">
                        {report.topSources.map((s) => (
                          <li key={s.domain} className="flex items-center gap-2">
                            <BrandMark name={s.domain} domain={s.domain} colour={theme.other} size={18} />
                            <span className="min-w-0 flex-1 truncate">{s.domain}</span>
                            <span className="tabular-nums text-[var(--pr-muted)]">{s.count} answers</span>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  )}
                </div>

                {layout !== "geo" && pitch.trafficAndTopics ? <TrafficTopicsSection data={pitch.trafficAndTopics} theme={theme} /> : null}

                {layout !== "geo" && pitch.forecast ? <TrafficForecastSection forecast={pitch.forecast} theme={theme} /> : null}

                {layout !== "geo" && pitch.techAudit && pitch.techAudit.checks.length > 0 ? <TechnicalAuditSection audit={pitch.techAudit} theme={theme} /> : null}
                </>
                )}

                <footer className="pr-keep border-t border-[var(--pr-line)] pt-4 text-[11px] leading-relaxed text-[var(--pr-muted)]">
                  <p>
                    <strong className="font-semibold text-[var(--pr-ink)]">How this was measured.</strong> {m.prompts} unbranded buyer prompts were each asked once
                    {m.answered.google_ai > 0 ? " on ChatGPT and on Google AI Overview" : " on ChatGPT"}{countries ? ` from ${countries}` : ""} ({(pitch.profile.languages ?? [pitch.profile.market.language]).join(", ")}) on {date}. ChatGPT
                    answered {m.answered.chatgpt} prompts{m.answered.google_ai > 0 ? `; Google showed an AI Overview for ${m.answered.google_ai}` : ""}
                    {m.failed.chatgpt + m.failed.google_ai > 0 ? `; ${m.failed.chatgpt + m.failed.google_ai} answers couldn't be fetched and are left out` : ""}. Visibility is the
                    share of answers that name a brand; share of voice is a brand&apos;s share of all brand mentions. AI answers change from one asking to the next, so
                    this is a snapshot, not a ranking.
                  </p>
                  <p className="mt-6 flex items-center gap-1.5 whitespace-nowrap">
                    Data backed by
                    {/* A plain link: no hover or highlight, the logo just opens INGENTIQ's site. */}
                    <a href="https://ingentiq.com/" target="_blank" rel="noopener noreferrer" className="inline-flex outline-none">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/brand/ingentiq.svg" alt="INGENTIQ" width={56} height={10} style={{ height: 10, width: "auto" }} className="inline-block" />
                    </a>
                  </p>
                </footer>
              </div>
            </article>
            </td>
          </tr>
        </tbody>
      </table>
      {layout === "geo" ? null : <ProposalThankYouPage theme={theme} logo={<AgencyLogo theme={theme} />} />}
    </div>
  );
}
