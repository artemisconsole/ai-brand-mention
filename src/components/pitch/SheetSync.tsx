"use client";

/** Keeps a project's or report's data in step with the "Data - …" tabs of one Google Sheet. */

import { useEffect, useState } from "react";
import type { LinkedSheet } from "@/lib/pitch/semrush/types";

const muted: React.CSSProperties = { color: "var(--text-secondary)" };
const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const button = "rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50";

export function SheetSync({ sheet, busy, syncing, onSync }: { sheet: LinkedSheet | null; busy: boolean; syncing: boolean; /** Resolves to the number of tabs that changed. */ onSync: (url?: string) => Promise<number> }) {
  const [link, setLink] = useState("");
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  /** Null until known, or when this server has no Google sign-in. */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/google/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((s: { configured?: boolean; signedIn?: boolean }) => live && s.configured && setSignedIn(Boolean(s.signedIn)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function sync(url?: string) {
    setError(null);
    setDone(null);
    try {
      const changed = await onSync(url);
      setLink("");
      setChanging(false);
      setDone(changed ? `${changed} ${changed === 1 ? "tab" : "tabs"} read. Fill with Claude below to put them in the report.` : "Nothing changed in the Sheet since last time.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const asks = !sheet || changing;
  const when = sheet && new Date(sheet.syncedAt).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3" style={border}>
      <p className="font-semibold">Sync from Google Sheet</p>
      {sheet && !changing ? (
        <>
          <p className="text-xs" style={muted}>
            <a href={sheet.url} target="_blank" rel="noreferrer" className="font-medium underline" style={{ color: "var(--text-primary)" }}>
              {sheet.title}
            </a>
            <span className="block">Last synced {when}</span>
            {sheet.unused.length ? <span className="block">Not used in the report: {sheet.unused.join(", ")}</span> : null}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy} onClick={() => void sync()} className={button} style={{ ...border, background: "var(--surface-1)" }}>
              {syncing ? "Syncing…" : "Sync again"}
            </button>
            <button type="button" disabled={busy} onClick={() => setChanging(true)} className="text-xs hover:underline" style={muted}>
              Use another Sheet
            </button>
          </div>
        </>
      ) : null}
      {asks ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void sync(link);
          }}
        >
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/…" aria-label="Link of the pitch Sheet" className="min-w-0 flex-1 basis-56 rounded border px-2 py-1.5 text-sm" style={{ ...border, background: "var(--surface-1)" }} />
          <button type="submit" disabled={busy || !link.trim()} className={button} style={{ ...border, background: "var(--surface-1)" }}>
            {syncing ? "Syncing…" : "Sync"}
          </button>
          <p className="w-full text-xs" style={muted}>
            Reads the tabs named “Data - Traffic”, “Data - Rankings” and “Data - Keywords”.
          </p>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs" style={{ color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : done && !syncing ? (
        <p role="status" className="text-xs font-medium">
          {done}
        </p>
      ) : null}
      {signedIn === false ? (
        <p className="text-xs" style={muted}>
          For a private Sheet,{" "}
          <a href={`/api/google/auth?returnTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`} className="font-medium underline" style={{ color: "var(--series-1)" }}>
            sign in with Google
          </a>{" "}
          first.
        </p>
      ) : null}
    </div>
  );
}
