/**
 * A Studio report: a template in an agency's brand, filled from a run or an imported file, plus what a person changed.
 * The figures stay in the source and the Semrush data; the report only stores text edits and a few details, so it can
 * be drawn again in another template or brand at any time. Isomorphic.
 */

import { buildPitchDetail, withSemrush, type PitchInput, type ReportDetails } from "@/lib/pitch/adapter";
import type { SemrushFill } from "@/lib/pitch/semrush/types";
import type { Agency } from "@/lib/pitch/shared";
import type { TemplateId } from "@/lib/pitch/templates";
import type { TextEdits } from "@/lib/pitch/textEdits";
import type { PitchDetail, TechAudit } from "@/lib/pitch/types";

/** A project's website audit as a report shows it. */
export interface ReportAudit {
  proposal: TechAudit;
  finishedAt: string;
}

export interface StudioReport {
  format: "template";
  /** Opens the editor. Never shown on the public page. */
  id: string;
  /** Opens the client link, /r/{shareId}. */
  shareId: string;
  title: string;
  projectId: string | null;
  template: TemplateId;
  agency: Agency;
  details: ReportDetails;
  semrush: SemrushFill | null;
  /** The project's audit when it was last taken over. Without one, the report shows the audit saved with its run. */
  audit?: ReportAudit | null;
  edits: TextEdits;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Where the figures come from. Stored once, next to the report, because it is large and never changes. */
export type ReportSource = { type: "run"; input: PitchInput } | { type: "file"; pitch: PitchDetail };

/** The owner of a report's uploaded data: its project, so sister reports share it, or itself. */
export const dataOwner = (r: Pick<StudioReport, "id" | "projectId">) => (r.projectId ? `project-${r.projectId}` : `report-${r.id}`);

/** The audit a report was made with. */
export const auditOf = (source: ReportSource) => (source.type === "run" ? source.input.techAudit : source.pitch.techAudit) ?? null;

/** Everything a template needs, with the report's details and added data applied. Null for a run without answers. */
export function pitchOf(r: Pick<StudioReport, "agency" | "details" | "semrush" | "audit">, source: ReportSource): PitchDetail | null {
  const techAudit = r.audit?.proposal ?? auditOf(source);
  if (source.type === "run") return buildPitchDetail({ ...source.input, semrush: r.semrush, techAudit }, r.agency, r.details);
  const d = r.details;
  const base = source.pitch;
  const name = d.clientName?.trim() || base.brandName;
  const rename = <T extends { name: string }>(b: T, isClient: boolean): T => (isClient ? { ...b, name } : b);
  return withSemrush(
    {
      ...base,
      techAudit,
      agency: r.agency,
      brandName: name,
      domain: d.domain?.trim() || base.domain,
      dateLabel: d.date?.trim() || base.dateLabel,
      profile: { ...base.profile, category: d.industry?.trim() || base.profile.category, countries: d.market?.trim() ? [d.market.trim()] : base.profile.countries },
      report: base.report && {
        ...base.report,
        metrics: { ...base.report.metrics, target: rename(base.report.metrics.target, true), brands: base.report.metrics.brands.map((b) => rename(b, b.isTarget)) },
      },
    },
    r.semrush,
  );
}

/** Only what the GEO snapshot shows: a client's browser gets this object, so nothing else may travel with it. */
export const geoOnly = (pitch: PitchDetail): PitchDetail => ({
  brandName: pitch.brandName,
  domain: pitch.domain,
  agency: pitch.agency,
  profile: pitch.profile,
  report: pitch.report,
  dateLabel: pitch.dateLabel,
  prose: pitch.prose,
});

export function coerceDetails(v: unknown): ReportDetails {
  const o = (v ?? {}) as Record<string, unknown>;
  const text = (x: unknown, max: number) => (typeof x === "string" && x.trim() ? x.trim().slice(0, max) : undefined);
  return {
    clientName: text(o.clientName, 120),
    domain: text(o.domain, 200),
    market: text(o.market, 160),
    industry: text(o.industry, 160),
    date: text(o.date, 40),
    hiddenBrands: Array.isArray(o.hiddenBrands) ? o.hiddenBrands.flatMap((b) => text(b, 160) ?? []).slice(0, 60) : undefined,
  };
}
