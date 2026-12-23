"use client";

import { useEffect, useState } from "react";
import { PitchReport, type ReportLayout } from "@/components/pitch/PitchReport";
import { ProposalV2View } from "@/components/pitch/proposal/ProposalV2View";
import { ProposalV1View } from "@/components/pitch/proposal/ProposalV1View";
import type { ProposalDataV1 } from "@/components/pitch/proposal/renderProposalV1";
import { proposalFromPitchDetail } from "@/lib/pitch/proposal/fromPitchDetail";
import { TREK_PROPOSAL_DATA, TREK_PROPOSAL_V2 } from "@/lib/pitch/proposal/trekReference";
import { PrintButton } from "@/components/pitch/PrintButton";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { THEMES } from "@/lib/pitch/themes";

const LAYOUTS: Array<[ReportLayout, string]> = [
  ["geo", "GEO snapshot"],
  ["v2", "Proposal · 4-Act"],
  ["v1", "Proposal · Thematic"],
];

const AGENCY_LABEL: Record<Agency, string> = { hop: "Heads On Pillows", artemis: "Artemis Digital" };

/**
 * Standalone, full-page report (the GEO snapshot or either proposal layout), opened in its own tab from a run or a saved report.
 * The run data is handed over through localStorage (same-origin, shared across tabs) under the key in `?k=`,
 * so the page needs no server round-trip and the original tab keeps its own state. "Download PDF" opens the
 * browser's Save as PDF; the report's print CSS prints only the report.
 */
export default function ReportPage() {
  const [input, setInput] = useState<PitchInput | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [agency, setAgency] = useState<Agency>("hop");
  const [layout, setLayout] = useState<ReportLayout>("v2");

  useEffect(() => {
    // Nested function so the one-shot localStorage read isn't a synchronous setState in the effect body.
    function loadReport() {
      try {
        const params = new URLSearchParams(window.location.search);
        const wanted = LAYOUTS.find(([id]) => id === params.get("layout"));
        if (wanted) setLayout(wanted[0]);
        // Self-contained demo (?demo=trek): load a baked-in sample run, no localStorage/pipeline needed.
        if (params.get("demo")) {
          setIsDemo(true);
          import("@/lib/pitch/demoData").then((m) => {
            setInput(m.TREK_DEMO);
            setLoaded(true);
          });
          return;
        }
        const k = params.get("k");
        const raw = k ? localStorage.getItem(`abm.report.${k}`) : null;
        if (raw) setInput(JSON.parse(raw) as PitchInput);
      } catch {
        // Leave input null; the empty state below explains it.
      }
      setLoaded(true);
    }
    loadReport();
  }, []);

  const pitch = input ? buildPitchDetail(input, agency) : null;

  useEffect(() => {
    // Also the suggested file name when the report is saved as a PDF.
    if (pitch) document.title = `${pitch.brandName}: ${layout === "geo" ? "GEO visibility snapshot" : "SEO & GEO growth proposal"}`;
  }, [pitch, layout]);

  const btnBase =
    "rounded-lg border border-black/15 bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40";

  // Shared toolbar (layout + branding toggles, download, close). Rendered above whichever layout is active.
  const toolbar = (
    <>
      <div className="inline-flex rounded-lg border border-black/15 bg-white p-0.5 text-xs" role="radiogroup" aria-label="Report layout">
        {LAYOUTS.map(([id, lbl]) => {
          const on = layout === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setLayout(id)}
              className="rounded-md px-2.5 py-1 font-medium transition-colors"
              style={on ? { background: "#111", color: "#fff" } : { color: "#444" }}
            >
              {lbl}
            </button>
          );
        })}
      </div>
      <div className="inline-flex rounded-lg border border-black/15 bg-white p-0.5 text-xs" role="radiogroup" aria-label="Report branding">
        {AGENCIES.map((a) => {
          const on = agency === a;
          return (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setAgency(a)}
              className="rounded-md px-2.5 py-1 font-medium transition-colors"
              style={on ? { background: THEMES[a].you, color: THEMES[a].onYou } : { color: "#444" }}
            >
              {AGENCY_LABEL[a]}
            </button>
          );
        })}
      </div>
      <PrintButton className={btnBase} />
      <button type="button" onClick={() => window.close()} className={btnBase}>
        Close tab
      </button>
    </>
  );

  // Both proposal layouts are faithful ports of the reference generators (V2 = 4-Act / output/v2,
  // V1 = 8-page thematic / output). The demo feeds the reference dataset directly (1:1 with the reference
  // PDFs); real runs are adapted from the computed PitchDetail. The Trek demo object carries the V1 roadmap
  // and reportTitle/promptCount fields already, so it re-casts cleanly to the V1 data shape.
  const proposalBundle = pitch
    ? isDemo
      ? {
          data: TREK_PROPOSAL_DATA,
          dataV1: TREK_PROPOSAL_DATA as unknown as ProposalDataV1,
          v2: TREK_PROPOSAL_V2,
        }
      : proposalFromPitchDetail(pitch)
    : null;

  // "Needs full proposal data" notice shared by both proposal layouts.
  const proposalNotice = (
    <div className="min-h-screen" style={{ background: "#F6F6F6", colorScheme: "light" }}>
      <div className="flex flex-wrap items-center justify-end gap-2 px-4 pt-4">{toolbar}</div>
      <div className="mx-auto max-w-[680px] p-10 text-sm text-black">
        This run doesn&rsquo;t yet have the full proposal dataset (forecast, traffic &amp; topics, keyword matrix and technical
        audit) the proposal needs. Re-run with the proposal sections enabled.
      </div>
    </div>
  );

  if (pitch?.report && layout === "geo") {
    return (
      <div className="min-h-screen" style={{ background: "#F6F6F6", colorScheme: "light" }}>
        <PitchReport pitch={pitch} layout="geo" actions={toolbar} />
      </div>
    );
  }

  if (pitch && layout === "v2") {
    return proposalBundle ? (
      <ProposalV2View agency={agency} data={proposalBundle.data} v2={proposalBundle.v2} actions={toolbar} />
    ) : (
      proposalNotice
    );
  }

  if (pitch && layout === "v1") {
    return proposalBundle ? (
      <ProposalV1View agency={agency} data={proposalBundle.dataV1} actions={toolbar} />
    ) : (
      proposalNotice
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "#F6F6F6", colorScheme: "light" }}>
      <div className="mx-auto max-w-[680px] p-10 text-sm text-black">
        {!loaded ? (
          "Loading report…"
        ) : (
          <>
            This report link has expired or was opened directly. Open it again from the run or the project&rsquo;s run history.{" "}
            <button type="button" onClick={() => window.close()} className="underline">
              Close tab
            </button>
          </>
        )}
      </div>
    </div>
  );
}
