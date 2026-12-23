/**
 * Text people change in a report, kept apart from the template and the data: the template names each piece of text
 * with a key, and an edit replaces what the template would have written there. Isomorphic, no React.
 */

export interface TextEdit {
  text: string;
  /** What the template wrote when the edit was made. When it writes something else now, the edit may be out of date. */
  was: string;
}
export type TextEdits = Record<string, TextEdit>;

export const MAX_EDIT_CHARS = 20_000;
const MAX_EDITS = 600;
const KEY_RE = /^[a-z0-9][a-z0-9.-]{0,119}$/;

/** Edits from the network: keep well-formed ones, as plain text. */
export function coerceEdits(v: unknown): TextEdits {
  const out: TextEdits = {};
  if (!v || typeof v !== "object") return out;
  for (const [key, raw] of Object.entries(v as Record<string, unknown>).slice(0, MAX_EDITS)) {
    const e = raw as Partial<TextEdit> | null;
    if (!KEY_RE.test(key) || typeof e?.text !== "string") continue;
    out[key] = { text: e.text.slice(0, MAX_EDIT_CHARS), was: typeof e.was === "string" ? e.was.slice(0, MAX_EDIT_CHARS) : "" };
  }
  return out;
}

const plain = (s: string) => s.replace(/\s+/g, " ").trim();
export const sameText = (a: string, b: string) => plain(a) === plain(b);

/** A key part from a name, so an edit follows its topic or audit item when the list changes order. */
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "item";

export const escapeHtml = (v: unknown) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/**
 * Writes one piece of editable text into an HTML template. It closes the opening tag itself:
 *   `<h3 class="title"${t("geo.title", "GEO visibility")}</h3>`
 */
export type TextWriter = (key: string, text: string) => string;

export function textWriter(edits: TextEdits, editable: boolean): TextWriter {
  return (key, text) => {
    const edit = edits[key];
    const shown = escapeHtml(edit ? edit.text : text).replaceAll("\n", "<br>");
    if (!editable) return `>${shown}`;
    // The template's own text travels along with an edited one, so the editor can offer to put it back.
    const original = edit ? ` data-original="${escapeHtml(text)}"${sameText(edit.was, text) ? "" : " data-stale"}` : "";
    return ` data-edit="${key}" tabindex="0"${original}>${shown}`;
  };
}
