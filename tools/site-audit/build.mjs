// Bundles the audit into one file that runs without installing anything: build/site-audit.mjs.
// Usage: node tools/site-audit/build.mjs [where to put it]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const out = resolve(process.argv[2] ?? "build/site-audit.mjs");
mkdirSync(dirname(out), { recursive: true });
execFileSync("npx", ["--yes", "esbuild@0.25.12", "tools/site-audit/cli.ts", "--bundle", "--platform=node", "--format=esm", "--target=node18", `--outfile=${out}`], { stdio: ["ignore", "ignore", "inherit"] });

// The bundled libraries' licences ask for their notices to travel with the code.
const licences = ["htmlparser2", "domhandler", "domutils", "domelementtype", "dom-serializer", "entities"].map((name) => `${name}\n\n${readFileSync(`node_modules/${name}/LICENSE`, "utf8").trim()}`);
const code = readFileSync(out, "utf8").replace(/^#!.*\n/, "");
writeFileSync(
  out,
  `#!/usr/bin/env node\n// Generated: don't edit. The source is tools/site-audit and src/lib/audit in github.com/artemisconsole/ai-brand-mention;\n// change it there and run "npm run build:audit-cli". Needs Node 18 or newer and no packages.\n${code}\n/*\nThis file contains:\n\n${licences.join("\n\n---\n\n").replaceAll("*/", "* /")}\n*/\n`,
);
console.log(`Wrote ${out}`);
