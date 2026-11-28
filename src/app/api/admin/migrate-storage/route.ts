import type { NextRequest } from "next/server";
import { blobContentType, blobDriver, listBlobPaths } from "@/lib/storage/blob";
import { supabaseDriver } from "@/lib/storage/supabase";
import { isBinaryPath } from "@/lib/storage/types";

/**
 * ONE-TIME migration: copy every document and image from Vercel Blob into Supabase (kv table + files bucket).
 * Runs server-side where both BLOB_READ_WRITE_TOKEN and SUPABASE_* already live, so no secret leaves Vercel.
 *
 *   GET/POST /api/admin/migrate-storage?key=<MIGRATE_SECRET or APP_SECRET>[&dryRun=1]
 *
 * Safe to run more than once: JSON rows are upserted, files are uploaded with upsert. Run it again after the
 * cut-over to catch anything written in between. Reads always come from Blob, so it works whatever STORAGE_DRIVER is.
 */
export const maxDuration = 300;

function authorized(req: NextRequest): boolean {
  const key = (new URL(req.url).searchParams.get("key") ?? "").trim();
  const expected = (process.env.MIGRATE_SECRET ?? process.env.APP_SECRET ?? "").trim();
  return expected.length > 0 && key === expected;
}

async function migrate(req: NextRequest): Promise<Response> {
  if (!authorized(req)) return Response.json({ error: "Unauthorized: pass ?key=<MIGRATE_SECRET or APP_SECRET>" }, { status: 401 });
  const dryRun = new URL(req.url).searchParams.get("dryRun") === "1";

  let json = 0;
  let binary = 0;
  let skipped = 0;
  const errors: string[] = [];

  try {
    for await (const path of listBlobPaths()) {
      try {
        if (isBinaryPath(path)) {
          const data = await blobDriver.readBinary(path);
          if (!data) {
            skipped++;
            continue;
          }
          if (!dryRun) await supabaseDriver.writeBinary(path, data, await blobContentType(path));
          binary++;
        } else {
          const value = await blobDriver.readJson<unknown>(path);
          if (value === null) {
            skipped++;
            continue;
          }
          if (!dryRun) await supabaseDriver.writeJson(path, value);
          json++;
        }
      } catch (err) {
        if (errors.length < 50) errors.push(`${path}: ${err instanceof Error ? err.message : "unknown error"}`);
      }
    }
  } catch (err) {
    return Response.json(
      { ok: false, dryRun, json, binary, skipped, errors, fatal: err instanceof Error ? err.message : "listing failed" },
      { status: 500 }
    );
  }

  return Response.json({ ok: errors.length === 0, dryRun, copied: { json, binary }, skipped, errorCount: errors.length, errors });
}

export async function GET(req: NextRequest) {
  return migrate(req);
}
export async function POST(req: NextRequest) {
  return migrate(req);
}
