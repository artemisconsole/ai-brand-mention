/**
 * The website audit from the command line, for the Claude Code skills. It is the web app's engine (src/lib/audit) plus
 * a real browser where Playwright is installed. Build it with `npm run build:audit-cli`: one file, no packages.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { byUrgency, fullName, ISSUES, issueOf, libraryLink, urgencyOf } from "../../src/lib/audit/catalog";
import { issuesCsv } from "../../src/lib/audit/csv";
import { guideOf } from "../../src/lib/audit/guide";
import { auditSite, merge } from "../../src/lib/audit/run";
import { howMany, jobsOf, statusLabel, strengths, summaryText } from "../../src/lib/audit/summary";
import { AuditError, type SiteAudit } from "../../src/lib/audit/types";
import { browserChecks, type Browser } from "./browser";

const HELP = `Audits a website against ${ISSUES.length} known SEO, AI-search and accessibility issues.

  node site-audit.mjs <website> [options]

  --out <folder>      where the files go (default: audit-<host>)
  --max <n>           pages to read (default 200)
  --minutes <n>       longest time to spend reading pages (default 5)
  --browser [n]       also open n pages in a real browser (default 12). Needs Playwright; axe-core adds accessibility
  --list              print every issue and how it is found, then stop
  --catalogue         the same with explanations and fixes, as Markdown

  PAGESPEED_API_KEY   if set, the start page's speed is measured too (the key is free)

Files: audit.json (everything), issues.csv (Screaming Frog's columns), report.md (to read).
A website with a path, such as example.com/en/hotel-name, is read only below that path.`;

/** From where the script runs, from the current folder, or installed globally. */
function find(name: string): string | null {
  for (const from of [import.meta.url, pathToFileURL(join(process.cwd(), "x.js")).href, pathToFileURL("/x.js").href]) {
    try {
      return createRequire(from).resolve(name);
    } catch {
      // Try the next place.
    }
  }
  return null;
}

async function launch(): Promise<Browser | string> {
  const at = find("playwright");
  if (!at) return "Playwright isn't installed";
  try {
    const playwright = (await import(pathToFileURL(at).href)) as { chromium?: { launch(): Promise<Browser> }; default?: { chromium: { launch(): Promise<Browser> } } };
    return await (playwright.chromium ?? playwright.default!.chromium).launch();
  } catch (e) {
    return `the browser didn't start: ${(e as Error).message.split("\n")[0]}`;
  }
}

function report(audit: SiteAudit): string {
  const cell = (s: string) => s.replaceAll("|", "\\|").replace(/\s+/g, " ");
  const jobs = jobsOf(audit);
  return [
    `# Website audit: ${new URL(audit.url).host}${audit.section ?? ""}`,
    `${audit.finishedAt.slice(0, 10)} · ${audit.pages} pages read${audit.complete ? "" : " (not the whole site)"} · score ${audit.score} of 100, ${statusLabel(audit.score)}`,
    summaryText(audit),
    ...(audit.vitals ? [`Start page on a phone: speed ${audit.vitals.performance ?? "?"} of 100, LCP ${audit.vitals.lcp ?? "?"} s, TBT ${audit.vitals.tbt ?? "?"} ms, CLS ${audit.vitals.cls ?? "?"}.`] : []),
    ...jobs.flatMap((j) => [
      `## ${j.urgency} · ${j.title}`,
      ["| Urgency | Issue | Found on | What is wrong | Fix | Example |", "| --- | --- | --- | --- | --- | --- |", ...j.findings.map((f) => `| ${urgencyOf(f)} | \`${f.id}\` | ${howMany(f) || "site"} | ${cell(issueOf(f.id).what)} | ${cell(issueOf(f.id).fix)} | ${cell(`${f.hits[0].url}${f.hits[0].note ? ` (${f.hits[0].note})` : ""}`)} |`)].join("\n"),
    ]),
    "## Details of the urgent ones",
    ...[...audit.findings].sort(byUrgency).filter((f) => urgencyOf(f) !== "P3").map((f) => {
      const i = issueOf(f.id);
      const d = guideOf(f.id);
      const more = f.count > 10 ? `\n- …and ${f.count - 10} more in audit.json` : "";
      return [
        `### ${urgencyOf(f)} · ${fullName(i)}${howMany(f) ? ` (${howMany(f)})` : ""}`,
        `${i.what} ${d.why}`,
        d.steps.map((x, n) => `${n + 1}. ${x}`).join("\n"),
        `Where:\n\n${f.hits.slice(0, 10).map((h) => `- ${h.url}${h.note ? `: ${h.note}` : ""}${(h.items ?? []).slice(0, 5).map((x) => `\n  - \`${x.replaceAll("`", "'")}\``).join("")}`).join("\n")}${more}`,
      ].join("\n\n");
    }),
    "## Good already",
    strengths(audit).map((s) => `- **${s.title}.** ${s.detail}`).join("\n") || "Nothing stood out.",
    "## Not checked",
    audit.skipped.map((s) => `- ${s.reason}: ${s.ids.length} issues (${[...new Set(s.ids.map((id) => issueOf(id).group))].join(", ")})`).join("\n") || "Everything was checked.",
  ].join("\n\n") + "\n";
}

const FOUND_BY: Record<string, string> = {
  crawl: "script", "full-crawl": "script, when every page was read", browser: "script with --browser", axe: "script with --browser and axe-core", lighthouse: "script with PAGESPEED_API_KEY",
  "search-console": "Search Console", analytics: "Google Analytics", review: "a person or another tool",
};

function catalogue(): string {
  const cell = (s: string) => s.replaceAll("|", "\\|").replace(/<([^>]+)>/g, "`<$1>`");
  const code = (t: string) => `\`\`\`\n${t}\n\`\`\``;
  const groups = [...new Set(ISSUES.map((i) => i.group))];
  return [
    `# ${ISSUES.length} technical issues`,
    "Names, types and priorities follow the [Screaming Frog issue library](https://www.screamingfrog.co.uk/seo-spider/issues/), so they match its exports. The explanations are our own. Each heading is the issue's id: search for it, don't read the whole file. Generated by `site-audit.mjs --catalogue`: don't edit by hand.",
    ...groups.flatMap((g) => {
      const list = ISSUES.filter((i) => i.group === g);
      return [
        `## ${g} (${list.length})`,
        ...list.map((i) => {
          const d = guideOf(i.id);
          const library = libraryLink(i.id);
          const read = [...d.links, ...(library ? [["Screaming Frog", library]] : [])].map(([t, u]) => `[${t}](${u})`).join(" · ");
          return [`### ${i.id}`, `**${cell(i.name)}** · ${i.type}, ${i.priority} priority · found by ${FOUND_BY[i.by]}`, `${cell(i.what)} ${cell(d.why)}`, `**When:** ${cell(d.when)}`, code(d.example), d.steps.map((x, n) => `${n + 1}. ${cell(x)}`).join("\n"), `Read more: ${read}`].join("\n\n");
        }),
      ];
    }),
  ].join("\n\n");
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name: string): string | true | undefined => {
    const i = args.indexOf(`--${name}`);
    return i < 0 ? undefined : args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true;
  };
  const number = (name: string, fallback: number) => {
    const n = Number(option(name));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  if (option("list")) {
    for (const i of ISSUES) console.log([i.id, i.type, i.priority, i.by, libraryLink(i.id) ?? "own check"].join("\t"));
    return;
  }
  if (option("catalogue")) return console.log(catalogue());
  const valued = ["out", "max", "minutes", "browser"];
  const website = args.find((a, i) => !a.startsWith("--") && !(valued.includes(args[i - 1]?.replace(/^--/, "")) && !(args[i - 1] === "--browser" && !/^\d+$/.test(a))));
  if (!website || option("help")) {
    console.log(HELP);
    process.exitCode = website ? 0 : 1;
    return;
  }

  let shown = 0;
  const { audit: crawled, site } = await auditSite(website, {
    fetcher: (url, init) => fetch(url, init),
    maxPages: number("max", 200),
    maxMs: number("minutes", 5) * 60_000,
    pageSpeedKey: process.env.PAGESPEED_API_KEY?.trim() || undefined,
    onProgress: (pages, found) => {
      if (pages < shown + 10) return;
      shown = pages;
      console.error(`${pages} pages read, ${found} addresses found`);
    },
  });

  let audit = crawled;
  if (option("browser")) {
    const browser = await launch();
    const note = (reason: string, groups: (id: string) => boolean) => {
      audit = { ...audit, skipped: audit.skipped.flatMap((s) => (s.reason === "Needs a real browser" ? [{ ...s, ids: s.ids.filter((id) => !groups(id)) }, { reason, ids: s.ids.filter(groups) }] : [s])).filter((s) => s.ids.length) };
    };
    if (typeof browser === "string") note(`No browser: ${browser}`, () => true);
    else {
      const axe = find("axe-core");
      const { opened, ...more } = await browserChecks(browser, site, number("browser", 12), axe ? readFileSync(axe, "utf8") : null, (done, of) => console.error(`${done} of ${of} pages opened in the browser`));
      await browser.close();
      if (opened) audit = merge(audit, more);
      note(!opened ? "No page opened in the browser" : axe ? "Not covered by this version of axe" : "Needs axe-core: run `npm i --no-save axe-core`", () => true);
    }
  }

  const folder = resolve(typeof option("out") === "string" ? (option("out") as string) : `audit-${new URL(audit.url).host}`);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "audit.json"), `${JSON.stringify(audit, null, 1)}\n`);
  writeFileSync(join(folder, "issues.csv"), `\uFEFF${issuesCsv(audit, guideOf)}\r\n`);
  writeFileSync(join(folder, "report.md"), report(audit));

  const top = [...audit.findings].sort(byUrgency).filter((f) => urgencyOf(f) === "P1");
  console.log(`${summaryText(audit)}\nScore ${audit.score} of 100, ${statusLabel(audit.score)}.`);
  for (const f of top) console.log(`P1  ${fullName(issueOf(f.id))}${howMany(f) ? ` (${howMany(f)})` : ""}`);
  console.log(`Files in ${folder}: audit.json, issues.csv, report.md`);
}

const proxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
if (proxy && !process.env.NODE_USE_ENV_PROXY) {
  // Behind a proxy, as in a cloud session, Node only uses it when told so before it starts.
  process.exitCode = spawnSync(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, NODE_USE_ENV_PROXY: "1", NODE_NO_WARNINGS: "1" } }).status ?? 1;
} else {
  main().catch((e: Error) => {
    console.error(e instanceof AuditError ? e.message : (e.stack ?? e.message));
    if (proxy && e instanceof AuditError && /didn't answer/.test(e.message)) console.error("This session reaches the internet through a proxy that may not allow this website. Add its host under the environment's network access, or run the audit on your own computer.");
    process.exitCode = 1;
  });
}
