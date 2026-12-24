"use client";

import { createContext, useContext, type ReactNode } from "react";
import { sameText, type TextEdits } from "@/lib/pitch/textEdits";

/** The React side of textEdits: a report component wraps its wording in <T k="…">, and an edit replaces it. */
const TextContext = createContext<{ edits: TextEdits; editable: boolean }>({ edits: {}, editable: false });

export function TextProvider({ edits, editable, children }: { edits: TextEdits; editable: boolean; children: ReactNode }) {
  return <TextContext value={{ edits, editable }}>{children}</TextContext>;
}

export function T({ k, children }: { k: string; children: string }) {
  const { edits, editable } = useContext(TextContext);
  const edit = edits[k];
  const shown = edit ? edit.text : children;
  if (!editable) return <span className="whitespace-pre-line">{shown}</span>;
  return (
    // The key remounts the text when it changes, because typing in it rearranges the DOM React put there.
    <span key={shown} className="whitespace-pre-line" data-edit={k} tabIndex={0} data-original={edit ? children : undefined} data-stale={edit && !sameText(edit.was, children) ? "" : undefined}>
      {shown}
    </span>
  );
}
