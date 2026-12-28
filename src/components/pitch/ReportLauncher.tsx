"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/components/report-builder/api";
import type { PitchInput } from "@/lib/pitch/adapter";
import type { SemrushFill } from "@/lib/pitch/semrush/types";
import type { AuditRun } from "@/lib/pitch/techAudit";
import { TEMPLATES, type TemplateId } from "@/lib/pitch/templates";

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

/** Room the menu needs below its button; with less it opens upwards. */
const MENU_HEIGHT = 190;

const POPUP_HELP = "Your browser blocked the new tab. Allow pop-ups for this site and try again.";

/**
 * What a finished run can become: a report to read and print, or the same report in the Studio to change its text.
 * A report opens in its own tab, with the run handed over through localStorage (same origin, shared across tabs).
 */
export function ReportLauncher({ input, projectId }: { input: PitchInput; projectId?: string }) {
  /** Where the open menu sits in the window, or null while it is closed. */
  const [menu, setMenu] = useState<React.CSSProperties | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The menu doesn't move with the page, so it closes when the page does.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      menuButton.current?.focus();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  function toggleMenu() {
    const at = menuButton.current?.getBoundingClientRect();
    if (menu || !at) return setMenu(null);
    const right = Math.max(8, document.documentElement.clientWidth - at.right);
    const up = window.innerHeight - at.bottom < MENU_HEIGHT && at.top > MENU_HEIGHT;
    setMenu(up ? { right, bottom: window.innerHeight - at.top + 4 } : { right, top: at.bottom + 4 });
  }

  /** Opens a tab at once, while the click still allows it, and sends it on when its address is known. */
  async function open(address: () => Promise<string>) {
    setMenu(null);
    setError(null);
    const tab = openTab("about:blank");
    if (!tab) return setError(POPUP_HELP);
    setBusy(true);
    try {
      tab.location.href = await address();
    } catch (e) {
      tab.close();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** The run with the project's latest website audit, which may be newer than the run. */
  async function current(): Promise<PitchInput> {
    const latest = projectId ? await api<{ audit: AuditRun | null }>(`/api/pitch/tech-audit?project=${encodeURIComponent(projectId)}`).catch(() => null) : null;
    return latest?.audit ? { ...input, techAudit: latest.audit.proposal } : input;
  }

  const view = (template: TemplateId) =>
    open(async () => {
      // The project's Semrush data may be newer than the run, so it is fetched now rather than saved with the run.
      const [run, data] = await Promise.all([current(), projectId ? api<{ fill: SemrushFill | null }>(`/api/pitch/data/project-${projectId}`) : null]);
      const id = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      try {
        pruneReports(7);
        localStorage.setItem(`abm.report.${id}`, JSON.stringify({ ...run, semrush: data?.fill ?? undefined }));
      } catch {
        throw new Error("This browser's storage is full or turned off, so the report can't open. Use “Edit in Studio” instead.");
      }
      return `/report?k=${id}&layout=${template}${projectId ? `&project=${encodeURIComponent(projectId)}` : ""}`;
    });

  const edit = (template: TemplateId) => open(async () => `/report/edit?id=${(await api<{ id: string }>("/api/reports/from-run", "POST", { input: await current(), template, projectId })).id}`);

  const button = "rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-60";
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => void view("geo")} className={button} style={{ background: "var(--series-1)", borderColor: "var(--series-1)", color: "#fff" }}>
        GEO snapshot
      </button>
      <button type="button" disabled={busy} onClick={() => void view("v2")} className={button} style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}>
        Full proposal
      </button>
      <button ref={menuButton} type="button" onClick={toggleMenu} disabled={busy} aria-expanded={menu !== null} aria-haspopup="menu" className={button} style={{ borderColor: "var(--series-1)", color: "var(--series-1)" }}>
        {busy ? "Opening…" : "Edit in Studio ▾"}
      </button>
      {/* Drawn on the page itself, because the panels around the button cut off what sticks out of them. */}
      {menu
        ? createPortal(
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} aria-hidden />
              <div role="menu" className="fixed z-50 flex w-56 flex-col rounded-lg border p-1 shadow-lg" style={{ ...menu, background: "var(--surface-1)", borderColor: "var(--border-hairline)" }}>
                {TEMPLATES.map((c) => (
                  <button key={c.id} type="button" role="menuitem" onClick={() => void edit(c.id)} className="rounded-md px-2.5 py-1.5 text-left hover:bg-[var(--page-plane)]">
                    <span className="block text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                      {c.name}
                    </span>
                    <span className="block text-xs" style={{ color: "var(--text-muted)" }}>
                      {c.hint}
                    </span>
                  </button>
                ))}
              </div>
            </>,
            document.body,
          )
        : null}
      {error ? (
        <span role="alert" className="text-xs" style={{ color: "var(--status-critical)" }}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
