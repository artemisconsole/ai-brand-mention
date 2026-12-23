import { cache } from "react";
import { ReportView } from "@/components/pitch/ReportView";
import { BlockList } from "@/components/report-builder/BlockView";
import { geoOnly, pitchOf } from "@/lib/report-builder/report";
import { getSharedReport, getSource, isStudioReport, type SavedReport } from "@/lib/report-builder/storage";
import { STUDIO_LAYOUT_CSS, studioThemeCss } from "@/lib/report-builder/theme";

/** One storage read per request, shared by the page, its title and its viewport. */
export const sharedReport = cache(getSharedReport);

/** A published report as its reader sees it. Server component. */
export async function SharedReport({ report }: { report: SavedReport }) {
  if (!isStudioReport(report)) {
    // Made with the first Studio's block editor: links already sent out keep working.
    return (
      <div className="rs-root" style={{ background: "#fff", maxWidth: 860, margin: "0 auto" }}>
        <style dangerouslySetInnerHTML={{ __html: studioThemeCss(report.theme.brandKey) + STUDIO_LAYOUT_CSS }} />
        <div className="rs-doc">
          <header className="rs-doc-head">
            <h1 className="rs-doc-title">{report.title}</h1>
            {report.subtitle ? <p className="rs-doc-subtitle">{report.subtitle}</p> : null}
          </header>
          <BlockList blocks={report.blocks} />
        </div>
      </div>
    );
  }
  const source = await getSource(report.id);
  const pitch = source && pitchOf(report, source);
  if (!pitch) return <p style={{ padding: 40, textAlign: "center" }}>This report can&rsquo;t be shown right now.</p>;
  return <ReportView template={report.template} agency={report.agency} pitch={report.template === "geo" ? geoOnly(pitch) : pitch} edits={report.edits} />;
}
