import { cookies } from "next/headers";
import { isMvpMode, PREVIEW_COOKIE, previewKey } from "./appMode";

/**
 * Server-side check (reads the request cookie) for whether the full dashboard should be shown: always in
 * preview/development, and in production only when the visitor has unlocked it with ?full=<PREVIEW_KEY>.
 */
export async function isFullAccess(): Promise<boolean> {
  if (!isMvpMode()) return true;
  const key = previewKey();
  if (!key) return false;
  const jar = await cookies();
  return jar.get(PREVIEW_COOKIE)?.value === key;
}
