"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PrintButton } from "@/components/pitch/PrintButton";
import { ReportView } from "@/components/pitch/ReportView";
import { api } from "@/components/report-builder/api";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import { proposalFromPitchDetail } from "@/lib/pitch/proposal/fromPitchDetail";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { defaultTitle, isTemplate, TEMPLATES, type TemplateId } from "@/lib/pitch/templates";
import { THEMES } from "@/lib/pitch/themes";
import type { PitchDetail } from "@/lib/pitch/types";

const AGENCY_LABEL: Record<Agency, string> = { hop: "Heads On Pillows", artemis: "Artemis Digital" };

const BUTTON = "rounded-lg border border-black/15 bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/40 disabled:opacity-50";

type Loaded = { input: PitchInput; projectId?: string } | { demo: PitchDetail };

/** The sections a proposal leaves out because nobody has measured them. */
function missingSections(pitch: PitchDetail): string[] {
  const d = proposalFromPitchDetail(pitch);
  return [
    !d.keywordMatrix && "Google rankings",
    d.trafficAndTopics?.baseline.monthlyTrafficNonBrand == null && "organic traffic",
    !d.trafficAndTopics?.topicClusters.length && "search demand",
    !d.forecast && "the traffic forecast",
    !d.technicalAudit && "the technical audit",
  ].filter((x) => x !== false);
}

/**
 * A run as a finished report, in its own tab: any template, either brand, PDF, and a way into the Studio to change the
 * text. The run comes through localStorage (same origin, shared across tabs) under the key in ?k=, so the tab that
 * opened it keeps its own state.
 */
export default function ReportPage() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [ready, setReady] = useState(false);
  const [agency, setAgency] = useState<Agency>("hop");
  const [template, setTemplate] = useState<TemplateId>("v2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    async function load() {
      const params = new URLSearchParams(window.location.search);
      const wanted = params.get("layout");
      if (isTemplate(wanted)) setTemplate(wanted);
      try {
        if (params.get("demo")) {
          const { trekSample } = await import("@/lib/pitch/demoData");
          setLoaded({ demo: trekSample() });
        } else {
          const raw = localStorage.getItem(`abm.report.${params.get("k")}`);
          if (raw) setLoaded({ input: JSON.parse(raw) as PitchInput, projectId: params.get("project") ?? undefined });
        }
      } catch {
        // Nothing loaded: the message below explains it.
      }
      setReady(true);
    }
    void load();
  }, []);

  const pitch = !loaded ? null : "demo" in loaded ? loaded.demo : buildPitchDetail(loaded.input, agency);

  useEffect(() => {
    // Also the suggested file name when the report is saved as a PDF.
    if (pitch) document.title = defaultTitle(pitch.brandName, template);
  }, [pitch, template]);

  async function editText() {
    if (!loaded || "demo" in loaded) return;
    setBusy(true);
    setError(null);
    try {
      const report = await api<{ id: string }>("/api/reports/from-run", "POST", { ...loaded, template, agency });
      router.push(`/report/edit?id=${report.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (!pitch) {
    return (
      <div className="min-h-screen" style={{ background: "#F6F6F6", colorScheme: "light" }}>
        <div className="mx-auto max-w-[680px] p-10 text-sm text-black">
          {!ready ? (
            "Loading report…"
          ) : loaded ? (
            "This run has no AI answers to report on. Run the project again."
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

  const missing = template === "geo" ? [] : missingSections(pitch);
  const editable = loaded !== null && !("demo" in loaded);
  return (
    <div className="min-h-screen" style={{ background: "#ececf2", colorScheme: "light" }}>
      <style>{`@media print { .report-bar { display: none !important; } }`}</style>
      <div className="report-bar sticky top-0 z-50 border-b border-black/10 bg-white/95 px-4 py-2.5 text-black backdrop-blur">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Choice label="Report" options={TEMPLATES.map((t) => ({ id: t.id, label: t.name }))} value={template} onChange={setTemplate} colour={() => ["#111", "#fff"]} />
          <Choice label="Brand" options={AGENCIES.map((a) => ({ id: a, label: AGENCY_LABEL[a] }))} value={agency} onChange={setAgency} colour={(a) => [THEMES[a].you, THEMES[a].onYou]} />
          {editable ? (
            <button type="button" disabled={busy} onClick={() => void editText()} className={BUTTON}>
              {busy ? "Opening…" : "Edit text"}
            </button>
          ) : null}
          <PrintButton className={BUTTON} />
          <button type="button" onClick={() => window.close()} className={BUTTON}>
            Close tab
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-1.5 text-right text-xs text-red-700">
            {error}
          </p>
        ) : null}
        {missing.length ? (
          <p className="mt-1.5 text-right text-xs text-black/60">
            Left out because there is no data yet: {missing.join(", ")}. {editable ? "Add a Semrush CSV to the project, or press “Edit text” and use the Data tab." : ""}
          </p>
        ) : null}
      </div>
      <ReportView template={template} agency={agency} pitch={pitch} />
    </div>
  );
}

function Choice<V extends string>({ label, options, value, onChange, colour }: { label: string; options: ReadonlyArray<{ id: V; label: string }>; value: V; onChange: (v: V) => void; colour: (v: V) => [string, string] }) {
  return (
    <div className="inline-flex rounded-lg border border-black/15 bg-white p-0.5 text-xs" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.id === value;
        const [background, color] = colour(o.id);
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)} className="rounded-md px-2.5 py-1 font-medium transition-colors" style={on ? { background, color } : { color: "#444" }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
