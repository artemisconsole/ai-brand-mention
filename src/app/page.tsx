import { redirect } from "next/navigation";
import { MVP_PATH } from "@/lib/appMode";
import { isFullAccess } from "@/lib/previewAccess";

/** The bare domain opens the first section; every section has its own bookmarkable URL.
 * In production (MVP) mode the first section is ChatGPT Mentions, unless the visitor has unlocked the full app. */
export default async function Home() {
  const full = await isFullAccess();
  redirect(full ? "/google-search-tracking" : MVP_PATH);
}
