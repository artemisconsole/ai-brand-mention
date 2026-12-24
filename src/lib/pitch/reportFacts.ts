import { reportDate } from "./reportText";
import type { PitchDetail } from "./types";

/** The computed facts GPT-5.5 writes the report prose from (no prose of our own, just the numbers). */
export function reportFacts(detail: PitchDetail) {
  const m = detail.report!.metrics;
  const t = m.target;
  const asP = (v: number) => `${Math.round(v * 100)}%`;
  return {
    brand: detail.brandName,
    location: detail.profile.countries.join(", ") || null,
    date: reportDate(detail),
    totalAiAnswers: m.totalAnswered,
    brandVisibility: asP(t.visibility),
    brandRank: m.targetRank,
    brandsNamed: m.brands.length,
    brandShareOfVoice: asP(t.shareOfVoice),
    engines: {
      chatgpt: { answers: m.answered.chatgpt, brandVisibility: asP(t.byEngine.chatgpt) },
      googleAiOverview: { answers: m.answered.google_ai, brandVisibility: asP(t.byEngine.google_ai) },
    },
    competitors: m.brands.filter((b) => !b.isTarget).slice(0, 6).map((b) => ({ name: b.name, visibility: asP(b.visibility), shareOfVoice: asP(b.shareOfVoice) })),
    gapPrompts: (m.gaps ?? []).slice(0, 8).map((g) => ({ prompt: g.prompt, namedInstead: g.named.map((n) => n.name) })),
    topCitedSites: detail.report!.topSources.slice(0, 8).map((s) => ({ domain: s.domain, answers: s.count })),
  };
}
