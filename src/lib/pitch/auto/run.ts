/**
 * An automatic run: website, category and location in, proposal out. It works through its steps on the server, so the
 * browser tab can be closed. Every step can be repeated: DataForSEO answers and AI answers already paid for are kept,
 * so a run that stops halfway goes on from where it was. SERVER ONLY.
 */

import { randomBytes } from "crypto";
import { answerPrompt } from "@/lib/answerPrompt";
import { serpConfigured } from "@/lib/aiOverview";
import { BudgetExceeded, readSettings, serverDefaultModel, startMeter } from "@/lib/chatgpt/usage";
import { runWithConcurrency } from "@/lib/concurrency";
import { keywordIdeas, labsCountries, marketFor, rankedKeywords, readCrawl, sitesLike, sitesRankingFor, startCrawl, trafficHistory, type CrawlFacts, type Market } from "@/lib/dataforseo/labs";
import { buildLeaderboard, indexMentions } from "@/lib/leaderboard";
import { createReport } from "@/lib/report-builder/storage";
import { recordSerpSearches } from "@/lib/serp/usage";
import { buildSubject } from "@/lib/subjectMatch";
import { buildSummary } from "@/lib/summary";
import type { PromptResult } from "@/lib/types";
import { UserError } from "@/lib/userError";
import { buildPitchDetail, type PitchInput } from "../adapter";
import { findBrandDomains } from "../brandDomains";
import { cleanDomain } from "../keywordMatrix";
import { getProject, saveProject, type PitchProject } from "../projects";
import { writeReportCopy } from "../reportCopy";
import { reportFacts } from "../reportFacts";
import { newRunId, saveRun } from "../runs";
import { fillFromFiles } from "../semrush/claude";
import { getExtras, getFill, loadFiles, saveFetched, saveFill } from "../semrush/storage";
import { DATAFORSEO, type FileContent } from "../semrush/types";
import { runTechAudit } from "../techAudit";
import { defaultTitle } from "../templates";
import { abandoned, LEASE_MS, readAnswers, readJob, writeAnswers, writeJob, type Job } from "./job";
import { pickRivals, planSetup } from "./plan";
import type { StepId } from "./view";

/** A new step only starts this early in a function's life, so it always has 200 seconds to finish. */
const START_WITHIN_MS = 90_000;
const ANSWERS_AT_ONCE = 8;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

interface Ctx {
  job: Job;
  project: PitchProject;
  /** Shows progress on the current step. Throws when the run was stopped, so nothing more is bought. */
  progress: (note: string) => Promise<void>;
  onCost: (usd: number) => void;
}
/** What the step found, or why there was nothing to do. */
type Outcome = { note: string; skipped?: boolean };

/** A step that ran into trouble without spoiling the rest: the others still go on. */
const OPTIONAL = new Set<StepId>(["research", "sort", "audit"]);

const siteOf = (p: PitchProject) => {
  const url = /^https?:\/\//i.test(p.url) ? p.url : `https://${p.url}`;
  const path = (URL.canParse(url) ? new URL(url).pathname : "").replace(/\/+$/, "");
  // Only a real section, such as one hotel of a chain. /en or /home is still the whole site.
  return { url, domain: p.domain || cleanDomain(p.url), path: /^\/([a-z]{2}(-[a-z]{2})?|home|index(\.\w+)?)?$/i.test(path) ? "" : path };
};

/* ------------------------------------------------------------------ *
 * The steps
 * ------------------------------------------------------------------ */

async function setup({ job, project }: Ctx): Promise<Outcome> {
  if (!job.full && project.prompts.length && project.brandName) return { note: `Using the ${count(project.prompts.length, "prompt")} already in the project` };
  const plan = await planSetup({ url: siteOf(project).url, brandName: project.brandName, category: project.category, locations: project.locations, promptCount: job.promptCount });
  if (!project.prompts.length && !plan.prompts.length) throw new UserError(502, "Claude didn't come up with any prompts. Try again.");

  let markets: Market[] = [];
  let missing: string[] = [];
  if (job.full) {
    const known = await labsCountries();
    const found = plan.countries.map((iso) => ({ iso, market: marketFor(known, iso, plan.language) }));
    markets = found.flatMap((f) => (f.market ? [f.market] : [])).filter((m, i, all) => all.findIndex((x) => x.iso === m.iso) === i);
    missing = found.filter((f) => !f.market).map((f) => new Intl.DisplayNames(["en"], { type: "region" }).of(f.iso) ?? f.iso);
  }
  job.state = { ...job.state, seeds: plan.seedKeywords, suggested: plan.competitors, ownCompetitors: project.competitors.length > 0 };
  Object.assign(project, {
    domain: project.domain || cleanDomain(project.url),
    brandName: plan.brandName,
    category: plan.category,
    locations: project.locations.length ? project.locations : markets.slice(0, 1).map((m) => m.country),
    competitors: project.competitors.length ? project.competitors : plan.competitors.map((c) => c.name),
    prompts: project.prompts.length ? project.prompts : plan.prompts,
    ...(job.full ? { markets } : {}),
  } satisfies Partial<PitchProject>);
  await saveProject({ ...project, updatedAt: new Date().toISOString() });
  return {
    note: [
      `${project.brandName}, ${project.category}. ${count(project.prompts.length, "prompt")}.`,
      markets[0] && `Keywords and forecast for ${markets[0].country}${markets.length > 1 ? `, traffic also for ${markets.slice(1).map((m) => m.country).join(", ")}` : ""}.`,
      missing.length > 0 && `DataForSEO has no data for ${missing.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/** Something nice to have: when it fails the run goes on without it. */
const optional = <T>(job: Promise<T>): Promise<T | null> => job.catch(() => null);

async function research({ job, project, progress, onCost }: Ctx): Promise<Outcome> {
  const [main, ...others] = project.markets ?? [];
  if (!main) return { note: "DataForSEO has no keyword data for this location. Choose another country, or upload Semrush files in the project.", skipped: true };
  const { url, domain, path } = siteOf(project);
  const seeds = job.state.seeds ?? [];

  if (job.state.crawlId === undefined) job.state.crawlId = await optional(startCrawl(domain, url, onCost));
  const [own, ideas, ranking, similar, history, abroad] = await Promise.all([
    rankedKeywords(domain, main, onCost, path),
    seeds.length ? keywordIdeas(seeds, main, onCost) : null,
    seeds.length ? sitesRankingFor(seeds, main, onCost) : [],
    path ? [] : optional(sitesLike(domain, main, onCost)),
    path ? [] : optional(trafficHistory(domain, main, new Date(), onCost)),
    Promise.all(others.map(async (m) => ({ country: m.country, content: await optional(rankedKeywords(domain, m, onCost, path)) }))),
  ]);
  if (!job.state.rivals) {
    await progress("Choosing the direct competitors");
    job.state.rivals = await pickRivals({ name: project.brandName, domain, category: project.category, market: main.country }, project.competitors, job.state.suggested ?? [], [...ranking, ...(similar ?? [])]);
  }
  const rivals = job.state.rivals;
  await progress(`Reading ${count(rivals.length, "competitor")}`);
  const theirs = await Promise.all(rivals.map(async (r) => ({ ...r, content: await rankedKeywords(r.domain, main, onCost) })));

  const nothing: FileContent = { kind: "positions", tool: DATAFORSEO, sites: [domain], keywords: [], competitors: [], totals: { traffic: 0, ranked: 0, top10: 0 } };
  const found = theirs.flatMap((t) => (t.content ? [{ name: `DataForSEO · ${t.domain}`, content: t.content }] : []));
  if (!own && !ideas && !found.length) return { note: `DataForSEO has no search data for this business in ${main.country}.`, skipped: true };
  await saveFetched(
    `project-${project.id}`,
    [{ name: `DataForSEO · ${domain}${path}`, content: own ?? nothing }, ...found, ...(ideas ? [{ name: "DataForSEO · Keyword ideas", content: ideas }] : [])],
    { mainCountry: main.country, otherCountries: abroad.flatMap((a) => (a.content ? [{ country: a.country, content: a.content }] : [])), history: history ?? [] },
  );
  // Names the person typed stay; otherwise the project shows who was really compared.
  const names = theirs.filter((t) => t.content).map((t) => t.name);
  if (names.length && !job.state.ownCompetitors) {
    project.competitors = names;
    await saveProject({ ...project, updatedAt: new Date().toISOString() });
  }
  const dropped = theirs.filter((t) => !t.content).map((t) => t.domain);
  return {
    note: [
      own ? `${domain}${path} ranks for ${count(own.totals?.ranked ?? own.keywords.length, "keyword")} in ${main.country}.` : `${domain}${path} doesn't rank for anything in ${main.country} yet.`,
      names.length > 0 ? `Compared with ${names.join(", ")}.` : "No direct competitor found.",
      dropped.length > 0 && `No search data for ${dropped.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

const clientOf = (p: PitchProject) => ({ name: p.brandName, domain: p.domain ?? cleanDomain(p.url), industry: p.category, market: p.markets?.[0]?.country ?? p.locations.join(", "), competitors: p.competitors });

async function sort({ project }: Ctx): Promise<Outcome> {
  const owner = `project-${project.id}`;
  const files = (await loadFiles(owner)).filter((f) => f.tool === DATAFORSEO);
  if (!files.length) return { note: "Needs the keyword data from the step before.", skipped: true };
  const { fill, keywords } = await fillFromFiles(files, clientOf(project), project.goals, undefined, new Date().toISOString(), await getExtras(owner));
  await saveFill(owner, fill, keywords);
  return { note: fill.notes.join(" ") };
}

async function answers({ job, project, progress }: Ctx): Promise<Outcome> {
  const { prompts, brandName: brand, competitors } = project;
  const subject = buildSubject(project.subjectType, brand);
  if (!subject) throw new UserError(400, "The project needs a brand name to look for in the answers.");
  const model = (await readSettings()).model || serverDefaultModel();
  const { meter } = await startMeter();
  const market = project.markets?.[0];
  // Google calls the United Kingdom "uk".
  const google = market ? { country: market.iso === "GB" ? "uk" : market.iso.toLowerCase(), language: "en" } : undefined;
  const results = await readAnswers(job);
  let credits = 0;
  let limit: BudgetExceeded | null = null;
  try {
    for (let from = 0; from < prompts.length && !limit; from += ANSWERS_AT_ONCE) {
      const todo = prompts.map((prompt, index) => ({ prompt, index })).slice(from, from + ANSWERS_AT_ONCE).filter((p) => !results.some((r) => r.index === p.index && r.prompt === p.prompt));
      if (!todo.length) continue;
      await progress(`${results.length} of ${prompts.length} prompts answered`);
      await runWithConcurrency(
        todo,
        ANSWERS_AT_ONCE,
        async ({ prompt, index }): Promise<PromptResult | null> => {
          try {
            return await answerPrompt({ prompt, index, location: project.locations[0] ?? "", brand, subject, competitors, model, mock: false, meter, google, onSerpCredits: (n) => (credits += n) });
          } catch (e) {
            if (e instanceof BudgetExceeded) limit = e;
            else console.error(`Prompt ${index + 1} failed:`, e);
            return null;
          }
        },
        (r) => {
          if (r) results.push(r);
        },
        () => limit !== null,
      );
      await writeAnswers(job, results);
    }
  } finally {
    await meter.flush(meter.run.calls > 0);
    if (credits) await recordSerpSearches(undefined, credits);
  }
  if (limit) throw new UserError(429, (limit as BudgetExceeded).message);
  if (!results.length) throw new UserError(502, "ChatGPT didn't answer any prompt. Check the server's OPENAI_API_KEY and its credit, then try again.");
  const overviews = results.filter((r) => r.aiOverview?.present).length;
  const failed = prompts.length - results.length;
  return {
    note: [
      `${count(results.length, "ChatGPT answer")}${serpConfigured() ? ` and ${count(overviews, "Google AI Overview")}` : ". Google AI Overview was left out: there is no SerpApi key on the server"}.`,
      failed > 0 && `${count(failed, "prompt")} got no answer and ${failed === 1 ? "isn't" : "aren't"} counted.`,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

async function audit({ job, project, progress }: Ctx): Promise<Outcome> {
  let crawl: CrawlFacts | null = null;
  if (job.state.crawlId) {
    const until = Date.now() + 45_000;
    do {
      crawl = await optional(readCrawl(job.state.crawlId));
      if (crawl?.finished) break;
      await progress(crawl ? `${count(crawl.pages, "page")} crawled so far` : "Waiting for the crawl");
      await wait(10_000);
    } while (Date.now() < until);
  }
  const result = await runTechAudit(siteOf(project).url, undefined, crawl?.pages ? crawl : null);
  if (!result || result.mock || !result.checks.length) throw new UserError(502, result?.summary || "The audit couldn't be made.");
  job.state.audit = result;
  return { note: `Score ${result.score ?? "–"} of 100, from the homepage${crawl?.pages ? ` and ${count(crawl.pages, "crawled page")}` : ""}.` };
}

async function report({ job, project }: Ctx): Promise<Outcome> {
  const results = (await readAnswers(job)).sort((a, b) => a.index - b.index);
  const { brandName: brand, competitors, subjectType } = project;
  // The questions are about the main market; the other countries are only compared on search traffic.
  const locations = project.locations.slice(0, 1);
  const model = (await readSettings()).model || serverDefaultModel();
  const { meter } = await startMeter();
  let base: PitchInput;
  try {
    const leaderboard = buildLeaderboard(await indexMentions(results, model, false, undefined, meter), results);
    base = { brand, brandTerms: buildSubject(subjectType, brand)?.rankTerms ?? [brand], subjectType, locations, startedAt: job.startedAt, model, summary: buildSummary(brand, competitors, results, model, false, "brand", locations, subjectType), leaderboard, results, category: project.category || undefined, techAudit: job.state.audit ?? undefined };
  } finally {
    await meter.flush(meter.run.calls > 0);
  }
  const detail = buildPitchDetail(base, job.agency);
  const m = detail?.report?.metrics;
  if (!detail || !m) throw new UserError(502, "The answers couldn't be turned into a report. Try again.");
  const cited = [...new Set(results.flatMap((r) => (r.aiOverview?.sources ?? []).map((s) => s.domain).filter(Boolean)))];
  const [brandDomains, copy] = await Promise.all([findBrandDomains([...new Set(m.brands.map((b) => b.name).filter(Boolean))].slice(0, 40), cited.slice(0, 60)), writeReportCopy(reportFacts(detail))]);
  for (const r of job.state.rivals ?? []) brandDomains[r.name] = r.domain;
  if (project.domain) brandDomains[brand] = project.domain;

  // The saved run leaves out the answer text, which the report never shows. "(stored)" keeps an answer counted.
  const input: PitchInput = { ...base, brandDomains, copy, results: results.map((r) => ({ ...r, response: r.response ? "(stored)" : "" })) };
  job.runId = newRunId();
  await saveRun(project.id, { runId: job.runId, startedAt: job.startedAt, savedAt: new Date().toISOString(), brandVisibility: m.target.visibility, totalAnswers: m.totalAnswered, engines: m.answered.google_ai ? ["ChatGPT", "Google AI Overview"] : ["ChatGPT"], input });
  const template = (await getFill(`project-${project.id}`)) ? "v2" : "geo";
  job.reportId = (await createReport({ title: defaultTitle(brand, template), template, agency: job.agency, projectId: project.id, source: { type: "run", input } })).id;
  return { note: `${brand} is named in ${Math.round(m.target.visibility * 100)}% of the AI answers, #${m.targetRank} of ${m.brands.length} brands.` };
}

const STEPS: Record<StepId, (ctx: Ctx) => Promise<Outcome>> = { setup, research, sort, answers, audit, report };

/* ------------------------------------------------------------------ *
 * The worker
 * ------------------------------------------------------------------ */

/** Continues a project's run until it is finished or this function's time is nearly up, then hands over to a new one. */
export async function work(projectId: string, handOver: () => Promise<void>): Promise<void> {
  const began = Date.now();
  const job = await readJob(projectId);
  if (!job || !abandoned(job)) return;
  const worker = randomBytes(6).toString("hex");
  const renew = () => (job.lease = { worker, until: Date.now() + LEASE_MS });
  renew();
  await writeJob(job);
  // Two requests can find the same abandoned run; the last one to sign up for it gets it.
  await wait(400);
  if ((await readJob(projectId))?.lease?.worker !== worker) return;

  let stopped = false;
  let writing: Promise<void> = Promise.resolve();
  const save = () =>
    (writing = writing.then(async () => {
      if (stopped) return;
      const stored = await readJob(projectId);
      // Stopped, deleted or started anew by someone in the meantime.
      if (stored?.id !== job.id || stored.status !== "running" || stored.lease?.worker !== worker) stopped = true;
      else await writeJob(job);
    }));
  const heartbeat = setInterval(() => {
    renew();
    void save().catch(() => undefined);
  }, LEASE_MS / 3);

  try {
    for (const step of job.steps) {
      if (step.state !== "waiting" && step.state !== "working") continue;
      if (Date.now() - began > START_WITHIN_MS) {
        clearInterval(heartbeat);
        job.lease = null;
        // The lease is given up by hand here, so save() would think it was taken away.
        await writing;
        if (!stopped) {
          await writeJob(job);
          await handOver();
        }
        return;
      }
      const project = await getProject(projectId);
      if (!project) return;
      Object.assign(step, { state: "working", note: "" });
      await save();
      if (stopped) return;
      const ctx: Ctx = {
        job,
        project,
        onCost: (usd) => (job.costUsd += usd),
        progress: async (note) => {
          step.note = note;
          await save();
          if (stopped) throw new Error("Stopped");
        },
      };
      try {
        const { note, skipped } = await STEPS[step.id](ctx);
        Object.assign(step, { state: skipped ? "skipped" : "done", note });
      } catch (e) {
        if (stopped) return;
        if (!(e instanceof UserError)) console.error(`Automatic run, step ${step.id}:`, e);
        Object.assign(step, { state: "failed", note: e instanceof UserError ? e.message : "Something went wrong here. Try again." });
        if (!OPTIONAL.has(step.id)) {
          clearInterval(heartbeat);
          Object.assign(job, { status: "failed", error: step.note, lease: null });
          await writing;
          if (!stopped) await writeJob(job);
          return;
        }
      }
      await save();
      if (stopped) return;
    }
    clearInterval(heartbeat);
    Object.assign(job, { status: "done", lease: null });
    await writing;
    if (!stopped) await writeJob(job);
  } finally {
    clearInterval(heartbeat);
  }
}
