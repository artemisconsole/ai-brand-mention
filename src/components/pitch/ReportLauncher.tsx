"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { PitchReport } from "./PitchReport";
import { PrintButton } from "./PrintButton";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { THEMES } from "@/lib/pitch/themes";

const AGENCY_LABEL: Record<Agency, string> = { hop: "Heads On Pillows", artemis: "Artemis Digital" };

/** Opens the client-facing "Executive AI visibility" report over the app, in the chosen agency's branding. The
 * report is laid out for A4; "Download PDF" opens the browser's Save as PDF (its print CSS prints only the report). */
export function ReportLauncher({ input, label = "AI visibility report" }: { input: PitchInput; label?: string }) {
  const [open, setOpen] = useState(false);
  const [agency, setAgency] = useState<Agency>("hop");
  const pitch = open ? buildPitchDetail(input, agency) : null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    // Don't scroll the app behind the report.
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const btnBase = "rounded-lg border border-black/15 bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-white"
        style={{ background: "var(--series-1)" }}
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="M3 2h7l3 3v9H3zM10 2v3h3M5.5 8.5h5M5.5 11h5" />
        </svg>
        {label}
      </button>

      {open ? createPortal(
        <div className="pr-portal pr-overlay fixed inset-0 z-50 overflow-auto" role="dialog" aria-modal="true" aria-label="AI visibility report" style={{ background: "#F6F6F6", colorScheme: "light" }}>
          {/* When printing: drop the fixed/scroll overlay so the report paginates normally, and hide the rest of
              the app (it is portalled to <body>, so every other body child is removed — otherwise its hidden-but-
              present layout would add blank trailing pages). */}
          <style>{`@media print {
            .pr-overlay { position: static !important; inset: auto !important; overflow: visible !important; height: auto !important; z-index: auto !important; }
            body > *:not(.pr-portal) { display: none !important; }
          }`}</style>
          {pitch ? (
            <PitchReport
              pitch={pitch}
              actions={
                <>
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
                  <button type="button" onClick={() => setOpen(false)} className={btnBase}>
                    Close
                  </button>
                </>
              }
            />
          ) : (
            <div className="mx-auto max-w-[880px] p-10 text-sm text-black">
              This report needs a completed brand-mode run with results.{" "}
              <button type="button" onClick={() => setOpen(false)} className="underline">
                Close
              </button>
            </div>
          )}
        </div>,
        document.body
      ) : null}
    </>
  );
}
