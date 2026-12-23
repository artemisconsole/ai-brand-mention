/** Reads a shared or published Google Sheet as CSV, without a Google sign-in. SERVER ONLY (it fetches). */

const UA = "Mozilla/5.0 (compatible; ReportBot/1.0)";

/** User-facing error for a Google Sheet that could not be fetched as CSV. The route maps this to 422. */
export class SheetFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SheetFetchError";
  }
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
