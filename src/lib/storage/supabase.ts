import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { StorageDriver } from "./types";
import { isBinaryPath } from "./types";

/**
 * Supabase backend: JSON documents live in the `kv` table (path primary key, jsonb data), binary files in the
 * private `files` Storage bucket. Both are reached with the service-role key, so RLS has no policies and only
 * the server can touch them. The client is created lazily, so importing this file never needs the env vars.
 */
const BUCKET = "files";
let client: SupabaseClient | null = null;

function sb(): SupabaseClient {
  if (client) return client;
  const url = (process.env.SUPABASE_URL ?? "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for STORAGE_DRIVER=supabase");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

export const supabaseDriver: StorageDriver = {
  async readJson<T>(pathname: string): Promise<T | null> {
    const { data, error } = await sb().from("kv").select("data").eq("path", pathname).maybeSingle();
    if (error) throw new Error(`Supabase read failed for ${pathname}: ${error.message}`);
    return (data?.data as T | undefined) ?? null;
  },
  async writeJson(pathname, data) {
    const { error } = await sb().from("kv").upsert({ path: pathname, data, updated_at: new Date().toISOString() });
    if (error) throw new Error(`Supabase write failed for ${pathname}: ${error.message}`);
  },
  async deleteJson(pathnames) {
    const json = pathnames.filter((p) => !isBinaryPath(p));
    const binary = pathnames.filter(isBinaryPath);
    if (json.length) {
      const { error } = await sb().from("kv").delete().in("path", json);
      if (error) throw new Error(`Supabase delete failed: ${error.message}`);
    }
    if (binary.length) {
      const { error } = await sb().storage.from(BUCKET).remove(binary);
      if (error) throw new Error(`Supabase file delete failed: ${error.message}`);
    }
  },
  async writeBinary(pathname, data, contentType) {
    const { error } = await sb().storage.from(BUCKET).upload(pathname, Buffer.from(data), { contentType, upsert: true });
    if (error) throw new Error(`Supabase file write failed for ${pathname}: ${error.message}`);
  },
  async readBinary(pathname) {
    const { data, error } = await sb().storage.from(BUCKET).download(pathname);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  },
};
