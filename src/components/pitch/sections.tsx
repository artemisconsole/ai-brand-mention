"use client";

// Proposal section components (V2 "SEO & GEO Growth Proposal"): the redesigned keyword rank matrix, the brand vs
// non-brand traffic benchmark with priority topic hubs, the 12-month traffic forecast, and the priority technical
// audit. Each renders from a slice of PitchDetail and reuses the shared report primitives + --pr-* theme variables.

import type { CSSProperties } from "react";
import type {
  KeywordMatrix,
  BuyerIntent,
  TrafficAndTopics,
  TrafficForecast,
  TechAudit,
  TechPriority,
  ProposalPlan,
  WorkstreamTimeline,
  TimelineAccent,
} from "@/lib/pitch/types";
import type { PitchTheme } from "@/lib/pitch/themes";
import type { BrandScore } from "@/lib/pitch/metrics";
import { ENGINE_LABEL, type Engine } from "@/lib/pitch/shared";
import { pct } from "@/lib/pitch/summary";
import { forecastCumulative } from "@/lib/pitch/forecast";
import { BrandMark, Card, EngineMark } from "./primitives";

const fmt = (n: number) => n.toLocaleString("en-US");

// ===========================================================================
// Section 1 — Competitor Ranking in AI Search (redesigned)
// ===========================================================================

/** A ChatGPT / Google-AI chip showing whether an engine names the brand, and how often. */
function EngineMentionChip({ engine, share, answered }: { engine: Engine; share: number; answered: number }) {
  const named = answered > 0 && share > 0;
  const noData = answered === 0;
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] ${
        named ? "border-[var(--pr-you)] text-[var(--pr-you)]" : noData ? "border-dashed border-[var(--pr-line)] text-[var(--pr-muted)]" : "border-[var(--pr-line)] text-[var(--pr-muted)]"
      }`}
      title={`${ENGINE_LABEL[engine]}: ${noData ? "no answers" : named ? `named in ${pct(share)}` : "not named"}`}
    >
      <EngineMark engine={engine} size={11} off={!named} />
      {noData ? "–" : named ? pct(share) : "0%"}
    </span>
  );
}

export function CompetitorRankingSection({
  brands,
  target,
  colours,
  answered,
  theme,
}: {
  brands: BrandScore[];
  target: BrandScore;
  colours: Map<string, string>;
  answered: Record<Engine, number>;
  theme: PitchTheme;
}) {
  const leader = brands[0];
  const targetRank = brands.findIndex((b) => b.isTarget) + 1;
  // The engine where the prospect is weakest (lowest share among engines that answered) — the fastest win.
  const engines: Engine[] = ["chatgpt", "google_ai"];
  const answering = engines.filter((e) => answered[e] > 0);
  const weakEngine = answering.slice().sort((a, b) => target.byEngine[a] - target.byEngine[b])[0];
  const strongEngine = answering.slice().sort((a, b) => target.byEngine[b] - target.byEngine[a])[0];

  const opportunity = leader?.isTarget
    ? `${target.name} leads AI search with ${pct(target.visibility)} visibility. The gap to defend is on ${weakEngine ? ENGINE_LABEL[weakEngine] : "the weaker engine"}, where ${pct(target.byEngine[weakEngine ?? "chatgpt"])} of answers name you.`
    : `${target.name} is named in ${pct(target.visibility)} of AI answers (rank #${targetRank || "–"}), against ${leader?.name ?? "the leader"} at ${pct(leader?.visibility ?? 0)}.` +
      (weakEngine && strongEngine && weakEngine !== strongEngine
        ? ` You already reach ${pct(target.byEngine[strongEngine])} on ${ENGINE_LABEL[strongEngine]} but only ${pct(target.byEngine[weakEngine])} on ${ENGINE_LABEL[weakEngine]} — closing that ${ENGINE_LABEL[weakEngine]} gap is the fastest mention win.`
        : "");

  return (
    <>
      <SectionHeading>Competitive landscape</SectionHeading>

      <div className="rounded-2xl p-4" style={{ background: `${theme.you}0f`, border: `1px solid ${theme.you}33` }}>
        <p className="flex items-start gap-2.5 text-[13px] leading-relaxed">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke={theme.you} strokeWidth="1.7" aria-hidden>
            <path d="M10 2.5 12.4 7l5 .7-3.6 3.5.9 5-4.7-2.5L5.3 16l.9-5L2.6 7.7l5-.7z" strokeLinejoin="round" />
          </svg>
          <span>
            <span className="font-semibold" style={{ color: theme.you }}>
              AI mention opportunity.
            </span>{" "}
            {opportunity}
          </span>
        </p>
      </div>

      <Card title="Competitor ranking in AI search" note="Who the engines name, how often, and who gets listed first. Each brand's mention rate on ChatGPT and Google AI Overview is shown as a chip.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="text-left text-xs text-[var(--pr-muted)]">
                <th className="w-7 pb-2 font-medium">#</th>
                <th className="pb-2 font-medium">Brand</th>
                <th className="pb-2 font-medium">Named by engine</th>
                <th className="pb-2 text-right font-medium">Visibility</th>
                <th className="pb-2 text-right font-medium">SOV</th>
                <th className="pb-2 pl-3 text-right font-medium">Listed first</th>
              </tr>
            </thead>
            <tbody>
              {brands.map((b, i) => (
                <tr key={b.name} className={`border-t border-[var(--pr-line)] ${b.isTarget ? "bg-[var(--pr-soft)] font-semibold" : ""}`}>
                  <td className="py-3 tabular-nums text-[var(--pr-muted)]">{i + 1}</td>
                  <td className="py-3">
                    <span className="flex items-center gap-2">
                      <BrandMark name={b.name} domain={b.domain} favicon={b.favicon} colour={colours.get(b.name) ?? theme.other} />
                      <span className="truncate">{b.name}</span>
                      {b.isTarget && <span className="pr-ink rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ background: theme.you, color: theme.onYou }}>You</span>}
                    </span>
                  </td>
                  <td className="py-3">
                    <span className="flex flex-wrap gap-1">
                      {engines.map((e) => (
                        <EngineMentionChip key={e} engine={e} share={b.byEngine[e]} answered={answered[e]} />
                      ))}
                    </span>
                  </td>
                  <td className="py-3 text-right tabular-nums">{pct(b.visibility)}</td>
                  <td className="py-3 text-right tabular-nums">{pct(b.shareOfVoice)}</td>
                  <td className="py-3 pl-3 text-right tabular-nums">{b.firstListed || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/** A left-anchored section heading matching the report's existing h2 rhythm. */
export function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-lg font-semibold">{children}</h2>;
}

// ===========================================================================
// Section 2 — Buyer Keyword Ranking Matrix (Google SEO)
// ===========================================================================

const INTENT_STYLE: Record<BuyerIntent, { bg: string; fg: string }> = {
  Transactional: { bg: "rgba(22,163,74,0.14)", fg: "#15803D" },
  Package: { bg: "rgba(124,58,237,0.14)", fg: "#6D28D9" },
  Commercial: { bg: "rgba(37,99,235,0.14)", fg: "#1D4ED8" },
  Local: { bg: "rgba(217,119,6,0.16)", fg: "#B45309" },
};

/** Heatmap tint for a Google position (1 best). Lower positions read stronger; a miss is left empty. */
function rankCell(pos: number | null): { bg: string; fg: string; label: string; strong: boolean } {
  if (pos == null) return { bg: "transparent", fg: "var(--pr-muted)", label: "–", strong: false };
  if (pos <= 3) return { bg: "rgba(22,163,74,0.20)", fg: "#15803D", label: `#${pos}`, strong: true };
  if (pos <= 6) return { bg: "rgba(22,163,74,0.11)", fg: "#1A7F42", label: `#${pos}`, strong: false };
  return { bg: "rgba(22,163,74,0.05)", fg: "var(--pr-muted)", label: `#${pos}`, strong: false };
}

function IntentPill({ intent }: { intent: BuyerIntent }) {
  const s = INTENT_STYLE[intent] ?? INTENT_STYLE.Commercial;
  return (
    <span className="pr-ink inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: s.bg, color: s.fg }}>
      {intent}
    </span>
  );
}

export function KeywordMatrixSection({ matrix, theme }: { matrix: KeywordMatrix; theme: PitchTheme }) {
  const client = matrix.competitors.find((c) => c.isClient);
  const clientId = client?.id;
  // Opportunity signal: keywords where the client is absent but at least one competitor ranks in the top 10.
  const missed = matrix.rows.filter((r) => (clientId ? r.ranks[clientId] == null : true) && Object.entries(r.ranks).some(([id, p]) => id !== clientId && p != null));
  const missedVolume = missed.reduce((a, r) => a + r.volume, 0);
  const totalVolume = matrix.rows.reduce((a, r) => a + r.volume, 0);

  return (
    <>
      <SectionHeading>Keyword rankings (Google SEO)</SectionHeading>
      <Card
        title="Buyer keyword ranking matrix"
        note={`${matrix.searchEngineLabel}. Where each site ranks for the money keywords, with monthly search volume and buyer intent. Greener is a stronger position.`}
      >
        {/* Summary strip */}
        <div className="mb-4 grid grid-cols-3 gap-3">
          {[
            { k: fmt(totalVolume), l: "Monthly searches tracked" },
            { k: String(missed.length), l: `Keywords ${client?.shortName ?? "you"} miss${missed.length === 1 ? "es" : ""}` },
            { k: fmt(missedVolume), l: "Demand competitors capture" },
          ].map((s) => (
            <div key={s.l} className="rounded-xl border border-[var(--pr-line)] bg-[var(--pr-soft)] px-3 py-2.5">
              <p className="text-[20px] font-semibold tabular-nums leading-none" style={{ color: theme.you }}>
                {s.k}
              </p>
              <p className="mt-1 text-[11px] leading-tight text-[var(--pr-muted)]">{s.l}</p>
            </div>
          ))}
        </div>

        <div className="-mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[640px] border-collapse text-[12px]">
            <thead>
              <tr className="text-left align-bottom text-[11px] text-[var(--pr-muted)]">
                <th className="pb-2 pr-3 font-medium">Keyword</th>
                <th className="pb-2 pr-3 font-medium">Intent</th>
                <th className="pb-2 pr-3 text-right font-medium">Vol/mo</th>
                {matrix.competitors.map((c) => (
                  <th key={c.id} className="pb-2 text-center font-medium">
                    <span className="flex flex-col items-center gap-1">
                      <BrandMark name={c.name} domain={c.domain} colour={c.isClient ? theme.you : theme.other} size={22} />
                      <span className={`max-w-[68px] truncate text-[10px] leading-tight ${c.isClient ? "font-semibold" : ""}`} style={c.isClient ? { color: theme.you } : undefined} title={c.name}>
                        {c.isClient ? "You" : c.shortName}
                      </span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((row) => (
                <tr key={row.keyword} className="border-t border-[var(--pr-line)]">
                  <td className="py-2 pr-3">
                    <span className="pr-ink inline-block rounded-md bg-[var(--pr-soft)] px-2 py-1 font-medium">{row.keyword}</span>
                  </td>
                  <td className="py-2 pr-3">
                    <IntentPill intent={row.intent} />
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{fmt(row.volume)}</td>
                  {matrix.competitors.map((c) => {
                    const cell = rankCell(row.ranks[c.id] ?? null);
                    return (
                      <td key={c.id} className="px-1 py-1.5 text-center">
                        <span
                          className={`pr-ink inline-flex h-7 min-w-[30px] items-center justify-center rounded-md px-1.5 tabular-nums ${cell.strong ? "font-semibold" : ""} ${c.isClient ? "ring-1 ring-inset" : ""}`}
                          style={{ background: cell.bg, color: cell.fg, ...(c.isClient ? ({ "--tw-ring-color": theme.you } as CSSProperties) : {}) }}
                        >
                          {cell.label}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {matrix.insights.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {matrix.insights.slice(0, 3).map((ins, i) => (
            <Card key={i} className="p-4!">
              <p className="flex items-center gap-2 text-[13px] font-semibold">
                <span className="pr-ink flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px]" style={{ background: theme.you, color: theme.onYou }}>
                  {i + 1}
                </span>
                {ins.title}
              </p>
              <p className="mt-2 text-[12px] leading-relaxed text-[var(--pr-muted)]">{ins.body}</p>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

// ===========================================================================
// Section 4 — Brand vs Non-Brand Traffic Benchmark + Priority Topic Hubs
// ===========================================================================

const PRIORITY_TINT: Record<string, string> = {
  "P1 · Core": "#16A34A",
  "P1 · High AOV": "#7C3AED",
  "P2 · Growth": "#2563EB",
  "P3 · Expand": "#D97706",
};

export function TrafficTopicsSection({ data, theme }: { data: TrafficAndTopics; theme: PitchTheme }) {
  const rows = data.marketBenchmark;
  const maxTotal = Math.max(1, ...rows.map((r) => r.brandedTraffic + r.nonBrandedTraffic));
  const clusters = data.topicClusters;

  return (
    <>
      <SectionHeading>Traffic benchmark &amp; topic opportunity</SectionHeading>

      <Card
        title="Brand vs non-brand organic traffic"
        note={`Estimated monthly organic sessions, split into branded and non-branded. Non-branded is the demand won through content, not name recognition.${data.estimated ? " Figures are AI estimates." : ""}`}
      >
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-[var(--pr-muted)]">
          <span className="flex items-center gap-1.5">
            <span className="pr-ink inline-block h-2.5 w-2.5 rounded-sm" style={{ background: theme.you }} /> Branded
          </span>
          <span className="flex items-center gap-1.5">
            <span className="pr-ink inline-block h-2.5 w-2.5 rounded-sm" style={{ background: theme.series[0] ?? theme.other }} /> Non-branded
          </span>
        </div>
        <ul className="space-y-3">
          {rows.map((r, i) => {
            const total = r.brandedTraffic + r.nonBrandedTraffic;
            return (
              <li key={r.name + i} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-[13px]">
                <span className="flex min-w-0 items-center gap-2">
                  {!r.isBenchmarkAvg && <BrandMark name={r.name} domain={r.domain} colour={r.isClient ? theme.you : theme.other} size={18} />}
                  <span className={`truncate ${r.isClient ? "font-semibold" : r.isBenchmarkAvg ? "italic text-[var(--pr-muted)]" : "text-[var(--pr-muted)]"}`} title={r.name}>
                    {r.name}
                  </span>
                </span>
                <span className="flex h-6 overflow-hidden rounded-md bg-[var(--pr-soft)]">
                  <span className="pr-ink h-full" style={{ width: `${(r.brandedTraffic / maxTotal) * 100}%`, background: theme.you }} />
                  <span className="pr-ink h-full" style={{ width: `${(r.nonBrandedTraffic / maxTotal) * 100}%`, background: theme.series[0] ?? theme.other }} />
                </span>
                <span className="w-16 text-right tabular-nums">{fmt(total)}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card
        title="Where the next 12 months of content goes"
        note={`${fmt(data.baseline.totalAddressableDemand)} monthly searches, grouped into priority topic hubs. Allocation is the share of effort each hub earns.`}
      >
        {/* 100% allocation bar */}
        <div className="mb-4 flex h-3 overflow-hidden rounded-full">
          {clusters.map((c) => (
            <span key={c.topic} className="pr-ink h-full" style={{ width: `${c.allocationPct}%`, background: PRIORITY_TINT[c.priority] ?? theme.you }} title={`${c.topic} · ${c.allocationPct}%`} />
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[12.5px]">
            <thead>
              <tr className="text-left text-[11px] text-[var(--pr-muted)]">
                <th className="pb-2 pr-3 font-medium">Priority</th>
                <th className="pb-2 pr-3 font-medium">Topic hub</th>
                <th className="pb-2 pr-3 text-right font-medium">Keywords</th>
                <th className="pb-2 pr-3 text-right font-medium">Vol/mo</th>
                <th className="pb-2 pr-3 text-right font-medium">Effort</th>
                <th className="pb-2 font-medium">Why it converts</th>
              </tr>
            </thead>
            <tbody>
              {clusters.map((c) => (
                <tr key={c.topic} className="border-t border-[var(--pr-line)] align-top">
                  <td className="py-2.5 pr-3">
                    <span className="pr-ink inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: `${PRIORITY_TINT[c.priority] ?? theme.you}22`, color: PRIORITY_TINT[c.priority] ?? theme.you }}>
                      {c.priority}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <p className="font-medium">{c.topic}</p>
                    <p className="text-[11px] text-[var(--pr-muted)]">{c.hubPath}</p>
                  </td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{c.keywordCount}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{fmt(c.monthlyVolume)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums font-semibold">{c.allocationPct}%</td>
                  <td className="py-2.5 text-[var(--pr-muted)]">{c.conversionFit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {data.topicExecutionPillars && data.topicExecutionPillars.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {data.topicExecutionPillars.slice(0, 3).map((p) => (
            <Card key={p.step} className="p-4!">
              <p className="text-[22px] font-bold leading-none tabular-nums" style={{ color: theme.you }}>
                {p.step}
              </p>
              <p className="mt-2 text-[13px] font-semibold">{p.title}</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--pr-muted)]">{p.body}</p>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

// ===========================================================================
// Section 5 — 12-Month Traffic Growth Forecast
// ===========================================================================

export function TrafficForecastSection({ forecast, theme }: { forecast: TrafficForecast; theme: PitchTheme }) {
  const months = forecast.months;
  const last = months[months.length - 1];
  const m6 = months.find((m) => m.label === "M6") ?? months[Math.min(5, months.length - 1)];
  const maxY = Math.max(1, ...months.map((m) => m.organic + m.aiSearch));
  const yearOne = forecastCumulative(forecast).total;

  // Milestone cards
  const milestones = [
    { label: "Month 6", m: m6 },
    { label: "Month 12", m: last },
  ];

  // SVG geometry
  const W = 720;
  const H = 240;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const x = (i: number) => padL + (i / (months.length - 1)) * (W - padL - padR);
  const y = (val: number) => padT + (1 - val / maxY) * (H - padT - padB);
  const areaPath = (key: "organic" | "total") => {
    const pts = months.map((m, i) => `${x(i)},${y(key === "organic" ? m.organic : m.organic + m.aiSearch)}`);
    return `M${padL},${y(0)} L${pts.join(" L")} L${x(months.length - 1)},${y(0)} Z`;
  };
  const linePath = (key: "organic" | "total") => "M" + months.map((m, i) => `${x(i)},${y(key === "organic" ? m.organic : m.organic + m.aiSearch)}`).join(" L");
  const baseY = y(forecast.baselineMonthly);
  const a = forecast.assumptions;

  return (
    <>
      <SectionHeading>Traffic growth forecast</SectionHeading>
      <Card
        title="Projected monthly visits — organic + AI search"
        note={`A conservative ${months.length - 1}-month projection: addressable demand × realistic Top 5–10 click-through, ramped as rankings mature. Not a guarantee.`}
      >
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {milestones.map((ms) => (
            <div key={ms.label} className="rounded-xl border border-[var(--pr-line)] bg-[var(--pr-soft)] px-3 py-2.5">
              <p className="text-[11px] text-[var(--pr-muted)]">{ms.label}</p>
              <p className="mt-0.5 text-[22px] font-semibold tabular-nums leading-none" style={{ color: theme.you }}>
                {fmt(ms.m.organic + ms.m.aiSearch)}
              </p>
              <p className="mt-1 text-[10px] text-[var(--pr-muted)]">
                {fmt(ms.m.organic)} organic · {fmt(ms.m.aiSearch)} AI
              </p>
            </div>
          ))}
          <div className="rounded-xl border border-[var(--pr-line)] bg-[var(--pr-soft)] px-3 py-2.5">
            <p className="text-[11px] text-[var(--pr-muted)]">Year-1 visits</p>
            <p className="mt-0.5 text-[22px] font-semibold tabular-nums leading-none" style={{ color: theme.you }}>
              {fmt(yearOne)}
            </p>
            <p className="mt-1 text-[10px] text-[var(--pr-muted)]">cumulative</p>
          </div>
          <div className="rounded-xl border border-[var(--pr-line)] bg-[var(--pr-soft)] px-3 py-2.5">
            <p className="text-[11px] text-[var(--pr-muted)]">Enquiries/mo</p>
            <p className="mt-0.5 text-[22px] font-semibold tabular-nums leading-none" style={{ color: theme.you }}>
              ~{fmt(forecast.commercialImpact.month12Enquiries)}
            </p>
            <p className="mt-1 text-[10px] text-[var(--pr-muted)]">by month 12</p>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap gap-4 text-xs text-[var(--pr-muted)]">
          <span className="flex items-center gap-1.5">
            <span className="pr-ink inline-block h-2.5 w-2.5 rounded-sm" style={{ background: theme.you }} /> Organic (SEO)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="pr-ink inline-block h-2.5 w-2.5 rounded-sm" style={{ background: theme.series[0] ?? theme.other }} /> AI Search (GEO)
          </span>
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Projected monthly visits over the forecast period">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const gy = padT + f * (H - padT - padB);
            const val = Math.round(maxY * (1 - f));
            return (
              <g key={f}>
                <line x1={padL} y1={gy} x2={W - padR} y2={gy} stroke="var(--pr-line)" strokeWidth="1" />
                <text x={padL - 6} y={gy + 3} textAnchor="end" style={{ fontSize: 9, fill: "var(--pr-muted)" }}>
                  {val}
                </text>
              </g>
            );
          })}
          {/* total = organic + AI (drawn first, behind) */}
          <path d={areaPath("total")} fill={theme.series[0] ?? theme.other} opacity={0.18} />
          <path d={areaPath("organic")} fill={theme.you} opacity={0.2} />
          <path d={linePath("total")} fill="none" stroke={theme.series[0] ?? theme.other} strokeWidth="2" />
          <path d={linePath("organic")} fill="none" stroke={theme.you} strokeWidth="2.5" />
          {/* baseline */}
          <line x1={padL} y1={baseY} x2={W - padR} y2={baseY} stroke="var(--pr-muted)" strokeWidth="1" strokeDasharray="4 4" />
          <text x={W - padR} y={baseY - 5} textAnchor="end" style={{ fontSize: 9, fill: "var(--pr-muted)" }}>
            Current baseline {fmt(forecast.baselineMonthly)}/mo
          </text>
          {months.map((m, i) => (i % 2 === 0 ? (
            <text key={m.label} x={x(i)} y={H - 8} textAnchor="middle" style={{ fontSize: 9, fill: "var(--pr-muted)" }}>
              {m.label}
            </text>
          ) : null))}
        </svg>

        <p className="mt-4 rounded-xl bg-[var(--pr-soft)] p-3 text-[12px] leading-relaxed text-[var(--pr-muted)]">
          <span className="font-semibold text-[var(--pr-ink)]">How it&apos;s modelled.</span> {fmt(a.addressableVolume)} addressable searches/mo × {a.targetTop10CoveragePct}% reachable in the top 10 × {a.blendedCtrPct}% blended Top 5–10 click-through ≈ {fmt(last.organic)} organic visits/mo at maturity. {a.aiCaptureNote} Enquiries assume a {forecast.commercialImpact.enquiryConversionRatePct}% site conversion rate.
        </p>
      </Card>
    </>
  );
}

// ===========================================================================
// Section 6 — Priority Technical Audit
// ===========================================================================

const PRIO_META: Record<TechPriority, { label: string; colour: string }> = {
  P1: { label: "P1 · Critical", colour: "#D64545" },
  P2: { label: "P2 · High", colour: "#E0A800" },
  P3: { label: "P3 · Medium", colour: "#2563EB" },
  passed: { label: "Passed", colour: "#16A34A" },
};

export function TechnicalAuditSection({ audit, theme }: { audit: TechAudit; theme: PitchTheme }) {
  const checks = audit.checks;
  const byPrio = (p: TechPriority) => checks.filter((c) => (c.priority ?? "P3") === p);
  const p1 = byPrio("P1");
  const p2 = byPrio("P2");
  const p3 = byPrio("P3");
  const passed = byPrio("passed");
  const counts: Array<{ p: TechPriority; n: number }> = [
    { p: "P1", n: p1.length },
    { p: "P2", n: p2.length },
    { p: "P3", n: p3.length },
    { p: "passed", n: passed.length },
  ];
  const score = audit.score ?? 0;
  const gaugeC = 2 * Math.PI * 34;

  return (
    <>
      <SectionHeading>Technical website audit</SectionHeading>
      <Card
        title="Search &amp; AI readiness, by priority"
        note={`${audit.url.replace(/^https?:\/\//, "").replace(/\/$/, "")} — audited by Claude. Fixes are ordered by impact on search and AI visibility.`}
      >
        {/* Gauge + severity counters */}
        <div className="flex flex-wrap items-center gap-6">
          <div className="relative h-[92px] w-[92px] shrink-0">
            <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
              <circle cx="40" cy="40" r="34" fill="none" stroke="var(--pr-line)" strokeWidth="8" />
              <circle cx="40" cy="40" r="34" fill="none" stroke={theme.you} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(score / 100) * gaugeC} ${gaugeC}`} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[24px] font-bold leading-none tabular-nums" style={{ color: theme.you }}>
                {score}
              </span>
              <span className="text-[9px] text-[var(--pr-muted)]">of 100</span>
            </div>
          </div>
          <div className="min-w-[180px] flex-1">
            {audit.statusLabel && <p className="text-[13px] font-semibold">{audit.statusLabel}</p>}
            <div className="mt-2 grid grid-cols-4 gap-2">
              {counts.map((c) => {
                const meta = PRIO_META[c.p];
                return (
                  <div key={c.p} className="rounded-lg border border-[var(--pr-line)] px-2 py-1.5 text-center">
                    <p className="text-[18px] font-bold leading-none tabular-nums" style={{ color: meta.colour }}>
                      {c.n}
                    </p>
                    <p className="mt-1 text-[9px] leading-tight text-[var(--pr-muted)]">{meta.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* P1 critical cards */}
        {p1.length > 0 && (
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {p1.map((c, i) => (
              <div key={i} className="pr-keep rounded-xl border-l-[3px] bg-[var(--pr-soft)] p-3.5" style={{ borderColor: PRIO_META.P1.colour }}>
                <p className="flex items-center justify-between gap-2 text-[13px] font-semibold">
                  {c.label}
                  {c.impact && <span className="pr-ink rounded-full bg-[var(--pr-paper)] px-2 py-0.5 text-[9px] font-medium text-[var(--pr-muted)]">{c.impact}</span>}
                </p>
                <p className="mt-1 text-[12px] text-[var(--pr-muted)]">{c.finding}</p>
                {c.recommendation && (
                  <p className="mt-1.5 text-[12px]" style={{ color: theme.you }}>
                    → {c.recommendation}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* P2 / P3 compact table */}
        {(p2.length > 0 || p3.length > 0) && (
          <table className="mt-4 w-full text-[12px]">
            <tbody>
              {[...p2, ...p3].map((c, i) => {
                const meta = PRIO_META[c.priority ?? "P3"];
                return (
                  <tr key={i} className="pr-keep border-t border-[var(--pr-line)] align-top">
                    <td className="w-16 py-2 pr-2">
                      <span className="pr-ink inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[9px] font-semibold" style={{ background: `${meta.colour}1f`, color: meta.colour }}>
                        {c.priority}
                      </span>
                    </td>
                    <td className="py-2 pr-2">
                      <span className="font-medium">{c.label}</span> <span className="text-[var(--pr-muted)]">— {c.finding}</span>
                      {c.recommendation && <span style={{ color: theme.you }}> → {c.recommendation}</span>}
                    </td>
                    {c.impact && <td className="w-20 py-2 text-right text-[10px] text-[var(--pr-muted)]">{c.impact}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {/* Passed strip */}
        {passed.length > 0 && (
          <div className="mt-4 border-t border-[var(--pr-line)] pt-3">
            <p className="mb-2 text-[11px] font-medium text-[var(--pr-muted)]">Already in good shape</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
              {passed.map((c, i) => (
                <span key={i} className="flex items-center gap-1.5 text-[11px]">
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke={PRIO_META.passed.colour} strokeWidth="2">
                    <path d="M3 8.5 6.5 12 13 4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="truncate" title={c.label}>
                    {c.label}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </Card>
    </>
  );
}

// ===========================================================================
// V2 — 4-Act proposal chrome: executive brief, act stepper, part banners, timeline
// ===========================================================================

export interface BriefKpi {
  value: string;
  label: string;
}

/** Running 4-step act stepper shown at the top of each V2 part. `active` is 1-based. */
export function ActStepper({ chapters, active, theme }: { chapters: ProposalPlan["chapters"]; active: number; theme: PitchTheme }) {
  if (!chapters || !chapters.length) return null;
  return (
    <div className="pr-keep flex flex-wrap gap-1.5">
      {chapters.map((c, i) => {
        const on = i + 1 === active;
        const done = i + 1 < active;
        return (
          <div
            key={c.num}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 py-1.5"
            style={on ? { background: theme.you, borderColor: theme.you, color: theme.onYou } : { borderColor: "var(--pr-line)", color: done ? "var(--pr-ink)" : "var(--pr-muted)" }}
          >
            <span className={`text-[12px] font-bold tabular-nums ${on ? "" : "opacity-70"}`}>{c.num}</span>
            <span className="truncate text-[11px] font-medium leading-tight">{c.title}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Tinted "PART 0X" opener banner that introduces each act. */
export function PartOpenerBanner({ num, title, tagline, theme }: { num: string; title: string; tagline: string; theme: PitchTheme }) {
  return (
    <div className="pr-keep overflow-hidden rounded-2xl" style={{ background: `${theme.you}0f`, border: `1px solid ${theme.you}2b` }}>
      <div className="flex items-center gap-4 px-5 py-4">
        <span className="text-[34px] font-bold leading-none tabular-nums" style={{ color: theme.you }}>
          {num}
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: theme.you }}>
            Part {num}
          </p>
          <p className="text-[18px] font-bold leading-tight">{title}</p>
          <p className="text-[12px] text-[var(--pr-muted)]">{tagline}</p>
        </div>
      </div>
    </div>
  );
}

/** V2 page 1: hero + 3 narrative pillars + KPI strip + "why act now" + chapter map. */
export function ExecutiveBriefSection({ plan, kpis, whyActNow, theme }: { plan: ProposalPlan; kpis: BriefKpi[]; whyActNow: string; theme: PitchTheme }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold" style={{ color: theme.you }}>
          Executive proposal brief
        </p>
        <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.01em]">{plan.headline ?? "SEO & GEO Growth Proposal"}</h1>
        {plan.subheadline && <p className="mt-1.5 max-w-[42rem] text-[14px] leading-relaxed text-[var(--pr-muted)]">{plan.subheadline}</p>}
      </div>

      {/* 3 narrative pillars */}
      <div className="grid gap-4 md:grid-cols-3">
        {plan.pillars.map((p) => (
          <Card key={p.act} className="p-4! flex flex-col">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: theme.you }}>
              {p.act}
            </p>
            <p className="mt-1 text-[13px] font-medium text-[var(--pr-muted)]">{p.subtitle}</p>
            <p className="mt-3 text-[16px] font-bold leading-tight">{p.headlineStat}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-[var(--pr-muted)]">{p.body}</p>
          </Card>
        ))}
      </div>

      {/* Uniform KPI strip */}
      {kpis.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-xl border border-[var(--pr-line)] bg-[var(--pr-soft)] px-3 py-3">
              <p className="text-[22px] font-semibold tabular-nums leading-none" style={{ color: theme.you }}>
                {k.value}
              </p>
              <p className="mt-1.5 text-[11px] leading-tight text-[var(--pr-muted)]">{k.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Why act now */}
      <div className="rounded-2xl p-4" style={{ background: `${theme.you}0f`, border: `1px solid ${theme.you}33` }}>
        <p className="flex items-start gap-2.5 text-[13px] leading-relaxed">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke={theme.you} strokeWidth="1.7" aria-hidden>
            <path d="M10 2.5v6l3 1.5M10 17.5a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            <span className="font-semibold" style={{ color: theme.you }}>
              Why act now.
            </span>{" "}
            {whyActNow}
          </span>
        </p>
      </div>

      {/* Chapter map */}
      {plan.chapters && plan.chapters.length > 0 && (
        <Card title="What this proposal covers">
          <ul className="divide-y divide-[var(--pr-line)]">
            {plan.chapters.map((c) => (
              <li key={c.num} className="flex items-center gap-4 py-2.5">
                <span className="text-[20px] font-bold tabular-nums" style={{ color: theme.you }}>
                  {c.num}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold">{c.title}</p>
                  <p className="text-[12px] text-[var(--pr-muted)]">{c.tagline}</p>
                </div>
                <span className="text-[11px] text-[var(--pr-muted)]">{c.pages}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

const ACCENT_VAR: Record<TimelineAccent, (t: PitchTheme) => string> = {
  primary: (t) => t.you,
  secondary: (t) => t.series[0] ?? t.other,
  ai: (t) => t.series[1] ?? t.series[0] ?? t.other,
  positive: () => "#16A34A",
};

/** Act 04: 4-workstream parallel 12-month timeline + milestone checkpoints. */
export function WorkstreamTimelineSection({ timeline, theme }: { timeline: WorkstreamTimeline; theme: PitchTheme }) {
  return (
    <>
      <SectionHeading>Action timeline</SectionHeading>
      <Card title="How we deliver together" note="Four workstreams run in parallel across the year. Milestones mark the checkpoints you can hold us to.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[12px]">
            <thead>
              <tr>
                <th className="w-40 pb-2 pr-3 text-left align-bottom text-[11px] font-medium text-[var(--pr-muted)]">Workstream</th>
                {timeline.phases.map((p) => (
                  <th key={p.id} className="px-2 pb-2 text-left align-bottom">
                    <span className="block text-[12px] font-semibold">{p.label}</span>
                    <span className="block text-[10px] font-normal text-[var(--pr-muted)]">{p.range}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {timeline.tracks.map((t) => {
                const accent = ACCENT_VAR[t.accent](theme);
                return (
                  <tr key={t.name} className="border-t border-[var(--pr-line)] align-top">
                    <td className="py-2.5 pr-3">
                      <span className="block font-semibold leading-tight">{t.name}</span>
                      <span className="pr-ink mt-1 inline-flex rounded-full px-2 py-0.5 text-[9px] font-semibold" style={{ background: `${accent}1f`, color: accent }}>
                        {t.tag}
                      </span>
                    </td>
                    {t.cells.map((cell, i) => (
                      <td key={i} className="px-2 py-2.5">
                        <div className="rounded-lg border-l-[3px] bg-[var(--pr-soft)] px-2.5 py-2 text-[11px] leading-snug text-[var(--pr-muted)]" style={{ borderColor: accent }}>
                          {cell}
                        </div>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Milestone checkpoints */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--pr-line)] pt-4 sm:grid-cols-4">
          {timeline.milestones.map((ms) => (
            <div key={ms.month} className="rounded-xl border border-[var(--pr-line)] px-3 py-2.5">
              <p className="text-[13px] font-bold" style={{ color: theme.you }}>
                {ms.month}
              </p>
              <p className="mt-0.5 text-[12px] font-semibold leading-tight">{ms.title}</p>
              <p className="mt-0.5 text-[10px] leading-tight text-[var(--pr-muted)]">{ms.detail}</p>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
