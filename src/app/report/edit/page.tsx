import type { Metadata } from "next";
import { Suspense } from "react";
import { Studio } from "@/components/report-builder/Studio";

/** The Studio editor: /report/edit?id=<report id>. Reading the search params needs the Suspense boundary. */
export const metadata: Metadata = { title: "Studio", robots: { index: false, follow: false } };

export default function ReportEditPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm">Loading…</p>}>
      <Studio />
    </Suspense>
  );
}
