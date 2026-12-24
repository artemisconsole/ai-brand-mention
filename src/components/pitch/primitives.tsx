"use client";

// Shared report primitives used by PitchReport and the proposal section components: brand/engine favicons, the
// card frame, the in-view animation hook, and the small colour helpers. All reference the --pr-* CSS variables set
// on the report root, so they only render correctly inside a PitchReport tree.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ENGINE_LABEL, type Engine } from "@/lib/pitch/shared";

export const v = (name: string) => `var(--pr-${name})`;

/** Dark text on light fills (lavender, yellow, iron), white on dark ones. */
export function textOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111111" : "#FFFFFF";
}

export function initials(name: string) {
  return name
    .replace(/^the\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** A site's favicon (Google's favicon service), or the brand's initials when it has no website or no real icon. */
export function BrandMark({
  name,
  domain,
  favicon,
  colour,
  size = 20,
}: {
  name: string;
  domain: string | null;
  favicon?: string | null;
  colour: string;
  size?: number;
}) {
  const [faviconFailed, setFaviconFailed] = useState(false);
  const [domainFailed, setDomainFailed] = useState(false);
  const box: CSSProperties = { width: size, height: size, minWidth: size };
  if (favicon && !faviconFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={favicon} alt="" title={name} style={box} className="rounded-full border border-[var(--pr-line)] bg-white object-contain p-[2px]" onError={() => setFaviconFailed(true)} />
    );
  }
  if (domain && !domainFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
        alt=""
        title={name}
        style={box}
        className="rounded-full border border-[var(--pr-line)] bg-white object-contain p-[2px]"
        onError={() => setDomainFailed(true)}
        onLoad={(e) => e.currentTarget.naturalWidth <= 16 && setDomainFailed(true)}
      />
    );
  }
  return (
    <span title={name} style={{ ...box, background: colour, color: textOn(colour), fontSize: size * 0.42 }} className="pr-ink inline-flex items-center justify-center rounded-full font-semibold" aria-hidden>
      {initials(name)}
    </span>
  );
}

export const ENGINE_ICON: Record<Engine, string> = { chatgpt: "/icons/providers/chatgpt.png", google_ai: "/icons/providers/google.svg" };

/** An engine's icon: full colour, or black and white (faded) where the engine didn't name the prospect. */
export function EngineMark({ engine, size = 14, off = false }: { engine: Engine; size?: number; off?: boolean }) {
  const style: CSSProperties = { width: size, height: size, minWidth: size, ...(off ? { filter: "grayscale(1)", opacity: 0.45 } : {}) };
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={ENGINE_ICON[engine]} alt="" width={size} height={size} style={style} className="pr-ink object-contain" title={ENGINE_LABEL[engine]} />;
}

/** True once the element has scrolled into view (charts then draw themselves), or when the page is printed. */
export function useInView<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    const all = () => setInView(true);
    window.addEventListener("beforeprint", all);
    return () => {
      io.disconnect();
      window.removeEventListener("beforeprint", all);
    };
  }, []);
  return [ref, inView];
}

export function Card({ title, note, children, className = "", actions }: { title?: ReactNode; note?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  const [ref, inView] = useInView<HTMLElement>();
  return (
    <section ref={ref} className={`pr-card rounded-2xl border border-[var(--pr-line)] bg-[var(--pr-paper)] p-5 ${inView ? "pr-in" : ""} ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          {title ? <h3 className="text-[15px] font-semibold">{title}</h3> : <span />}
          {actions}
        </div>
      )}
      {note && <p className="mt-0.5 text-xs text-[var(--pr-muted)]">{note}</p>}
      <div className={title || actions || note ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

/** A bar that grows from the left when its card comes into view; `i` staggers bars one after another. */
export function Bar({ width, colour, i = 0, className = "" }: { width: string; colour: string; i?: number; className?: string }) {
  return <span className={`pr-ink pr-grow absolute inset-y-0 left-0 ${className}`} style={{ width, background: colour, "--pr-delay": `${i * 90}ms` } as CSSProperties} />;
}

export function niceMax(x: number) {
  const steps = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8, 1];
  return steps.find((s) => s >= x * 1.08) ?? 1;
}
