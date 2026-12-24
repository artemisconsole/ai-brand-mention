/** The client link without its top bar, for an <iframe> on another site. The app sets no frame headers, so any site can show it. */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedReport, sharedReport } from "../SharedReport";

type Props = { params: Promise<{ shareId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await sharedReport((await params).shareId);
  return { title: report?.title ?? "Report not found", robots: { index: false, follow: false } };
}

export default async function EmbedReportPage({ params }: Props) {
  const report = await sharedReport((await params).shareId);
  if (!report) notFound();
  return <SharedReport report={report} />;
}
