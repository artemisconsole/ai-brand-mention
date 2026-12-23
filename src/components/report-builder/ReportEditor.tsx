"use client";

/**
 * Report Studio editor — top-level client component.
 *
 * Reads ?id= (Next client search-params hook), loads the document over the REST API, and drives the
 * two-pane editing experience: a faithful canvas (left) and a tabbed inspector (right: block fields,
 * document design, data + auto-map, share links). Saves the full document via PUT — manually and with
 * a ~1.5s debounced autosave — and never imports server-only storage (talks to the API over fetch).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Block, BlockType, ReportDocument } from "@/lib/report-builder/document";
import { emptyBlock, isEmptyDataBlock, newBlockId } from "@/lib/report-builder/document";
import { api } from "@/components/report-builder/api";
import { BlockCanvas } from "@/components/report-builder/BlockCanvas";
import { BlockInspector } from "@/components/report-builder/BlockInspector";
import { DataPanel } from "@/components/report-builder/DataPanel";
import { Btn } from "@/components/report-builder/ui";

type LoadStatus = "loading" | "ready" | "notfound" | "error";
type Tab = "inspect" | "design" | "data" | "share";

interface Toast {
  id: number;
  msg: string;
  kind: "ok" | "err";
}

const BRANDS: Array<{ value: string; label: string }> = [
  { value: "hop", label: "Heads On Pillows" },
  { value: "artemis", label: "Artemis Digital" },
];

/** The document fields the API persists — the autosave signature + PUT body are built from these. */
function savable(doc: ReportDocument) {
  return { title: doc.title, subtitle: doc.subtitle ?? "", theme: doc.theme, blocks: doc.blocks, published: doc.published };
}
const sig = (doc: ReportDocument) => JSON.stringify(savable(doc));

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function ReportEditor() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");

  const [doc, setDoc] = useState<ReportDocument | null>(null);
  const [loadState, setLoadState] = useState<Exclude<LoadStatus, "notfound">>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastSavedSig, setLastSavedSig] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [tab, setTab] = useState<Tab>("inspect");
  const [toasts, setToasts] = useState<Toast[]>([]);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastSeq = useRef(0);

  const pushToast = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    const tid = ++toastSeq.current;
    setToasts((t) => [...t, { id: tid, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== tid)), 3200);
  }, []);

  /* ---------- load (setState only after the await, never synchronously in the effect body) ---------- */
  useEffect(() => {
    if (!id) return; // missing id is handled by a derived render below, no state needed
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/reports/${id}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) {
          setLoadError(null);
          setLoadState("ready"); // fall through to the not-found derived render (doc stays null)
          setDoc(null);
          return;
        }
        if (!res.ok) throw new Error(`Failed to load report (${res.status})`);
        const data = (await res.json()) as ReportDocument;
        if (cancelled) return;
        setDoc(data);
        setLastSavedSig(sig(data));
        setSelectedId(data.blocks[0]?.id ?? null);
        setLoadState("ready");
      } catch (e) {
        if (cancelled) return;
        setLoadError(e instanceof Error ? e.message : "Could not load the report.");
        setLoadState("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  /* ---------- save ---------- */
  const dirty = !!doc && sig(doc) !== lastSavedSig;

  const saveDoc = useCallback(
    async (d: ReportDocument) => {
      const payloadSig = sig(d);
      setSaving(true);
      setSaveError(false);
      try {
        // Keep local state as the source of truth, so edits made while saving aren't overwritten by the response.
        await api(`/api/reports/${d.id}`, "PUT", savable(d));
        setLastSavedSig(payloadSig);
        return true;
      } catch (e) {
        setSaveError(true);
        pushToast(e instanceof Error ? e.message : "Couldn't save the report.", "err");
        return false;
      } finally {
        setSaving(false);
      }
    },
    [pushToast],
  );

  // Debounced autosave: this effect only *schedules* a save, so no setState runs synchronously here.
  useEffect(() => {
    if (!dirty || !doc) return;
    const snapshot = doc;
    saveTimer.current = setTimeout(() => void saveDoc(snapshot), 1500);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [dirty, doc, saveDoc]);

  /** Save now if anything changed; false when the save failed. */
  const saveNow = useCallback(async () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    return !doc || !dirty || saveDoc(doc);
  }, [doc, dirty, saveDoc]);

  // Leaving within the autosave delay would lose the last edits, so the browser asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /* ---------- block ops ---------- */
  const patchDoc = useCallback((patch: Partial<ReportDocument>) => {
    setDoc((d) => (d ? { ...d, ...patch } : d));
  }, []);

  const updateBlock = useCallback((next: Block) => {
    setDoc((d) => (d ? { ...d, blocks: d.blocks.map((b) => (b.id === next.id ? next : b)) } : d));
  }, []);

  const addBlock = useCallback(
    (type: BlockType) => {
      setDoc((d) => {
        if (!d) return d;
        const block = emptyBlock(type);
        const selIdx = d.blocks.findIndex((b) => b.id === selectedId);
        const at = selIdx >= 0 ? selIdx + 1 : d.blocks.length;
        const blocks = [...d.blocks.slice(0, at), block, ...d.blocks.slice(at)];
        setSelectedId(block.id);
        return { ...d, blocks };
      });
    },
    [selectedId],
  );

  const duplicateBlock = useCallback((blockId: string) => {
    setDoc((d) => {
      if (!d) return d;
      const idx = d.blocks.findIndex((b) => b.id === blockId);
      if (idx < 0) return d;
      const clone = { ...deepClone(d.blocks[idx]), id: newBlockId() } as Block;
      const blocks = [...d.blocks.slice(0, idx + 1), clone, ...d.blocks.slice(idx + 1)];
      setSelectedId(clone.id);
      return { ...d, blocks };
    });
  }, []);

  const removeBlock = useCallback(
    (blockId: string) => {
      setDoc((d) => {
        if (!d) return d;
        const idx = d.blocks.findIndex((b) => b.id === blockId);
        if (idx < 0) return d;
        const blocks = d.blocks.filter((b) => b.id !== blockId);
        if (selectedId === blockId) setSelectedId(blocks[Math.min(idx, blocks.length - 1)]?.id ?? null);
        return { ...d, blocks };
      });
    },
    [selectedId],
  );

  const reorder = useCallback((from: number, to: number) => {
    setDoc((d) => {
      if (!d) return d;
      if (to < 0 || to >= d.blocks.length || from === to) return d;
      const blocks = [...d.blocks];
      const [item] = blocks.splice(from, 1);
      blocks.splice(to, 0, item);
      return { ...d, blocks };
    });
  }, []);

  const replaceDoc = useCallback((next: ReportDocument) => {
    setDoc(next);
    setLastSavedSig(sig(next)); // automap already persisted this server-side
    setSaveError(false);
    setSelectedId((cur) => (next.blocks.some((b) => b.id === cur) ? cur : (next.blocks[0]?.id ?? null)));
  }, []);

  const selectedBlock = useMemo(() => doc?.blocks.find((b) => b.id === selectedId) ?? null, [doc, selectedId]);

  /* ---------- states ---------- */
  if (!id) {
    return <CenterNote>This link doesn&rsquo;t point to a report. Open one from the Studio tab.</CenterNote>;
  }
  if (loadState === "loading") {
    return <CenterNote>Loading report…</CenterNote>;
  }
  if (loadState === "error") {
    return <CenterNote tone="err">{loadError ?? "Something went wrong loading the report."}</CenterNote>;
  }
  if (!doc) {
    return <CenterNote>This report no longer exists. It may have been deleted.</CenterNote>;
  }

  const saveLabel = saving ? "Saving…" : saveError ? "Save failed" : dirty ? "Unsaved changes" : "Saved";

  return (
    <div className="min-h-screen" style={{ background: "var(--page-plane)" }}>
      <header
        className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
        style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <a href="/proposal-pitching?view=studio" className="text-sm font-semibold hover:underline" style={{ color: "var(--text-primary)" }}>
            ← Studio
          </a>
          <span className="truncate text-sm" style={{ color: "var(--text-secondary)" }} title={doc.title}>
            {doc.title || "Untitled report"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="text-xs font-medium"
            aria-live="polite"
            style={{ color: saveError ? "var(--status-critical, #D64545)" : "var(--text-secondary)" }}
          >
            {saveLabel}
          </span>
          {doc.published && doc.shareId ? (
            <a
              href={`/r/${doc.shareId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border px-3 py-1.5 text-sm font-medium"
              style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)", background: "var(--surface-1)" }}
            >
              View as client
            </a>
          ) : (
            <Btn onClick={() => setTab("share")}>Publish</Btn>
          )}
          <Btn variant="primary" onClick={() => void saveNow()} disabled={saving || !dirty}>
            Save
          </Btn>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-4 px-4 py-4 lg:flex-row lg:items-start">
        <section className="min-w-0 lg:flex-1">
          <BlockCanvas
            doc={doc}
            selectedId={selectedId}
            onSelect={(bid) => {
              setSelectedId(bid);
              setTab("inspect");
            }}
            onReorder={reorder}
            onDuplicate={duplicateBlock}
            onRemove={removeBlock}
            onAdd={addBlock}
          />
        </section>

        <aside
          className="w-full flex-none rounded-xl border lg:sticky lg:top-16 lg:w-[380px]"
          style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}
        >
          <div className="flex gap-0.5 border-b p-1" style={{ borderColor: "var(--border-hairline)" }}>
            {(
              [
                ["inspect", "Block"],
                ["design", "Design"],
                ["data", "Data"],
                ["share", "Share"],
              ] as Array<[Tab, string]>
            ).map(([t, label]) => {
              const on = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className="flex-1 rounded-md px-2 py-1.5 text-sm font-medium transition-colors"
                  style={on ? { background: "var(--text-primary)", color: "var(--surface-1)" } : { color: "var(--text-secondary)" }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="max-h-[calc(100vh-10rem)] overflow-y-auto p-3">
            {tab === "inspect" ? (
              selectedBlock ? (
                <BlockInspector key={selectedBlock.id} block={selectedBlock} onChange={updateBlock} />
              ) : (
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                  Select a block to edit it, or add one.
                </p>
              )
            ) : null}

            {tab === "design" ? <DesignTab doc={doc} patchDoc={patchDoc} /> : null}

            {tab === "data" ? <DataPanel reportId={doc.id} saveFirst={saveNow} onReplaceDoc={replaceDoc} pushToast={pushToast} /> : null}

            {tab === "share" ? <ShareTab doc={doc} patchDoc={patchDoc} pushToast={pushToast} /> : null}
          </div>
        </aside>
      </div>

      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto rounded-lg border px-3.5 py-2 text-sm shadow-lg"
            style={{
              background: "var(--surface-1)",
              borderColor: t.kind === "err" ? "var(--status-critical, #D64545)" : "var(--series-1)",
              color: t.kind === "err" ? "var(--status-critical, #D64545)" : "var(--text-primary)",
            }}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}

function DesignTab({ doc, patchDoc }: { doc: ReportDocument; patchDoc: (p: Partial<ReportDocument>) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
          Title
        </span>
        <input
          value={doc.title}
          onChange={(e) => patchDoc({ title: e.target.value })}
          className="w-full rounded-md border px-2.5 py-1.5 text-sm"
          style={{ borderColor: "var(--border-hairline)", background: "var(--surface-0, #fff)", color: "var(--text-primary)" }}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
          Subtitle
        </span>
        <input
          value={doc.subtitle ?? ""}
          onChange={(e) => patchDoc({ subtitle: e.target.value || undefined })}
          className="w-full rounded-md border px-2.5 py-1.5 text-sm"
          style={{ borderColor: "var(--border-hairline)", background: "var(--surface-0, #fff)", color: "var(--text-primary)" }}
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
          Brand theme
        </span>
        <div className="inline-flex rounded-lg border p-0.5" style={{ borderColor: "var(--border-hairline)" }} role="radiogroup" aria-label="Brand theme">
          {BRANDS.map((b) => {
            const on = doc.theme.brandKey === b.value;
            return (
              <button
                key={b.value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => patchDoc({ theme: { ...doc.theme, brandKey: b.value } })}
                className="flex-1 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors"
                style={on ? { background: "var(--text-primary)", color: "var(--surface-1)" } : { color: "var(--text-secondary)" }}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ShareTab({
  doc,
  patchDoc,
  pushToast,
}: {
  doc: ReportDocument;
  patchDoc: (p: Partial<ReportDocument>) => void;
  pushToast: (msg: string, kind?: "ok" | "err") => void;
}) {
  // This tab only renders on client interaction (never during hydration), so reading the live origin
  // here is safe and needs no state.
  const publicUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/r/${doc.shareId}`;
  const embedSnippet = `<iframe src="${publicUrl}/embed" width="100%" height="900" style="border:0"></iframe>`;
  const waiting = doc.blocks.filter(isEmptyDataBlock).length;
  const estimates = doc.blocks.filter((b) => /\bestimate\b/i.test(b.source ?? "") && !isEmptyDataBlock(b)).length;
  const inputStyle = { borderColor: "var(--border-hairline)", background: "var(--surface-0, #fff)", color: "var(--text-primary)" };

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`${label} copied.`, "ok");
    } catch {
      pushToast("Couldn't copy. Select the text and copy it instead.", "err");
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2.5" style={{ borderColor: "var(--border-hairline)" }}>
        <span className="flex flex-col">
          <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            Published
          </span>
          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
            Anyone with the client link can read the report. They can&rsquo;t edit it.
          </span>
        </span>
        <input type="checkbox" checked={doc.published} onChange={(e) => patchDoc({ published: e.target.checked })} className="h-5 w-5 flex-none" aria-label="Published" />
      </label>

      {waiting || estimates ? (
        <ul className="flex flex-col gap-1 text-xs" style={{ color: "var(--text-secondary)" }}>
          {waiting ? (
            <li>
              {waiting} block{waiting === 1 ? " has" : "s have"} no data yet, so the client won&rsquo;t see {waiting === 1 ? "it" : "them"}.
            </li>
          ) : null}
          {estimates ? (
            <li>
              {estimates} block{estimates === 1 ? " uses" : "s use"} AI-estimated figures, labelled as estimates. Replace them with measured data if you can.
            </li>
          ) : null}
        </ul>
      ) : null}

      {doc.published ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
              Client link
            </span>
            <div className="flex items-center gap-1.5">
              <input readOnly value={publicUrl} aria-label="Client link" onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-md border px-2.5 py-1.5 text-sm" style={inputStyle} />
              <Btn onClick={() => void copy(publicUrl, "Link")}>Copy</Btn>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
              Embed code
            </span>
            <textarea readOnly value={embedSnippet} rows={3} aria-label="Embed code" onFocus={(e) => e.currentTarget.select()} className="w-full resize-none rounded-md border px-2.5 py-1.5 font-mono text-xs" style={inputStyle} />
            <Btn onClick={() => void copy(embedSnippet, "Embed code")}>Copy embed code</Btn>
          </div>
        </>
      ) : (
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          This is a draft. Turn on Published to get a link and embed code for the client.
        </p>
      )}
    </div>
  );
}

function CenterNote({ children, tone }: { children: React.ReactNode; tone?: "err" }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-8" style={{ background: "var(--page-plane)" }}>
      <p className="text-sm" style={{ color: tone === "err" ? "var(--status-critical, #D64545)" : "var(--text-secondary)" }}>
        {children}
      </p>
    </div>
  );
}
