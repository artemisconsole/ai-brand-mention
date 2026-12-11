"use client";

/**
 * Report Studio — block editor route (/report/edit?id=<reportId>).
 *
 * `useSearchParams` (used inside <ReportEditor>) must sit under a <Suspense> boundary, otherwise a
 * production build of this statically-exportable client page bails out. The fallback is the same
 * loading note the editor shows while it fetches.
 */

import { Suspense } from "react";
import { ReportEditor } from "@/components/report-builder/ReportEditor";

export default function ReportEditPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center p-8" style={{ background: "var(--page-plane)" }}>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Loading editor…
          </p>
        </div>
      }
    >
      <ReportEditor />
    </Suspense>
  );
}
