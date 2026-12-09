"use client";

// The two full-bleed brand pages that bracket the proposal: a cover at the very start and a thank-you at the very
// end. Both print full-bleed (no page chrome) on their own A4 page, in the agency's colours, and preview on screen as
// rounded brand cards. Content comes from the pitch + the agency theme (contact details, tagline, scope).

import type { CSSProperties, ReactNode } from "react";
import type { PitchTheme } from "@/lib/pitch/themes";

/** Soft decorative rings, like the brand collateral — pure decoration, hidden from assistive tech. */
function Rings({ colour = "rgba(255,255,255,0.09)" }: { colour?: string }) {
  const ring = (s: CSSProperties): CSSProperties => ({
    position: "absolute",
    borderRadius: "9999px",
    border: `1.5px solid ${colour}`,
    ...s,
  });
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span style={ring({ width: 520, height: 520, top: -190, right: -140 })} />
      <span style={ring({ width: 340, height: 340, top: -90, right: -40 })} />
      <span style={{ ...ring({ width: 460, height: 460, bottom: -210, left: -150 }), background: "rgba(255,255,255,0.04)", border: "none" }} />
      <span style={ring({ width: 220, height: 220, bottom: -70, left: 40 })} />
    </div>
  );
}

/** Shared full-bleed brand page frame (cover + thank-you). */
function PageShell({ theme, children, className = "" }: { theme: PitchTheme; children: ReactNode; className?: string }) {
  return (
    <section
      className={`pr-page relative mx-auto my-4 flex max-w-[880px] flex-col overflow-hidden rounded-2xl px-10 py-12 md:aspect-[210/297] ${className}`}
      style={{ background: theme.coverBg, color: theme.onCover }}
    >
      <Rings />
      <div className="relative flex min-h-full flex-1 flex-col">{children}</div>
    </section>
  );
}

function Pill({ children, theme }: { children: ReactNode; theme: PitchTheme }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em]"
      style={{ background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.22)", color: theme.onCover }}
    >
      {children}
    </span>
  );
}

export function ProposalCoverPage({
  theme,
  logo,
  clientName,
  clientDomain,
  market,
  industry,
  subheadline,
  date,
}: {
  theme: PitchTheme;
  logo: ReactNode;
  clientName: string;
  clientDomain: string | null;
  market?: string | null;
  industry?: string | null;
  subheadline: string;
  date: string;
}) {
  const metaCells: Array<{ label: string; value: ReactNode }> = [
    {
      label: "Prepared for",
      value: (
        <>
          {clientName}
          {clientDomain ? <span className="block opacity-70">{clientDomain}</span> : null}
        </>
      ),
    },
    { label: "Prepared by", value: theme.fullName },
    { label: "Scope", value: theme.scopeLabel },
    { label: "Issued", value: date },
  ];
  return (
    <PageShell theme={theme} className="pr-cover">
      {/* Top: wordmark */}
      <div className="flex items-start justify-between">
        <div className="opacity-95">{logo}</div>
      </div>

      {/* Middle: title block */}
      <div className="flex flex-1 flex-col justify-center py-10">
        <div>
          <Pill theme={theme}>SEO &amp; GEO Growth Proposal</Pill>
        </div>
        <h1 className="mt-6 text-[clamp(40px,8vw,72px)] font-bold leading-[1.02] tracking-[-0.02em]">
          <span className="relative inline-block">
            {clientName}
            <span
              aria-hidden
              className="absolute -bottom-1 left-0 h-[6px] w-full rounded-full"
              style={{ background: theme.coverAccent }}
            />
          </span>
        </h1>
        <p className="mt-7 max-w-[34rem] text-[16px] leading-relaxed opacity-90">{subheadline}</p>
        {(industry || market) && (
          <p className="mt-4 text-[12px] uppercase tracking-[0.14em] opacity-65">
            {[industry, market].filter(Boolean).join("  ·  ")}
          </p>
        )}
      </div>

      {/* Footer: meta grid + confidential line */}
      <div>
        <div
          className="grid grid-cols-2 gap-x-6 gap-y-5 border-t pt-6 sm:grid-cols-4"
          style={{ borderColor: "rgba(255,255,255,0.22)" }}
        >
          {metaCells.map((c) => (
            <div key={c.label}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] opacity-65">{c.label}</p>
              <p className="mt-1.5 text-[13px] font-medium leading-snug">{c.value}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-70">
          <span>Confidential — prepared for {clientName}.</span>
          <span>{theme.tagline}</span>
        </div>
      </div>
    </PageShell>
  );
}

const ContactIcon = ({ kind }: { kind: "phone" | "web" | "mail" }) => {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden {...common}>
      {kind === "phone" && <path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" />}
      {kind === "web" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5c2.5 2.3 2.5 14.7 0 17M12 3.5c-2.5 2.3-2.5 14.7 0 17" />
        </>
      )}
      {kind === "mail" && (
        <>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
          <path d="m4 7 8 6 8-6" />
        </>
      )}
    </svg>
  );
};

export function ProposalThankYouPage({ theme, logo }: { theme: PitchTheme; logo: ReactNode }) {
  const { phone, website, email } = theme.contact;
  const rows: Array<{ kind: "phone" | "web" | "mail"; value: string; href: string }> = [];
  if (phone) rows.push({ kind: "phone", value: phone, href: `tel:${phone.replace(/\s+/g, "")}` });
  if (website) rows.push({ kind: "web", value: website, href: `https://${website.replace(/^https?:\/\//, "")}` });
  if (email) rows.push({ kind: "mail", value: email, href: `mailto:${email}` });

  return (
    <PageShell theme={theme} className="pr-thankyou">
      <div className="flex items-start justify-between">
        <div className="opacity-95">{logo}</div>
      </div>

      <div className="flex flex-1 flex-col justify-center py-10">
        <h2 className="text-[clamp(44px,9vw,84px)] font-bold leading-[1.0] tracking-[-0.02em]">
          <span
            className="box-decoration-clone rounded-xl px-3 py-1"
            style={{ background: "rgba(255,255,255,0.12)" }}
          >
            Thank you
          </span>
        </h2>
        <p className="mt-7 text-[18px] leading-relaxed opacity-90">Let us know if you have any questions.</p>

        {rows.length > 0 && (
          <ul className="mt-10 flex flex-col gap-4">
            {rows.map((r) => (
              <li key={r.kind}>
                <a href={r.href} className="inline-flex items-center gap-3.5 text-[16px] font-medium outline-none">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.22)" }}
                  >
                    <ContactIcon kind={r.kind} />
                  </span>
                  {r.value}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-6 text-[11px] opacity-75" style={{ borderColor: "rgba(255,255,255,0.22)" }}>
        <span>{theme.fullName}</span>
        <span>{theme.tagline}</span>
      </div>
    </PageShell>
  );
}
