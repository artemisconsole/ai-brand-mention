"use client";

/**
 * Which Semrush reports to export for a project, with the client's own seed keywords and competitors filled in, a link
 * that opens each report, and a tick once its file is uploaded. Claude suggests the lists; the team can change them.
 */

import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/components/report-builder/api";
import {
  competitorsAsText,
  competitorsLink,
  coverage,
  DATABASES,
  databaseName,
  EMPTY_PLAN,
  exportTarget,
  guessDatabase,
  keywordGapLink,
  keywordMagicLink,
  MAX_COMPETITORS,
  MAX_TOPICS,
  positionsLink,
  readCompetitors,
  readTopics,
  topicsAsText,
  type SemrushPlan,
} from "@/lib/pitch/semrush/guide";
import type { DataFileMeta } from "@/lib/pitch/semrush/types";

const muted: React.CSSProperties = { color: "var(--text-secondary)" };
const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const field: React.CSSProperties = { ...border, background: "var(--surface-1)", color: "var(--text-primary)" };
const button = "rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50";
const COUNTRIES = DATABASES.map((code) => ({ code, name: databaseName(code) })).sort((a, b) => a.name.localeCompare(b.name));

export function SemrushGuide({
  owner,
  website,
  brandName,
  locations,
  files,
  claudeKey,
}: {
  owner: string;
  website: string;
  brandName: string;
  locations: string[];
  files: DataFileMeta[];
  claudeKey: () => string;
}) {
  const [plan, setPlan] = useState<SemrushPlan | null>(null);
  const [draft, setDraft] = useState<{ topics: string; competitors: string } | null>(null);
  const [busy, setBusy] = useState<"suggest" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/pitch/data/${owner}/plan`;

  useEffect(() => {
    let live = true;
    api<{ plan: SemrushPlan | null }>(url).then(
      (r) => live && setPlan(r.plan ?? EMPTY_PLAN),
      (e: Error) => {
        if (!live) return;
        setPlan(EMPTY_PLAN);
        setError(e.message);
      },
    );
    return () => {
      live = false;
    };
  }, [url]);

  if (!plan) return <p className="text-sm" style={muted}>Loading…</p>;
  const db = plan.database || guessDatabase(locations, website);
  const filled = plan.topics.length > 0 || plan.competitors.length > 0;
  const target = exportTarget(website);
  const have = coverage(files, website, plan);

  async function work(kind: "suggest" | "save", job: () => Promise<{ plan: SemrushPlan }>) {
    setBusy(kind);
    setError(null);
    try {
      setPlan((await job()).plan);
      setDraft(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const save = (next: SemrushPlan) => work("save", () => api(url, "PUT", { plan: next }));
  function suggest() {
    if (filled && !window.confirm("Replace the seed keywords and competitors below with new suggestions?")) return;
    // Only a country someone chose is passed on; a guess is left for Claude to judge.
    void work("suggest", () => api(url, "POST", { database: plan!.database, apiKey: claudeKey() }));
  }

  const notes = [
    ...(plan.sharedSite && target.type === "domain"
      ? [`${target.label} seems to cover more than ${brandName}, so its traffic would come out too high. In “Edit setup”, enter the client's own page on that site as the Website URL. Step 1 then looks up only that section.`]
      : []),
    ...plan.notes,
  ];
  const seeds = plan.topics.flatMap((t) => t.seeds);
  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4" style={{ ...border, color: "var(--text-primary)" }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-xl">
          <h4 className="text-sm font-semibold">What to export from Semrush</h4>
          <p className="mt-0.5 text-xs leading-relaxed" style={muted}>
            {filled ? "Check the lists, export each report as CSV, then upload the files below." : "Claude reads the website and suggests the seed keywords and the competitors to look up."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={db} disabled={busy !== null || draft !== null} onChange={(e) => void save({ ...plan, database: e.target.value })} aria-label="Country in Semrush" className="rounded-lg border px-2 py-1.5 text-xs" style={field}>
            <option value="">Choose a country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          {draft ? null : (
            <>
              <button type="button" disabled={busy !== null} onClick={() => setDraft({ topics: topicsAsText(plan.topics), competitors: competitorsAsText(plan.competitors) })} className={button} style={border}>
                {filled ? "Edit lists" : "Enter my own"}
              </button>
              <button type="button" disabled={busy !== null} onClick={suggest} className={button} style={filled ? border : { background: "var(--series-1)", borderColor: "var(--series-1)", color: "#fff" }}>
                {busy === "suggest" ? "Reading the website…" : filled ? "Suggest again" : "Suggest with Claude"}
              </button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : null}
      {notes.map((n) => (
        <p key={n} className="rounded-lg border-l-4 px-3 py-2 text-xs leading-relaxed" style={{ borderColor: "var(--status-warning)", background: "var(--page-plane)" }}>
          {n}
        </p>
      ))}

      {draft ? (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Topics and seed keywords
            <span className="font-normal" style={muted}>
              One topic per line, up to {MAX_TOPICS}: the name, a colon, then its keywords with commas.
            </span>
            <textarea value={draft.topics} onChange={(e) => setDraft({ ...draft, topics: e.target.value })} rows={5} placeholder={"Resort stays: dalat resort, resort da lat\nWedding venues: dalat wedding venue, outdoor wedding dalat"} className="rounded border px-3 py-2 text-sm font-normal" style={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Competitors
            <span className="font-normal" style={muted}>
              One website per line, up to {MAX_COMPETITORS}. The name after the comma is optional.
            </span>
            <textarea value={draft.competitors} onChange={(e) => setDraft({ ...draft, competitors: e.target.value })} rows={5} placeholder={"terracottaresort.com, Terracotta Hotel\nanamandara-resort.com"} className="rounded border px-3 py-2 text-sm font-normal" style={field} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy !== null} onClick={() => void save({ ...plan, topics: readTopics(draft.topics), competitors: readCompetitors(draft.competitors, plan.competitors) })} className={button} style={{ background: "var(--series-1)", borderColor: "var(--series-1)", color: "#fff" }}>
              {busy === "save" ? "Saving…" : "Save lists"}
            </button>
            <button type="button" disabled={busy !== null} onClick={() => setDraft(null)} className={button} style={border}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <ol className="flex flex-col">
          <Step n={1} done={have.client} title={`${brandName}: rankings and traffic`} fills="traffic, forecast">
            <p style={muted}>
              Organic Research → Positions for <b className="break-all">{target.label}</b>
              {target.type === "domain" ? "" : target.type === "subfolder" ? " (as a subfolder, so the rest of the site isn't counted)" : " (as an exact URL)"}. Export up to 10,000 rows, sorted by traffic.
            </p>
            <Actions>
              <Open href={positionsLink(website, db)}>Open Positions</Open>
            </Actions>
          </Step>

          <Step n={2} done={plan.competitors.length > 0 && have.competitors.length === plan.competitors.length} title="Competitors: the same report for each" fills="traffic comparison, rankings table" count={plan.competitors.length ? `${have.competitors.length} of ${plan.competitors.length} uploaded` : undefined}>
            {plan.competitors.length ? (
              <ul className="flex flex-col">
                {plan.competitors.map((c) => (
                  <li key={c.domain} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t py-2 first:border-t-0" style={border}>
                    <span className="min-w-0 flex-1 basis-56">
                      <span className="flex flex-wrap items-center gap-x-2">
                        <b>{c.name}</b>
                        <span className="break-all" style={muted}>
                          {c.domain}
                        </span>
                        <span className="rounded-full border px-2 py-px text-[11px]" style={{ ...border, ...muted }}>
                          {c.use === "topics" ? "Topic ideas" : "Traffic comparison"}
                        </span>
                      </span>
                      {c.why ? (
                        <span className="block" style={muted}>
                          {c.why}
                        </span>
                      ) : null}
                    </span>
                    {have.competitors.includes(c.domain) ? <Done /> : <Open href={positionsLink(c.domain, db)}>Open Positions</Open>}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={muted}>No competitors yet. Let Claude suggest them, or enter your own.</p>
            )}
            <Actions>
              {plan.competitors.length ? <Copy text={plan.competitors.map((c) => c.domain).join("\n")}>Copy websites</Copy> : null}
              <Open href={competitorsLink(website, db)}>See who Semrush lists as competitors</Open>
            </Actions>
          </Step>

          <Step n={3} done={have.keywordLists > 0 && have.keywordLists >= plan.topics.length} title="Seed keywords: what people search for" fills="topics, search demand, forecast" count={have.keywordLists ? `${have.keywordLists}${plan.topics.length ? ` of ${plan.topics.length}` : ""} uploaded` : undefined}>
            <p style={muted}>Keyword Magic Tool, one export per topic. Click a keyword to open it, set Volume from 10, and export the first 1,000 rows, sorted by volume.</p>
            {plan.topics.length ? (
              <ul className="flex flex-col">
                {plan.topics.map((t) => (
                  <li key={t.name} className="flex flex-wrap items-center gap-1.5 border-t py-2 first:border-t-0" style={border}>
                    <b className="mr-1 basis-full sm:basis-40">{t.name}</b>
                    {t.seeds.map((k) => (
                      <a key={k} href={keywordMagicLink(k, db)} target="_blank" rel="noreferrer" title={`Open “${k}” in the Keyword Magic Tool`} className="rounded-full border px-2.5 py-0.5 hover:bg-[var(--page-plane)]" style={border}>
                        {k}
                      </a>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p style={muted}>No seed keywords yet. Let Claude suggest them, or enter your own.</p>
            )}
            {seeds.length ? (
              <Actions>
                <Copy text={seeds.join("\n")}>Copy all keywords</Copy>
              </Actions>
            ) : null}
          </Step>

          <Step n={4} done={have.gap} title="Keyword Gap" fills="rankings table" count="Optional">
            <p style={muted}>
              Only if you skip step 2: Keyword Gap compares {target.type === "domain" ? target.label : "the client"} with up to four competitors in one file. Choose “All keywords” in the table before exporting.
            </p>
            <Actions>
              <Open href={keywordGapLink(db)}>Open Keyword Gap</Open>
              {plan.competitors.length ? <Copy text={[target.q, ...plan.competitors.slice(0, 4).map((c) => c.domain)].join("\n")}>Copy websites</Copy> : null}
            </Actions>
          </Step>
        </ol>
      )}
    </div>
  );
}

function Step({ n, done, title, fills, count, children }: { n: number; done: boolean; title: string; fills: string; count?: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 border-t py-3 first:border-t-0 first:pt-0 last:pb-0" style={border}>
      <span
        className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold"
        style={done ? { background: "var(--sentiment-positive)", borderColor: "var(--sentiment-positive)", color: "#fff" } : { ...border, ...muted }}
        aria-label={done ? `Step ${n}, uploaded` : `Step ${n}`}
      >
        {done ? "✓" : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-xs leading-relaxed">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-semibold">{title}</span>
          <span style={muted}>
            fills {fills}
            {count ? ` · ${count}` : ""}
          </span>
        </p>
        {children}
      </div>
    </li>
  );
}

const Actions = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-x-4 gap-y-1">{children}</div>;

const Done = () => (
  <span className="font-medium" style={{ color: "var(--sentiment-positive)" }}>
    ✓ Uploaded
  </span>
);

const Open = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-medium hover:underline" style={{ color: "var(--series-1)" }}>
    {children} ↗
  </a>
);

function Copy({ text, children }: { text: string; children: ReactNode }) {
  const [state, setState] = useState<"copied" | "failed" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState(null), 2000);
  }
  return (
    <button type="button" onClick={() => void copy()} className="font-medium hover:underline" style={{ color: "var(--series-1)" }}>
      {state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy" : children}
    </button>
  );
}
