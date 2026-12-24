"use client";

import { useState } from "react";
import { api } from "@/components/report-builder/api";

export function LoginForm({ target }: { target: string }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/session", "POST", { password });
      // A full page load, so every request from here on carries the cookie.
      window.location.assign(target);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="flex flex-col gap-3"
    >
      <label className="flex flex-col gap-1 text-sm font-medium" style={{ color: "var(--text-primary)" }}>
        Team password
        <input
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
          style={{ background: "var(--surface-1)", borderColor: "var(--border-hairline)" }}
        />
      </label>
      {error ? (
        <p role="alert" className="text-sm" style={{ color: "var(--status-critical)" }}>
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy || !password} className="rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" style={{ background: "var(--series-1)" }}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
