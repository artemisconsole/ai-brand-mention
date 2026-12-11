"use client";

/**
 * Report Studio — public live-view "Download PDF" control.
 *
 * Intentionally tiny client component: the live view itself is a server component (no client JS needed
 * to read/render the report), and only this button needs the browser. It uses the browser's native
 * "Save as PDF" via window.print(); the shared print CSS (STUDIO_LAYOUT_CSS @media print + the live
 * view's own print rules) hides all chrome so the printed output is just the document — highest-fidelity
 * with zero extra dependencies.
 */
export default function DownloadPdfButton() {
  return (
    <button type="button" className="rv-pdf-btn" onClick={() => window.print()}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3v10m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      Download PDF
    </button>
  );
}
