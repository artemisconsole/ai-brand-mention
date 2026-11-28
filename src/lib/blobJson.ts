import type { StorageDriver } from "./storage/types";
import { localDriver } from "./storage/local";
import { blobDriver } from "./storage/blob";
import { supabaseDriver } from "./storage/supabase";

/**
 * JSON documents and image files for the whole app. The backend is chosen once by environment:
 *   - LOCAL_BLOB_DIR set          -> local disk (development)
 *   - STORAGE_DRIVER = "supabase" -> Supabase (kv table + "files" bucket)
 *   - otherwise                   -> Vercel Blob (the original store)
 * Every caller uses the five functions below, so switching backends needs only the env var - no code changes.
 */
function pickDriver(): StorageDriver {
  if ((process.env.LOCAL_BLOB_DIR ?? "").trim()) return localDriver;
  if ((process.env.STORAGE_DRIVER ?? "").trim().toLowerCase() === "supabase") return supabaseDriver;
  return blobDriver;
}

const driver = pickDriver();

export function readJson<T>(pathname: string): Promise<T | null> {
  return driver.readJson<T>(pathname);
}
export function writeJson(pathname: string, data: unknown): Promise<void> {
  return driver.writeJson(pathname, data);
}
export function deleteJson(pathnames: string[]): Promise<void> {
  return driver.deleteJson(pathnames);
}
export function writeBinary(pathname: string, data: Uint8Array, contentType: string): Promise<void> {
  return driver.writeBinary(pathname, data, contentType);
}
export function readBinary(pathname: string): Promise<Uint8Array | null> {
  return driver.readBinary(pathname);
}
