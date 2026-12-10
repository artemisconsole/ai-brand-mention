"use client";

// Renders the faithfully-ported V1 (8-page thematic) proposal (renderProposalV1) into the page.
// Mirrors ProposalV2View: the reference CSS owns the A4 page shell and native print pagination
// (@page + .page { break-after: page }); the toolbar floats above and hides on print. The brand
// class (brand-hop / brand-artemis) wraps the injected markup so the brand theme selectors resolve
// exactly as in the reference document.

import { useMemo, type ReactNode } from "react";
import type { Agency } from "@/lib/pitch/shared";
import { renderProposalV1, type ProposalDataV1 } from "./renderProposalV1";

export function ProposalV1View({
  agency,
  data,
  actions,
}: {
  agency: Agency;
  data: ProposalDataV1;
  actions?: ReactNode;
}) {
  const rendered = useMemo(() => renderProposalV1(agency, data), [agency, data]);

  return (
    <div className="proposal-v2-shell">
      <style>{`
        .proposal-v2-shell { min-height: 100vh; }
        .proposal-v2-toolbar {
          position: sticky; top: 0; z-index: 50;
          display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px;
          padding: 10px 16px; background: rgba(255,255,255,0.92); backdrop-filter: blur(6px);
          border-bottom: 1px solid rgba(0,0,0,0.08);
          font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
        }
        @media print {
          .proposal-v2-toolbar { display: none !important; }
          .proposal-v2-shell { min-height: 0; }
        }
      `}</style>
      {actions ? <div className="proposal-v2-toolbar">{actions}</div> : null}
      {/* The brand stylesheet (brand tokens + theme + base, NO v2 overlay), exactly as the reference embeds it. */}
      <style dangerouslySetInnerHTML={{ __html: rendered.css }} />
      {/* The 8 A4 pages, inside the reference body class so brand selectors resolve. */}
      <div className={rendered.bodyClass} dangerouslySetInnerHTML={{ __html: rendered.html }} />
    </div>
  );
}
