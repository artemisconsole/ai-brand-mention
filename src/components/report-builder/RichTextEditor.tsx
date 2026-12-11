"use client";

/**
 * Report Studio editor — rich text block editor (TipTap / StarterKit).
 *
 * Mounted with a `key={block.id}` by the inspector, so switching blocks remounts it with fresh content
 * and we never have to sync external html back into the editor (no feedback loop). On every change we
 * hand `editor.getHTML()` up; the server sanitizes it at save time before it is ever rendered.
 */

import { useEditor, EditorContent, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";

function ToolbarButton({
  label,
  active,
  onClick,
  title,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="rounded px-2 py-1 text-xs font-semibold transition-colors"
      style={{
        background: active ? "var(--text-primary)" : "transparent",
        color: active ? "var(--surface-1)" : "var(--text-secondary)",
      }}
    >
      {label}
    </button>
  );
}

export function RichTextEditor({ html, onChange }: { html: string; onChange: (html: string) => void }) {
  // Keep the change handler in a ref so the editor instance stays stable (no stale closures, no re-create).
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } },
      }),
    ],
    content: html || "<p></p>",
    immediatelyRender: false,
    onUpdate: ({ editor }) => onChangeRef.current(editor.getHTML()),
    editorProps: {
      attributes: {
        class: "rs-rte",
        "aria-label": "Rich text content",
      },
    },
  });

  const s = useEditorState({
    editor,
    selector: (ctx) => ({
      bold: ctx.editor?.isActive("bold") ?? false,
      italic: ctx.editor?.isActive("italic") ?? false,
      bullet: ctx.editor?.isActive("bulletList") ?? false,
      ordered: ctx.editor?.isActive("orderedList") ?? false,
      h2: ctx.editor?.isActive("heading", { level: 2 }) ?? false,
      h3: ctx.editor?.isActive("heading", { level: 3 }) ?? false,
      para: ctx.editor?.isActive("paragraph") ?? false,
      link: ctx.editor?.isActive("link") ?? false,
    }),
  });

  function setLink() {
    if (!editor) return;
    const prev = (editor.getAttributes("link").href as string) || "";
    const url = window.prompt("Link URL (leave empty to remove)", prev);
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  }

  return (
    <div
      className="flex flex-col rounded-md border"
      style={{ borderColor: "var(--border-hairline)", background: "var(--surface-0, #fff)" }}
    >
      <style>{`
        .rs-rte { outline: none; padding: 10px 12px; min-height: 120px; font-size: 14px; color: var(--text-primary); }
        .rs-rte:focus { outline: none; }
        .rs-rte p { margin: 0 0 8px; }
        .rs-rte h2 { font-size: 18px; font-weight: 700; margin: 6px 0; }
        .rs-rte h3 { font-size: 15px; font-weight: 700; margin: 6px 0; }
        .rs-rte ul, .rs-rte ol { margin: 0 0 8px 20px; }
        .rs-rte a { color: var(--series-1); text-decoration: underline; }
        .rs-rte:empty::before, .rs-rte p.is-editor-empty:first-child::before { color: var(--text-secondary); }
      `}</style>
      <div
        className="flex flex-wrap items-center gap-0.5 border-b px-1.5 py-1"
        style={{ borderColor: "var(--border-hairline)" }}
      >
        <ToolbarButton label="B" title="Bold" active={s?.bold} onClick={() => editor?.chain().focus().toggleBold().run()} />
        <ToolbarButton label="I" title="Italic" active={s?.italic} onClick={() => editor?.chain().focus().toggleItalic().run()} />
        <span className="mx-1 h-4 w-px" style={{ background: "var(--border-hairline)" }} />
        <ToolbarButton label="P" title="Paragraph" active={s?.para && !s?.h2 && !s?.h3} onClick={() => editor?.chain().focus().setParagraph().run()} />
        <ToolbarButton label="H2" title="Heading 2" active={s?.h2} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} />
        <ToolbarButton label="H3" title="Heading 3" active={s?.h3} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} />
        <span className="mx-1 h-4 w-px" style={{ background: "var(--border-hairline)" }} />
        <ToolbarButton label="• List" title="Bullet list" active={s?.bullet} onClick={() => editor?.chain().focus().toggleBulletList().run()} />
        <ToolbarButton label="1. List" title="Ordered list" active={s?.ordered} onClick={() => editor?.chain().focus().toggleOrderedList().run()} />
        <span className="mx-1 h-4 w-px" style={{ background: "var(--border-hairline)" }} />
        <ToolbarButton label="Link" title="Add or edit link" active={s?.link} onClick={setLink} />
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
