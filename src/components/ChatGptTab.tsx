"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnalyzeForm } from "@/components/AnalyzeForm";
import { ProgressBar } from "@/components/ProgressBar";
import { StatTile } from "@/components/StatTile";
import { MentionRateChart, type MentionRateRow } from "@/components/MentionRateChart";
import { ResponseExplorer } from "@/components/ResponseExplorer";
import { BusinessLeaderboard } from "@/components/BusinessLeaderboard";
import { SerpComparisonView } from "@/components/SerpComparisonView";
import { RegionLeaders } from "@/components/RegionLeaders";
import { RegionMatrix } from "@/components/RegionMatrix";
import { Segmented } from "@/components/tracking/ui";
import { SettingsView } from "@/components/chatgpt/SettingsView";
import { UsageView } from "@/components/chatgpt/UsageView";
import { ApiKeysPanel } from "@/components/chatgpt/ApiKeysPanel";
import { SerpUsagePanel } from "@/components/chatgpt/SerpUsagePanel";
import { ClaudeUsagePanel } from "@/components/chatgpt/ClaudeUsagePanel";
import { ProjectsView } from "@/components/pitch/ProjectsView";
import { runAudit } from "@/components/pitch/runAudit";
import { StudioView } from "@/components/report-builder/StudioView";
import { buildPitchDetail, type PitchInput } from "@/lib/pitch/adapter";
import type { PitchDetail, TechAudit, KeywordRankings, TrafficAndTopics, KeywordMatrix } from "@/lib/pitch/types";
import { reportDate } from "@/lib/pitch/reportText";
import { parseKeywordMatrixTsv } from "@/lib/pitch/keywordMatrix";
import type { PitchProject } from "@/lib/pitch/projects";
import { useMentionsSettings } from "@/components/chatgpt/settings";
import { fmtUsd, modelLabel } from "@/lib/chatgpt/pricing";
import { writeParams } from "@/lib/urlState";
import { useSearchParams } from "next/navigation";
import { ExportContext, ExportMenu, type ExportInfo } from "@/components/export/ExportMenu";
import { ReportLauncher } from "@/components/pitch/ReportLauncher";
import {
  leaderboardSection,
  mentionRateSection,
  overviewSection,
  regionLeadersSection,
  regionMatrixSection,
  responsesSection,
  serpSection,
} from "@/components/chatgpt/exportSections";
import type { ExportSection } from "@/lib/export/types";
import type {
  AnalysisMode,
  AnalysisSummary,
  AnalyzeRequestBody,
  Leaderboard,
  PromptResult,
  RegionReport,
  RunCost,
  SerpComparison,
  StreamEvent,
  SubjectType,
} from "@/lib/types";
import { splitList } from "@/lib/mentions";

/** The noun the brand-mode metrics use, so a domain/URL run doesn't say "Brand". */
function subjectNoun(type: SubjectType): string {
  switch (type) {
    case "rootDomain":
    case "subdomain":
      return "Domain";
    case "subfolder":
      return "Section";
    case "exactUrl":
      return "URL";
    default:
      return "Brand";
  }
}

interface RunState {
  running: boolean;
  statusMessage: string | null;
  total: number;
  completed: number;
  results: PromptResult[];
  summary: AnalysisSummary | null;
  leaderboard: Leaderboard | null;
  yourBrandRank: number | null;
  regions: RegionReport[];
  serpComparisons: SerpComparison[];
  error: string | null;
  mode: AnalysisMode;
  brand: string;
  subjectType: SubjectType;
  brandTerms: string[];
  competitors: string[];
  locations: string[];
  cost: RunCost | null;
  prompt: string;
  startedAt: string;
  /** Resolved website per brand name (for report favicons), filled in after the run finishes. */
  brandDomains: Record<string, string>;
  /** Favicon URL per brand name (fetched from each site). */
  brandFavicons: Record<string, string>;
  /** GPT-written report prose, filled in after the run finishes. */
  copy: { summary?: string; insight?: string; opportunities?: string[] } | null;
  /** Claude technical audit, filled in after the run finishes (project runs with a website). */
  techAudit: TechAudit | null;
  /** SerpApi keyword (SEO) rankings, filled in after the run for project runs with keywords. */
  keywordRankings: KeywordRankings | null;
  /** AI-estimated brand/non-brand traffic benchmark + priority topic hubs, filled in after the run. */
  trafficAndTopics: TrafficAndTopics | null;
  /** Buyer keyword ranking matrix parsed from a pasted Semrush export. */
  keywordMatrix: KeywordMatrix | null;
  /** The answers are in, and the report's icons, text, audit and rankings are still being fetched. */
  finishing: boolean;
}

type View = "projects" | "run" | "studio" | "usage" | "settings";
const VIEWS: Array<{ value: View; label: string }> = [
  { value: "projects", label: "Projects" },
  { value: "run", label: "Analysis" },
  { value: "studio", label: "Studio" },
  { value: "usage", label: "Usage & costs" },
  { value: "settings", label: "Settings" },
];

const initialState: RunState = {
  running: false,
  statusMessage: null,
  total: 0,
  completed: 0,
  results: [],
  summary: null,
  leaderboard: null,
  yourBrandRank: null,
  regions: [],
  serpComparisons: [],
  error: null,
  mode: "market",
  brand: "",
  subjectType: "brand",
  brandTerms: [],
  competitors: [],
  locations: [],
  cost: null,
  prompt: "",
  startedAt: "",
  brandDomains: {},
  brandFavicons: {},
  copy: null,
  techAudit: null,
  keywordRankings: null,
  trafficAndTopics: null,
  keywordMatrix: null,
  finishing: false,
};

/** The computed facts GPT-5.5 writes the report prose from (no prose of our own, just the numbers). */
function reportFacts(detail: PitchDetail) {
  const m = detail.report!.metrics;
  const t = m.target;
  const asP = (v: number) => `${Math.round(v * 100)}%`;
  return {
    brand: detail.brandName,
    location: detail.profile.countries.join(", ") || null,
    date: reportDate(detail),
    totalAiAnswers: m.totalAnswered,
    brandVisibility: asP(t.visibility),
    brandRank: m.targetRank,
    brandsNamed: m.brands.length,
    brandShareOfVoice: asP(t.shareOfVoice),
    engines: {
      chatgpt: { answers: m.answered.chatgpt, brandVisibility: asP(t.byEngine.chatgpt) },
      googleAiOverview: { answers: m.answered.google_ai, brandVisibility: asP(t.byEngine.google_ai) },
    },
    competitors: m.brands.filter((b) => !b.isTarget).slice(0, 6).map((b) => ({ name: b.name, visibility: asP(b.visibility), shareOfVoice: asP(b.shareOfVoice) })),
    gapPrompts: (m.gaps ?? []).slice(0, 8).map((g) => ({ prompt: g.prompt, namedInstead: g.named.map((n) => n.name) })),
    topCitedSites: detail.report!.topSources.slice(0, 8).map((s) => ({ domain: s.domain, answers: s.count })),
  };
}

/** Optional paste box: a Semrush "Organic positions" export (TSV) becomes the buyer keyword ranking matrix. */
function KeywordMatrixPaste({
  targetDomain,
  domainNames,
  current,
  onParsed,
}: {
  targetDomain: string;
  domainNames: Record<string, string>;
  current: KeywordMatrix | null;
  onParsed: (m: KeywordMatrix | null) => void;
}) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  function build() {
    const res = parseKeywordMatrixTsv(text, { targetDomain: targetDomain || null, domainNames, searchEngineLabel: "Google Organic Top 10 · English" });
    if (res.matrix) {
      onParsed(res.matrix);
      setMsg({ ok: true, text: `Loaded ${res.matrix.rows.length} keyword${res.matrix.rows.length === 1 ? "" : "s"} × ${res.matrix.competitors.length} sites${res.warnings.length ? ` · ${res.warnings.length} warning${res.warnings.length === 1 ? "" : "s"}` : ""}.` });
    } else {
      setMsg({ ok: false, text: res.errors[0] ?? "Could not read the paste." });
    }
  }
  function clear() {
    setText("");
    setMsg(null);
    onParsed(null);
  }
  return (
    <details className="rounded-lg border" style={{ borderColor: "var(--border-hairline)", background: "var(--surface-1)" }}>
      <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium" style={{ color: "var(--text-primary)" }}>
        Buyer keyword matrix {current ? `· ${current.rows.length} keywords loaded` : "· paste Semrush export (optional)"}
      </summary>
      <div className="flex flex-col gap-2 px-4 pb-3.5">
        <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
          Paste a Semrush <b>Organic Positions</b> export (tab-separated): a header row with Keyword, Volume and Intent columns, then one column per competitor domain with its Google position. The client&rsquo;s own column is detected from its domain.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          spellCheck={false}
          placeholder={"Keyword\tVolume\tIntent\ttrekindonesia.com\tintrepidtravel.com\nkomodo tour\t2900\tTransactional\t8\t2"}
          className="w-full resize-y rounded-md border px-3 py-2 font-mono text-xs"
          style={{ borderColor: "var(--border-hairline)", background: "var(--surface-0, #fff)", color: "var(--text-primary)" }}
        />
        <div className="flex items-center gap-2">
          <button type="button" onClick={build} disabled={!text.trim()} className="rounded-md px-3 py-1.5 text-sm font-medium disabled:opacity-50" style={{ background: "var(--text-primary)", color: "var(--surface-1)" }}>
            Build matrix
          </button>
          {current ? (
            <button type="button" onClick={clear} className="rounded-md border px-3 py-1.5 text-sm" style={{ borderColor: "var(--border-hairline)", color: "var(--text-secondary)" }}>
              Clear
            </button>
          ) : null}
          {msg ? (
            <span className="text-xs" style={{ color: msg.ok ? "var(--text-secondary)" : "var(--status-critical, #D64545)" }}>
              {msg.text}
            </span>
          ) : null}
        </div>
      </div>
    </details>
  );
}

export function ChatGptTab() {
  const [state, setState] = useState<RunState>(initialState);
  // API keys are entered in Settings and remembered in this browser only (localStorage, per-user — never sent to our
  // servers except as the per-run key). Loaded after mount so the server and first client render agree.
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [serpApiKey, setSerpApiKey] = useState("");
  const [anthropicApiKey, setAnthropicApiKey] = useState("");
  const keysLoaded = useRef(false);
  useEffect(() => {
    try {
      const o = localStorage.getItem("abm.openaiApiKey");
      const s = localStorage.getItem("abm.serpApiKey");
      const a = localStorage.getItem("abm.anthropicApiKey");
      if (o) setOpenaiApiKey(o);
      if (s) setSerpApiKey(s);
      if (a) setAnthropicApiKey(a);
    } catch {}
    keysLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!keysLoaded.current) return;
    try {
      if (anthropicApiKey) localStorage.setItem("abm.anthropicApiKey", anthropicApiKey);
      else localStorage.removeItem("abm.anthropicApiKey");
    } catch {}
  }, [anthropicApiKey]);
  useEffect(() => {
    if (!keysLoaded.current) return;
    try {
      if (openaiApiKey) localStorage.setItem("abm.openaiApiKey", openaiApiKey);
      else localStorage.removeItem("abm.openaiApiKey");
    } catch {}
  }, [openaiApiKey]);
  useEffect(() => {
    if (!keysLoaded.current) return;
    try {
      if (serpApiKey) localStorage.setItem("abm.serpApiKey", serpApiKey);
      else localStorage.removeItem("abm.serpApiKey");
    } catch {}
  }, [serpApiKey]);
  const [projectRunNote, setProjectRunNote] = useState<string | null>(null);
  // The project currently being run (set by "Run this project"); it replaces the manual form so nothing is re-entered.
  const [projectRun, setProjectRun] = useState<{ id: string; brandName: string; prompts: number; category: string } | null>(null);
  const [serpLocation, setSerpLocation] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  // Read through useSearchParams (not window) so the server render and the first client render agree.
  const searchParams = useSearchParams();
  const [view, setView] = useState<View>(() => {
    const v = searchParams.get("view");
    return VIEWS.some((x) => x.value === v) ? (v as View) : "run";
  });
  const { settings, save, reload } = useMentionsSettings();

  useEffect(() => {
    writeParams({ view: view === "run" ? null : view });
  }, [view]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleSubmit = useCallback(async (body: AnalyzeRequestBody, projectForSave?: PitchProject) => {
    const controller = new AbortController();
    abortRef.current = controller;

    const brand = body.brand?.trim() ?? "";
    const startedAt = new Date().toISOString();
    // Captured alongside state so a project run can be saved from the final data after the stream ends.
    const cap: { summary: AnalysisSummary | null; leaderboard: Leaderboard | null; results: PromptResult[] } = { summary: null, leaderboard: null, results: [] };
    setState({
      ...initialState,
      running: true,
      statusMessage: "Starting...",
      mode: body.mode ?? "market",
      prompt: body.seedPrompt,
      startedAt,
      brand,
      subjectType: body.subjectType ?? "brand",
      brandTerms: brand ? [brand, ...splitList(body.brandAliases)] : [],
      competitors: splitList(body.competitors),
      locations: body.locations ?? [],
    });
    setSerpLocation("");

    // The website to audit: a project's own URL, or the tracked subject when it is a domain/URL. It is read while the
    // prompts are asked, because both take a while.
    const auditUrl = projectForSave?.url?.trim() || (body.subjectType && body.subjectType !== "brand" ? brand : "");
    const auditJob: Promise<TechAudit | null> = auditUrl
      ? runAudit({ url: auditUrl, projectId: projectForSave?.id, signal: controller.signal }).then(
          (a) => a.proposal,
          () => null,
        )
      : Promise.resolve(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `Request failed with status ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as StreamEvent;
          applyEvent(event);
        }
      }
      if (buffer.trim()) {
        applyEvent(JSON.parse(buffer) as StreamEvent);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setState((s) => ({ ...s, running: false, statusMessage: "Stopped." }));
      } else {
        setState((s) => ({
          ...s,
          running: false,
          error: err instanceof Error ? err.message : "Unexpected error",
        }));
      }
      void reload();
      return;
    }

    setState((s) => ({ ...s, running: false, finishing: cap.summary !== null && cap.leaderboard !== null }));
    void reload();

    // Enrich the report: fetch each brand's favicon from its website, and have GPT-5.5 write the summary,
    // insight and opportunities. Both are baked into the saved run and kept in state for the live report.
    // Each endpoint returns empty without a usable key, so the report falls back to initials + computed text.
    let brandDomains: Record<string, string> = {};
    let brandFavicons: Record<string, string> = {};
    let copy: RunState["copy"] = null;
    let techAudit: TechAudit | null = null;
    let keywordRankings: KeywordRankings | null = null;
    let trafficAndTopics: TrafficAndTopics | null = null;
    let keywordMatrix: KeywordMatrix | null = null;
    if (cap.summary && cap.leaderboard) {
      const baseInput: PitchInput = {
        brand,
        brandTerms: brand ? [brand, ...splitList(body.brandAliases)] : [],
        subjectType: body.subjectType ?? "brand",
        locations: body.locations ?? [],
        startedAt,
        model: cap.summary.model,
        summary: cap.summary,
        leaderboard: cap.leaderboard,
        results: cap.results,
      };
      const detail = buildPitchDetail(baseInput, "hop");
      const m = detail?.report?.metrics;
      const names = m ? Array.from(new Set(m.brands.map((b) => b.name).filter(Boolean))) : [brand].filter(Boolean);
      // The domains the AI cited are strong candidates for the brands' own sites.
      const candidateDomains = Array.from(new Set(cap.results.flatMap((r) => (r.aiOverview?.sources ?? []).map((s) => s.domain).filter(Boolean))));
      const [sites, copyRes, auditRes] = await Promise.all([
        names.length
          ? fetch("/api/pitch/brand-domains", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ names, candidateDomains, openaiKey: body.openaiApiKey, serpApiKey: body.serpApiKey }) })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        detail && m
          ? fetch("/api/pitch/report-copy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facts: reportFacts(detail), openaiKey: body.openaiApiKey }) })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          : Promise.resolve(null),
        auditJob,
      ]);
      brandDomains = (sites?.domains ?? {}) as Record<string, string>;
      brandFavicons = (sites?.favicons ?? {}) as Record<string, string>;
      if (copyRes && (copyRes.summary || copyRes.insight || (copyRes.opportunities?.length ?? 0) > 0)) copy = copyRes;
      techAudit = auditRes;
      // Seed the buyer keyword matrix from the project's stored Semrush export, so the proposal report
      // shows real SERP positions. Uses the resolved brand domains to label the client's own column.
      if (projectForSave?.keywordMatrixTsv?.trim()) {
        const domainNames = Object.fromEntries(Object.entries(brandDomains).map(([name, d]) => [d, name]));
        const tdom = (projectForSave.url || auditUrl || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
        const parsed = parseKeywordMatrixTsv(projectForSave.keywordMatrixTsv, { targetDomain: tdom || null, domainNames, searchEngineLabel: "Google Organic Top 10 · English" });
        if (parsed.matrix) keywordMatrix = parsed.matrix;
      }
      // Show favicons/copy/audit/matrix in the live report at once — don't wait on the slower keyword-rankings below.
      setState((s) => ({ ...s, brandDomains, brandFavicons, copy, techAudit, keywordMatrix: keywordMatrix ?? s.keywordMatrix }));

      // SEO/SERP keyword rankings (project runs with keywords): uses the tracked site + the resolved competitor
      // domains. Needs the brand domains resolved above, so it runs after that batch.
      const keywords = projectForSave?.keywords ?? [];
      const targetDomain = (projectForSave?.url || auditUrl || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase();
      if (keywords.length && targetDomain) {
        const competitors = (m?.brands ?? [])
          .filter((bb) => !bb.isTarget)
          .map((bb) => ({ name: bb.name, domain: brandDomains[bb.name] }))
          .filter((c) => c.domain);
        try {
          const kr = await fetch("/api/pitch/keyword-rankings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ keywords, targetDomain, targetName: brand, competitors, serpApiKey: body.serpApiKey }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          if (kr?.rankings?.rows?.length) keywordRankings = kr.rankings as KeywordRankings;
        } catch {
          // Keyword rankings are optional.
        }
      }
      if (keywordRankings) setState((s) => ({ ...s, keywordRankings }));

      // AI-estimated brand/non-brand traffic benchmark + priority topic hubs (and, via the adapter, the forecast).
      // Uses the resolved competitor domains and, when present, the pasted keyword matrix as grounding.
      try {
        const competitorsTT = (m?.brands ?? [])
          .filter((bb) => !bb.isTarget)
          .map((bb) => ({ name: bb.name, domain: brandDomains[bb.name] ?? null }));
        const tt = await fetch("/api/pitch/traffic-topics", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            brand,
            domain: targetDomain || null,
            category: detail?.profile.category,
            location: (body.locations ?? [])[0],
            competitors: competitorsTT,
            openaiKey: body.openaiApiKey,
          }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        if (tt?.trafficAndTopics && !tt.trafficAndTopics.mock) trafficAndTopics = tt.trafficAndTopics as TrafficAndTopics;
      } catch {
        // Traffic & topics are optional.
      }
      if (trafficAndTopics) setState((s) => ({ ...s, trafficAndTopics }));
      setState((s) => ({ ...s, finishing: false }));
    }

    // Project run: save the report (compact, re-buildable for any agency) to the project's history.
    if (projectForSave && cap.summary && cap.leaderboard) {
      const input: PitchInput = {
        brand,
        brandTerms: brand ? [brand, ...splitList(body.brandAliases)] : [],
        subjectType: body.subjectType ?? "brand",
        locations: body.locations ?? [],
        startedAt,
        model: cap.summary.model,
        summary: cap.summary,
        leaderboard: cap.leaderboard,
        brandDomains,
        brandFavicons,
        copy: copy ?? undefined,
        techAudit: techAudit ?? undefined,
        keywordRankings: keywordRankings ?? undefined,
        trafficAndTopics: trafficAndTopics ?? undefined,
        keywordMatrix: keywordMatrix ?? undefined,
        category: projectForSave.category || undefined,
        // Drop the answer text to keep the saved run small; the report never shows it. A non-empty marker keeps the
        // "answered" check in buildPitchDetail working (empty response = unanswered).
        results: cap.results.map((r) => ({ ...r, response: r.response ? "(stored)" : "" })),
      };
      const m = buildPitchDetail(input, "hop")?.report?.metrics;
      const engines = m && m.answered.google_ai > 0 ? ["ChatGPT", "Google AI Overview"] : ["ChatGPT"];
      void fetch(`/api/pitch/projects/${projectForSave.id}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input, startedAt, brandVisibility: m?.target.visibility ?? null, totalAnswers: m?.totalAnswered ?? 0, engines }),
      })
        .then((r) => setProjectRunNote(r.ok ? `Saved to project "${projectForSave.brandName}" history.` : "Couldn't save this run to the project."))
        .catch(() => setProjectRunNote("Couldn't save this run to the project."));
    }

    function applyEvent(event: StreamEvent) {
      if (event.type === "result") cap.results.push(event.result);
      else if (event.type === "summary") cap.summary = event.summary;
      else if (event.type === "leaderboard") cap.leaderboard = event.leaderboard;
      setState((s) => {
        switch (event.type) {
          case "status":
            return { ...s, statusMessage: event.message };
          case "variations":
            return { ...s, total: event.variations.length, statusMessage: "Sending prompts to ChatGPT..." };
          case "result":
            return {
              ...s,
              results: [...s.results, event.result].sort((a, b) => a.index - b.index),
              completed: event.completed,
              total: event.total,
            };
          case "summary":
            return { ...s, summary: event.summary };
          case "leaderboard":
            return { ...s, leaderboard: event.leaderboard, yourBrandRank: event.yourBrandRank, regions: event.regions };
          case "cost":
            return { ...s, cost: event.cost };
          case "serp":
            return {
              ...s,
              serpComparisons: [...s.serpComparisons, event.comparison].sort(
                (a, b) => s.locations.indexOf(a.location) - s.locations.indexOf(b.location)
              ),
            };
          case "error":
            return { ...s, error: event.message };
          default:
            return s;
        }
      });
    }
  }, [reload]);

  const handleRunProject = useCallback(
    (project: PitchProject) => {
      setProjectRunNote(null);
      setProjectRun({ id: project.id, brandName: project.brandName, prompts: project.prompts.length, category: project.category });
      setView("run");
      void handleSubmit(
        {
          mode: "brand",
          seedPrompt: project.prompts[0] ?? project.brandName,
          brand: project.brandName,
          subjectType: project.subjectType,
          competitors: project.competitors.join(", "),
          locations: project.locations,
          prompts: project.prompts,
          openaiApiKey: openaiApiKey.trim() || undefined,
          serpApiKey: serpApiKey.trim() || undefined,
          anthropicApiKey: anthropicApiKey.trim() || undefined,
          compareLocal: false,
        },
        project
      );
    },
    [handleSubmit, openaiApiKey, serpApiKey, anthropicApiKey]
  );

  const summary = state.summary;
  const cost = state.cost;
  const brandMode = state.mode === "brand";
  const mentionRows: MentionRateRow[] =
    summary && brandMode
      ? [
          {
            name: summary.brand,
            mentionRate: summary.brandMentionRate,
            mentionCount: summary.brandMentionCount,
            totalOccurrences: summary.brandTotalOccurrences,
            isBrand: true,
          },
          ...summary.competitors.map((c) => ({
            name: c.name,
            mentionRate: c.mentionRate,
            mentionCount: c.mentionCount,
            totalOccurrences: c.totalOccurrences,
            isBrand: false,
          })),
        ]
      : [];
  const multiRegion = state.regions.length > 1;
  const runDate = state.startedAt ? state.startedAt.slice(0, 10) : "";
  const exportInfo: ExportInfo = {
    title: "Proposal Pitching",
    subtitle: [
      state.prompt ? `"${state.prompt}"` : "",
      state.locations.length ? state.locations.join(", ") : "",
      brandMode && state.brand ? `brand: ${state.brand}` : "",
      runDate ? `run ${new Date(state.startedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    fileStem: ["Proposal Pitching", state.prompt.slice(0, 40), runDate].filter(Boolean).join(" - "),
  };
  // Every section of the run, in page order, for the full report.
  const allSections = (): ExportSection[] => [
    overviewSection({ prompt: state.prompt, mode: state.mode, summary, leaderboard: state.leaderboard, cost, brandRank: state.yourBrandRank }),
    ...(mentionRows.length > 1 && summary ? [mentionRateSection(mentionRows, summary.completed)] : []),
    ...(state.regions.length ? [regionLeadersSection(state.regions, brandMode)] : []),
    ...(multiRegion && state.leaderboard ? [regionMatrixSection(state.regions, state.leaderboard)] : []),
    ...(state.leaderboard ? [leaderboardSection(state.leaderboard, multiRegion ? `all ${state.regions.length} locations` : state.regions[0]?.location)] : []),
    ...(state.serpComparisons.length ? [serpSection(state.serpComparisons)] : []),
    ...(state.results.length ? [responsesSection(state.results, brandMode ? state.brand : "", state.competitors)] : []),
  ];
  const activeSerp =
    state.serpComparisons.find((c) => c.location === serpLocation) ?? state.serpComparisons[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold" style={{ color: "var(--text-primary)" }}>
          SEO/GEO Proposal Pitching
        </h2>
        <div className="self-start">
          <Segmented value={view} options={VIEWS} onChange={setView} ariaLabel="SEO/GEO Proposal Pitching view" />
        </div>
      </header>

      {view === "projects" ? <ProjectsView openaiApiKey={openaiApiKey} onOpenSettings={() => setView("settings")} onRun={handleRunProject} /> : null}
      {view === "studio" ? <StudioView /> : null}
      {view === "usage" ? (
        <div className="flex flex-col gap-4">
          <UsageView settings={settings} onOpenSettings={() => setView("settings")} />
          <SerpUsagePanel />
          <ClaudeUsagePanel />
        </div>
      ) : null}
      {view === "settings" ? (
        <div className="flex flex-col gap-4">
          <ApiKeysPanel openaiApiKey={openaiApiKey} setOpenaiApiKey={setOpenaiApiKey} serpApiKey={serpApiKey} setSerpApiKey={setSerpApiKey} anthropicApiKey={anthropicApiKey} setAnthropicApiKey={setAnthropicApiKey} serverKey={Boolean(settings?.serverKey)} serverClaudeKey={Boolean(settings?.serverClaudeKey)} serverPageSpeedKey={Boolean(settings?.serverPageSpeedKey)} />
          <SettingsView settings={settings} save={save} />
        </div>
      ) : null}

      <ExportContext.Provider value={exportInfo}>
      <div className={view === "run" ? "flex flex-col gap-6" : "hidden"}>
      {projectRun ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3" style={{ borderColor: "var(--series-1)", background: "var(--page-plane)" }}>
          <span className="text-sm" style={{ color: "var(--text-primary)" }}>
            Running project <strong>{projectRun.brandName}</strong> — {projectRun.prompts} saved prompt{projectRun.prompts === 1 ? "" : "s"} on ChatGPT{serpApiKey.trim() ? " and Google AI Overview" : ""}. No need to re-enter anything.
          </span>
          <button
            type="button"
            onClick={() => setProjectRun(null)}
            disabled={state.running}
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            style={{ borderColor: "var(--border-hairline)", color: "var(--text-primary)" }}
          >
            Start a manual analysis instead
          </button>
        </div>
      ) : (
        <AnalyzeForm running={state.running} onSubmit={handleSubmit} onStop={handleStop} settings={settings} onOpenSettings={() => setView("settings")} openaiApiKey={openaiApiKey} serpApiKey={serpApiKey} anthropicApiKey={anthropicApiKey} />
      )}

      {projectRunNote ? (
        <div className="rounded-lg border px-4 py-2 text-sm" style={{ borderColor: "var(--border-hairline)", background: "var(--page-plane)", color: "var(--text-secondary)" }}>
          {projectRunNote}
        </div>
      ) : null}

      {state.error ? (
        <div
          className="rounded-lg border px-4 py-3 text-sm"
          style={{ borderColor: "var(--status-critical)", color: "var(--status-critical)" }}
        >
          {state.error}
        </div>
      ) : null}

      {state.running || state.statusMessage ? (
        <div className="flex flex-col gap-3">
          {state.statusMessage ? (
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {state.statusMessage}
            </p>
          ) : null}
          {state.total > 0 ? <ProgressBar completed={state.completed} total={state.total} /> : null}
        </div>
      ) : null}

      {summary && !state.running ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            Results
          </h3>
          <div className="flex items-center gap-2">
            {brandMode && state.leaderboard && state.finishing ? (
              <span role="status" className="text-xs" style={{ color: "var(--text-muted)" }}>
                Finishing the report: icons, text, website audit…
              </span>
            ) : brandMode && state.leaderboard ? (
              <ReportLauncher
                projectId={projectRun?.id}
                input={{
                  brand: state.brand,
                  brandTerms: state.brandTerms,
                  subjectType: state.subjectType,
                  locations: state.locations,
                  startedAt: state.startedAt,
                  model: summary.model,
                  summary,
                  leaderboard: state.leaderboard,
                  results: state.results,
                  brandDomains: state.brandDomains,
                  brandFavicons: state.brandFavicons,
                  copy: state.copy ?? undefined,
                  techAudit: state.techAudit ?? undefined,
                  keywordRankings: state.keywordRankings ?? undefined,
                  trafficAndTopics: state.trafficAndTopics ?? undefined,
                  keywordMatrix: state.keywordMatrix ?? undefined,
                  category: projectRun?.category || undefined,
                }}
              />
            ) : null}
            <ExportMenu name="Data" label="Export raw data" primary={!brandMode} sections={allSections} />
          </div>
        </div>
      ) : null}

      {/* A project keeps its Semrush files on its own page; this is for a run without one. */}
      {summary && !state.running && brandMode && state.leaderboard && !projectRun ? (
        <KeywordMatrixPaste
          targetDomain={state.brandDomains[state.brand] || ""}
          domainNames={Object.fromEntries(Object.entries(state.brandDomains).map(([name, domain]) => [domain, name]))}
          current={state.keywordMatrix}
          onParsed={(km) => setState((s) => ({ ...s, keywordMatrix: km }))}
        />
      ) : null}

      {cost && (state.running || summary || cost.final) ? (
        <div
          className="flex flex-wrap items-baseline gap-x-6 gap-y-1 rounded-lg border px-4 py-3 text-sm"
          style={{ borderColor: cost.budgetHit ? "var(--status-critical)" : "var(--border-hairline)", background: "var(--surface-1)", color: "var(--text-secondary)" }}
          aria-live="polite"
        >
          <span>
            {cost.final ? "Run cost" : "Cost so far"}{" "}
            <span className="text-lg font-semibold tabular" style={{ color: "var(--text-primary)" }}>
              {cost.mock ? "$0.00" : fmtUsd(cost.actualUsd)}
            </span>
          </span>
          <span className="text-xs">
            {cost.mock
              ? `simulated run - with a real key about ${fmtUsd(cost.estimateUsd)}`
              : `estimated ${fmtUsd(cost.estimateUsd)} · ${cost.calls} calls · ${cost.inputTokens.toLocaleString("en-US")} input / ${cost.outputTokens.toLocaleString("en-US")} output tokens`}{" "}
            · {modelLabel(cost.model)}
          </span>
          {!cost.mock ? (
            <span className="text-xs">
              {cost.keyLabel}: {fmtUsd(cost.spentTodayUsd)} of {fmtUsd(cost.limitUsd)} today
            </span>
          ) : null}
        </div>
      ) : null}

      {summary ? (
        brandMode ? (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <StatTile
                label={`${subjectNoun(summary.subjectType)} mention rate`}
                value={`${Math.round(summary.brandMentionRate * 100)}%`}
                sublabel={`${summary.brandMentionCount} of ${summary.completed} prompts`}
              />
              <StatTile
                label="Prompts run"
                value={String(summary.totalPrompts)}
                sublabel={
                  summary.locations.length > 1 ? `${summary.locations.length} locations · ${summary.model}` : summary.model
                }
              />
              <StatTile label="Total mentions" value={String(summary.brandTotalOccurrences)} sublabel="across all responses" />
              <StatTile
                label="Failed calls"
                value={String(summary.failed)}
                sublabel={summary.mock ? "mock mode" : "API errors"}
              />
            </div>
            {mentionRows.length > 1 ? <MentionRateChart rows={mentionRows} completed={summary.completed} /> : null}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <StatTile
              label="Locations"
              value={String(Math.max(1, summary.locations.length))}
              sublabel={summary.locations.length ? summary.locations.join(", ") : "not split by location"}
            />
            <StatTile label="Prompts run" value={String(summary.totalPrompts)} sublabel={summary.model} />
            <StatTile
              label="Businesses found"
              value={state.leaderboard ? String(state.leaderboard.entries.length) : "…"}
              sublabel={state.leaderboard ? `${state.leaderboard.brands.length} brands` : "extracting"}
            />
            <StatTile
              label="Failed calls"
              value={String(summary.failed)}
              sublabel={summary.mock ? "mock mode" : "API errors"}
            />
          </div>
        )
      ) : null}

      {state.regions.length > 0 ? (
        <RegionLeaders regions={state.regions} brandTerms={state.brandTerms} brandMode={brandMode} />
      ) : null}

      {multiRegion && state.leaderboard && state.leaderboard.entries.length > 0 ? (
        <RegionMatrix regions={state.regions} overall={state.leaderboard} brandTerms={state.brandTerms} />
      ) : null}

      {state.leaderboard ? (
        <BusinessLeaderboard
          leaderboard={state.leaderboard}
          brandTerms={state.brandTerms}
          scope={multiRegion ? `all ${state.regions.length} locations` : state.regions[0]?.location}
        />
      ) : null}

      {activeSerp ? (
        <div className="flex flex-col gap-2">
          {state.serpComparisons.length > 1 ? (
            <Segmented
              value={activeSerp.location}
              options={state.serpComparisons.map((c) => ({ value: c.location, label: c.location }))}
              onChange={setSerpLocation}
              ariaLabel="Local comparison location"
            />
          ) : null}
          <SerpComparisonView
            comparison={activeSerp}
            actions={<ExportMenu name="ChatGPT vs Google local" sections={() => [serpSection(state.serpComparisons)]} />}
          />
        </div>
      ) : null}

      {state.results.length > 0 ? (
        <ResponseExplorer
          results={state.results}
          brand={brandMode ? state.brand : ""}
          competitors={state.competitors}
          locations={state.locations}
        />
      ) : null}
      </div>
      </ExportContext.Provider>
    </div>
  );
}

