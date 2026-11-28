/** One storage backend: JSON documents by path, plus binary files (images). Paths ending in ".json" are JSON;
 *  the only binary paths are the image files ("images/<project>/files/<id>"). */
export interface StorageDriver {
  readJson<T>(pathname: string): Promise<T | null>;
  writeJson(pathname: string, data: unknown): Promise<void>;
  deleteJson(pathnames: string[]): Promise<void>;
  writeBinary(pathname: string, data: Uint8Array, contentType: string): Promise<void>;
  readBinary(pathname: string): Promise<Uint8Array | null>;
}

/** A path is binary (an image file) when it is not a ".json" document. */
export const isBinaryPath = (pathname: string): boolean => !pathname.endsWith(".json");
