"use client";

/**
 * Report Studio editor — small styled form primitives.
 *
 * Editor chrome only. These deliberately use the app's design tokens (var(--text-primary), etc.) and
 * never emit `rs-*` classes, so nothing here leaks into the faithful `.rs-doc` preview.
 */

import type { ReactNode } from "react";

const inputStyle: React.CSSProperties = {
  borderColor: "var(--border-hairline)",
  background: "var(--surface-0, #fff)",
  color: "var(--text-primary)",
};

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
        {label}
      </span>
      {children}
      {hint ? (
        <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  ariaLabel?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-md border px-2.5 py-1.5 text-sm"
      style={inputStyle}
    />
  );
}

export function TextArea({
  value,
  onChange,
  placeholder,
  rows = 3,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  ariaLabel?: string;
}) {
  return (
    <textarea
      value={value}
      rows={rows}
      aria-label={ariaLabel}
      placeholder={placeholder}
      spellCheck
      onChange={(e) => onChange(e.target.value)}
      className="w-full resize-y rounded-md border px-2.5 py-1.5 text-sm"
      style={inputStyle}
    />
  );
}

export function NumberInput({
  value,
  onChange,
  ariaLabel,
}: {
  value: number;
  onChange: (v: number) => void;
  ariaLabel?: string;
}) {
  return (
    <input
      type="number"
      value={Number.isFinite(value) ? value : 0}
      aria-label={ariaLabel}
      onChange={(e) => {
        const n = Number(e.target.value);
        onChange(Number.isFinite(n) ? n : 0);
      }}
      className="w-full rounded-md border px-2.5 py-1.5 text-sm tabular-nums"
      style={inputStyle}
    />
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  ariaLabel?: string;
}) {
  return (
    <select
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-full rounded-md border px-2.5 py-1.5 text-sm"
      style={inputStyle}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Btn({
  children,
  onClick,
  variant = "default",
  disabled,
  type = "button",
  title,
  full,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "default" | "primary" | "danger" | "ghost";
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
  full?: boolean;
}) {
  const style: React.CSSProperties =
    variant === "primary"
      ? { background: "var(--text-primary)", color: "var(--surface-1)", borderColor: "transparent" }
      : variant === "danger"
        ? { background: "transparent", color: "var(--status-critical, #D64545)", borderColor: "var(--border-hairline)" }
        : variant === "ghost"
          ? { background: "transparent", color: "var(--text-secondary)", borderColor: "transparent" }
          : { background: "var(--surface-1)", color: "var(--text-primary)", borderColor: "var(--border-hairline)" };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${full ? "w-full" : ""}`}
      style={style}
    >
      {children}
    </button>
  );
}

/** Compact icon-ish button used in block chrome and list-row controls. */
export function MiniBtn({
  children,
  onClick,
  title,
  danger,
  disabled,
}: {
  children: ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  title: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md border text-xs font-semibold transition-colors disabled:opacity-40"
      style={{
        borderColor: "var(--border-hairline)",
        background: "var(--surface-1)",
        color: danger ? "var(--status-critical, #D64545)" : "var(--text-secondary)",
      }}
    >
      {children}
    </button>
  );
}
