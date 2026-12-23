"use client";

/**
 * Report Studio editor — canvas (left pane).
 *
 * Renders the document exactly as it will publish: the theme CSS is injected once and each block is
 * drawn with the shared <BlockView>, so what the user drags around is the real thing. Editor chrome
 * (selection outline, drag handle, row actions, drop indicator) is layered on top with its own
 * `rs-ed-*` classes and the preview itself is made non-interactive, so the chrome never pollutes the
 * faithful `.rs-doc`.
 */

import { useState } from "react";
import { isEmptyDataBlock, type Block, type BlockType, type ReportDocument } from "@/lib/report-builder/document";
import { BlockView } from "@/components/report-builder/BlockView";
import { studioThemeCss, STUDIO_LAYOUT_CSS } from "@/lib/report-builder/theme";
import { MiniBtn } from "@/components/report-builder/ui";
import { TYPE_LABEL } from "@/components/report-builder/BlockInspector";

const EDITOR_OVERLAY_CSS = `
.rs-ed-doc .rs-block, .rs-ed-doc .rs-divider, .rs-ed-doc [class^="rs-spacer"] { }
.rs-ed-block { position: relative; border-radius: 10px; outline: 1.5px solid transparent; outline-offset: 5px; transition: outline-color .12s ease; cursor: pointer; }
.rs-ed-block:hover { outline-color: var(--rs-border); }
.rs-ed-block.sel { outline-color: var(--rs-accent); }
.rs-ed-preview { pointer-events: none; }
.rs-ed-chrome { position: absolute; top: -14px; right: 4px; display: flex; gap: 4px; opacity: 0; transition: opacity .12s ease; z-index: 6; }
.rs-ed-handle { position: absolute; top: -14px; left: 4px; opacity: 0; transition: opacity .12s ease; z-index: 6; cursor: grab; }
.rs-ed-handle:active { cursor: grabbing; }
.rs-ed-block:hover .rs-ed-chrome, .rs-ed-block.sel .rs-ed-chrome,
.rs-ed-block:hover .rs-ed-handle, .rs-ed-block.sel .rs-ed-handle { opacity: 1; }
.rs-ed-dragging { opacity: .35; }
.rs-ed-drop-before::before, .rs-ed-drop-after::after { content: ""; position: absolute; left: -4px; right: -4px; height: 3px; background: var(--rs-accent); border-radius: 3px; z-index: 7; }
.rs-ed-drop-before::before { top: -13px; }
.rs-ed-drop-after::after { bottom: -13px; }
.rs-ed-needs { border: 1.5px dashed var(--rs-border); border-radius: 12px; padding: 14px 16px; }
.rs-ed-needs strong { display: block; font-size: 13.5px; color: var(--rs-ink); }
.rs-ed-needs span { font-size: 12.5px; color: var(--rs-muted); }
.rs-ed-empty { border: 1.5px dashed var(--rs-border); border-radius: 12px; padding: 40px 20px; text-align: center; color: var(--rs-muted); font-size: 14px; }
`;

const ALL_TYPES: BlockType[] = [
  "heading",
  "richtext",
  "kpiGrid",
  "barChart",
  "donutChart",
  "lineChart",
  "table",
  "callout",
  "cta",
  "image",
  "divider",
  "spacer",
];

export interface CanvasProps {
  doc: ReportDocument;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: (type: BlockType) => void;
}

export function BlockCanvas({ doc, selectedId, onSelect, onReorder, onDuplicate, onRemove, onAdd }: CanvasProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [drop, setDrop] = useState<{ index: number; pos: "before" | "after" } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  function handleDrop() {
    if (dragIndex === null || !drop) {
      setDragIndex(null);
      setDrop(null);
      return;
    }
    const insertion = drop.pos === "before" ? drop.index : drop.index + 1;
    const target = insertion > dragIndex ? insertion - 1 : insertion;
    if (target !== dragIndex) onReorder(dragIndex, target);
    setDragIndex(null);
    setDrop(null);
  }

  function rowClass(i: number, id: string): string {
    const parts = ["rs-ed-block"];
    if (id === selectedId) parts.push("sel");
    if (dragIndex === i) parts.push("rs-ed-dragging");
    if (drop && drop.index === i && dragIndex !== i) parts.push(drop.pos === "before" ? "rs-ed-drop-before" : "rs-ed-drop-after");
    return parts.join(" ");
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
          Canvas
          <span className="ml-2 text-xs font-normal" style={{ color: "var(--text-secondary)" }}>
            {doc.blocks.length} block{doc.blocks.length === 1 ? "" : "s"}
          </span>
        </h2>
        <div className="relative">
          <button
            type="button"
            onClick={() => setPaletteOpen((o) => !o)}
            aria-expanded={paletteOpen}
            className="rounded-md border px-3 py-1.5 text-sm font-medium"
            style={{ background: "var(--text-primary)", color: "var(--surface-1)", borderColor: "transparent" }}
          >
            + Add block
          </button>
          {paletteOpen ? (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setPaletteOpen(false)} aria-hidden />
              <div
                className="absolute right-0 z-20 mt-1 grid w-56 grid-cols-1 gap-0.5 rounded-lg border p-1 shadow-lg"
                style={{ background: "var(--surface-1)", borderColor: "var(--border-hairline)" }}
                role="menu"
              >
                {ALL_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onAdd(t);
                      setPaletteOpen(false);
                    }}
                    className="rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:brightness-95"
                    style={{ color: "var(--text-primary)", background: "transparent" }}
                  >
                    {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>

      <div
        className="rs-root overflow-hidden rounded-xl border"
        style={{ borderColor: "var(--border-hairline)", background: "var(--rs-surface, #fff)" }}
      >
        <style dangerouslySetInnerHTML={{ __html: studioThemeCss(doc.theme.brandKey) + STUDIO_LAYOUT_CSS + EDITOR_OVERLAY_CSS }} />
        <div className="rs-doc rs-ed-doc">
          <header className="rs-doc-head">
            <h1 className="rs-doc-title">{doc.title || "Untitled report"}</h1>
            {doc.subtitle ? <p className="rs-doc-subtitle">{doc.subtitle}</p> : null}
          </header>

          {doc.blocks.length === 0 ? (
            <div className="rs-ed-empty">No blocks yet. Use “Add block” to start building the report.</div>
          ) : (
            doc.blocks.map((b: Block, i: number) => (
              <div
                key={b.id}
                className={rowClass(i, b.id)}
                onClick={() => onSelect(b.id)}
                onDragOver={(e) => {
                  if (dragIndex === null) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos: "before" | "after" = e.clientY - rect.top < rect.height / 2 ? "before" : "after";
                  setDrop((d) => (d && d.index === i && d.pos === pos ? d : { index: i, pos }));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop();
                }}
              >
                <div
                  className="rs-ed-handle"
                  draggable
                  role="button"
                  tabIndex={-1}
                  aria-label="Drag to reorder"
                  title="Drag to reorder"
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", b.id);
                    setDragIndex(i);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDrop(null);
                  }}
                >
                  <span
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs"
                    style={{ borderColor: "var(--rs-border)", background: "var(--rs-surface, #fff)", color: "var(--rs-muted)" }}
                  >
                    ⠿
                  </span>
                </div>

                <div className="rs-ed-chrome" onClick={(e) => e.stopPropagation()}>
                  <MiniBtn title="Move up" disabled={i === 0} onClick={() => onReorder(i, i - 1)}>
                    ↑
                  </MiniBtn>
                  <MiniBtn title="Move down" disabled={i === doc.blocks.length - 1} onClick={() => onReorder(i, i + 1)}>
                    ↓
                  </MiniBtn>
                  <MiniBtn title="Duplicate" onClick={() => onDuplicate(b.id)}>
                    ⧉
                  </MiniBtn>
                  <MiniBtn title="Delete" danger onClick={() => onRemove(b.id)}>
                    ✕
                  </MiniBtn>
                </div>

                <div className="rs-ed-preview">
                  {isEmptyDataBlock(b) ? (
                    <div className="rs-ed-needs">
                      <strong>{("title" in b && b.title) || TYPE_LABEL[b.type]}: no data yet</strong>
                      <span>{b.needs ?? "Add values in the Block panel."} Clients don&rsquo;t see this block until it has data.</span>
                    </div>
                  ) : b.type === "image" && !b.src ? (
                    <div className="rs-ed-needs">
                      <strong>Image: none chosen</strong>
                      <span>Upload a picture in the Block panel.</span>
                    </div>
                  ) : (
                    <BlockView block={b} />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
