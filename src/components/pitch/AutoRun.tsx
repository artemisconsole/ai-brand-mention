"use client";

/** Automatic runs: the short form that starts one, and its progress. The work happens on the server. */

import { useEffect, useRef, useState } from "react";
import { api } from "@/components/report-builder/api";
import { STEP_LABEL, type JobView, type ServerSetup, type StepState } from "@/lib/pitch/auto/view";
import type { Agency } from "@/lib/pitch/shared";

const muted: React.CSSProperties = { color: "var(--text-secondary)" };
const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const inputStyle: React.CSSProperties = { ...border, background: "var(--surface-1)", color: "var(--text-primary)" };
const field = "w-full rounded border px-3 py-2 text-sm font-normal outline-none";
const label = "flex min-w-0 flex-col gap-1 text-xs font-medium";
const primary = "rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";

function Problem({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
      {children}
    </p>
  );
}

/** What the server has for automatic runs. Null while loading or when it can't be read. */
export function useServerSetup(): ServerSetup | null {
  const [setup, setSetup] = useState<ServerSetup | null>(null);
  useEffect(() => {
    let live = true;
    api<ServerSetup>("/api/pitch/auto").then(
      (s) => live && setSetup(s),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  return setup;
}

export function AutoStart({ onStarted, onManual, onOpenSettings }: { onStarted: (projectId: string) => void; onManual: () => void; onOpenSettings: () => void }) {
  const setup = useServerSetup();
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [compare, setCompare] = useState("");
  const [promptCount, setPromptCount] = useState(10);
  const [agency, setAgency] = useState<Agency>("hop");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const locations = [location, ...compare.split(",")].map((s) => s.trim()).filter(Boolean);
      onStarted((await api<{ projectId: string }>("/api/pitch/auto", "POST", { url, category, locations, promptCount, agency })).projectId);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
      className="flex flex-col gap-4"
      style={{ color: "var(--text-primary)" }}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className={label}>
          Website
          <input required autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="example.com" className={field} style={inputStyle} />
          <span className="font-normal" style={muted}>
            For one branch of a chain, use its own page, such as example.com/bangkok
          </span>
        </label>
        <label className={label}>
          Main category
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Boutique hotel in Sydney" className={field} style={inputStyle} />
        </label>
        <label className={label}>
          Main market
          <input required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Australia" className={field} style={inputStyle} />
          <span className="font-normal" style={muted}>
            The country customers search from. Keywords and the forecast are for this one
          </span>
        </label>
        <label className={label}>
          Also compare traffic in (optional)
          <input value={compare} onChange={(e) => setCompare(e.target.value)} placeholder="New Zealand, United Kingdom, United States" className={field} style={inputStyle} />
          <span className="font-normal" style={muted}>
            Up to 3 countries, separated by commas
          </span>
        </label>
        <label className={label}>
          Proposal from
          <select value={agency} onChange={(e) => setAgency(e.target.value as Agency)} className={field} style={inputStyle}>
            <option value="hop">HOP</option>
            <option value="artemis">Artemis Digital</option>
          </select>
        </label>
        <label className={label}>
          Questions to ask the AI engines
          <select value={promptCount} onChange={(e) => setPromptCount(Number(e.target.value))} className={field} style={inputStyle}>
            {[5, 10, 15, 20, 25, 30].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {setup && !setup.ready ? (
        <p className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--status-warning, #d97706)" }}>
          Automatic runs need these on the server first: {setup.items.filter((i) => i.required && !i.set).map((i) => i.name).join(", ")}.{" "}
          <button type="button" onClick={onOpenSettings} className="font-medium underline">
            See what each is for
          </button>
        </p>
      ) : null}
      {error ? <Problem>{error}</Problem> : null}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy || !url.trim() || !location.trim() || setup?.ready === false} className={primary} style={{ background: "var(--series-1)" }}>
          {busy ? "Starting…" : "Make the proposal"}
        </button>
        <button type="button" onClick={onManual} className="text-sm hover:underline" style={muted}>
          Set it up by hand instead
        </button>
      </div>
    </form>
  );
}

const MARK: Record<StepState, { sign: string; colour: string; word: string }> = {
  waiting: { sign: "○", colour: "var(--text-muted)", word: "waiting" },
  working: { sign: "●", colour: "var(--series-1)", word: "in progress" },
  done: { sign: "✓", colour: "#1BAF7A", word: "done" },
  skipped: { sign: "–", colour: "var(--text-muted)", word: "skipped" },
  failed: { sign: "✗", colour: "var(--status-critical)", word: "failed" },
};

const POLL_MS = 4000;

/** Follows a project's run. `onFinished` fires when it ends while being watched, so the page can load what it made. */
export function AutoProgress({ projectId, starts, onFinished }: { projectId: string; starts: number; onFinished: () => void }) {
  const [job, setJob] = useState<JobView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0);
  const finished = useRef(onFinished);
  useEffect(() => {
    finished.current = onFinished;
  });

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let wasActive = false;
    async function look() {
      const next = await api<{ job: JobView | null }>(`/api/pitch/auto/${projectId}`).then(
        (r) => r.job,
        () => undefined,
      );
      if (!live) return;
      // A missed look says nothing about the run, so keep showing the last one and try again.
      if (next !== undefined) {
        setJob(next);
        if (wasActive && next && !next.active) finished.current();
        wasActive = Boolean(next?.active);
        if (!next?.active) return;
      }
      timer = setTimeout(() => void look(), POLL_MS);
    }
    void look();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [projectId, starts, nudge]);

  async function act(action: "retry" | "stop") {
    setError(null);
    try {
      setJob((await api<{ job: JobView }>(`/api/pitch/auto/${projectId}`, "POST", { action })).job);
      setNudge((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!job) return null;
  const incomplete = job.steps.some((s) => s.state === "failed");
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }} aria-label="Automatic run">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold" role="status">
          {job.active ? "Making the proposal" : job.status === "done" ? (incomplete ? "Proposal ready, with parts missing" : "Proposal ready") : "The run stopped"}
        </h4>
        {job.active ? (
          <button type="button" onClick={() => void act("stop")} className="text-xs hover:underline" style={muted}>
            Stop
          </button>
        ) : null}
      </div>
      <ol className="flex flex-col gap-2 text-sm">
        {job.steps.map((s) => (
          <li key={s.id} className="flex gap-2">
            <span aria-hidden className={`w-4 shrink-0 text-center ${s.state === "working" ? "animate-pulse" : ""}`} style={{ color: MARK[s.state].colour }}>
              {MARK[s.state].sign}
            </span>
            <span className="min-w-0">
              <span style={s.state === "waiting" ? { color: "var(--text-muted)" } : undefined}>{STEP_LABEL[s.id]}</span>
              <span className="sr-only"> ({MARK[s.state].word})</span>
              {s.note ? (
                <span className="block text-xs leading-relaxed" style={s.state === "failed" ? { color: "var(--status-critical)" } : muted}>
                  {s.note}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
      {job.active ? (
        <p className="text-xs" style={muted}>
          You can close this tab. The run goes on, and the proposal will be here.
        </p>
      ) : null}
      {error ? <Problem>{error}</Problem> : null}
      {job.active ? null : (
        <div className="flex flex-wrap items-center gap-3">
          {job.status === "done" && job.reportId ? (
            <a href={`/report/edit?id=${job.reportId}`} target="_blank" rel="noopener" className={primary} style={{ background: "var(--series-1)" }}>
              Open the proposal
            </a>
          ) : null}
          {job.status === "failed" || incomplete ? (
            <button type="button" onClick={() => void act("retry")} className="rounded-lg border px-4 py-2 text-sm font-semibold" style={border}>
              {job.status === "failed" ? "Continue the run" : "Try the missing parts again"}
            </button>
          ) : null}
          {job.costUsd > 0 ? (
            <span className="text-xs" style={muted}>
              DataForSEO: ${job.costUsd.toFixed(2)}
            </span>
          ) : null}
        </div>
      )}
    </section>
  );
}

/** Settings: which keys the server has. Names only; the values never reach the browser. */
export function ServerKeysPanel() {
  const setup = useServerSetup();
  if (!setup) return null;
  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }}>
      <div>
        <h3 className="text-sm font-semibold">Automatic runs</h3>
        <p className="text-xs" style={muted}>
          These keys are on the server, so a run goes on with the tab closed. Add them in Vercel → Settings → Environment Variables, then redeploy.
        </p>
      </div>
      <ul className="flex flex-col text-sm">
        {setup.items.map((i) => (
          <li key={i.name} className="flex gap-3 border-t py-2 first:border-t-0" style={border}>
            <span className="w-16 shrink-0 text-xs font-semibold leading-5" style={{ color: i.set ? "#1BAF7A" : i.required ? "var(--status-critical)" : "var(--text-muted)" }}>
              {i.set ? "Set" : i.required ? "Missing" : "Optional"}
            </span>
            <span className="min-w-0">
              <code className="break-words text-xs">{i.name}</code>
              <span className="block text-xs" style={muted}>
                {i.why}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs" style={muted}>
        DataForSEO today: ${setup.dataForSeo.spentTodayUsd.toFixed(2)} of the ${setup.dataForSeo.limitUsd.toFixed(0)} daily limit (DATAFORSEO_DAILY_LIMIT_USD).
      </p>
    </section>
  );
}
