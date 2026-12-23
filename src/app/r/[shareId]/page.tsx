/**
 * The client link, /r/{shareId}: anyone who has it can read the report, nobody can edit it from here (the editor uses
 * another id, which this page never outputs). Missing and unpublished reports get the not-found page.
 */
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { templateOf } from "@/lib/pitch/templates";
import { isStudioReport } from "@/lib/report-builder/storage";
import DownloadPdfButton from "./DownloadPdfButton";
import { SharedReport, sharedReport } from "./SharedReport";

type Props = { params: Promise<{ shareId: string }> };

const BAR_CSS = `
.rv-page { min-height: 100vh; background: #ececf2; color-scheme: light; }
.rv-topbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 11px 16px; background: rgba(255,255,255,0.94); border-bottom: 1px solid #e2e8f0; font-family: ui-sans-serif, system-ui, sans-serif; }
.rv-topbar-title { font-size: 14px; font-weight: 600; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rv-pdf-btn { display: inline-flex; align-items: center; gap: 7px; flex: 0 0 auto; font-size: 13px; font-weight: 600; color: #fff; background: #0f172a; border: none; border-radius: 9px; padding: 8px 14px; cursor: pointer; line-height: 1; }
.rv-pdf-btn:hover { background: #1e293b; }
.rv-pdf-btn:focus-visible { outline: 2px solid #6366f1; outline-offset: 2px; }
@media print { .rv-topbar { display: none; } .rv-page { background: #fff; } }
`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await sharedReport((await params).shareId);
  // A client's report is for whoever was sent the link, never for search results.
  return { title: report?.title ?? "Report not found", robots: { index: false, follow: false } };
}

/** An A4 page is wider than a phone, so phones start zoomed out to the whole page instead of cutting it off. */
export async function generateViewport({ params }: Props): Promise<Viewport> {
  const report = await sharedReport((await params).shareId);
  return report && isStudioReport(report) && templateOf(report.template).a4 ? { width: 830 } : { width: "device-width", initialScale: 1 };
}

export default async function PublicReportPage({ params }: Props) {
  const { shareId } = await params;
  const report = await sharedReport(shareId);
  if (!report) notFound();
  return (
    <div className="rv-page">
      <style dangerouslySetInnerHTML={{ __html: BAR_CSS }} />
      <header className="rv-topbar">
        <span className="rv-topbar-title">{report.title}</span>
        <DownloadPdfButton />
      </header>
      <SharedReport report={report} />
    </div>
  );
}
