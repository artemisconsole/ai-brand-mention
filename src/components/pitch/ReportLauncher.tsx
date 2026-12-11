"use client";

import { useState } from "react";
import type { PitchInput } from "@/lib/pitch/adapter";
import type { Agency } from "@/lib/pitch/shared";

/** Keep only the most recent N report payloads in localStorage, so opening many reports doesn't fill it up. */
function pruneReports(keep: number) {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("abm.report.")) keys.push(k);
    }
    // The id embeds Date.now() in base36, so lexical order ≈ chronological order.
    keys.sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - keep))) localStorage.removeItem(k);
  } catch {
    // Pruning is best-effort.
  }
}

/** Opens the client-facing "Executive AI visibility" report in a new browser tab, handing the run data over through
 * localStorage (same-origin, shared across tabs). The report tab renders /report and offers the agency toggle and
 * "Download PDF" there. */
export function ReportLauncher({
  input,
  label = "AI visibility report",
  agency,
  projectId,
}: {
  input: PitchInput;
  label?: string;
  /** Brand used when creating an editable Studio report (user can switch it in the editor). */
  agency?: Agency;
  /** Links the new Studio report back to its project, if known. */
  projectId?: string;
}) {
  const [err, setErr] = useState(false);
  const [studioBusy, setStudioBusy] = useState(false);
  const [studioErr, setStudioErr] = useState<string | null>(null);

  function open() {
    try {
      const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(`abm.report.${id}`, JSON.stringify(input));
      pruneReports(8);
      const w = window.open(`/report?k=${encodeURIComponent(id)}`, "_blank", "noopener");
      if (!w) setErr(true);
      else setErr(false);
    } catch {
      setErr(true);
    }
  }

  /** Create a server-persisted, editable Studio document from this run, then open the block editor. */
  async function openStudio() {
    setStudioBusy(true);
    setStudioErr(null);
    try {
      const res = await fetch("/api/reports/from-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, agency, projectId }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Couldn't create the report (${res.status})`);
      }
      const doc = (await res.json()) as { id: string };
      const w = window.open(`/report/edit?id=${encodeURIComponent(doc.id)}`, "_blank", "noopener");
      if (!w) setStudioErr("Allow pop-ups to open the editor.");
    } catch (e) {
      setStudioErr(e instanceof Error ? e.message : "Couldn't create the report.");
    } finally {
      setStudioBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={open}
        className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
        style={{ background: "var(--series-1)" }}
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M3 2h7l3 3v9H3zM10 2v3h3M5.5 8.5h5M5.5 11h5" />
        </svg>
        {label}
      </button>
      <button
        type="button"
        onClick={() => void openStudio()}
        disabled={studioBusy}
        className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
        style={{ borderColor: "var(--series-1)", color: "var(--series-1)", background: "transparent" }}
        title="Create an editable, shareable report you can drag-and-drop, edit, and auto-fill from a CSV or Google Sheet"
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M2 11.5 10.5 3l2.5 2.5L4.5 14H2zM9 4.5 11.5 7" />
        </svg>
        {studioBusy ? "Creating…" : "Edit in Studio"}
      </button>
      {err ? (
        <span className="text-xs" style={{ color: "var(--status-critical)" }}>
          Allow pop-ups to open the report.
        </span>
      ) : null}
      {studioErr ? (
        <span className="text-xs" style={{ color: "var(--status-critical)" }}>
          {studioErr}
        </span>
      ) : null}
    </span>
  );
}
