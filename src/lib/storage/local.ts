import { mkdir, readFile, rename, rm, writeFile } from "fs/promises";
import path from "path";
import type { StorageDriver } from "./types";

/** Local-disk backend for development: set LOCAL_BLOB_DIR to a folder and every path is read from / written
 *  to disk under it. Writes go through a temp file + rename so a concurrent read never sees a half-written file. */
function base(): string {
  return (process.env.LOCAL_BLOB_DIR ?? "").trim();
}
function full(pathname: string): string {
  return path.join(base(), pathname);
}
async function writeAtomic(pathname: string, data: Uint8Array | string): Promise<void> {
  const target = full(pathname);
  await mkdir(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await writeFile(temp, data);
  await rename(temp, target);
}

export const localDriver: StorageDriver = {
  async readJson<T>(pathname: string): Promise<T | null> {
    try {
      return JSON.parse(await readFile(full(pathname), "utf8")) as T;
    } catch {
      return null;
    }
  },
  async writeJson(pathname, data) {
    await writeAtomic(pathname, JSON.stringify(data));
  },
  async deleteJson(pathnames) {
    await Promise.all(pathnames.map((p) => rm(full(p), { force: true })));
  },
  async writeBinary(pathname, data) {
    await writeAtomic(pathname, data);
  },
  async readBinary(pathname) {
    try {
      return new Uint8Array(await readFile(full(pathname)));
    } catch {
      return null;
    }
  },
};
