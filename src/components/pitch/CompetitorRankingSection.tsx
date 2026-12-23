"use client";

import type { BrandScore } from "@/lib/pitch/metrics";
import { ENGINE_LABEL, type Engine } from "@/lib/pitch/shared";
import { pct } from "@/lib/pitch/summary";
import type { PitchTheme } from "@/lib/pitch/themes";
import { T } from "./EditableText";
import { BrandMark, Card, EngineMark } from "./primitives";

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
  rank,
  colours,
  answered,
  theme,
}: {
  brands: BrandScore[];
  target: BrandScore;
  /** The client's place among every brand named; `brands` may be only the top of that list. */
  rank: number;
  colours: Map<string, string>;
  answered: Record<Engine, number>;
  theme: PitchTheme;
}) {
  const leader = brands[0];
  // The engine where the prospect is weakest (lowest share among engines that answered) — the fastest win.
  const engines: Engine[] = ["chatgpt", "google_ai"];
  const answering = engines.filter((e) => answered[e] > 0);
  const weakEngine = answering.slice().sort((a, b) => target.byEngine[a] - target.byEngine[b])[0];
  const strongEngine = answering.slice().sort((a, b) => target.byEngine[b] - target.byEngine[a])[0];

  const opportunity = leader?.isTarget
    ? `${target.name} leads AI search with ${pct(target.visibility)} visibility. The gap to defend is on ${weakEngine ? ENGINE_LABEL[weakEngine] : "the weaker engine"}, where ${pct(target.byEngine[weakEngine ?? "chatgpt"])} of answers name you.`
    : `${target.name} is named in ${pct(target.visibility)} of AI answers ${target.mentions ? `(rank #${rank})` : "so far"}, against ${leader?.name ?? "the leader"} at ${pct(leader?.visibility ?? 0)}.` +
      (weakEngine && strongEngine && weakEngine !== strongEngine
        ? ` It reaches ${pct(target.byEngine[strongEngine])} on ${ENGINE_LABEL[strongEngine]} and ${pct(target.byEngine[weakEngine])} on ${ENGINE_LABEL[weakEngine]}, so the ${ENGINE_LABEL[weakEngine]} gap is the one to close first.`
        : "");

  return (
    <>
      <h2 className="text-lg font-semibold">
        <T k="geo.ranking.heading">Competitive landscape</T>
      </h2>

      <div className="rounded-2xl p-4" style={{ background: `${theme.you}0f`, border: `1px solid ${theme.you}33` }}>
        <p className="flex items-start gap-2.5 text-[13px] leading-relaxed">
          <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke={theme.you} strokeWidth="1.7" aria-hidden>
            <path d="M10 2.5 12.4 7l5 .7-3.6 3.5.9 5-4.7-2.5L5.3 16l.9-5L2.6 7.7l5-.7z" strokeLinejoin="round" />
          </svg>
          <span>
            <span className="font-semibold" style={{ color: theme.you }}>
              <T k="geo.ranking.label">AI mention opportunity.</T>
            </span>{" "}
            <T k="geo.ranking.note">{opportunity}</T>
          </span>
        </p>
      </div>

      <Card title={<T k="geo.ranking.title">Competitor ranking in AI search</T>} note={<T k="geo.ranking.sub">Who the engines name, how often, and who gets listed first. Each brand&apos;s mention rate per engine is shown as a chip.</T>}>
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
                  <td className="py-3 tabular-nums text-[var(--pr-muted)]">{b.isTarget ? rank : i + 1}</td>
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
