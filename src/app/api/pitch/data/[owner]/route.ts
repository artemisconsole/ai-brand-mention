import type { NextRequest } from "next/server";
import { fetchSheetCsv, SheetFetchError } from "@/lib/pitch/semrush/sheet";
import { readTable, TableError } from "@/lib/pitch/semrush/parse";
import { addFile, coerceContent, getFill, getSheet, isOwner, listFiles, removeFile, TooManyFiles } from "@/lib/pitch/semrush/storage";

/**
 * Keyword and traffic files of a project ("project-<id>") or of a report without one ("report-<id>").
 *  GET                 → { files, fill, sheet }
 *  POST { name, content } a table the browser has read, or { url, domain } a Google Sheet → { files }
 *  DELETE ?file=<id>   → { files }
 */
export const runtime = "nodejs";
export const maxDuration = 60;

type Ctx = { params: Promise<{ owner: string }> };
const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { owner } = await params;
  if (!isOwner(owner)) return bad("Unknown project or report.", 404);
  const [files, fill, sheet] = await Promise.all([listFiles(owner), getFill(owner), getSheet(owner)]);
  return Response.json({ files, fill, sheet });
}

export async function POST(req: NextRequest, { params }: Ctx) {
  const { owner } = await params;
  if (!isOwner(owner)) return bad("Unknown project or report.", 404);
  const body = (await req.json().catch(() => null)) as { name?: unknown; content?: unknown; url?: unknown; domain?: unknown } | null;
  if (!body) return bad("Invalid JSON body");
  try {
    if (typeof body.url === "string") {
      const url = body.url.trim().slice(0, 2000);
      const content = readTable(await fetchSheetCsv(url), typeof body.domain === "string" ? body.domain : "");
      return Response.json({ files: await addFile(owner, `Google Sheet ${url.match(/\/d\/(?:e\/)?([\w-]{6})/)?.[1] ?? ""}`.trim(), content) });
    }
    const content = coerceContent(body.content);
    if (!content) return bad("This file has no rows the report can use.", 422);
    return Response.json({ files: await addFile(owner, (typeof body.name === "string" && body.name.trim().slice(0, 160)) || "Uploaded table", content) });
  } catch (e) {
    if (e instanceof SheetFetchError || e instanceof TableError) return bad(e.message, 422);
    if (e instanceof TooManyFiles) return bad("There are already 12 files here. Delete one you no longer need first.", 409);
    throw e;
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { owner } = await params;
  if (!isOwner(owner)) return bad("Unknown project or report.", 404);
  return Response.json({ files: await removeFile(owner, req.nextUrl.searchParams.get("file") ?? "") });
}
