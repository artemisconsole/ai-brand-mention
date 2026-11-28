import { del, get, head, list, put } from "@vercel/blob";
import type { StorageDriver } from "./types";

/** Vercel Blob backend (the original store). Reads use useCache:false so a value written a moment ago is seen. */
export const blobDriver: StorageDriver = {
  async readJson<T>(pathname: string): Promise<T | null> {
    try {
      const result = await get(pathname, { access: "private", useCache: false });
      if (!result || result.statusCode !== 200) return null;
      return (await new Response(result.stream).json()) as T;
    } catch {
      // Store unreachable (e.g. no BLOB_READ_WRITE_TOKEN here) - treat as not-yet-created.
      return null;
    }
  },
  async writeJson(pathname, data) {
    await put(pathname, JSON.stringify(data), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  },
  async deleteJson(pathnames) {
    await del(pathnames);
  },
  async writeBinary(pathname, data, contentType) {
    await put(pathname, Buffer.from(data), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType });
  },
  async readBinary(pathname) {
    try {
      const result = await get(pathname, { access: "private", useCache: false });
      if (!result || result.statusCode !== 200) return null;
      return new Uint8Array(await new Response(result.stream).arrayBuffer());
    } catch {
      return null;
    }
  },
};

/** Every path currently in the Blob store (used only by the one-time migration). */
export async function* listBlobPaths(): AsyncGenerator<string> {
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    for (const b of page.blobs) yield b.pathname;
    cursor = page.cursor;
  } while (cursor);
}

/** The stored content type of a binary blob, for copying it with the right type. */
export async function blobContentType(pathname: string): Promise<string> {
  try {
    const info = await head(pathname);
    return info?.contentType || "application/octet-stream";
  } catch {
    return "application/octet-stream";
  }
}
