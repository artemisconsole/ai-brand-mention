// The report's opening sentences, written from the numbers (pure; tested), so every figure in the text is computed.
import type { PitchMetrics } from "./metrics";

export const pct = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

export function summarySentences(m: PitchMetrics, market: string, date: string): string {
  const t = m.target;
  const rivals = m.brands.filter((b) => !b.isTarget);
  const engines = m.answered.google_ai > 0 ? "ChatGPT and Google AI Overview" : "ChatGPT";
  const when = [market, date].filter(Boolean).join(", ");
  const first = `Across ${m.prompts} buyer prompts asked on ${engines} (${when}), ${t.name} was named in ${pct(t.visibility)} of the ${m.totalAnswered} AI answers.`;
  let second: string;
  if (t.mentions === 0) second = rivals.length ? `${rivals[0].name} leads, named in ${pct(rivals[0].visibility)} of answers.` : "No brand of its kind was named.";
  else if (m.targetRank === 1) second = rivals.length ? `That leads the ${m.brands.length} brands named, ahead of ${rivals[0].name} at ${pct(rivals[0].visibility)}.` : "No competitor was named.";
  else second = `That ranks #${m.targetRank} of ${m.brands.length} brands named; ${rivals[0].name} leads at ${pct(rivals[0].visibility)}.`;
  return `${first} ${second} ${t.name} holds ${pct(t.shareOfVoice)} share of voice.`;
}
