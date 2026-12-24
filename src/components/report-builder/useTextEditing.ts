"use client";

import type { FocusEvent, KeyboardEvent, MouseEvent, RefObject } from "react";
import { sameText, type TextEdits } from "@/lib/pitch/textEdits";

/** The text of an element as typed: line breaks kept, and read from the DOM, not from how CSS shows it. */
function textOf(el: HTMLElement): string {
  let out = "";
  el.childNodes.forEach((n) => {
    if (n.nodeName === "BR") out += "\n";
    else if (n.nodeName === "DIV" || n.nodeName === "P") out += `\n${n.textContent ?? ""}`;
    else out += n.textContent ?? "";
  });
  return out.replace(/\u00a0/g, " ").trim();
}

function write(el: HTMLElement, text: string) {
  el.replaceChildren(...text.split("\n").flatMap((line, i) => (i ? [document.createElement("br"), line] : [line])));
}

const editableAt = (t: EventTarget) => (t instanceof Element ? t.closest<HTMLElement>("[data-edit]") : null);

function begin(el: HTMLElement) {
  if (el.isContentEditable) return;
  el.dataset.before = textOf(el);
  try {
    el.contentEditable = "plaintext-only";
  } catch {
    el.contentEditable = "true"; // Browsers without plain-text editing; the paste handler keeps formatting out.
  }
}

/**
 * Click-to-edit for everything a template marked with data-edit. Typing happens straight in the page; the change is
 * handed over when the text loses focus. Enter finishes, Shift+Enter breaks the line, Escape puts back what was there.
 */
export function useTextEditing(root: RefObject<HTMLElement | null>, edits: TextEdits, onChange: (edits: TextEdits) => void) {
  function finish(el: HTMLElement) {
    if (el.dataset.before === undefined) return;
    const before = el.dataset.before;
    delete el.dataset.before;
    el.removeAttribute("contenteditable");
    const text = textOf(el);
    write(el, text);
    if (text === before) return;

    const key = el.dataset.edit!;
    const original = el.dataset.original ?? before;
    const next = { ...edits };
    if (sameText(text, original)) delete next[key];
    else next[key] = { text, was: original };
    // The same wording can stand in several places, such as the footer of every page.
    root.current?.querySelectorAll<HTMLElement>(`[data-edit="${key}"]`).forEach((x) => {
      if (x !== el) write(x, text);
      x.removeAttribute("data-stale");
      if (next[key]) x.dataset.original = original;
      else delete x.dataset.original;
    });
    onChange(next);
  }

  return {
    // Before the click lands, so the caret goes where the pointer is.
    onMouseDown(e: MouseEvent) {
      const el = editableAt(e.target);
      if (el) begin(el);
    },
    onFocus(e: FocusEvent) {
      const el = editableAt(e.target);
      if (el) begin(el);
    },
    onBlur(e: FocusEvent) {
      const el = editableAt(e.target);
      if (el) finish(el);
    },
    onKeyDown(e: KeyboardEvent) {
      const el = editableAt(e.target);
      if (!el?.isContentEditable || e.nativeEvent.isComposing) return;
      if (e.key === "Escape") write(el, el.dataset.before ?? "");
      if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        el.blur();
      }
    },
    onClick(e: MouseEvent) {
      // Links inside a report are for its readers; in the Studio a click means "edit".
      if (e.target instanceof Element && e.target.closest("a")) e.preventDefault();
    },
    onPaste(e: React.ClipboardEvent) {
      const el = editableAt(e.target);
      if (el?.contentEditable !== "true") return;
      e.preventDefault();
      document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
    },
  };
}
