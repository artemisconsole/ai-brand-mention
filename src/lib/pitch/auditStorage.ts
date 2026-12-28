/** The latest website audit of a project. SERVER ONLY. */

import { deleteJson, readJson, writeJson } from "../blobJson";
import type { AuditRun } from "./techAudit";

const path = (projectId: string) => `pitch/audits/${projectId}.json`;
const isId = (id: string) => /^[A-Za-z0-9_]{4,60}$/.test(id);

export const getAudit = async (projectId: string) => (isId(projectId) ? readJson<AuditRun>(path(projectId)) : null);
export const saveAudit = (projectId: string, run: AuditRun) => writeJson(path(projectId), run);
export const deleteAudit = async (projectId: string) => {
  if (isId(projectId)) await deleteJson([path(projectId)]);
};
