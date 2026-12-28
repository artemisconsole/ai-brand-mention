import { fullName, issueOf } from "./catalog";
import type { Guide } from "./guide";
import type { SiteAudit } from "./types";

/** The issues as a table, with the columns of Screaming Frog's "Issues Overview" export plus where they were found. */
export function issuesCsv(audit: SiteAudit, guideOf: (id: string) => Guide): string {
  const cell = (v: string | number) => {
    const s = String(v);
    // A cell that starts like a formula would run as one in a spreadsheet.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  };
  const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
  const rows = audit.findings.map((f) => {
    const i = issueOf(f.id);
    const g = guideOf(f.id);
    return [fullName(i), capital(i.type), capital(i.priority), f.count, ((f.count / f.of) * 100).toFixed(2), `${i.what} ${g.why}`, g.steps.map((step, n) => `${n + 1}. ${step}`).join("\n"), f.hits.slice(0, 20).map((h) => `${h.url}${h.note ? ` (${h.note})` : ""}${(h.items ?? []).slice(0, 5).map((x) => `\n   ${x}`).join("")}`).join("\n")];
  });
  return [["Issue Name", "Issue Type", "Issue Priority", "URLs", "% of Total", "Description", "How To Fix", "Examples"], ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
