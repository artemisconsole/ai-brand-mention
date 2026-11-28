import { redirect } from "next/navigation";
import { isMvpMode, MVP_PATH } from "@/lib/appMode";

/** The bare domain opens the first section; every section has its own bookmarkable URL.
 * In production (MVP) mode the first section is ChatGPT Mentions. */
export default function Home() {
  redirect(isMvpMode() ? MVP_PATH : "/google-search-tracking");
}
