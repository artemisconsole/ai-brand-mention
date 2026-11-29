"use client";

import { useState } from "react";
import type { PitchInput } from "@/lib/pitch/adapter";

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
export function ReportLauncher({ input, label = "AI visibility report" }: { input: PitchInput; label?: string }) {
  const [err, setErr] = useState(false);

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

  return (
    <span className="inline-flex items-center gap-2">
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
      {err ? (
        <span className="text-xs" style={{ color: "var(--status-critical)" }}>
          Allow pop-ups to open the report.
        </span>
      ) : null}
    </span>
  );
}
