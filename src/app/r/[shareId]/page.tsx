/**
 * Report Studio — public live view: `/r/[shareId]`.
 *
 * The link sent to clients: anyone who has it can read the report, nobody can edit it from here (the editor
 * uses a different id, which this page never outputs). Server component: it reads the document from storage
 * and renders it with the shared block registry, so viewing needs no client JS. The only interactive piece
 * is the "Download PDF" button, a small co-located client component.
 *
 * Missing or unpublished reports render the clean `not-found.tsx` boundary (404).
 */
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSharedReport } from "@/lib/report-builder/storage";
import { studioThemeCss, STUDIO_LAYOUT_CSS } from "@/lib/report-builder/theme";
import { BlockList } from "@/components/report-builder/BlockView";
import DownloadPdfButton from "./DownloadPdfButton";

/** Memoize the load so generateMetadata and the page share a single read within one request. */
const loadReport = cache(getSharedReport);

type Props = { params: Promise<{ shareId: string }> };

/**
 * Page-shell CSS (neutral page background, slim print-hidden top bar, centered document card, footer).
 * Kept here — not in the shared theme — because it is chrome specific to the public live view. The
 * `@media print` block collapses the chrome so only the document prints (pairs with STUDIO_LAYOUT_CSS).
 */
const RV_SHELL_CSS = `
.rv-page { min-height: 100vh; background: #eef1f6; display: flex; flex-direction: column; }
.rv-topbar {
  position: sticky; top: 0; z-index: 10;
  display: flex; align-items: center; justify-content: space-between; gap: 16px;
  padding: 11px 16px; background: rgba(255,255,255,0.9); backdrop-filter: saturate(180%) blur(8px);
  border-bottom: 1px solid #e2e8f0;
}
.rv-topbar-title { font-size: 14px; font-weight: 600; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rv-pdf-btn {
  display: inline-flex; align-items: center; gap: 7px; flex: 0 0 auto;
  font-size: 13px; font-weight: 600; color: #fff; background: #0f172a;
  border: none; border-radius: 9px; padding: 8px 14px; cursor: pointer; line-height: 1;
}
.rv-pdf-btn:hover { background: #1e293b; }
.rv-pdf-btn:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }
.rv-main { flex: 1 0 auto; padding: 28px 16px 56px; }
.rv-card {
  background: var(--rs-surface, #fff); max-width: 860px; margin: 0 auto;
  border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden;
  box-shadow: 0 1px 2px rgba(15,23,42,0.04), 0 12px 32px -12px rgba(15,23,42,0.18);
}
.rv-footer { flex: 0 0 auto; text-align: center; padding: 8px 16px 40px; font-size: 12px; color: #94a3b8; }
.rv-footer a { color: #64748b; text-decoration: none; }
.rv-footer a:hover { text-decoration: underline; }
@media print {
  html, body { background: #fff !important; }
  .rv-page { background: #fff; display: block; }
  .rv-main { padding: 0; }
  .rv-card { max-width: none; border: none; border-radius: 0; box-shadow: none; }
  .rv-footer { display: none !important; }
}
`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shareId } = await params;
  const doc = await loadReport(shareId);
  // A client's report is for whoever was sent the link, never for search results.
  const robots = { index: false, follow: false };
  if (!doc) return { title: "Report not found", robots };
  return { title: doc.title, description: doc.subtitle || undefined, robots };
}

export default async function PublicReportPage({ params }: Props) {
  const { shareId } = await params;
  const doc = await loadReport(shareId);
  if (!doc) notFound();

  return (
    <div className="rv-page">
      <style dangerouslySetInnerHTML={{ __html: studioThemeCss(doc.theme.brandKey) + STUDIO_LAYOUT_CSS + RV_SHELL_CSS }} />

      <header className="rv-topbar rs-no-print">
        <span className="rv-topbar-title">{doc.title}</span>
        <DownloadPdfButton />
      </header>

      <main className="rv-main">
        <div className="rv-card">
          <div className="rs-root">
            <div className="rs-doc">
              <header className="rs-doc-head">
                <h1 className="rs-doc-title">{doc.title}</h1>
                {doc.subtitle ? <p className="rs-doc-subtitle">{doc.subtitle}</p> : null}
              </header>
              <BlockList blocks={doc.blocks} />
            </div>
          </div>
        </div>
      </main>

      <footer className="rv-footer rs-no-print">Made with Report Studio</footer>
    </div>
  );
}
