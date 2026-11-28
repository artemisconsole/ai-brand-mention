"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";
import type { SerpUsageView } from "@/lib/serp/usage";

/** SerpApi (Google AI Overview) usage this tool has run, by key. Mirrors the ChatGPT usage view. */
export function SerpUsagePanel() {
  const [data, setData] = useState<SerpUsageView | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/serp/usage", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<SerpUsageView>) : null))
      .then((d) => {
        if (!cancelled && d) setData(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel title="SerpApi usage" subtitle="Google AI Overview searches this tool has run, by key · today resets at midnight UTC">
      {data && data.keys.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-xs">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="py-1.5 pr-3 text-left font-medium">Key</th>
                <th className="py-1.5 pr-3 text-left font-medium">Last used</th>
                <th className="py-1.5 pr-3 text-right font-medium">Searches today</th>
                <th className="py-1.5 text-right font-medium">Total (13 mo)</th>
              </tr>
            </thead>
            <tbody>
              {data.keys.map((k) => (
                <tr key={k.id} className="border-t" style={{ borderColor: "var(--gridline)" }}>
                  <td className="py-2 pr-3 font-medium" style={{ color: "var(--text-primary)" }}>
                    {k.label}
                  </td>
                  <td className="py-2 pr-3" style={{ color: "var(--text-secondary)" }}>
                    {k.lastUsed ? new Date(k.lastUsed).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "–"}
                  </td>
                  <td className="py-2 pr-3 text-right tabular" style={{ color: "var(--text-primary)" }}>
                    {k.searchesToday.toLocaleString("en-US")}
                  </td>
                  <td className="py-2 text-right tabular" style={{ color: "var(--text-secondary)" }}>
                    {k.searchesTotal.toLocaleString("en-US")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          No SerpApi searches yet. Enter a SerpApi key in Settings and run a pitch to see Google AI Overview usage here.
        </p>
      )}
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        One search is one SerpApi credit; a Google AI Overview is one or two. This counts what this tool spent, not your plan&apos;s remaining balance (that shows when you enter the key in Settings).
      </p>
    </Panel>
  );
}
