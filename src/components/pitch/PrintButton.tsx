"use client";

/** Opens the browser's print dialog, where "Save as PDF" makes the PDF (the report is laid out for A4). */
export function PrintButton({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      Download PDF
    </button>
  );
}
