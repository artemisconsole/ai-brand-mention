"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";
import { StudioReports } from "@/components/report-builder/StudioReports";
import { AutoProgress, AutoStart, useServerSetup } from "./AutoRun";
import { ReportLauncher } from "./ReportLauncher";
import { SemrushData } from "./SemrushData";
import { api } from "@/components/report-builder/api";
import type { PitchProject } from "@/lib/pitch/projects";
import type { RunRecord } from "@/lib/pitch/runs";
import { parseKeywordMatrixTsv } from "@/lib/pitch/keywordMatrix";
import { SUBJECT_TYPES, SUBJECT_TYPE_LABEL, type SubjectType } from "@/lib/types";

const inputStyle: React.CSSProperties = { background: "var(--surface-1)", color: "var(--text-primary)", borderColor: "var(--border-hairline)" };
const field = "rounded border px-3 py-2 text-sm outline-none";
const PROMPT_COUNTS = [5, 10, 15, 20, 25, 30];

type PromptRow = { id: string; text: string };
const rowId = () => `pr_${Math.random().toString(36).slice(2, 9)}`;

/** The host of a URL or domain string, for the favicon (null when it has no dot, e.g. a bare brand name). */
function domainOf(s: string): string | null {
  const raw = (s || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  const host = raw.split(/[/?#]/)[0];
  return host && host.includes(".") ? host.toLowerCase() : null;
}

/** A project's website favicon (Google's service), falling back to its initial on no site / load error. */
function Favicon({ url, name, size = 32 }: { url: string; name?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const d = domainOf(url);
  const box: React.CSSProperties = { width: size, height: size, minWidth: size };
  if (!d || failed) {
    return (
      <span style={{ ...box, background: "var(--page-plane)", color: "var(--text-muted)", fontSize: size * 0.42 }} className="flex items-center justify-center rounded-md border font-semibold uppercase" aria-hidden>
        {(name || d || "·").trim().charAt(0)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=64`} alt="" title={d} style={box} className="rounded-md border bg-white object-contain p-0.5" onError={() => setFailed(true)} />
  );
}

interface Draft {
  id?: string;
  url: string;
  brandName: string;
  subjectType: SubjectType;
  category: string;
  competitors: string;
  locations: string;
  keywords: string;
  keywordMatrixTsv: string;
  prompts: PromptRow[];
  promptCount: number;
}
const emptyDraft: Draft = { url: "", brandName: "", subjectType: "brand", category: "", competitors: "", locations: "", keywords: "", keywordMatrixTsv: "", prompts: [], promptCount: 10 };

function toDraft(p: PitchProject): Draft {
  return {
    id: p.id,
    url: p.url,
    brandName: p.brandName,
    subjectType: p.subjectType,
    category: p.category,
    competitors: p.competitors.join(", "),
    locations: p.locations.join(", "),
    keywords: (p.keywords ?? []).join("\n"),
    keywordMatrixTsv: p.keywordMatrixTsv ?? "",
    prompts: p.prompts.map((t) => ({ id: rowId(), text: t })),
    promptCount: p.prompts.length ? Math.min(30, Math.max(5, p.prompts.length)) : 10,
  };
}
const splitComma = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
const splitLines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

/** Projects: create a pitch by website URL (auto-proposed with the OpenAI key), edit the setup, save for the team. */
export function ProjectsView({ openaiApiKey, onOpenSettings, onRun }: { openaiApiKey: string; onOpenSettings: () => void; onRun: (project: PitchProject) => void }) {
  const [projects, setProjects] = useState<PitchProject[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selPrompts, setSelPrompts] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<PitchProject | null>(null);
  const [runs, setRuns] = useState<RunRecord[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  /** Counts automatic runs started from this page, so the progress panel looks again. */
  const [starts, setStarts] = useState(0);
  const [finishes, setFinishes] = useState(0);
  const serverSetup = useServerSetup();
  const hadPastedMatrix = Boolean(draft?.id && projects?.find((p) => p.id === draft.id)?.keywordMatrixTsv);

  function openDraft(d: Draft) {
    setError(null);
    setSelPrompts(new Set());
    setDraft(d);
  }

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

  /** Show a project the server has just made or changed. */
  async function openSaved(id: string) {
    const all = await api<PitchProject[]>("/api/pitch/projects").catch(() => null);
    if (!all) return;
    setProjects(all);
    setSelected(all.find((p) => p.id === id) ?? null);
  }

  async function runAutomatically(p: PitchProject) {
    setError(null);
    setBusy("auto");
    try {
      await api("/api/pitch/auto", "POST", { projectId: p.id, promptCount: p.prompts.length || undefined });
      setStarts((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  /** Fetch a fresh proposal. `mode` "fill" replaces the whole setup; "more" only appends new prompts. */
  async function proposeFromUrl(mode: "fill" | "more") {
    if (!draft?.url.trim()) return;
    setBusy(mode === "more" ? "more" : "propose");
    setError(null);
    try {
      const r = await fetch("/api/pitch/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: draft.url, openaiKey: openaiApiKey, locationHint: draft.locations, count: draft.promptCount }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Couldn't read that site");
      const newPrompts: string[] = Array.isArray(d.prompts) ? d.prompts.map((x: unknown) => String(x).trim()).filter(Boolean) : [];
      if (mode === "more") {
        setDraft((cur) => {
          if (!cur) return cur;
          const have = new Set(cur.prompts.map((p) => p.text.trim().toLowerCase()));
          const extra = newPrompts.filter((t) => !have.has(t.toLowerCase())).map((t) => ({ id: rowId(), text: t }));
          return { ...cur, prompts: [...cur.prompts, ...extra] };
        });
      } else {
        set({
          brandName: d.brandName || draft.brandName,
          category: d.category || draft.category,
          competitors: Array.isArray(d.competitors) && d.competitors.length ? d.competitors.join(", ") : draft.competitors,
          prompts: newPrompts.length ? newPrompts.map((t) => ({ id: rowId(), text: t })) : draft.prompts,
        });
      }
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
        domain: domainOf(draft.url),
        brandName: draft.brandName.trim(),
        subjectType: draft.subjectType,
        category: draft.category.trim(),
        competitors: splitComma(draft.competitors),
        locations: splitComma(draft.locations),
        keywords: splitLines(draft.keywords),
        keywordMatrixTsv: draft.keywordMatrixTsv.trim(),
        prompts: draft.prompts.map((p) => p.text.trim()).filter(Boolean),
      };
      const r = await fetch("/api/pitch/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Save failed");
      await load();
      setDraft(null);
      // A new project opens on its own page, where the next steps are: upload Semrush files and run it.
      if (!draft.id || selected?.id === d?.id) setSelected(d as PitchProject);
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
    const toggleSel = (id: string) =>
      setSelPrompts((s) => {
        const next = new Set(s);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    const removeSelected = () => {
      set({ prompts: draft.prompts.filter((p) => !selPrompts.has(p.id)) });
      setSelPrompts(new Set());
    };
    const selectedCount = draft.prompts.filter((p) => selPrompts.has(p.id)).length;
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
            <Favicon url={draft.url} name={draft.brandName} size={40} />
            <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Website URL
              <input value={draft.url} onChange={(e) => set({ url: e.target.value })} placeholder="e.g. danpal.com.au" className={`${field} w-full`} style={inputStyle} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium" style={{ color: "var(--text-primary)" }}>
              Prompts
              <select value={draft.promptCount} onChange={(e) => set({ promptCount: Number(e.target.value) })} className={field} style={inputStyle} title="How many buyer prompts to propose">
                {PROMPT_COUNTS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!draft.url.trim() || busy === "propose"}
              onClick={() => void proposeFromUrl("fill")}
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
            <label className="flex flex-col gap-1 text-xs font-medium md:col-span-2" style={{ color: "var(--text-primary)" }}>
              Service / conversion keywords <span style={{ color: "var(--text-muted)" }}>(one per line, up to 10 — Google SEO ranking is checked for these)</span>
              <textarea value={draft.keywords} onChange={(e) => set({ keywords: e.target.value })} rows={4} placeholder={"luxury halong bay cruise booking\nbest overnight cruise halong bay\nhalong bay cruise price"} className={`${field} font-mono`} style={inputStyle} />
            </label>
            {draft.id ? null : (
              <p className="text-xs md:col-span-2" style={{ color: "var(--text-muted)" }}>
                Semrush files: create the project first, then upload them on its page.
              </p>
            )}
            {/* The earlier way to add rankings. Shown only where a project still uses it; new data goes in the Semrush data panel. */}
            {hadPastedMatrix ? <label className="flex flex-col gap-1 text-xs font-medium md:col-span-2" style={{ color: "var(--text-primary)" }}>
              Pasted keyword matrix <span style={{ color: "var(--text-muted)" }}>(used until this project has rankings from an uploaded Semrush file)</span>
              <textarea
                value={draft.keywordMatrixTsv}
                onChange={(e) => set({ keywordMatrixTsv: e.target.value })}
                rows={5}
                spellCheck={false}
                placeholder={"Keyword\tVolume\tIntent\tyourdomain.com\tcompetitor.com\nkomodo tour\t2900\tTransactional\t8\t2"}
                className={`${field} font-mono`}
                style={inputStyle}
              />
              {(() => {
                const t = draft.keywordMatrixTsv.trim();
                if (!t) return <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>Tab-separated: a header row with Keyword, Volume and Intent columns, then one column per domain with its Google position. Stored on the project and reused for every run &amp; report.</span>;
                const res = parseKeywordMatrixTsv(t, { targetDomain: domainOf(draft.url) });
                return (
                  <span style={{ color: res.matrix ? "var(--text-secondary)" : "var(--status-critical, #D64545)", fontWeight: 400 }}>
                    {res.matrix
                      ? `✓ ${res.matrix.rows.length} keyword${res.matrix.rows.length === 1 ? "" : "s"} × ${res.matrix.competitors.length} sites parsed${res.warnings.length ? ` · ${res.warnings.length} warning${res.warnings.length === 1 ? "" : "s"}` : ""}.`
                      : res.errors[0] ?? "Could not read the paste."}
                  </span>
                );
              })()}
            </label> : null}
          </div>

          {/* Visual buyer-prompt editor: each prompt is an editable row you can tick, remove, add to, or extend with AI. */}
          <div className="mt-4 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                Buyer prompts <span style={{ color: "var(--text-muted)" }}>({draft.prompts.length} — these run as-is when you click Run)</span>
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {selectedCount > 0 ? (
                  <button type="button" onClick={removeSelected} className="rounded-md border px-2 py-1 font-medium" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
                    Remove selected ({selectedCount})
                  </button>
                ) : null}
                <button type="button" onClick={() => set({ prompts: [...draft.prompts, { id: rowId(), text: "" }] })} className="rounded-md border px-2 py-1 font-medium" style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
                  + Add prompt
                </button>
                <button
                  type="button"
                  disabled={!draft.url.trim() || busy === "more"}
                  onClick={() => void proposeFromUrl("more")}
                  className="rounded-md px-2 py-1 font-semibold text-white disabled:opacity-50"
                  style={{ background: "var(--series-1)" }}
                  title="Propose more buyer prompts with AI"
                >
                  {busy === "more" ? "Proposing..." : "✨ Propose more"}
                </button>
              </div>
            </div>
            {draft.prompts.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs" style={{ borderColor: "var(--border-hairline)", color: "var(--text-muted)" }}>
                No prompts yet. Auto-fill from the site, add one, or let AI propose them.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {draft.prompts.map((row, i) => (
                  <li key={row.id} className="flex items-center gap-2 rounded-lg border px-2 py-1.5" style={{ borderColor: selPrompts.has(row.id) ? "var(--series-1)" : "var(--border-hairline)", background: "var(--surface-1)" }}>
                    <input type="checkbox" checked={selPrompts.has(row.id)} onChange={() => toggleSel(row.id)} className="h-4 w-4 shrink-0 cursor-pointer" aria-label="Select prompt" />
                    <span className="w-5 shrink-0 text-right text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                      {i + 1}
                    </span>
                    <input
                      value={row.text}
                      onChange={(e) => set({ prompts: draft.prompts.map((p) => (p.id === row.id ? { ...p, text: e.target.value } : p)) })}
                      placeholder="A buyer question, with no brand names"
                      className="min-w-0 flex-1 rounded border-0 bg-transparent px-1 py-1 text-sm outline-none focus:ring-1 focus:ring-[var(--series-1)]"
                      style={{ color: "var(--text-primary)" }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        set({ prompts: draft.prompts.filter((p) => p.id !== row.id) });
                        setSelPrompts((s) => {
                          const next = new Set(s);
                          next.delete(row.id);
                          return next;
                        });
                      }}
                      className="shrink-0 rounded px-1.5 text-sm font-semibold hover:bg-[var(--page-plane)]"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Remove prompt"
                      title="Remove"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}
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

  // --- New project: automatic -----------------------------------------------------------------------------------
  if (creating) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            New project
          </h3>
          <button type="button" onClick={() => setCreating(false)} className="text-sm hover:underline" style={{ color: "var(--text-muted)" }}>
            Back to projects
          </button>
        </div>
        <Panel title="Proposal from a website" subtitle="competitors, keywords, traffic, AI answers and the audit are looked up for you">
          <AutoStart
            onOpenSettings={onOpenSettings}
            onManual={() => {
              setCreating(false);
              openDraft({ ...emptyDraft });
            }}
            onStarted={(id) => {
              setStarts((n) => n + 1);
              void openSaved(id).then(() => setCreating(false));
            }}
          />
        </Panel>
      </div>
    );
  }

  // --- Project detail (config + run + history) ----------------------------------------------------------------
  if (selected) {
    const p = selected;
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            <Favicon url={p.domain || p.url} name={p.brandName} size={40} />
            <div className="min-w-0">
              <h3 className="truncate text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                {p.brandName || p.domain || p.url}
              </h3>
              <p className="truncate text-xs" style={{ color: "var(--text-muted)" }}>
                {[p.domain || p.url, p.category].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setSelected(null)} className="text-sm hover:underline" style={{ color: "var(--text-muted)" }}>
            Back to projects
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {serverSetup?.ready ? (
            <button type="button" disabled={busy === "auto"} onClick={() => void runAutomatically(p)} className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--series-1)" }}>
              Run everything
            </button>
          ) : null}
          <button type="button" onClick={() => onRun(p)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${serverSetup?.ready ? "border" : "text-white"}`} style={serverSetup?.ready ? { borderColor: "var(--border-hairline)", color: "var(--text-primary)" } : { background: "var(--series-1)" }}>
            {serverSetup?.ready ? "Run AI answers only" : "Run this project"}
          </button>
          <button type="button" onClick={() => openDraft(toDraft(p))} className="rounded-lg border px-4 py-2 text-sm font-semibold" style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
            Edit setup
          </button>
        </div>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {serverSetup?.ready ? "Run everything also fetches competitors, keywords and traffic from DataForSEO and audits the site. It goes on with the tab closed. " : ""}
          {serverSetup?.ready ? "Run AI answers only" : "Running"} asks the {p.prompts.length} prompt{p.prompts.length === 1 ? "" : "s"} below on ChatGPT (and Google AI Overview with a SerpApi key), then saves the report here — no need to re-enter anything.
        </p>

        {error ? (
          <p role="alert" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
            {error}
          </p>
        ) : null}
        <AutoProgress key={`run-${p.id}`} projectId={p.id} starts={starts} onFinished={() => {
            setFinishes((n) => n + 1);
            void openSaved(p.id);
          }} />

        <Panel title="Setup">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Row label="Track by" value={SUBJECT_TYPE_LABEL[p.subjectType]} />
            <Row label="Locations" value={p.locations.join(", ") || "–"} />
            <Row label="Competitors" value={p.competitors.join(", ") || "–"} />
            {p.markets?.length ? <Row label="Search data from" value={p.markets.map((m, i) => (i ? m.country : `${m.country} (main)`)).join(", ")} /> : null}
            <Row label="Prompts" value={String(p.prompts.length)} />
          </dl>
          {p.prompts.length ? (
            <ol className="mt-3 flex flex-col gap-1 border-t pt-3 text-sm" style={{ borderColor: "var(--gridline)" }}>
              {p.prompts.map((q, i) => (
                <li key={i} className="flex gap-2" style={{ color: "var(--text-secondary)" }}>
                  <span className="w-5 shrink-0 text-right text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
                    {i + 1}
                  </span>
                  <span className="min-w-0">{q}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </Panel>

        <Panel title="Keyword and traffic data" subtitle="fills rankings, traffic, topics and the forecast in this project's proposals">
          <SemrushData
            key={`${p.id}-${finishes}`}
            owner={`project-${p.id}`}
            client={{ name: p.brandName, domain: p.domain ?? domainOf(p.url) ?? "", industry: p.category, market: p.locations.join(", "), competitors: p.competitors }}
          />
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
                    <ReportLauncher input={run.input.category ? run.input : { ...run.input, category: p.category }} projectId={p.id} />
                    <button type="button" onClick={() => void removeRun(run.runId)} className="text-xs hover:underline" style={{ color: "var(--text-muted)" }}>
                      Delete
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Studio reports" subtitle="change the text, then send the client a link or PDF">
          <StudioReports key={`${p.id}-${finishes}`} projectId={p.id} />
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
        <button type="button" onClick={() => setCreating(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-white" style={{ background: "var(--series-1)" }}>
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
              <div className="flex items-start gap-3">
                <Favicon url={p.domain || p.url} name={p.brandName} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold" style={{ color: "var(--text-primary)" }}>
                    {p.brandName || p.domain || p.url}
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
                <button type="button" onClick={() => openDraft(toDraft(p))} className="hover:underline" style={{ color: "var(--text-muted)" }}>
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
