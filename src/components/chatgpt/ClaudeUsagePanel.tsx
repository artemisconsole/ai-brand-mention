"use client";

import { useEffect, useState } from "react";
import { Panel } from "@/components/tracking/ui";
import type { ClaudeUsageView } from "@/lib/claude/usage";

const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;

/** Claude (Anthropic) API spend from the technical audit, by key. Mirrors the SerpApi usage view. */
export function ClaudeUsagePanel() {
  const [data, setData] = useState<ClaudeUsageView | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/claude/usage", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ClaudeUsageView>) : null))
      .then((d) => {
        if (!cancelled && d) setData(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Panel title="Claude API usage" subtitle="technical-audit spend, by key · today resets at midnight UTC">
      {data && data.keys.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-xs">
            <thead>
              <tr style={{ color: "var(--text-muted)" }}>
                <th className="py-1.5 pr-3 text-left font-medium">Key</th>
                <th className="py-1.5 pr-3 text-left font-medium">Last used</th>
                <th className="py-1.5 pr-3 text-right font-medium">Audits today</th>
                <th className="py-1.5 pr-3 text-right font-medium">Spent today</th>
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
                  <td className="py-2 pr-3 text-right tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {k.callsToday.toLocaleString("en-US")}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums" style={{ color: "var(--text-primary)" }}>
                    {usd(k.costToday)}
                  </td>
                  <td className="py-2 text-right tabular-nums" style={{ color: "var(--text-secondary)" }}>
                    {usd(k.costTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          No Claude audits run yet. Add a Claude API key in Settings and run a project to see spend here.
        </p>
      )}
    </Panel>
  );
}
