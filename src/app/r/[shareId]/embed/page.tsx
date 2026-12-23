/**
 * Report Studio — embeddable view: `/r/[shareId]/embed`.
 *
 * Same data + rendering as the public live view, but with NO page chrome (no top bar, no footer, no
 * neutral page background, zero outer padding) so it drops cleanly into a host `<iframe>`. Server
 * component; no interactive controls.
 *
 * Framing: the app sets no frame headers, so any site can embed this view. The root layout adds no nav.
 */
import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSharedReport } from "@/lib/report-builder/storage";
import { studioThemeCss, STUDIO_LAYOUT_CSS } from "@/lib/report-builder/theme";
import { BlockList } from "@/components/report-builder/BlockView";

const loadReport = cache(getSharedReport);

type Props = { params: Promise<{ shareId: string }> };

/** Flush-mount styles for the iframe: white surface, no outer margin/padding around the document. */
const RV_EMBED_CSS = `
.rv-embed { background: var(--rs-surface, #fff); margin: 0; padding: 0; }
.rv-embed .rs-doc { max-width: none; }
`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shareId } = await params;
  const doc = await loadReport(shareId);
  if (!doc) return { title: "Report not found", robots: { index: false, follow: false } };
  return {
    title: doc.title,
    description: doc.subtitle || undefined,
    robots: { index: false, follow: false },
  };
}

export default async function EmbedReportPage({ params }: Props) {
  const { shareId } = await params;
  const doc = await loadReport(shareId);
  if (!doc) notFound();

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
