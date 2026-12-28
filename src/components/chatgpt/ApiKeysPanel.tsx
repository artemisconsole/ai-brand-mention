"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";

const inputStyle: React.CSSProperties = { background: "var(--surface-1)", color: "var(--text-primary)", borderColor: "var(--border-hairline)" };

type KeyStatus = { state: "idle" | "checking" | "ok" | "bad"; msg?: string };

function KeyStatusLine({ status }: { status: KeyStatus }) {
  if (status.state === "idle") return null;
  const color = status.state === "bad" ? "var(--status-critical)" : status.state === "ok" ? "#1BAF7A" : "var(--text-muted)";
  const mark = status.state === "ok" ? "✓ " : status.state === "bad" ? "✗ " : "";
  return (
    <p className="text-xs" style={{ color }}>
      {status.state === "checking" ? "Checking…" : `${mark}${status.msg ?? ""}`}
    </p>
  );
}

/**
 * The run's API keys, entered in Settings. Remembered in this browser only (localStorage, per user) and sent with
 * each run; the key itself is never stored server-side. On entry each key is validated: the OpenAI key for validity,
 * the SerpApi key for how many searches it has left.
 */
export function ApiKeysPanel({
  openaiApiKey,
  setOpenaiApiKey,
  serpApiKey,
  setSerpApiKey,
  anthropicApiKey,
  setAnthropicApiKey,
  serverKey,
  serverClaudeKey,
  serverPageSpeedKey,
}: {
  openaiApiKey: string;
  setOpenaiApiKey: (v: string) => void;
  serpApiKey: string;
  setSerpApiKey: (v: string) => void;
  anthropicApiKey: string;
  setAnthropicApiKey: (v: string) => void;
  serverKey: boolean;
  serverClaudeKey: boolean;
  serverPageSpeedKey: boolean;
}) {
  const [openaiCheck, setOpenaiCheck] = useState<KeyStatus>({ state: "idle" });
  const [serpCheck, setSerpCheck] = useState<KeyStatus>({ state: "idle" });
  const [claudeCheck, setClaudeCheck] = useState<KeyStatus>({ state: "idle" });
  // Only the website audit uses this key, and it reads it from this browser's storage (see runAudit.ts).
  const [pageSpeedKey, setPageSpeedKey] = useState(() => {
    try {
      return typeof window === "undefined" ? "" : (localStorage.getItem("abm.pageSpeedKey") ?? "");
    } catch {
      return "";
    }
  });
  function savePageSpeedKey(value: string) {
    setPageSpeedKey(value);
    try {
      if (value.trim()) localStorage.setItem("abm.pageSpeedKey", value.trim());
      else localStorage.removeItem("abm.pageSpeedKey");
    } catch {}
  }

  useEffect(() => {
    const key = anthropicApiKey.trim();
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      if (!key) return setClaudeCheck({ state: "idle" });
      setClaudeCheck({ state: "checking" });
      try {
        const res = await fetch("/api/keycheck", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ anthropicKey: key }), signal: ctrl.signal });
        const a = (await res.json()).anthropic;
        setClaudeCheck(a?.ok ? { state: "ok", msg: "Valid Claude key" } : { state: "bad", msg: a?.error ?? "Invalid key" });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setClaudeCheck({ state: "bad", msg: "Couldn't check key" });
      }
    }, key ? 700 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [anthropicApiKey]);

  useEffect(() => {
    const key = openaiApiKey.trim();
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      if (!key) return setOpenaiCheck({ state: "idle" });
      setOpenaiCheck({ state: "checking" });
      try {
        const res = await fetch("/api/keycheck", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ openaiKey: key }), signal: ctrl.signal });
        const data = await res.json();
        setOpenaiCheck(data.openai?.ok ? { state: "ok", msg: "Valid OpenAI key" } : { state: "bad", msg: data.openai?.error ?? "Invalid key" });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setOpenaiCheck({ state: "bad", msg: "Couldn't check key" });
      }
    }, key ? 700 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [openaiApiKey]);

  useEffect(() => {
    const key = serpApiKey.trim();
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      if (!key) return setSerpCheck({ state: "idle" });
      setSerpCheck({ state: "checking" });
      try {
        const res = await fetch("/api/keycheck", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ serpApiKey: key }), signal: ctrl.signal });
        const s = (await res.json()).serpapi;
        if (s?.ok) {
          const left = typeof s.searchesLeft === "number" ? `${s.searchesLeft.toLocaleString("en-US")} searches left` : "valid key";
          setSerpCheck({ state: "ok", msg: s.plan ? `${left} · ${s.plan}` : left });
        } else {
          setSerpCheck({ state: "bad", msg: s?.error ?? "Invalid key" });
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSerpCheck({ state: "bad", msg: "Couldn't check key" });
      }
    }, key ? 700 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [serpApiKey]);

  return (
    <Panel title="Your API keys" subtitle="saved in this browser (per user), sent with each run, never stored on our servers">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="openaiApiKey" className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            OpenAI API key <span style={{ color: "var(--text-muted)" }}>(for ChatGPT answers)</span>
          </label>
          <input
            id="openaiApiKey"
            type="password"
            autoComplete="off"
            value={openaiApiKey}
            onChange={(e) => setOpenaiApiKey(e.target.value)}
            placeholder={serverKey ? "sk-... (empty: uses the server's key)" : "sk-... (empty: simulated answers)"}
            className="rounded border px-3 py-2 text-sm outline-none"
            style={inputStyle}
          />
          <KeyStatusLine status={openaiCheck} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="serpApiKey" className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            SerpApi key <span style={{ color: "var(--text-muted)" }}>(for Google AI Overview)</span>
          </label>
          <input
            id="serpApiKey"
            type="password"
            autoComplete="off"
            value={serpApiKey}
            onChange={(e) => setSerpApiKey(e.target.value)}
            placeholder="empty: Google AI Overview is skipped"
            className="rounded border px-3 py-2 text-sm outline-none"
            style={inputStyle}
          />
          <KeyStatusLine status={serpCheck} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="anthropicApiKey" className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            Claude API key <span style={{ color: "var(--text-muted)" }}>(for sorting keywords and writing up the website audit)</span>
          </label>
          <input
            id="anthropicApiKey"
            type="password"
            autoComplete="off"
            value={anthropicApiKey}
            onChange={(e) => setAnthropicApiKey(e.target.value)}
            placeholder={serverClaudeKey ? "sk-ant-... (empty: uses the server's key)" : "sk-ant-... (empty: the audit uses its own words)"}
            className="rounded border px-3 py-2 text-sm outline-none"
            style={inputStyle}
          />
          <KeyStatusLine status={claudeCheck} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="pageSpeedKey" className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            Google PageSpeed key{" "}
            <span style={{ color: "var(--text-muted)" }}>
              (free, adds speed to the website audit;{" "}
              <a href="https://developers.google.com/speed/docs/insights/v5/get-started#APIKey" target="_blank" rel="noreferrer" className="underline">
                get one
              </a>
              )
            </span>
          </label>
          <input
            id="pageSpeedKey"
            type="password"
            autoComplete="off"
            value={pageSpeedKey}
            onChange={(e) => savePageSpeedKey(e.target.value)}
            placeholder={serverPageSpeedKey ? "AIza... (empty: uses the server's key)" : "AIza... (empty: speed isn't measured)"}
            className="rounded border px-3 py-2 text-sm outline-none"
            style={inputStyle}
          />
        </div>
      </div>
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        On our servers the key itself is never stored &ndash; only a fingerprint and its last 4 characters, so usage can be tracked against its limit. The key is saved in this browser (localStorage) so you don&rsquo;t re-enter it each run; clear the field to remove it.
      </p>
    </Panel>
  );
}
