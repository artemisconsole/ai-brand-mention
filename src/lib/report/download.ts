import { fileBase } from "../export/types";
import { buildGeoReport, type GeoReportInput } from "./geoReport";

/** Builds the Executive AI visibility PDF from a run and starts the download. jsPDF loads only when used. */
export async function downloadGeoReport(input: GeoReportInput, fileStem: string): Promise<void> {
  const report = buildGeoReport(input);
  if (!report) throw new Error("The report needs a completed brand-mode run with results.");
  const { toGeoPdf } = await import("./geoPdf");
  const blob = await toGeoPdf(report);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileBase(fileStem) || "AI visibility report"}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
