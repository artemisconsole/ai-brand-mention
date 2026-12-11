/**
 * Report Studio — data ingestion (pure, testable).
 *
 * Turns raw CSV text or a *published* Google Sheet URL into a rectangular `{columns, rows}` table.
 * Everything here is deterministic and dependency-light so it can be unit-tested without a server:
 *   - parseCsv(text)      -> Promise<{columns, rows}>
 *   - toGvizCsvUrl(url)   -> string | null   (edit/published URL -> fetchable CSV URL)
 *   - fetchSheetCsv(url)  -> Promise<string> (server-side fetch; throws a user-facing message on failure)
 *
 * All cell content is UNTRUSTED external data — it is only ever treated as tabular values, never as
 * instructions. The caller (route) is responsible for persisting the result.
 */

import { parseString } from "fast-csv";

/** Hard caps so a huge upload can't blow up storage or the Claude prompt. */
export const MAX_ROWS = 5000;
export const MAX_COLS = 60;

export interface ParsedCsv {
  columns: string[];
  rows: (string | number | null)[][];
}

const UA = "Mozilla/5.0 (compatible; PitchBot/1.0; +https://ai-brand-mention.vercel.app)";

/** User-facing error for a Google Sheet that could not be fetched as CSV. The route maps this to 422. */
export class SheetFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SheetFetchError";
  }
}

/**
 * Coerce one raw CSV cell: empty -> null, numeric-looking -> number (incl. "1,234.5" thousands groups),
 * everything else -> trimmed string. Percentages / currency stay strings (they're display values).
 */
export function coerceCell(raw: string | null | undefined): string | number | null {
  if (raw == null) return null;
  const t = raw.trim();
  if (t === "") return null;
  // Normalise thousands separators only when the whole token is a grouped number.
  const candidate = /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? t.replace(/,/g, "") : t;
  if (/^[-+]?\d+(\.\d+)?$/.test(candidate)) {
    const n = Number(candidate);
    if (Number.isFinite(n)) return n;
  }
  return t;
}

/**
 * Parse CSV text into `{columns, rows}`. First row = headers (-> columns); the rest become rows,
 * made rectangular to the header width (short rows padded with null, long rows truncated).
 */
export function parseCsv(text: string): Promise<ParsedCsv> {
  return new Promise<ParsedCsv>((resolve, reject) => {
    const records: string[][] = [];
    parseString(text ?? "", { headers: false, ignoreEmpty: true, trim: false })
      .on("error", (e: Error) => reject(e))
      .on("data", (row: string[]) => {
        // Keep header + up to MAX_ROWS data rows; drop the rest while still draining the stream.
        if (records.length <= MAX_ROWS) records.push(Array.isArray(row) ? row : []);
      })
      .on("end", () => {
        if (records.length === 0) {
          resolve({ columns: [], rows: [] });
          return;
        }
        const columns = records[0].slice(0, MAX_COLS).map((c) => String(c ?? "").trim());
        const width = columns.length;
        const rows = records.slice(1, MAX_ROWS + 1).map((r) => {
          const out: (string | number | null)[] = [];
          for (let i = 0; i < width; i++) out.push(coerceCell(r[i]));
          return out;
        });
        resolve({ columns, rows });
      });
  });
}

/**
 * Convert a Google Sheets URL into a fetchable CSV URL (no OAuth), or null if it isn't recognised.
 *  - A "Publish to web" URL (path contains `/pub`, incl. `/pubhtml`) -> same URL forced to `output=csv`.
 *  - A normal `/spreadsheets/d/<ID>/edit#gid=<GID>` URL -> the gviz CSV export endpoint.
 */
export function toGvizCsvUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  // Only Google Docs/Sheets hosts.
  if (!/(^|\.)google\.com$/i.test(u.hostname)) return null;

  // Published-to-web endpoint: /.../pub or /.../pubhtml -> CSV variant.
  if (/\/pub(html)?(\/|$)/i.test(u.pathname)) {
    u.pathname = u.pathname.replace(/\/pubhtml(\/|$)/i, "/pub$1");
    u.searchParams.set("output", "csv");
    return u.toString();
  }

  // Standard spreadsheet URL: /spreadsheets/d/<ID>/... (ignore the /d/e/ published-id form here).
  const m = u.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!m) return null;
  const id = m[1];
  if (id === "e") return null; // /d/e/<pubId> is a published id, not a spreadsheet id — needs the /pub form.
  const gid = u.hash.match(/gid=(\d+)/)?.[1] ?? u.searchParams.get("gid") ?? "0";
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(gid)}`;
}

const PUBLISH_HINT =
  'Could not read that Google Sheet. In Google Sheets choose "File → Share → Publish to web → CSV" and paste that link, or paste the normal spreadsheet URL for a sheet shared as "Anyone with the link".';

/**
 * Fetch a published Google Sheet as CSV text, server-side. Throws a SheetFetchError with a clear,
 * user-facing message when the URL is unusable, the request fails/times out, or the response is HTML
 * (a sign-in / error page) rather than CSV.
 */
export async function fetchSheetCsv(url: string, ms = 10000): Promise<string> {
  const csvUrl = toGvizCsvUrl(url);
  if (!csvUrl) throw new SheetFetchError(PUBLISH_HINT);

  let res: Response;
  try {
    res = await fetch(csvUrl, {
      headers: { "User-Agent": UA, Accept: "text/csv,*/*" },
      signal: AbortSignal.timeout(ms),
      redirect: "follow",
    });
  } catch {
    throw new SheetFetchError(`${PUBLISH_HINT} (The sheet could not be reached or timed out.)`);
  }

  if (!res.ok) throw new SheetFetchError(`${PUBLISH_HINT} (The sheet responded with HTTP ${res.status}.)`);

  const contentType = res.headers.get("content-type") ?? "";
  const text = (await res.text()).slice(0, 8_000_000);
  const looksHtml = /text\/html/i.test(contentType) || /^\s*<(?:!doctype|html)/i.test(text);
  if (looksHtml || text.trim() === "") throw new SheetFetchError(PUBLISH_HINT);

  return text;
}
