/**
 * Report Studio — embeddable view: `/r/[id]/embed`.
 *
 * Same data + rendering as the public live view, but with NO page chrome (no top bar, no footer, no
 * neutral page background, zero outer padding) so it drops cleanly into a host `<iframe>`. Server
 * component; no interactive controls.
 *
 * Framing: the app sets no restrictive frame headers anywhere (no `X-Frame-Options`, no CSP
 * `frame-ancestors`, no middleware, nothing in next.config.ts), so these routes are embeddable by
 * default. See the note in the agent report for how to add an explicit permissive policy if desired.
 *
 * Layout: the required root layout (src/app/layout.tsx) supplies <html>/<body> and injects NO global
 * nav/header, so nothing to escape — this page renders only the document and must NOT re-wrap html/body.
 */
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getReport } from "@/lib/report-builder/storage";
import { studioThemeCss, STUDIO_LAYOUT_CSS } from "@/lib/report-builder/theme";
import { BlockList } from "@/components/report-builder/BlockView";

const loadReport = cache((id: string) => getReport(id));

type Props = { params: Promise<{ id: string }> };

/** Flush-mount styles for the iframe: white surface, no outer margin/padding around the document. */
const RV_EMBED_CSS = `
.rv-embed { background: var(--rs-surface, #fff); margin: 0; padding: 0; }
.rv-embed .rs-doc { max-width: none; }
`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const doc = await loadReport(id);
  if (!doc || !doc.published) return { title: "Report not found", robots: { index: false, follow: false } };
  return {
    title: doc.title,
    description: doc.subtitle || undefined,
    // Embed endpoints shouldn't be indexed separately from the canonical /r/[id] view.
    robots: { index: false, follow: false },
  };
}

export default async function EmbedReportPage({ params }: Props) {
  const { id } = await params;
  const doc = await loadReport(id);
  if (!doc || !doc.published) notFound();

  return (
    <div className="rv-embed rs-root">
      <style dangerouslySetInnerHTML={{ __html: studioThemeCss(doc.theme.brandKey) + STUDIO_LAYOUT_CSS + RV_EMBED_CSS }} />
      <div className="rs-doc">
        <header className="rs-doc-head">
          <h1 className="rs-doc-title">{doc.title}</h1>
          {doc.subtitle ? <p className="rs-doc-subtitle">{doc.subtitle}</p> : null}
        </header>
        <BlockList blocks={doc.blocks} />
      </div>
    </div>
  );
}
