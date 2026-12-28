import type { NextRequest } from "next/server";
import { deleteAudit } from "@/lib/pitch/auditStorage";
import { deleteProject, getProject } from "@/lib/pitch/projects";
import { deleteOwnerData } from "@/lib/pitch/semrush/storage";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getProject(id);
  return project ? Response.json(project) : Response.json({ error: "Project not found" }, { status: 404 });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await deleteProject(id);
  await Promise.all([deleteOwnerData(`project-${id}`), deleteAudit(id)]);
  return Response.json({ ok: true });
}
