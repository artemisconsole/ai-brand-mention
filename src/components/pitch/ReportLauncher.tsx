"use client";

import { useState } from "react";
import type { PitchInput } from "@/lib/pitch/adapter";
import { api } from "@/components/report-builder/api";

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

/** Open a tab during the click, so the browser doesn't treat it as a pop-up. Null when it was blocked. */
function openTab(url: string): Window | null {
  // The "noopener" feature would make window.open return null even on success, so the link is cut by hand instead.
  const tab = window.open(url, "_blank");
  if (tab) tab.opener = null;
  return tab;
}

const POPUP_HELP = "Your browser blocked the new tab. Allow pop-ups for this site and try again.";
type Kind = "geo" | "proposal";
const EDIT_CHOICES: Array<{ kind: Kind; label: string; hint: string }> = [
  { kind: "geo", label: "GEO snapshot", hint: "AI visibility only" },
  { kind: "proposal", label: "Full proposal", hint: "GEO, SEO, forecast and audit" },
];

/**
 * What a finished run can become: the GEO snapshot or the full proposal to read and print, or either one as an
 * editable Studio report. The read-only reports open /report in a new tab, with the run handed over through
 * localStorage (same origin, shared across tabs).
 */
export function ReportLauncher({ input, projectId }: { input: PitchInput; projectId?: string }) {
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function view(kind: Kind) {
    setError(null);
    try {
      pruneReports(7);
      const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(`abm.report.${id}`, JSON.stringify(input));
      if (!openTab(`/report?k=${encodeURIComponent(id)}&layout=${kind === "geo" ? "geo" : "v2"}`)) setError(POPUP_HELP);
    } catch {
      setError("This browser's storage is full or turned off, so the report can't open. Use “Edit in Studio” instead.");
    }
  }

  async function edit(kind: Kind) {
    setMenu(false);
    setError(null);
    const tab = openTab("about:blank");
    if (!tab) return setError(POPUP_HELP);
    setBusy(true);
    try {
      const doc = await api<{ id: string }>("/api/reports/from-run", "POST", { input, kind, projectId });
      tab.location.href = `/report/edit?id=${doc.id}`;
    } catch (e) {
      tab.close();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const button = "rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-60";
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => view("geo")} className={button} style={{ background: "var(--series-1)", borderColor: "var(--series-1)", color: "#fff" }}>
        GEO snapshot
      </button>
      <button type="button" onClick={() => view("proposal")} className={button} style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
        Full proposal
      </button>
      <span className="relative">
        <button type="button" onClick={() => setMenu((o) => !o)} disabled={busy} aria-expanded={menu} aria-haspopup="menu" className={button} style={{ borderColor: "var(--series-1)", color: "var(--series-1)" }}>
          {busy ? "Creating..." : "Edit in Studio ▾"}
        </button>
        {menu ? (
          <>
            <span className="fixed inset-0 z-10" onClick={() => setMenu(false)} aria-hidden />
            <span role="menu" className="absolute right-0 z-20 mt-1 flex w-56 flex-col rounded-lg border p-1 shadow-lg" style={{ background: "var(--surface-1)", borderColor: "var(--border-hairline)" }}>
              {EDIT_CHOICES.map((c) => (
                <button key={c.kind} type="button" role="menuitem" onClick={() => void edit(c.kind)} className="rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--page-plane)]">
                  <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    {c.label}
                  </span>
                  <span className="block text-xs" style={{ color: "var(--text-muted)" }}>
                    {c.hint}
                  </span>
                </button>
              ))}
            </span>
          </>
        ) : null}
      </span>
      {error ? (
        <span role="alert" className="text-xs" style={{ color: "var(--status-critical)" }}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
