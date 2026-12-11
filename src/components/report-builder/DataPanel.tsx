"use client";

/**
 * Report Studio editor — data panel.
 *
 * Upload a CSV (read as text) or paste a published Google Sheet URL, list the report's datasets, and
 * run "Auto-map with Claude" which asks the server to fill block data; on success the whole editor
 * document is replaced with the returned report. The Anthropic key is read from / written to the same
 * per-browser localStorage slot the rest of the app uses (`abm.anthropicApiKey`); it is never sent to
 * our own servers except as the per-request key, mirroring ChatGptTab.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReportDocument } from "@/lib/report-builder/document";
import { Btn, Field, TextArea, TextInput } from "@/components/report-builder/ui";

/** Mirror of the server's ReportDatasetMeta contract (kept local so no server module is imported). */
interface DatasetMeta {
  id: string;
  source: "csv" | "googlesheet";
  name: string;
  columns: string[];
  rowCount: number;
  sourceUrl?: string;
  createdAt: string;
}

const ANTHROPIC_KEY = "abm.anthropicApiKey";

export function DataPanel({
  reportId,
  onReplaceDoc,
  pushToast,
}: {
  reportId: string;
  onReplaceDoc: (doc: ReportDocument) => void;
  pushToast: (msg: string, kind?: "ok" | "err") => void;
}) {
  const [datasets, setDatasets] = useState<DatasetMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetUrl, setSheetUrl] = useState("");
  const [csvName, setCsvName] = useState("");
  // DataPanel only mounts on client interaction (the Data tab), so reading localStorage in the lazy
  // initializer is safe and avoids a setState-in-effect.
  const [apiKey, setApiKey] = useState(() => {
    try {
      return localStorage.getItem(ANTHROPIC_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [instructions, setInstructions] = useState("");
  const [mappingId, setMappingId] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const persistKey = (v: string) => {
    setApiKey(v);
    try {
      if (v) localStorage.setItem(ANTHROPIC_KEY, v);
      else localStorage.removeItem(ANTHROPIC_KEY);
    } catch {
      /* ignore */
    }
  };

  // Pure fetch (no setState) so it can be awaited from both the load effect and the refresh handler.
  const fetchDatasets = useCallback(async (): Promise<DatasetMeta[]> => {
    const res = await fetch(`/api/reports/${reportId}/data`);
    if (!res.ok) throw new Error(`Failed to load datasets (${res.status})`);
    const rows = (await res.json()) as DatasetMeta[];
    return Array.isArray(rows) ? rows : [];
  }, [reportId]);

  const loadDatasets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDatasets(await fetchDatasets());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load datasets.");
      setDatasets([]);
    } finally {
      setLoading(false);
    }
  }, [fetchDatasets]);

  useEffect(() => {
    let cancelled = false;
    fetchDatasets()
      .then((rows) => {
        if (cancelled) return;
        setDatasets(rows);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Could not load datasets.");
        setDatasets([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchDatasets]);

  async function postDataset(body: Record<string, unknown>, label: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/data`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Upload failed (${res.status})`);
      }
      await loadDatasets();
      pushToast(`${label} added.`, "ok");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Upload failed.";
      setError(msg);
      pushToast(msg, "err");
    } finally {
      setBusy(false);
    }
  }

  async function onCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = csvName.trim() || file.name.replace(/\.csv$/i, "");
    try {
      const csv = await file.text();
      await postDataset({ source: "csv", name, csv }, "CSV dataset");
      setCsvName("");
    } catch {
      const msg = "Could not read that file.";
      setError(msg);
      pushToast(msg, "err");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onAddSheet() {
    const url = sheetUrl.trim();
    if (!url) return;
    await postDataset({ source: "googlesheet", url }, "Google Sheet");
    setSheetUrl("");
  }

  async function onAutomap(datasetId: string) {
    setMappingId(datasetId);
    setSummary(null);
    setError(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/automap`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datasetId,
          instructions: instructions.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Auto-map failed (${res.status})`);
      }
      const data = (await res.json()) as { report: ReportDocument; summary: string };
      onReplaceDoc(data.report);
      setSummary(data.summary || "Report updated.");
      pushToast("Claude mapped the dataset into the report.", "ok");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Auto-map failed.";
      setError(msg);
      pushToast(msg, "err");
    } finally {
      setMappingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-lg border p-3" style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}>
        <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          Add data
        </h3>
        <Field label="Upload CSV" hint="The file is read in your browser and sent as raw CSV text.">
          <div className="flex flex-col gap-1.5">
            <TextInput value={csvName} onChange={setCsvName} placeholder="Dataset name (optional)" />
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={onCsvFile}
              className="text-xs"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>
        </Field>
        <Field label="Google Sheet URL" hint="Paste a published / shared sheet link.">
          <div className="flex items-end gap-1.5">
            <div className="flex-1">
              <TextInput value={sheetUrl} onChange={setSheetUrl} placeholder="https://docs.google.com/spreadsheets/…" />
            </div>
            <Btn onClick={onAddSheet} disabled={busy || !sheetUrl.trim()}>
              Add
            </Btn>
          </div>
        </Field>
      </div>

      <div className="flex flex-col gap-3 rounded-lg border p-3" style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            Datasets
          </h3>
          <Btn variant="ghost" onClick={() => void loadDatasets()}>
            Refresh
          </Btn>
        </div>

        <Field label="Anthropic API key (optional)" hint="Stored in this browser only; used for auto-mapping.">
          <TextInput value={apiKey} onChange={persistKey} type="password" placeholder="sk-ant-…" />
        </Field>
        <Field label="Mapping instructions (optional)">
          <TextArea value={instructions} rows={2} onChange={setInstructions} placeholder="e.g. Use column “Brand” for the bar chart labels." />
        </Field>

        {loading ? (
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Loading datasets…
          </p>
        ) : datasets.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            No datasets yet. Add a CSV or a Google Sheet above.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {datasets.map((d) => (
              <div key={d.id} className="flex flex-col gap-1.5 rounded-md border p-2.5" style={{ borderColor: "var(--border-hairline)", background: "var(--surface-0, #fff)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium" style={{ color: "var(--text-primary)" }} title={d.name}>
                    {d.name || "Untitled dataset"}
                  </span>
                  <span className="flex-none rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase" style={{ background: "var(--page-plane)", color: "var(--text-secondary)" }}>
                    {d.source === "csv" ? "CSV" : "Sheet"}
                  </span>
                </div>
                <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                  {d.rowCount} row{d.rowCount === 1 ? "" : "s"} · {d.columns.length} column{d.columns.length === 1 ? "" : "s"}
                  {d.columns.length ? ` · ${d.columns.slice(0, 4).join(", ")}${d.columns.length > 4 ? "…" : ""}` : ""}
                </span>
                <div>
                  <Btn onClick={() => void onAutomap(d.id)} disabled={mappingId !== null}>
                    {mappingId === d.id ? "Mapping with Claude…" : "Auto-map with Claude"}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}

        {summary ? (
          <div className="rounded-md border px-3 py-2 text-sm" style={{ borderColor: "var(--series-1)", background: "var(--page-plane)", color: "var(--text-primary)" }}>
            {summary}
          </div>
        ) : null}
        {error ? (
          <div className="rounded-md border px-3 py-2 text-sm" style={{ borderColor: "var(--status-critical, #D64545)", color: "var(--status-critical, #D64545)" }}>
            {error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
