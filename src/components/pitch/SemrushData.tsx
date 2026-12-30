"use client";

/** Upload keyword and traffic files, and have Claude sort them into the report. Used in a project and in the Studio. */

import { useEffect, useRef, useState } from "react";
import { api } from "@/components/report-builder/api";
import { decodeFile, readTable, TableError } from "@/lib/pitch/semrush/parse";
import { FILE_KIND_LABEL, type ClientInfo, type DataFileMeta, type LinkedSheet, type SemrushFill } from "@/lib/pitch/semrush/types";
import { SemrushGuide } from "./SemrushGuide";
import { SheetSync } from "./SheetSync";

interface Stored {
  files: DataFileMeta[];
  fill: SemrushFill | null;
  sheet: LinkedSheet | null;
}

const muted: React.CSSProperties = { color: "var(--text-secondary)" };
const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const button = "rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50";

const claudeKey = () => {
  try {
    return localStorage.getItem("abm.anthropicApiKey") ?? "";
  } catch {
    return "";
  }
};

export function SemrushData({
  owner,
  client,
  guide,
  inReport,
  onFill,
}: {
  owner: string;
  client: ClientInfo;
  /** In a project: shows what to export from Semrush for this website. */
  guide?: { website: string; locations: string[] };
  /** In the Studio: when the data in this report was made, or null when it has none. Left out in a project. */
  inReport?: string | null;
  /** Called with the latest data after Claude has filled it, or when the user takes it over into the report. */
  onFill?: (fill: SemrushFill) => void;
}) {
  const [stored, setStored] = useState<Stored | null>(null);
  const [busy, setBusy] = useState<"upload" | "sync" | "fill" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [pasted, setPasted] = useState("");
  const [focus, setFocus] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const url = `/api/pitch/data/${owner}`;

  useEffect(() => {
    let live = true;
    api<Stored>(url).then(
      (s) => live && setStored(s),
      (e: Error) => {
        if (!live) return;
        setStored({ files: [], fill: null, sheet: null });
        setError(e.message);
      },
    );
    return () => {
      live = false;
    };
  }, [url]);

  async function work(kind: "upload" | "fill", job: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await job();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const setFiles = (files: DataFileMeta[]) => setStored((s) => ({ sheet: s?.sheet ?? null, files, fill: files.length ? (s?.fill ?? null) : null }));

  const upload = (list: File[]) =>
    work("upload", async () => {
      for (const file of list) {
        let content;
        try {
          content = readTable(decodeFile(await file.arrayBuffer()), client.domain);
        } catch (e) {
          throw new Error(e instanceof TableError ? `${file.name}: ${e.message}` : `${file.name} couldn't be read.`);
        }
        setFiles((await api<Stored>(url, "POST", { name: file.name, content })).files);
      }
    });

  const addPasted = () =>
    work("upload", async () => {
      setFiles((await api<Stored>(url, "POST", { name: `Pasted table ${new Date().toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}`, content: readTable(pasted, client.domain) })).files);
      setPasted("");
    });

  const addSheet = () =>
    work("upload", async () => {
      setFiles((await api<Stored>(url, "POST", { url: link, domain: client.domain })).files);
      setLink("");
    });

  /** Throws, because the panel that asked for it shows the problem. */
  const sync = async (link?: string) => {
    setBusy("sync");
    try {
      const next = await api<{ files: DataFileMeta[]; sheet: LinkedSheet; changed: number }>(`${url}/sync`, "POST", { url: link, domain: client.domain });
      setStored((s) => ({ fill: s?.fill ?? null, files: next.files, sheet: next.sheet }));
      return next.changed;
    } finally {
      setBusy(null);
    }
  };

  const remove = (id: string) => work("upload", async () => setFiles((await api<Stored>(`${url}?file=${id}`, "DELETE")).files));

  const fill = () =>
    work("fill", async () => {
      const next = await api<{ fill: SemrushFill; files: DataFileMeta[] }>(`${url}/fill`, "POST", { client, focus, apiKey: claudeKey() });
      setStored((s) => ({ sheet: s?.sheet ?? null, ...next }));
      onFill?.(next.fill);
    });

  if (!stored) return <p className="text-sm" style={muted}>Loading…</p>;
  const { files, fill: made, sheet } = stored;
  const changed = made && files.some((f) => f.addedAt > made.updatedAt);
  return (
    <div className="flex flex-col gap-3 text-sm" style={{ color: "var(--text-primary)" }}>
      <SheetSync sheet={sheet} busy={busy !== null} syncing={busy === "sync"} onSync={sync} />
      {guide ? <SemrushGuide owner={owner} website={guide.website} locations={guide.locations} brandName={client.name} files={files} claudeKey={claudeKey} /> : null}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload([...e.dataTransfer.files]);
        }}
        className="flex flex-col items-start gap-2 rounded-lg border border-dashed p-3"
        style={border}
      >
        <button type="button" disabled={busy !== null} onClick={() => input.current?.click()} className={button} style={{ ...border, background: "var(--surface-1)" }}>
          {busy === "upload" ? "Reading…" : "Upload CSV"}
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept=".csv,.tsv,.txt,text/csv"
          className="hidden"
          aria-label="CSV files"
          onChange={(e) => {
            const list = [...(e.target.files ?? [])];
            e.target.value = "";
            void upload(list);
          }}
        />
        {guide ? (
          <p className="text-xs" style={muted}>
            Drop the exported files here, all at once if you like. Each one is recognised by its columns.
          </p>
        ) : (
          <ul className="list-disc pl-4 text-xs leading-relaxed" style={muted}>
            <li>
              <b>Organic Positions</b> for {client.domain || "the client"}: traffic, forecast
            </li>
            <li>
              <b>Organic Positions</b> per competitor: comparison
            </li>
            <li>
              <b>Keyword Gap</b>: rankings table
            </li>
            <li>Any keyword list: topics and search demand</li>
          </ul>
        )}
        <details className="w-full text-xs">
          <summary className="cursor-pointer" style={muted}>
            Paste a table or add one tab of a Google Sheet
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={4} placeholder="Paste rows with their header" aria-label="Pasted table" className="w-full rounded border p-2 font-mono text-xs" style={{ ...border, background: "var(--surface-1)" }} />
            <button type="button" disabled={!pasted.trim() || busy !== null} onClick={() => void addPasted()} className={`${button} self-start`} style={border}>
              Add pasted table
            </button>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/…" aria-label="Google Sheet link" className="w-full rounded border p-2" style={{ ...border, background: "var(--surface-1)" }} />
            <button type="button" disabled={!link.trim() || busy !== null} onClick={() => void addSheet()} className={`${button} self-start`} style={border}>
              Add Google Sheet
            </button>
          </div>
        </details>
      </div>

      {files.length ? (
        <ul className="flex flex-col">
          {files.map((f) => (
            <li key={f.id} className="flex items-start gap-2 border-t py-1.5 first:border-t-0" style={border}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={f.name}>
                  {f.name}
                </span>
                <span className="block text-xs" style={muted}>
                  {[f.synced ? "Google Sheet" : null, FILE_KIND_LABEL[f.kind], f.sites.length === 1 ? f.sites[0] : f.sites.length ? `${f.sites.length} sites` : null, `${f.rowCount.toLocaleString("en-US")} rows`].filter(Boolean).join(" · ")}
                </span>
              </span>
              <button type="button" disabled={busy !== null} onClick={() => void remove(f.id)} aria-label={`Delete ${f.name}`} className="px-1 text-xs hover:underline" style={muted}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {files.length ? (
        <>
          <label className="flex flex-col gap-1 text-xs" style={muted}>
            What to focus on (optional)
            <input value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. weddings and family stays, not corporate" className="rounded border px-2 py-1.5 text-sm" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }} />
          </label>
          <button type="button" disabled={busy !== null} onClick={() => void fill()} className={`${button} self-start text-white`} style={{ background: "var(--series-1)", borderColor: "var(--series-1)" }}>
            {busy === "fill" ? "Claude is sorting the keywords…" : made ? "Fill again with Claude" : "Fill with Claude"}
          </button>
          <p className="text-xs" style={muted}>
            Claude picks and groups the keywords. Every number is added up from your files.
          </p>
        </>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : null}

      {made && busy !== "fill" ? (
        <div className="rounded-lg border p-3 text-xs leading-relaxed" style={border} role="status">
          <p className="font-semibold">
            {inReport === undefined ? "Ready for this project's reports" : inReport === made.updatedAt ? "In this report" : "Ready to use"} · {new Date(made.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          </p>
          <ul className="mt-1 list-disc pl-4" style={muted}>
            {made.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {changed ? <p className="mt-1.5 font-medium">The files changed after this. Fill again to include them.</p> : null}
          {inReport !== undefined && inReport !== made.updatedAt && onFill ? (
            <button type="button" onClick={() => onFill(made)} className={`${button} mt-2`} style={border}>
              Use in this report
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
