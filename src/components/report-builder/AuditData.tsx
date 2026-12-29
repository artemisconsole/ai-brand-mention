"use client";

/** The website audit in a Studio report, and the way to replace it with the project's newer one. */

import { useEffect, useState } from "react";
import type { TechAudit } from "@/lib/pitch/types";
import type { ReportAudit } from "@/lib/report-builder/report";
import { api } from "./api";

const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const muted: React.CSSProperties = { color: "var(--text-secondary)" };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const scored = (a: TechAudit) => (a.score === null ? "no score" : `score ${a.score} of 100`);
/** What a reader would see of an audit. Runs saved before reports knew their audit's date can only be told apart by this. */
const shown = (a: TechAudit) => JSON.stringify([a.score, a.summary, a.checks.map((c) => [c.label, c.status, c.finding, c.recommendation ?? ""])]);

export function AuditData({
  projectId,
  taken,
  original,
  published,
  hidden,
  outdated,
  onUse,
  onCheckText,
}: {
  projectId: string;
  /** The audit taken over from the project, or null while the report shows the one from its run. */
  taken: ReportAudit | null;
  original: TechAudit | null;
  published: boolean;
  /** The chosen template has no audit section. */
  hidden: boolean;
  /** How many texts someone changed were written for an earlier audit. */
  outdated: number;
  /** Puts the project's latest audit in the report, or with null the one from its run. False when saving failed. */
  onUse: (which: "latest" | null) => Promise<boolean>;
  onCheckText: () => void;
}) {
  const [latest, setLatest] = useState<ReportAudit | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Looked up again when someone comes back from auditing the project in another tab.
  useEffect(() => {
    let live = true;
    const look = () =>
      api<{ audit: ReportAudit | null }>(`/api/pitch/tech-audit?project=${encodeURIComponent(projectId)}&part=proposal`).then(
        (r) => {
          if (!live) return;
          setLatest(r.audit);
          setError(null);
        },
        (e: Error) => live && setError(e.message),
      );
    void look();
    window.addEventListener("focus", look);
    return () => {
      live = false;
      window.removeEventListener("focus", look);
    };
  }, [projectId]);

  const current = taken?.proposal ?? original;
  const newer = latest && (taken ? latest.finishedAt !== taken.finishedAt : !original || shown(latest.proposal) !== shown(original)) ? latest : null;
  const replaced = taken && original && shown(taken.proposal) !== shown(original);

  async function use(which: "latest" | null) {
    setBusy(true);
    setUpdated((await onUse(which)) && which === "latest");
    setBusy(false);
  }

  return (
    <section aria-label="Website audit" className="mb-4 flex flex-col items-start gap-2 border-b pb-4 text-sm" style={border}>
      <h2 className="font-semibold">Website audit</h2>
      <p style={muted}>
        {current ? `In this report: ${scored(current)}${taken ? `, ${day(taken.finishedAt)}` : ""}.` : "This report has no website audit."}
        {hidden ? " The GEO snapshot doesn't show it; the proposals do." : ""}
      </p>
      {newer ? (
        <>
          <p>
            The project has {current ? "a newer audit" : "an audit"}: {scored(newer.proposal)}, {day(newer.finishedAt)}. Text you changed stays.
            {published ? " Clients with the link will see the new audit too." : ""}
          </p>
          <button type="button" disabled={busy} onClick={() => void use("latest")} className="rounded-lg border px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50" style={{ background: "var(--series-1)", borderColor: "var(--series-1)" }}>
            {busy ? "Updating…" : current ? "Update audit" : "Add audit"}
          </button>
        </>
      ) : latest ? (
        <p role="status">{updated ? "Updated to the project's latest audit." : "This is the project's latest audit."}</p>
      ) : latest === null ? (
        <p>The project has no audit yet. Run one on the project&rsquo;s page, then come back here.</p>
      ) : null}
      {outdated && !hidden ? (
        <p className="text-xs" style={{ color: "#b45309" }}>
          {outdated === 1 ? "One text you changed was" : `${outdated} texts you changed were`} written for an earlier audit.{" "}
          <button type="button" onClick={onCheckText} className="underline">
            Check {outdated === 1 ? "it" : "them"}
          </button>
        </p>
      ) : null}
      {replaced ? (
        <button type="button" disabled={busy} onClick={() => void use(null)} className="text-xs hover:underline" style={muted}>
          Go back to the audit this report was made with
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs" style={{ color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : null}
    </section>
  );
}
