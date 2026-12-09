"use client";

import { useEffect, useState } from "react";
import { PitchReport, type ReportLayout } from "@/components/pitch/PitchReport";
import { PrintButton } from "@/components/pitch/PrintButton";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { THEMES } from "@/lib/pitch/themes";

const AGENCY_LABEL: Record<Agency, string> = { hop: "Heads On Pillows", artemis: "Artemis Digital" };

/**
 * Standalone, full-page "Executive AI visibility" report, opened in its own tab from a run or a saved report.
 * The run data is handed over through localStorage (same-origin, shared across tabs) under the key in `?k=`,
 * so the page needs no server round-trip and the original tab keeps its own state. "Download PDF" opens the
 * browser's Save as PDF; the report's print CSS prints only the report.
 */
export default function ReportPage() {
  const [input, setInput] = useState<PitchInput | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [agency, setAgency] = useState<Agency>("hop");
  const [layout, setLayout] = useState<ReportLayout>("v2");

  useEffect(() => {
    // Nested function so the one-shot localStorage read isn't a synchronous setState in the effect body.
    function loadReport() {
      try {
        const params = new URLSearchParams(window.location.search);
        // Self-contained demo (?demo=trek): load a baked-in sample run, no localStorage/pipeline needed.
        if (params.get("demo")) {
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
    if (pitch) document.title = `${pitch.brandName} — AI visibility report`;
  }, [pitch]);

  const btnBase =
    "rounded-lg border border-black/15 bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40";

  return (
    <div className="min-h-screen" style={{ background: "#F6F6F6", colorScheme: "light" }}>
      {pitch ? (
        <PitchReport
          pitch={pitch}
          layout={layout}
          actions={
            <>
              <div className="inline-flex rounded-lg border border-black/15 bg-white p-0.5 text-xs" role="radiogroup" aria-label="Report layout">
                {(
                  [
                    ["v2", "Proposal · 4-Act"],
                    ["v1", "Classic snapshot"],
                  ] as Array<[ReportLayout, string]>
                ).map(([id, lbl]) => {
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
          }
        />
      ) : (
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
      )}
    </div>
  );
}
