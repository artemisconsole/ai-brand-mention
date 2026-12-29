/**
 * Studio reports in the shared blob store: one JSON per report, its source beside it, a pointer per client link, and an
 * index for the list.
 *
 * SERVER ONLY: it imports blobJson (fs / Vercel Blob / Supabase), so a client import fails the build.
 */

import { randomBytes } from "crypto";
import { deleteJson, readJson, writeJson } from "@/lib/blobJson";
import { getAudit } from "@/lib/pitch/auditStorage";
import { deleteOwnerData, getFill } from "@/lib/pitch/semrush/storage";
import { AGENCIES, type Agency } from "@/lib/pitch/shared";
import { isTemplate, type TemplateId } from "@/lib/pitch/templates";
import { coerceEdits } from "@/lib/pitch/textEdits";
import type { ReportDocument, ReportKind } from "./document";
import { auditOf, coerceDetails, dataOwner, type ReportAudit, type ReportSource, type StudioReport } from "./report";

/** A saved report: the current format, or one made with the first Studio's block editor. */
export type SavedReport = StudioReport | ReportDocument;
export const isStudioReport = (r: SavedReport): r is StudioReport => "format" in r;

const reportPath = (id: string) => `pitch/reports/${id}.json`;
const sourcePath = (id: string) => `pitch/reports/${id}/source.json`;
const sharePath = (shareId: string) => `pitch/reports/shares/${shareId}.json`;
const oldDataIndex = (id: string) => `pitch/reports/${id}/data/_index.json`;
const INDEX_PATH = "pitch/reports/_index.json";
const ID_RE = /^[a-z0-9]+$/i;

/** Knowing a report's id is what lets someone edit it, so both ids are unguessable and neither gives away the other. */
const newId = () => `${Date.now().toString(36)}${randomBytes(12).toString("hex")}`;
const newShareId = () => randomBytes(12).toString("hex");

export interface ReportIndexRow {
  id: string;
  shareId?: string;
  title: string;
  template?: TemplateId;
  agency?: Agency;
  /** Only on reports from the block editor. */
  kind?: ReportKind;
  projectId?: string | null;
  published: boolean;
  updatedAt: string;
}

const readIndex = async () => (await readJson<ReportIndexRow[]>(INDEX_PATH)) ?? [];

/** How stale a row's "updated" time may get before an autosave refreshes it. */
const INDEX_REFRESH_MS = 60_000;

async function writeIndexRow(r: SavedReport): Promise<void> {
  const rows = await readIndex();
  const row: ReportIndexRow = {
    id: r.id,
    shareId: r.shareId,
    title: r.title,
    ...(isStudioReport(r) ? { template: r.template, agency: r.agency } : { kind: r.kind }),
    projectId: r.projectId ?? null,
    published: r.published,
    updatedAt: r.updatedAt,
  };
  // The index is one shared document, so rewriting it on every autosave would let two people editing different
  // reports overwrite each other's rows. Skip the write when only the timestamp moved, and only slightly.
  const old = rows.find((x) => x.id === r.id);
  const same = old && JSON.stringify({ ...old, updatedAt: "" }) === JSON.stringify({ ...row, updatedAt: "" });
  if (same && Date.parse(row.updatedAt) - Date.parse(old.updatedAt) < INDEX_REFRESH_MS) return;
  await writeJson(INDEX_PATH, [row, ...rows.filter((x) => x.id !== r.id)].slice(0, 500));
}

export async function listReports(projectId?: string): Promise<ReportIndexRow[]> {
  // A row without a shareId predates drafts: those reports were marked published by default, not by anyone's choice.
  const rows = (await readIndex()).map((r) => (r.shareId ? r : { ...r, published: false }));
  return projectId ? rows.filter((r) => r.projectId === projectId) : rows;
}

async function persist<R extends SavedReport>(r: R): Promise<R> {
  await writeJson(reportPath(r.id), r);
  await writeIndexRow(r);
  return r;
}

export async function getReport(id: string): Promise<SavedReport | null> {
  if (!ID_RE.test(id)) return null;
  const r = await readJson<SavedReport>(reportPath(id));
  if (!r || r.shareId) return r;
  // Reports saved before client links had their own id get one the first time they are opened. They come back as
  // drafts, because "published" was only their default then.
  const next = { ...r, shareId: newShareId(), published: false } as SavedReport;
  await writeJson(sharePath(next.shareId!), { id: next.id });
  return persist(next);
}

export const getSource = async (id: string) => (ID_RE.test(id) ? readJson<ReportSource>(sourcePath(id)) : null);

/** The report behind a client link, or null when the link is unknown or the report is still a draft. */
export async function getSharedReport(shareId: string): Promise<SavedReport | null> {
  if (!ID_RE.test(shareId)) return null;
  const pointer = await readJson<{ id: string }>(sharePath(shareId));
  const r = pointer && ID_RE.test(pointer.id) ? await readJson<SavedReport>(reportPath(pointer.id)) : null;
  return r?.published ? r : null;
}

export interface NewReport {
  title: string;
  template: TemplateId;
  agency: Agency;
  projectId: string | null;
  source: ReportSource;
}

/** A project's latest audit. A report keeps its own copy, so auditing again doesn't change what a client is reading. */
async function latestAudit(projectId: string | null): Promise<ReportAudit | null> {
  const run = projectId ? await getAudit(projectId) : null;
  return run && { proposal: run.proposal, finishedAt: run.site.finishedAt };
}

/** Store a new report. It starts as a draft, with whatever Semrush data and website audit its project already has. */
export async function createReport(input: NewReport): Promise<StudioReport> {
  const now = new Date().toISOString();
  const projectId = input.projectId && /^[A-Za-z0-9_]{4,60}$/.test(input.projectId) ? input.projectId : null;
  const report: StudioReport = {
    format: "template",
    id: newId(),
    shareId: newShareId(),
    title: input.title.slice(0, 200) || "Untitled report",
    projectId,
    template: input.template,
    agency: input.agency,
    details: {},
    semrush: projectId ? await getFill(`project-${projectId}`) : null,
    // An imported file may bring an audit of its own.
    audit: input.source.type === "file" && auditOf(input.source) ? null : await latestAudit(projectId),
    edits: {},
    published: false,
    createdAt: now,
    updatedAt: now,
  };
  await writeJson(sourcePath(report.id), input.source);
  await writeJson(sharePath(report.shareId), { id: report.id });
  return persist(report);
}

/**
 * What the editor sends. A field left out keeps its stored value. `semrush` and `audit` are "latest" or null: added data is
 * read from where it was made, never taken from the browser, so its figures are the calculated ones.
 */
export type ReportChanges = Partial<Record<"title" | "template" | "agency" | "details" | "edits" | "published" | "semrush" | "audit", unknown>>;

/** Save changes. Null when the report no longer exists. A report from the block editor can only be renamed or (un)published. */
export async function updateReport(id: string, c: ReportChanges): Promise<SavedReport | null> {
  const r = await getReport(id);
  if (!r) return null;
  const common = {
    title: typeof c.title === "string" && c.title.trim() ? c.title.trim().slice(0, 200) : r.title,
    published: c.published === undefined ? r.published : c.published === true,
    updatedAt: new Date().toISOString(),
  };
  if (!isStudioReport(r)) return persist({ ...r, ...common });
  return persist({
    ...r,
    ...common,
    template: isTemplate(c.template) ? c.template : r.template,
    agency: AGENCIES.includes(c.agency as Agency) ? (c.agency as Agency) : r.agency,
    details: c.details === undefined ? r.details : coerceDetails(c.details),
    edits: c.edits === undefined ? r.edits : coerceEdits(c.edits),
    semrush: c.semrush === undefined ? r.semrush : c.semrush === null ? null : await getFill(dataOwner(r)),
    // A project whose audit is gone has nothing newer to offer, so the report keeps the one it has.
    audit: c.audit === undefined ? r.audit : c.audit === null ? null : ((await latestAudit(r.projectId)) ?? r.audit),
  });
}

/** Delete a report with its source, its client link and any data uploaded to it alone. */
export async function deleteReport(id: string): Promise<void> {
  if (!ID_RE.test(id)) return;
  const r = await readJson<SavedReport>(reportPath(id));
  const old = r && !isStudioReport(r) ? ((await readJson<Array<{ id: string }>>(oldDataIndex(id))) ?? []) : [];
  await deleteJson([
    reportPath(id),
    ...(r?.shareId ? [sharePath(r.shareId)] : []),
    ...(r && isStudioReport(r) ? [sourcePath(id)] : []),
    ...(old.length ? [oldDataIndex(id), ...old.map((d) => `pitch/reports/${id}/data/${d.id}.json`)] : []),
  ]);
  if (r && isStudioReport(r) && !r.projectId) await deleteOwnerData(`report-${id}`);
  await writeJson(INDEX_PATH, (await readIndex()).filter((x) => x.id !== id));
}
