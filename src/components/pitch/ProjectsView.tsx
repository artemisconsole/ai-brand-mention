"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";
import { ReportLauncher } from "./ReportLauncher";
import type { PitchProject } from "@/lib/pitch/projects";
import type { RunRecord } from "@/lib/pitch/runs";
import { SUBJECT_TYPES, SUBJECT_TYPE_LABEL, type SubjectType } from "@/lib/types";

const inputStyle: React.CSSProperties = { background: "var(--surface-1)", color: "var(--text-primary)", borderColor: "var(--border-hairline)" };
const field = "rounded border px-3 py-2 text-sm outline-none";

interface Draft {
  id?: string;
  url: string;
  brandName: string;
  subjectType: SubjectType;
  category: string;
  goals: string;
  budget: string;
  competitors: string;
  locations: string;
  prompts: string;
}
const emptyDraft: Draft = { url: "", brandName: "", subjectType: "brand", category: "", goals: "", budget: "", competitors: "", locations: "Da Nang", prompts: "" };

function toDraft(p: PitchProject): Draft {
  return { id: p.id, url: p.url, brandName: p.brandName, subjectType: p.subjectType, category: p.category, goals: p.goals, budget: p.budget, competitors: p.competitors.join(", "), locations: p.locations.join(", "), prompts: p.prompts.join("\n") };
}
const splitComma = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const splitLines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** Projects: create a pitch by website URL (auto-proposed with the OpenAI key), edit the setup, save for the team. */
export function ProjectsView({ openaiApiKey, onOpenSettings, onRun }: { openaiApiKey: string; onOpenSettings: () => void; onRun: (project: PitchProject) => void }) {
  const [projects, setProjects] = useState<PitchProject[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selected, setSelected] = useState<PitchProject | null>(null);
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  async function load() {
    const r = await fetch("/api/pitch/projects", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setProjects((await r.json()) as PitchProject[]);
    else setProjects([]);
  }
  useEffect(() => {
    let cancelled = false;
    async function run() {
      const r = await fetch("/api/pitch/projects", { cache: "no-store" }).catch(() => null);
      if (cancelled) return;
      setProjects(r?.ok ? ((await r.json()) as PitchProject[]) : []);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      if (!selected) {
        setRuns(null);
        return;
      }
      const r = await fetch(`/api/pitch/projects/${selected.id}/runs`, { cache: "no-store" }).catch(() => null);
      if (cancelled) return;
      setRuns(r?.ok ? ((await r.json()) as RunRecord[]) : []);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [selected]);

  async function removeRun(runId: string) {
    if (!selected) return;
    await fetch(`/api/pitch/projects/${selected.id}/runs?runId=${encodeURIComponent(runId)}`, { method: "DELETE" }).catch(() => null);
    const r = await fetch(`/api/pitch/projects/${selected.id}/runs`, { cache: "no-store" }).catch(() => null);
    setRuns(r?.ok ? ((await r.json()) as RunRecord[]) : []);
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  async function proposeFromUrl() {
    if (!draft?.url.trim()) return;
    setBusy("propose");
    setError(null);
    try {
      const r = await fetch("/api/pitch/propose", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: draft.url, openaiKey: openaiApiKey, locationHint: draft.locations }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Couldn't read that site");
      set({
        brandName: d.brandName || draft.brandName,
        category: d.category || draft.category,
        competitors: Array.isArray(d.competitors) && d.competitors.length ? d.competitors.join(", ") : draft.competitors,
        prompts: Array.isArray(d.prompts) && d.prompts.length ? d.prompts.join("\n") : draft.prompts,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Propose failed");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!draft) return;
    if (!draft.brandName.trim()) {
      setError("Brand name is required.");
      return;
    }
    setBusy("save");
    setError(null);
    try {
      const body = {
        id: draft.id,
        url: draft.url.trim(),
        domain: null,
        brandName: draft.brandName.trim(),
        subjectType: draft.subjectType,
        category: draft.category.trim(),
        goals: draft.goals.trim(),
        budget: draft.budget.trim(),
        competitors: splitComma(draft.competitors),
        locations: splitComma(draft.locations),
        prompts: splitLines(draft.prompts),
      };
      const r = await fetch("/api/pitch/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Save failed");
      await load();
      setDraft(null);
      if (selected && d?.id === selected.id) setSelected(d as PitchProject);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(null);
    }
  }

  async function remove(id: string) {
    await fetch(`/api/pitch/projects/${id}`, { method: "DELETE" }).catch(() => null);
    setConfirmId(null);
    await load();
  }

  // --- Create / edit form -------------------------------------------------------------------------------------
  if (draft) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            {draft.id ? "Edit project" : "New project"}
          </h3>
          <button type="button" onClick={() => setDraft(null)} className="text-sm hover:underline" style={{ color: "var(--text-muted)" }}>
            Back to projects
          </button>
        </div>

        {error ? (
          <p className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
            {error}
          </p>
        ) : null}

        <Panel title="Website" subtitle="paste the prospect's site, then auto-fill the setup with your OpenAI key">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex min-w-[260px] flex-1 flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Website URL
              <input value={draft.url} onChange={(e) => set({ url: e.target.value })} placeholder="e.g. danpal.com.au" className={`${field} w-full`} style={inputStyle} />
            </label>
            <button
              type="button"
              disabled={!draft.url.trim() || busy === "propose"}
              onClick={() => void proposeFromUrl()}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--series-1)" }}
            >
              {busy === "propose" ? "Reading site..." : "Auto-fill from site"}
            </button>
          </div>
          {!openaiApiKey.trim() ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No OpenAI key set, so auto-fill uses placeholders.{" "}
              <button type="button" onClick={onOpenSettings} className="font-medium underline" style={{ color: "var(--series-1)" }}>
                Add it in Settings
              </button>{" "}
              for a real proposal.
            </p>
          ) : null}
        </Panel>

        <Panel title="Setup" subtitle="edit anything the proposal suggested">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Brand name
              <input value={draft.brandName} onChange={(e) => set({ brandName: e.target.value })} placeholder="e.g. Danpal Australia" className={field} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Track by
              <select value={draft.subjectType} onChange={(e) => set({ subjectType: e.target.value as SubjectType })} className={field} style={inputStyle}>
                {SUBJECT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {SUBJECT_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Category
              <input value={draft.category} onChange={(e) => set({ category: e.target.value })} placeholder="e.g. Polycarbonate roofing in Australia" className={field} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Locations <span style={{ color: "var(--text-muted)" }}>(comma-separated)</span>
              <input value={draft.locations} onChange={(e) => set({ locations: e.target.value })} placeholder="e.g. Da Nang, Nha Trang" className={field} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium md:col-span-2" style={{ color: "var(--text-primary)" }}>
              Competitors <span style={{ color: "var(--text-muted)" }}>(comma-separated)</span>
              <input value={draft.competitors} onChange={(e) => set({ competitors: e.target.value })} placeholder="e.g. InterContinental, Sheraton" className={field} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Goals <span style={{ color: "var(--text-muted)" }}>(optional)</span>
              <input value={draft.goals} onChange={(e) => set({ goals: e.target.value })} placeholder="what the pitch should show" className={field} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Budget <span style={{ color: "var(--text-muted)" }}>(optional, for reference)</span>
              <input value={draft.budget} onChange={(e) => set({ budget: e.target.value })} placeholder="e.g. $2,000 / month" className={field} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium md:col-span-2" style={{ color: "var(--text-primary)" }}>
              Buyer prompts <span style={{ color: "var(--text-muted)" }}>(one per line; these are the questions a run asks)</span>
              <textarea value={draft.prompts} onChange={(e) => set({ prompts: e.target.value })} rows={8} placeholder={"Best luxury beachfront hotel in Da Nang\nWhere to stay in Da Nang for a honeymoon"} className={`${field} font-mono`} style={inputStyle} />
            </label>
          </div>
        </Panel>

        <div className="flex gap-2">
          <button type="button" disabled={busy === "save"} onClick={() => void save()} className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--series-1)" }}>
            {busy === "save" ? "Saving..." : draft.id ? "Save changes" : "Create project"}
          </button>
          <button type="button" onClick={() => setDraft(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold" style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  // --- Project detail (config + run + history) ----------------------------------------------------------------
  if (selected) {
    const p = selected;
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              {p.brandName}
            </h3>
            <p className="truncate text-xs" style={{ color: "var(--text-muted)" }}>
              {[p.domain || p.url, p.category].filter(Boolean).join(" · ")}
            </p>
          </div>
          <button type="button" onClick={() => setSelected(null)} className="text-sm hover:underline" style={{ color: "var(--text-muted)" }}>
            Back to projects
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onRun(p)} className="rounded-lg px-4 py-2 text-sm font-semibold text-white" style={{ background: "var(--series-1)" }}>
            Run this project
          </button>
          <button type="button" onClick={() => { setError(null); setDraft(toDraft(p)); }} className="rounded-lg border px-4 py-2 text-sm font-semibold" style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
            Edit setup
          </button>
        </div>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Running switches to the Analysis tab, asks the {p.prompts.length} prompt{p.prompts.length === 1 ? "" : "s"} on ChatGPT (and Google AI Overview with a SerpApi key), then saves the report here.
        </p>

        <Panel title="Setup">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Row label="Track by" value={SUBJECT_TYPE_LABEL[p.subjectType]} />
            <Row label="Locations" value={p.locations.join(", ") || "–"} />
            <Row label="Competitors" value={p.competitors.join(", ") || "–"} />
            <Row label="Prompts" value={String(p.prompts.length)} />
            {p.goals ? <Row label="Goals" value={p.goals} /> : null}
            {p.budget ? <Row label="Budget" value={p.budget} /> : null}
          </dl>
        </Panel>

        <Panel title="Run history" subtitle="saved reports for this project">
          {runs === null ? (
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>Loading...</p>
          ) : runs.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>No runs yet. Click &ldquo;Run this project&rdquo; to create the first report.</p>
          ) : (
            <div className="flex flex-col">
              {runs.map((run) => (
                <div key={run.runId} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t py-2.5 first:border-t-0" style={{ borderColor: "var(--gridline)" }}>
                  <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    {new Date(run.startedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    {run.brandVisibility != null ? `${Math.round(run.brandVisibility * 100)}% visibility · ` : ""}
                    {run.totalAnswers} answers · {run.engines.join(" + ")}
                  </span>
                  <span className="ml-auto flex items-center gap-3">
                    <ReportLauncher input={run.input} label="View report" />
                    <button type="button" onClick={() => void removeRun(run.runId)} className="text-xs hover:underline" style={{ color: "var(--text-muted)" }}>
                      Delete
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    );
  }

  // --- Projects list ------------------------------------------------------------------------------------------
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
          Projects
        </h3>
        <button type="button" onClick={() => { setError(null); setDraft({ ...emptyDraft }); }} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white" style={{ background: "var(--series-1)" }}>
          + New project
        </button>
      </div>

      {projects === null ? (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Loading projects...
        </p>
      ) : projects.length === 0 ? (
        <p className="rounded-lg border px-4 py-6 text-center text-sm" style={{ borderColor: "var(--border-hairline)", color: "var(--text-muted)" }}>
          No projects yet. Create one from a prospect&apos;s website URL to set up a pitch.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {projects.map((p) => (
            <div key={p.id} className="flex flex-col gap-2 rounded-xl border p-4" style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>
                    {p.brandName}
                  </p>
                  <p className="truncate text-xs" style={{ color: "var(--text-muted)" }}>
                    {[p.domain || p.url, p.category].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </div>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {p.prompts.length} prompts · {p.competitors.length} competitors · {p.locations.length || 0} location{p.locations.length === 1 ? "" : "s"}
              </p>
              <div className="mt-1 flex items-center gap-3 text-xs">
                <button type="button" onClick={() => setSelected(p)} className="font-medium hover:underline" style={{ color: "var(--series-1)" }}>
                  Open
                </button>
                <button type="button" onClick={() => { setError(null); setDraft(toDraft(p)); }} className="hover:underline" style={{ color: "var(--text-muted)" }}>
                  Edit
                </button>
                {confirmId === p.id ? (
                  <>
                    <button type="button" onClick={() => void remove(p.id)} className="font-medium hover:underline" style={{ color: "var(--status-critical)" }}>
                      Confirm delete
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="hover:underline" style={{ color: "var(--text-muted)" }}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmId(p.id)} className="hover:underline" style={{ color: "var(--text-muted)" }}>
                    Delete
                  </button>
                )}
                <span className="ml-auto" style={{ color: "var(--text-muted)" }}>
                  {new Date(p.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
        {label}
      </dt>
      <dd className="break-words" style={{ color: "var(--text-primary)" }}>
        {value}
      </dd>
    </div>
  );
}
