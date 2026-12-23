"use client";

/** The list of saved Studio reports, for one project or for everyone. New ones start from a project's run, or from a file. */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { templateOf, type TemplateId } from "@/lib/pitch/templates";
import { REPORT_KIND_LABEL, type ReportKind } from "@/lib/report-builder/document";
import type { StudioReport } from "@/lib/report-builder/report";
import { api } from "./api";

/** Mirrors the server's ReportIndexRow (no server import in the browser). */
interface ReportRow {
  id: string;
  shareId?: string;
  title: string;
  template?: TemplateId;
  agency?: string;
  /** Set on reports from the first Studio. */
  kind?: ReportKind;
  projectId?: string | null;
  published: boolean;
  updatedAt: string;
}

export function StudioReports({ projectId, projectNames }: { projectId?: string; projectNames?: Record<string, string> }) {
  const [rows, setRows] = useState<ReportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const url = projectId ? `/api/reports?projectId=${encodeURIComponent(projectId)}` : "/api/reports";

  const load = useCallback(() => api<ReportRow[]>(url).then(setRows, (e: Error) => { setRows([]); setError(e.message); }), [url]);

  useEffect(() => {
    void load();
    // A report made or edited in another tab shows up when the user comes back to this one.
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const json = await file.text().then(JSON.parse).catch(() => {
        throw new Error(`${file.name} isn't a JSON file. Upload proposal-data.json or geo.json.`);
      });
      router.push(`/report/edit?id=${(await api<StudioReport>("/api/reports/import", "POST", { file: json, projectId })).id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setConfirmId(null);
    setError(null);
    try {
      await api(`/api/reports/${id}`, "DELETE");
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function copyLink(row: ReportRow) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/r/${row.shareId}`);
      setNote(`Copied the client link for “${row.title}”.`);
    } catch {
      setError("Couldn't copy. Open the report and copy it from “Client link”.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} title="proposal-data.json or geo.json from the Claude Code edition" className="rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50" style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
          {busy ? "Opening…" : "Import from Claude Code"}
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => void onFile(e)} aria-label="Report file" />
        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
          To start from a run, open its project and choose “Edit in Studio”.
        </span>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : null}
      {note ? (
        <p role="status" className="text-xs" style={{ color: "var(--text-secondary)" }}>
          {note}
        </p>
      ) : null}

      {rows === null ? (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          Loading reports...
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          No Studio reports yet.
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t py-2.5 first:border-t-0" style={{ borderColor: "var(--gridline)" }}>
              <div className="min-w-0 flex-1 basis-64">
                <a href={`/report/edit?id=${r.id}`} className="block truncate text-sm font-medium hover:underline" style={{ color: "var(--text-primary)" }}>
                  {r.title}
                </a>
                <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {[
                    r.published ? "Client link on" : "Draft",
                    r.template ? templateOf(r.template).name : `${REPORT_KIND_LABEL[r.kind ?? "proposal"]} (first Studio)`,
                    r.agency ? (r.agency === "hop" ? "Heads On Pillows" : "Artemis Digital") : null,
                    r.projectId ? projectNames?.[r.projectId] : null,
                    `updated ${new Date(r.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <a href={`/report/edit?id=${r.id}`} className="font-semibold hover:underline" style={{ color: "var(--series-1)" }}>
                  {r.template ? "Edit" : "Open"}
                </a>
                {r.published && r.shareId ? (
                  <>
                    <a href={`/r/${r.shareId}`} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: "var(--text-secondary)" }}>
                      View
                    </a>
                    <button type="button" onClick={() => void copyLink(r)} className="hover:underline" style={{ color: "var(--text-secondary)" }}>
                      Copy link
                    </button>
                  </>
                ) : null}
                {confirmId === r.id ? (
                  <>
                    <button type="button" onClick={() => void remove(r.id)} className="font-medium hover:underline" style={{ color: "var(--status-critical)" }}>
                      Delete for everyone
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="hover:underline" style={{ color: "var(--text-muted)" }}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirmId(r.id)} className="hover:underline" style={{ color: "var(--text-muted)" }}>
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
