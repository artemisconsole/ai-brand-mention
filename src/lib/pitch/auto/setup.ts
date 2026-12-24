/** Whether the server has what automatic runs need. SERVER ONLY. */

import { isMvpMode } from "@/lib/appMode";
import { dailyLimitUsd, dataForSeoReady, spentTodayUsd } from "@/lib/dataforseo/client";
import { hasServerApiKeys } from "@/lib/serpKeyPool";
import { passwordSet } from "@/lib/teamAuth";
import type { ServerSetup } from "./view";

const has = (name: string) => Boolean(process.env[name]?.trim());

/** Names and yes/no only: a key's value never leaves the server. */
export async function serverSetup(): Promise<ServerSetup> {
  const items = [
    // On the public site, keys without a password would let anyone with the address spend them.
    { name: "TEAM_PASSWORD", set: passwordSet(), required: isMvpMode(), why: "Only your team can open the site and spend its credit" },
    { name: "ANTHROPIC_API_KEY", set: has("ANTHROPIC_API_KEY"), required: true, why: "Claude sets up the project, sorts keywords and audits the site" },
    { name: "OPENAI_API_KEY", set: has("OPENAI_API_KEY"), required: true, why: "ChatGPT answers and report text" },
    { name: "DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD", set: dataForSeoReady(), required: true, why: "Competitors, keywords, traffic and the site crawl" },
    { name: "SERPAPI_API_KEY", set: hasServerApiKeys(), required: false, why: "Google AI Overview answers. Without it, only ChatGPT is asked" },
    ...(passwordSet() ? [{ name: "CRON_SECRET", set: has("CRON_SECRET"), required: false, why: "Lets Vercel's daily tracking jobs in, now that the site has a password" }] : []),
  ];
  return { ready: items.every((i) => i.set || !i.required), items, dataForSeo: { spentTodayUsd: await spentTodayUsd(), limitUsd: dailyLimitUsd() } };
}

/** What is still missing for this kind of run, in words, or null when it can start. */
export async function missingFor(full: boolean): Promise<string | null> {
  const missing = (await serverSetup()).items.filter((i) => i.required && !i.set && (full || !i.name.startsWith("DATAFORSEO"))).map((i) => i.name);
  return missing.length ? `The server still needs ${missing.join(", ")}. Add ${missing.length === 1 ? "it" : "them"} in Vercel → Settings → Environment Variables, then redeploy.` : null;
}
