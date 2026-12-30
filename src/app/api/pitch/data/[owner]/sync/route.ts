import type { NextRequest } from "next/server";
import { getSheet, isOwner, syncFiles, TooManyFiles } from "@/lib/pitch/semrush/storage";
import { readDataTabs, SyncError } from "@/lib/pitch/semrush/sync";

/**
 * Read the "Data - …" tabs of a Google Sheet into a project's or report's files, in place of what an earlier sync read.
 * POST { url?, domain } → { files, sheet, changed }. Without a url it reads the Sheet of last time.
 */
export const runtime = "nodejs";
export const maxDuration = 90;

export async function POST(req: NextRequest, { params }: { params: Promise<{ owner: string }> }) {
  const { owner } = await params;
  if (!isOwner(owner)) return Response.json({ error: "Unknown project or report." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { url?: unknown; domain?: unknown } | null;
  const url = typeof body?.url === "string" && body.url.trim() ? body.url.trim().slice(0, 2000) : (await getSheet(owner))?.url;
  if (!url) return Response.json({ error: "Paste the link of the Google Sheet first." }, { status: 400 });
  try {
    const { title, tables, unused } = await readDataTabs(url, typeof body?.domain === "string" ? body.domain.slice(0, 200) : "");
    return Response.json(await syncFiles(owner, tables, { url, title: title.slice(0, 200), syncedAt: new Date().toISOString(), unused }));
  } catch (e) {
    if (e instanceof SyncError) return Response.json({ error: e.message }, { status: 422 });
    if (e instanceof TooManyFiles) return Response.json({ error: "There would be more than 12 files here. Delete some you no longer need first." }, { status: 409 });
    throw e;
  }
}
