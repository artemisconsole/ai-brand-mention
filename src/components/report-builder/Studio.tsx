"use client";

/**
 * The Studio: the real HOP or Artemis report on the left, with every piece of text editable in place, and a panel for
 * the client's details and missing data on the right. Changes save by themselves.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import { fitPages } from "@/components/pitch/FitPages";
import { PitchReport } from "@/components/pitch/PitchReport";
import { drawProposal, ReportView } from "@/components/pitch/ReportView";
import { SemrushData } from "@/components/pitch/SemrushData";
import { buildPitchDetail, type ReportDetails } from "@/lib/pitch/adapter";
import { reportDate, reportMarket } from "@/lib/pitch/reportText";
import type { ClientInfo } from "@/lib/pitch/semrush/types";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { defaultTitle, TEMPLATES } from "@/lib/pitch/templates";
import type { TextEdits } from "@/lib/pitch/textEdits";
import type { PitchDetail } from "@/lib/pitch/types";
import type { ReportDocument } from "@/lib/report-builder/document";
import { auditOf, dataOwner, pitchOf, type ReportSource, type StudioReport } from "@/lib/report-builder/report";
import { api } from "./api";
import { AuditData } from "./AuditData";
import { useTextEditing } from "./useTextEditing";

const AGENCY_LABEL: Record<Agency, string> = { hop: "Heads On Pillows", artemis: "Artemis Digital" };
const TABS = [
  ["text", "Text"],
  ["data", "Data"],
  ["details", "Client"],
] as const;
type Tab = (typeof TABS)[number][0];

const border: React.CSSProperties = { borderColor: "var(--border-hairline)" };
const muted: React.CSSProperties = { color: "var(--text-secondary)" };
const BUTTON = "rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50";

const CANVAS_CSS = `
.studio-canvas [data-edit] { cursor: text; border-radius: 3px; outline: 1px dashed transparent; outline-offset: 2px; transition: outline-color .12s, background-color .12s; }
.studio-canvas [data-edit]:hover { outline-color: #6366f1; background-color: rgba(99,102,241,.08); }
.studio-canvas [data-edit][contenteditable] { outline: 2px solid #6366f1; background-color: rgba(255,255,255,.9); color: #111; white-space: pre-wrap; }
.studio-canvas [data-edit][data-stale] { outline-color: #d97706; }
.studio-canvas [data-edit]:empty::before { content: "(empty)"; opacity: .45; }
.studio-canvas [data-edit].studio-found { outline: 2px solid #6366f1; }
@media print { .studio-chrome { display: none !important; } }
`;

export function Studio() {
  const id = useSearchParams().get("id");
  const [loaded, setLoaded] = useState<{ report: StudioReport | ReportDocument; source: ReportSource | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let live = true;
    api<{ report: StudioReport | ReportDocument; source: ReportSource | null }>(`/api/reports/${encodeURIComponent(id)}`).then(
      (r) => live && setLoaded(r),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [id]);

  if (!id || error) return <Message>{error ?? "Open a report from the Studio list."}</Message>;
  if (!loaded) return <p className="p-8 text-sm">Loading report…</p>;
  if (!("format" in loaded.report)) return <OldReport report={loaded.report} />;
  if (!loaded.source) return <Message>The data behind this report is missing. Create it again from the project&rsquo;s run.</Message>;
  return <Editor key={id} initial={loaded.report} source={loaded.source} />;
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg p-10 text-sm" style={{ color: "var(--text-primary)" }}>
      <p>{children}</p>
      <a href="/proposal-pitching?view=studio" className="mt-3 inline-block underline">
        Back to the Studio
      </a>
    </div>
  );
}

/** A report from the block editor. It can still be read and its link switched on or off. */
function OldReport({ report }: { report: ReportDocument }) {
  const [published, setPublished] = useState(report.published);
  const [error, setError] = useState<string | null>(null);
  async function toggle() {
    try {
      setPublished((await api<ReportDocument>(`/api/reports/${report.id}`, "PUT", { published: !published })).published);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Message>
      “{report.title}” was made with the first version of the Studio, so its text can&rsquo;t be edited here. Create it again from the project&rsquo;s run to edit it in the {AGENCY_LABEL.hop} or {AGENCY_LABEL.artemis} design.
      <span className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => void toggle()} className={BUTTON} style={border}>
          {published ? "Turn the client link off" : "Turn the client link on"}
        </button>
        {published ? (
          <a href={`/r/${report.shareId}`} target="_blank" rel="noopener noreferrer" className="underline">
            View
          </a>
        ) : null}
      </span>
      {error ? <span role="alert">{error}</span> : null}
    </Message>
  );
}

/** What saving sends. */
const savable = (r: StudioReport) => ({ title: r.title, template: r.template, agency: r.agency, details: r.details, edits: r.edits, published: r.published });

function Editor({ initial, source }: { initial: StudioReport; source: ReportSource }) {
  // `drawn` is the edits the A4 pages were last drawn with. Text typed since is already in the page, so typing alone
  // doesn't draw them again; anything else that changes them, or takes them off the screen, must (see redraw).
  const [{ report, drawn }, setState] = useState({ report: initial, drawn: initial.edits });
  const [preview, setPreview] = useState(false);
  const [tab, setTab] = useState<Tab>("text");
  const [found, setFound] = useState<{ long: number[]; present: string[]; stale: Record<string, string> }>({ long: [], present: [], stale: {} });
  const canvas = useRef<HTMLDivElement>(null);
  const { template, agency, details, semrush, audit, edits } = report;

  const pitch = useMemo(() => pitchOf({ agency, details, semrush, audit }, source), [agency, details, semrush, audit, source]);
  const pages = useMemo(() => (template === "geo" || !pitch ? null : drawProposal(template, agency, pitch, { edits: drawn, editable: true })), [template, agency, pitch, drawn]);

  const { saveNow, status } = useAutosave(report);

  /** Change the report without drawing it again. Works on the latest state, so a slow answer can't undo newer typing. */
  const patch = (p: Partial<StudioReport>) => setState((s) => ({ ...s, report: { ...s.report, ...p } }));
  /** Change it and draw it again. Text being typed right now is taken in first, or the new page would drop it. */
  function change(p: Partial<StudioReport>) {
    if (canvas.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    setState((s) => {
      const next = { ...s.report, ...p };
      return { report: next, drawn: next.edits };
    });
  }

  /** Fit the pages, and see which edits are in this template and which were overtaken by new data. */
  const inspect = useCallback(() => {
    const root = canvas.current;
    if (!root) return;
    const marked = [...root.querySelectorAll<HTMLElement>("[data-edit]")];
    setFound({
      long: fitPages(root),
      present: [...new Set(marked.map((el) => el.dataset.edit!))],
      stale: Object.fromEntries(marked.filter((el) => el.dataset.stale !== undefined).map((el) => [el.dataset.edit!, el.dataset.original ?? ""])),
    });
  }, []);
  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => live && inspect());
    return () => {
      live = false;
    };
  }, [pages, pitch, preview, inspect]);

  const typing = useTextEditing(canvas, edits, (next) => {
    patch({ edits: next });
    inspect();
  });

  function showText(key: string) {
    const el = canvas.current?.querySelector<HTMLElement>(`[data-edit="${key}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("studio-found");
    setTimeout(() => el.classList.remove("studio-found"), 1800);
  }

  async function print() {
    const was = document.title;
    change({});
    flushSync(() => setPreview(true));
    // The preview is drawn anew, so its logos and site icons have to arrive before the print dialog takes its picture.
    const images = [...document.images].map((img) => (img.complete ? null : new Promise((done) => ["load", "error"].forEach((ev) => img.addEventListener(ev, done, { once: true })))));
    await Promise.race([Promise.all(images), new Promise((done) => setTimeout(done, 3000))]);
    document.title = report.title;
    window.print();
    document.title = was;
    setPreview(false);
  }

  if (!pitch) return <Message>This run has no AI answers to report on. Run the project again.</Message>;
  const client: ClientInfo = {
    name: pitch.brandName,
    domain: pitch.domain ?? "",
    industry: pitch.profile.category,
    market: reportMarket(pitch),
    competitors: pitch.report?.metrics.brands.filter((b) => !b.isTarget).slice(0, 12).map((b) => b.name) ?? [],
  };

  return (
    <div className="flex min-h-screen flex-col" style={{ background: "#ececf2" }}>
      <style>{CANVAS_CSS}</style>
      <header className="studio-chrome sticky top-0 z-40 flex flex-wrap items-center gap-2 border-b px-4 py-2" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }}>
        <a href="/proposal-pitching?view=studio" className="text-sm hover:underline" style={muted}>
          ← Studio
        </a>
        <input value={report.title} onChange={(e) => patch({ title: e.target.value })} aria-label="Report title" className="min-w-40 flex-1 rounded border border-transparent bg-transparent px-2 py-1 text-sm font-semibold hover:border-[var(--border-hairline)] focus:border-[var(--series-1)] focus:outline-none" />
        <span className="text-xs" style={muted} role="status">
          {status}
        </span>
        <Choice label="Template" options={TEMPLATES.map((t) => [t.id, t.name] as const)} value={template} onChange={(v) => change({ template: v, ...(report.title === defaultTitle(pitch.brandName, template) ? { title: defaultTitle(pitch.brandName, v) } : {}) })} />
        <Choice label="Brand" options={AGENCIES.map((a) => [a, AGENCY_LABEL[a]] as const)} value={agency} onChange={(v) => change({ agency: v })} />
        <button type="button" aria-pressed={preview} onClick={() => { change({}); setPreview(!preview); }} className={BUTTON} style={border}>
          {preview ? "Back to editing" : "Preview"}
        </button>
        <button type="button" onClick={() => void print()} className={BUTTON} style={border}>
          Download PDF
        </button>
        <Share report={report} onPublish={(published) => { patch({ published }); return saveNow(savable({ ...report, published })); }} />
      </header>

      <div className="flex flex-1 flex-col-reverse lg:flex-row">
        <main className="min-w-0 flex-1 overflow-x-auto">
          {preview ? (
            <ReportView template={template} agency={agency} pitch={pitch} edits={edits} />
          ) : (
            <>
              {pages ? <style dangerouslySetInnerHTML={{ __html: pages.css }} /> : null}
              {/* Delegated: the pages are HTML strings, so their text can't carry handlers of its own. */}
              <div
                ref={canvas}
                className="studio-canvas"
                {...typing}
                onClick={(e) => {
                  typing.onClick(e);
                  if (e.target instanceof Element && e.target.closest("[data-need]")) setTab("data");
                }}
              >
                {pages ? <Pages html={pages.html} className={pages.bodyClass} /> : pitch.report ? <PitchReport pitch={pitch} edits={edits} editable /> : <Message>This file has no AI answers in it, so there is no GEO snapshot. Choose one of the proposals.</Message>}
              </div>
            </>
          )}
        </main>

        {preview ? null : (
          <aside className="studio-chrome shrink-0 border-l lg:sticky lg:top-[53px] lg:h-[calc(100vh-53px)] lg:w-80 lg:overflow-y-auto" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }}>
            <div role="tablist" aria-label="Report settings" className="sticky top-0 z-10 flex border-b" style={{ ...border, background: "var(--surface-1)" }}>
              {TABS.map(([v, label]) => (
                <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)} className="flex-1 border-b-2 px-2 py-2.5 text-sm font-medium" style={tab === v ? { borderColor: "var(--series-1)" } : { borderColor: "transparent", ...muted }}>
                  {label}
                </button>
              ))}
            </div>
            <div className="p-4" role="tabpanel">
              {tab === "text" ? <TextTab edits={edits} found={found} onShow={showText} onReset={(keys) => change({ edits: Object.fromEntries(Object.entries(edits).filter(([k]) => !keys.includes(k))) })} onKeep={(key) => change({ edits: { ...edits, [key]: { ...edits[key], was: found.stale[key] } } })} /> : null}
              {tab === "data" && report.projectId ? (
                <AuditData
                  projectId={report.projectId}
                  taken={audit ?? null}
                  original={auditOf(source)}
                  published={report.published}
                  hidden={template === "geo"}
                  outdated={Object.keys(found.stale).filter((k) => k.startsWith("audit.")).length}
                  onUse={async (which) => {
                    const saved = await saveNow({ audit: which });
                    if (saved) change({ audit: saved.audit });
                    return saved !== null;
                  }}
                  onCheckText={() => setTab("text")}
                />
              ) : null}
              {/* Kept mounted, so an upload or a running fill isn't lost by looking at another tab. */}
              <div hidden={tab !== "data"}>
                <DataTab report={report} client={client} onFill={async () => { const saved = await saveNow({ semrush: "latest" }); if (saved) change({ semrush: saved.semrush }); }} onRemove={async () => { if (await saveNow({ semrush: null })) change({ semrush: null }); }} />
              </div>
              {tab === "details" ? <DetailsTab details={details} pitch={pitch} source={source} agency={agency} onChange={(d) => change({ details: d })} /> : null}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/** memo: React sets innerHTML again on every render, which would undo what was typed since the pages were drawn. */
const Pages = memo(function Pages({ html, className }: { html: string; className: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
});

/** Saves a moment after the last change, one request at a time and in order. */
function useAutosave(report: StudioReport) {
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const current = JSON.stringify(savable(report));
  const [saved, setSaved] = useState(current);
  const [failed, setFailed] = useState<{ body: string; message: string } | null>(null);
  const { id } = report;

  const send = useCallback(
    (body: object) => {
      const job = queue.current.then(() => api<StudioReport>(`/api/reports/${id}`, "PUT", body));
      queue.current = job.catch(() => null);
      return job;
    },
    [id],
  );

  const dirty = current !== saved;
  useEffect(() => {
    if (!dirty || failed?.body === current) return;
    const timer = setTimeout(() => {
      send(JSON.parse(current) as object).then(
        () => {
          setSaved(current);
          setFailed(null);
        },
        (e: Error) => setFailed({ body: current, message: e.message }),
      );
    }, 800);
    return () => clearTimeout(timer);
  }, [dirty, current, failed, send]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    status: failed ? `Not saved: ${failed.message}` : dirty ? "Saving…" : "Saved",
    /** Save something at once. Null when it failed; the status line then says why. */
    saveNow: async (body: object): Promise<StudioReport | null> => {
      try {
        const r = await send(body);
        setFailed(null);
        return r;
      } catch (e) {
        setFailed({ body: "", message: (e as Error).message });
        return null;
      }
    },
  };
}

function Choice<V extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<readonly [V, string]>; value: V; onChange: (v: V) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as V)} className="rounded-lg border px-2 py-1.5 text-sm font-medium" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }}>
      {options.map(([v, name]) => (
        <option key={v} value={v}>
          {name}
        </option>
      ))}
    </select>
  );
}

function Share({ report, onPublish }: { report: StudioReport; onPublish: (published: boolean) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const link = open ? `${window.location.origin}/r/${report.shareId}` : "";
  const embed = `<iframe src="${link}/embed" width="100%" height="1200" style="border:0" title="${report.title.replace(/["<>&]/g, "")}"></iframe>`;
  async function copy(what: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
    } catch {
      setCopied("failed");
    }
  }
  return (
    <div className="relative">
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setCopied(null); }} className={`${BUTTON} text-white`} style={{ background: "var(--series-1)", borderColor: "var(--series-1)" }}>
        Client link
      </button>
      {open ? (
        <>
          <div className="fixed inset-0 z-10" aria-hidden onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 flex w-80 flex-col gap-2 rounded-lg border p-3 text-sm shadow-lg" style={{ ...border, background: "var(--surface-1)" }}>
            <p style={muted}>{report.published ? "Anyone with this link can read the report. Changes you make show up there." : "Only your team can see this report. Turn the link on to send it to the client."}</p>
            <button type="button" disabled={busy} onClick={() => { setBusy(true); void onPublish(!report.published).finally(() => setBusy(false)); }} className={`${BUTTON} self-start`} style={border}>
              {report.published ? "Turn the link off" : "Turn the link on"}
            </button>
            {report.published ? (
              <>
                <input readOnly value={link} aria-label="Client link" onFocus={(e) => e.target.select()} className="rounded border px-2 py-1.5 text-xs" style={{ ...border, background: "var(--page-plane)" }} />
                <span className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => void copy("link", link)} className="font-medium hover:underline" style={{ color: "var(--series-1)" }}>
                    Copy link
                  </button>
                  <button type="button" onClick={() => void copy("embed code", embed)} className="hover:underline">
                    Copy embed code
                  </button>
                  <a href={`/r/${report.shareId}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    Open
                  </a>
                </span>
              </>
            ) : null}
            {copied ? (
              <span role="status" className="text-xs" style={muted}>
                {copied === "failed" ? "Couldn't copy. Select the link and copy it by hand." : `Copied the ${copied}.`}
              </span>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function TextTab({ edits, found, onShow, onReset, onKeep }: { edits: TextEdits; found: { long: number[]; present: string[]; stale: Record<string, string> }; onShow: (key: string) => void; onReset: (keys: string[]) => void; onKeep: (key: string) => void }) {
  const here = Object.keys(edits).filter((k) => found.present.includes(k));
  const elsewhere = Object.keys(edits).length - here.length;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p style={muted}>Click any text in the report to change it. Enter to finish, Shift+Enter for a new line, Escape to cancel. Figures in charts and tables come from the data.</p>
      {found.long.length ? (
        <p className="rounded-lg border px-3 py-2 text-xs" style={{ borderColor: "#d97706" }} role="status">
          Page {found.long.join(", ")} {found.long.length === 1 ? "is" : "are"} longer than one A4 sheet and will print on two. Shorten some text to fit.
        </p>
      ) : null}
      {here.length ? (
        <>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Changed text ({here.length})</h2>
            <button type="button" onClick={() => onReset(here)} className="text-xs hover:underline" style={muted}>
              Reset all
            </button>
          </div>
          <ul className="flex flex-col">
            {here.map((k) => (
              <li key={k} className="flex flex-col gap-1 border-t py-2" style={border}>
                <span className="flex items-start gap-2">
                  <button type="button" onClick={() => onShow(k)} className="line-clamp-2 min-w-0 flex-1 text-left hover:underline">
                    {edits[k].text || "(empty)"}
                  </button>
                  <button type="button" onClick={() => onReset([k])} className="text-xs hover:underline" style={muted}>
                    Reset
                  </button>
                </span>
                {found.stale[k] !== undefined ? (
                  <span className="text-xs" style={{ color: "#b45309" }}>
                    The data changed after this edit. The report would now say: “{found.stale[k].slice(0, 160)}
                    {found.stale[k].length > 160 ? "…" : ""}”{" "}
                    <button type="button" onClick={() => onKeep(k)} className="underline">
                      Keep mine
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {elsewhere ? (
        <p className="text-xs" style={muted}>
          {elsewhere} more {elsewhere === 1 ? "change belongs" : "changes belong"} to another template, brand or section.
        </p>
      ) : null}
    </div>
  );
}

function DataTab({ report, client, onFill, onRemove }: { report: StudioReport; client: ClientInfo; onFill: () => Promise<void>; onRemove: () => Promise<void> }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p style={muted}>
        Fill the sections that need Semrush data. {report.projectId ? "The data is saved on the project, for all its reports." : ""}
      </p>
      <SemrushData owner={dataOwner(report)} client={client} inReport={report.semrush?.updatedAt ?? null} onFill={() => void onFill()} />
      {report.semrush ? (
        <button type="button" onClick={() => void onRemove()} className="self-start text-xs hover:underline" style={muted}>
          Take this data out of the report
        </button>
      ) : null}
    </div>
  );
}

function DetailsTab({ details, pitch, source, agency, onChange }: { details: ReportDetails; pitch: PitchDetail; source: ReportSource; agency: Agency; onChange: (d: ReportDetails) => void }) {
  const everyone = useMemo(() => (source.type === "run" ? (buildPitchDetail(source.input, agency)?.report?.metrics.brands.filter((b) => !b.isTarget) ?? []) : []), [source, agency]);
  const hidden = details.hiddenBrands ?? [];
  const field = (key: "clientName" | "domain" | "industry" | "market" | "date", label: string, now: string) => (
    <label className="flex flex-col gap-1 text-xs" style={muted}>
      {label}
      <input value={details[key] ?? ""} placeholder={now || "Not set"} onChange={(e) => onChange({ ...details, [key]: e.target.value || undefined })} className="rounded border px-2 py-1.5 text-sm" style={{ ...border, background: "var(--surface-1)", color: "var(--text-primary)" }} />
    </label>
  );
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p style={muted}>These appear throughout the report. Leave one empty to use the value from the run.</p>
      {field("clientName", "Client name", pitch.brandName)}
      {field("domain", "Website", pitch.domain ?? "")}
      {field("industry", "Industry", pitch.profile.category)}
      {field("market", "Market", reportMarket(pitch))}
      {field("date", "Date", reportDate(pitch))}
      {everyone.length ? (
        <fieldset className="mt-2 flex flex-col gap-1.5">
          <legend className="font-semibold">Brands named by AI</legend>
          <p className="mb-1 text-xs" style={muted}>
            Untick names that aren&rsquo;t competitors, such as a suburb or a booking site. All AI figures are recalculated without them.
          </p>
          {everyone.slice(0, 40).map((b) => (
            <label key={b.name} className="flex items-center gap-2">
              <input type="checkbox" checked={!hidden.includes(b.name)} onChange={(e) => onChange({ ...details, hiddenBrands: e.target.checked ? hidden.filter((n) => n !== b.name) : [...hidden, b.name] })} />
              <span className="min-w-0 flex-1 truncate">{b.name}</span>
              <span className="text-xs tabular-nums" style={muted}>
                {(b.visibility * 100).toFixed(0)}%
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
