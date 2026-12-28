"use client";

/** A project's website audit: what is wrong, on which pages, how to fix it. It also runs with every project run. */

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";
import { api } from "@/components/report-builder/api";
import { byUrgency, ISSUES, issueOf, libraryLink, urgencyOf, type Urgency } from "@/lib/audit/catalog";
import { issuesCsv } from "@/lib/audit/csv";
import type { Guide } from "@/lib/audit/guide";
import { howMany, statusLabel } from "@/lib/audit/summary";
import type { Finding, SiteAudit } from "@/lib/audit/types";
import type { AuditRun } from "@/lib/pitch/techAudit";
import { runAudit } from "./runAudit";

const muted: React.CSSProperties = { color: "var(--text-secondary)" };
const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const button = "rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50";
const URGENCY: Record<Urgency, { label: string; colour: string }> = {
  P1: { label: "Fix first", colour: "var(--status-critical)" },
  P2: { label: "Next", colour: "var(--status-serious)" },
  P3: { label: "Later", colour: "var(--text-muted)" },
};
const SHOWN = 15;

const loadGuide = () => import("@/lib/audit/guide").then((m) => m.guideOf);

function download(name: string, text: string) {
  // The mark at the start makes Excel read the file as UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function SiteAuditPanel({ projectId, website }: { projectId: string; website: string }) {
  const [audit, setAudit] = useState<SiteAudit | null>(null);
  const [state, setState] = useState<"loading" | "idle" | "running">("loading");
  const [pages, setPages] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<{ audit: AuditRun | null }>(`/api/pitch/tech-audit?project=${encodeURIComponent(projectId)}`).then(
      (r) => {
        if (!live) return;
        setAudit(r.audit?.site ?? null);
        setState("idle");
      },
      (e: Error) => {
        if (!live) return;
        setError(e.message);
        setState("idle");
      },
    );
    return () => {
      live = false;
    };
  }, [projectId]);

  async function run() {
    setState("running");
    setPages(0);
    setError(null);
    try {
      setAudit((await runAudit({ url: website, projectId, onProgress: setPages })).site);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setState("idle");
    }
  }

  return (
    <Panel
      title="Website audit"
      subtitle={`${ISSUES.length} known issues, checked page by page`}
      actions={
        <>
          {audit ? (
            <button type="button" onClick={() => void loadGuide().then((guideOf) => download(`${new URL(audit.url).host}-audit-${audit.finishedAt.slice(0, 10)}.csv`, issuesCsv(audit, guideOf)))} className={button} style={border}>
              Download CSV
            </button>
          ) : null}
          <button type="button" disabled={state !== "idle" || !website} onClick={() => void run()} className={button} style={audit ? border : { background: "var(--series-1)", borderColor: "var(--series-1)", color: "#fff" }}>
            {state === "running" ? "Auditing…" : audit ? "Run again" : "Run audit"}
          </button>
        </>
      }
    >
      {state === "running" ? (
        <p role="status" className="text-sm" style={muted}>
          {pages ? `${pages} ${pages === 1 ? "page" : "pages"} read so far.` : "Opening the website…"} This takes one to four minutes. If you close the tab, the result will be here when you come back.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : null}
      {audit ? (
        <Results key={audit.finishedAt} audit={audit} />
      ) : state === "idle" && !error ? (
        <p className="text-sm" style={muted}>
          {website ? "No audit yet. It also runs by itself when you run this project, and fills the audit pages of the proposal." : "Add the website in “Edit setup” first."}
        </p>
      ) : null}
    </Panel>
  );
}

function Results({ audit }: { audit: SiteAudit }) {
  const [urgency, setUrgency] = useState<Urgency | null>(null);
  const [group, setGroup] = useState("");
  const [all, setAll] = useState(false);
  const [guide, setGuide] = useState<{ of: (id: string) => Guide } | null>(null);
  useEffect(() => {
    void loadGuide().then((of) => setGuide({ of }));
  }, []);
  const findings = [...audit.findings].sort(byUrgency);
  const count = (u: Urgency) => findings.filter((f) => urgencyOf(f) === u).length;
  const groups = [...new Set(findings.map((f) => issueOf(f.id).group))].sort();
  const matching = findings.filter((f) => (!urgency || urgencyOf(f) === urgency) && (!group || issueOf(f.id).group === group));
  const v = audit.vitals;
  return (
    <div className="flex flex-col gap-4" style={{ color: "var(--text-primary)" }}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">{audit.score}</span>
          <span className="text-sm" style={muted}>
            of 100 · {statusLabel(audit.score)}
          </span>
        </p>
        <p className="min-w-0 flex-1 basis-64 text-xs leading-relaxed" style={muted}>
          {audit.pages.toLocaleString("en-US")} {audit.pages === 1 ? "page" : "pages"} of {new URL(audit.url).host} read on {new Date(audit.finishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.{" "}
          {audit.section
            ? `Only pages belonging to ${audit.section} are read, so the rest of the site isn't counted as this client's.`
            : audit.complete
              ? "That is every page linked on the site."
              : "The site has more pages than one audit reads, so counts are for the pages read."}
          {v?.performance != null ? ` Start page on a phone: speed ${v.performance} of 100${v.lcp != null ? `, main content after ${v.lcp} s` : ""}${v.cls != null ? `, layout shift ${v.cls}` : ""}.` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Filter on={!urgency} onClick={() => setUrgency(null)}>
          All {findings.length}
        </Filter>
        {(["P1", "P2", "P3"] as const).map((u) => (
          <Filter key={u} on={urgency === u} onClick={() => setUrgency(urgency === u ? null : u)}>
            <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: URGENCY[u].colour }} />
            {URGENCY[u].label} {count(u)}
          </Filter>
        ))}
        <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Kind of issue" className="rounded-lg border px-2 py-1.5" style={{ ...border, background: "var(--surface-1)" }}>
          <option value="">Every kind</option>
          {groups.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </div>

      {matching.length ? (
        <ul className="flex flex-col">
          {(all ? matching : matching.slice(0, SHOWN)).map((f) => (
            <Row key={f.id} finding={f} guide={guide?.of(f.id)} />
          ))}
        </ul>
      ) : (
        <p className="text-sm" style={muted}>
          {findings.length ? "Nothing of this kind." : "No issues found."}
        </p>
      )}
      {matching.length > SHOWN ? (
        <button type="button" onClick={() => setAll(!all)} className="self-start text-xs font-medium hover:underline" style={{ color: "var(--series-1)" }}>
          {all ? "Show fewer" : `Show all ${matching.length}`}
        </button>
      ) : null}

      <details className="text-xs" style={muted}>
        <summary className="cursor-pointer">
          {audit.passed.length} checks passed, {audit.skipped.reduce((n, s) => n + s.ids.length, 0)} not checked
        </summary>
        <ul className="mt-2 list-disc pl-4 leading-relaxed">
          {audit.skipped.map((s) => (
            <li key={s.reason}>
              <b>{s.reason}</b> ({s.ids.length}): {[...new Set(s.ids.map((id) => issueOf(id).group))].join(", ")}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

const Filter = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className="rounded-lg border px-2.5 py-1.5 font-medium" style={on ? { borderColor: "var(--text-primary)" } : { ...border, ...muted }}>
    {children}
  </button>
);

function Row({ finding, guide }: { finding: Finding; guide?: Guide }) {
  const issue = issueOf(finding.id);
  const { label, colour } = URGENCY[urgencyOf(finding)];
  const library = libraryLink(finding.id);
  const links: Array<[string, string]> = [...(guide?.links ?? []), ...(library ? [["This issue at Screaming Frog", library] as [string, string]] : [])];
  return (
    <li className="border-t first:border-t-0" style={border}>
      <details>
        <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-0.5 py-2.5 text-sm">
          <span role="img" aria-label={label} title={label} className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour }} />
          <span className="min-w-0 flex-1 basis-56">
            <span style={muted}>{issue.group}: </span>
            <span className="font-medium">{issue.name}</span>
          </span>
          <span className="text-xs tabular-nums" style={muted}>
            {howMany(finding)}
          </span>
        </summary>
        <div className="grid gap-x-8 gap-y-5 pb-6 pl-5 text-[13px] leading-relaxed md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <p>{issue.what}</p>
            {guide ? (
              <>
                <Part title="Why it matters">{guide.why}</Part>
                <Part title="When it counts as an issue">{guide.when}</Part>
                <div>
                  <h5 className="font-semibold">Example</h5>
                  <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border p-2.5 font-mono text-xs" style={{ ...border, background: "var(--page-plane)" }}>
                    {guide.example}
                  </pre>
                </div>
              </>
            ) : null}
            <div>
              <h5 className="font-semibold">How to fix it</h5>
              {guide ? (
                <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4">
                  {guide.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              ) : (
                <p>{issue.fix}</p>
              )}
            </div>
            <p className="text-xs" style={muted}>
              {library ? `${issue.type[0].toUpperCase()}${issue.type.slice(1)}, ${issue.priority} priority in the Screaming Frog library.` : "Our own check."} Read more:{" "}
              {links.map(([title, url], i) => (
                <span key={url}>
                  {i ? " · " : ""}
                  <a href={url} target="_blank" rel="noreferrer" className="hover:underline" style={{ color: "var(--series-1)" }}>
                    {title}
                  </a>
                </span>
              ))}
            </p>
          </div>
          <div className="min-w-0">
            <h5 className="font-semibold">Where</h5>
            <ul className="mt-1 flex max-h-[30rem] flex-col gap-2 overflow-y-auto text-xs">
              {finding.hits.map((h, i) => (
                <Place key={`${h.url}-${i}`} hit={h} open={i < 3} />
              ))}
            </ul>
            {finding.count > finding.hits.length ? (
              <p className="mt-2 text-xs" style={muted}>
                …and {(finding.count - finding.hits.length).toLocaleString("en-US")} more.
              </p>
            ) : null}
          </div>
        </div>
      </details>
    </li>
  );
}

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div>
    <h5 className="font-semibold">{title}</h5>
    <p className="mt-0.5">{children}</p>
  </div>
);

function Place({ hit, open }: { hit: Finding["hits"][number]; open: boolean }) {
  return (
    <li className="min-w-0">
      <a href={hit.url} target="_blank" rel="noreferrer" className="break-all hover:underline" style={{ color: "var(--series-1)" }}>
        {hit.url}
      </a>
      {hit.items ? (
        <details open={open} style={muted}>
          <summary className="cursor-pointer">{hit.note}</summary>
          <ul className="mt-0.5 flex flex-col gap-0.5 border-l pl-2" style={border}>
            {hit.items.map((x) => (
              <li key={x} className="break-words">
                {x}
              </li>
            ))}
          </ul>
        </details>
      ) : hit.note ? (
        <span className="block break-words" style={muted}>
          {hit.note}
        </span>
      ) : null}
    </li>
  );
}
