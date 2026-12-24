// The numbers of a pitch report, from the answers and the brands named in each (pure; tested).
// - Visibility: the share of answers that name the brand. Only real answers count: a prompt for which Google showed
//   no AI Overview, or a call that failed, is left out of the denominator (and reported as such), never counted as 0.
// - Share of voice: the brand's mentions over all brand mentions (one per answer that names it).
// - Gaps: prompts where the prospect is named least, with who is named instead.

export interface Source { domain: string; url: string; title: string | null; }
/** Minimal answer shape the metrics need (ported). The tracker sets hasAnswer and leaves sources empty
 * until the citations/engine-2 phase, so targetCited stays 0 and "Where AI gets its answers" is hidden. */
export interface Answer { hasAnswer: boolean; text: string; entities: string[]; sources: Source[]; }
import { ENGINES, type Engine } from "./shared";

export interface BrandInfo {
  name: string;
  domain: string | null;
  /** Absolute URL of the brand's own favicon (from its website), when resolved. */
  favicon?: string | null;
  /** Answers that listed this brand first (from the ChatGPT leaderboard). */
  firstListed?: number;
  isTarget: boolean;
}

export interface AnswerRow {
  idx: number;
  engine: Engine;
  status: "done" | "failed";
  answer: Answer | null;
}

export interface BrandScore {
  name: string;
  domain: string | null;
  favicon: string | null;
  isTarget: boolean;
  mentions: number;
  /** Answers that listed this brand first (from the ChatGPT leaderboard). */
  firstListed: number;
  visibility: number;
  shareOfVoice: number;
  byEngine: Record<Engine, number>;
}

export interface Gap {
  idx: number;
  prompt: string;
  coverage: number;
  engines: Array<{ engine: Engine; state: "named" | "not-named" | "no-answer" }>;
  named: Array<{ name: string; domain: string | null; favicon?: string | null }>;
  more: number;
}

export interface PitchMetrics {
  prompts: number;
  answered: Record<Engine, number>;
  noAnswer: Record<Engine, number>;
  failed: Record<Engine, number>;
  totalAnswered: number;
  brands: BrandScore[];
  /** Set when `brands` is only the top of a longer list (an imported file). */
  totals?: { mentions: number; brandsNamed: number };
  target: BrandScore;
  targetRank: number;
  /** Answers whose cited pages include the prospect's own domain. */
  targetCited: number;
  /** The prompts where the prospect is named least (coverage below 100%), lowest first. */
  gaps: Gap[];
  /** Every prompt, in the order asked (coverage -1 = neither engine answered). Missing on reports built before it. */
  allPrompts?: Gap[];
}

const key = (idx: number, engine: Engine) => `${idx}:${engine}`;
const sameDomain = (a: string, b: string) => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

export function computeMetrics(input: {
  prompts: string[];
  answers: AnswerRow[];
  brands: BrandInfo[];
  /** Brands named per answer, by key "idx:engine", using the names in `brands`. */
  mentions: Record<string, string[]>;
  targetDomain: string;
  gapCount?: number;
}): PitchMetrics {
  const zero = () => ({ chatgpt: 0, google_ai: 0 }) as Record<Engine, number>;
  const answered = zero();
  const noAnswer = zero();
  const failed = zero();
  const real = new Map<string, AnswerRow>();
  for (const a of input.answers) {
    if (a.status === "failed" || !a.answer) failed[a.engine]++;
    else if (!a.answer.hasAnswer) noAnswer[a.engine]++;
    else {
      answered[a.engine]++;
      real.set(key(a.idx, a.engine), a);
    }
  }
  const totalAnswered = answered.chatgpt + answered.google_ai;
  const known = new Map(input.brands.map((b) => [b.name, b]));
  const target = input.brands.find((b) => b.isTarget) ?? { name: "Your brand", domain: input.targetDomain, isTarget: true };
  if (!known.has(target.name)) known.set(target.name, target);

  const counts = new Map<string, Record<Engine, number>>();
  let allMentions = 0;
  const namedIn = new Map<string, Set<string>>();
  for (const [k, row] of real) {
    const names = new Set((input.mentions[k] ?? []).filter((n) => known.has(n)));
    namedIn.set(k, names);
    for (const n of names) {
      const c = counts.get(n) ?? zero();
      c[row.engine]++;
      counts.set(n, c);
      allMentions++;
    }
  }
  const pct = (n: number, d: number) => (d > 0 ? n / d : 0);
  const scores: BrandScore[] = [...known.values()].map((b) => {
    const c = counts.get(b.name) ?? zero();
    const m = c.chatgpt + c.google_ai;
    return {
      name: b.name,
      domain: b.domain,
      favicon: b.favicon ?? null,
      firstListed: b.firstListed ?? 0,
      isTarget: b.name === target.name,
      mentions: m,
      visibility: pct(m, totalAnswered),
      shareOfVoice: pct(m, allMentions),
      byEngine: { chatgpt: pct(c.chatgpt, answered.chatgpt), google_ai: pct(c.google_ai, answered.google_ai) },
    };
  });
  scores.sort((a, b) => b.mentions - a.mentions || Number(b.isTarget) - Number(a.isTarget) || a.name.localeCompare(b.name));
  const brands = scores.filter((s) => s.mentions > 0 || s.isTarget);
  const targetScore = brands.find((s) => s.isTarget)!;
  const targetRank = brands.filter((s) => s.mentions > targetScore.mentions).length + 1;

  let targetCited = 0;
  const td = input.targetDomain.replace(/^www\./, "").toLowerCase();
  for (const row of real.values()) if (row.answer!.sources.some((s) => sameDomain(s.domain, td))) targetCited++;

  const gaps: Gap[] = input.prompts.map((prompt, idx) => {
    const engines = ENGINES.map((engine) => {
      const names = namedIn.get(key(idx, engine));
      return { engine, state: (names ? (names.has(target.name) ? "named" : "not-named") : "no-answer") as Gap["engines"][number]["state"] };
    });
    const withAnswer = engines.filter((e) => e.state !== "no-answer");
    const freq = new Map<string, number>();
    for (const engine of ENGINES) for (const n of namedIn.get(key(idx, engine)) ?? []) if (n !== target.name) freq.set(n, (freq.get(n) ?? 0) + 1);
    const others = [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => ({ name: n, domain: known.get(n)?.domain ?? null, favicon: known.get(n)?.favicon ?? null }));
    return {
      idx,
      prompt,
      coverage: withAnswer.length ? withAnswer.filter((e) => e.state === "named").length / withAnswer.length : -1,
      engines,
      named: others.slice(0, 3),
      more: Math.max(0, others.length - 3),
    };
  });
  const ranked = gaps
    .filter((g) => g.coverage >= 0 && g.coverage < 1)
    .sort((a, b) => a.coverage - b.coverage || b.named.length + b.more - (a.named.length + a.more) || a.idx - b.idx)
    .slice(0, input.gapCount ?? 8);

  return { prompts: input.prompts.length, answered, noAnswer, failed, totalAnswered, brands, target: targetScore, targetRank, targetCited, gaps: ranked, allPrompts: gaps };
}
