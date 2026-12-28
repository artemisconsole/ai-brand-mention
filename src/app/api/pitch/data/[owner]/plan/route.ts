import type { NextRequest } from "next/server";
import { getProject } from "@/lib/pitch/projects";
import { listRuns } from "@/lib/pitch/runs";
import { FillError } from "@/lib/pitch/semrush/claude";
import { coercePlan, databaseFor } from "@/lib/pitch/semrush/guide";
import { makePlan } from "@/lib/pitch/semrush/plan";
import { getPlan, savePlan } from "@/lib/pitch/semrush/storage";

/**
 * What to look up in Semrush for a project ("project-<id>").
 *  GET                        → { plan } (null while there is none)
 *  POST { database?, apiKey? } Claude suggests one, for that country if given → { plan }
 *  PUT { plan }               what the person changed → { plan }
 */
export const runtime = "nodejs";
export const maxDuration = 300;

type Ctx = { params: Promise<{ owner: string }> };
const projectOf = async (ctx: Ctx) => {
  const { owner } = await ctx.params;
  const project = owner.startsWith("project-") ? await getProject(owner.slice("project-".length)) : null;
  return { owner, project };
};
const unknown = () => Response.json({ error: "This project no longer exists." }, { status: 404 });

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { owner, project } = await projectOf(ctx);
  return project ? Response.json({ plan: await getPlan(owner) }) : unknown();
}

export async function POST(req: NextRequest, ctx: Ctx) {
  const { owner, project } = await projectOf(ctx);
  if (!project) return unknown();
  if (!project.url && !project.domain) return Response.json({ error: "Add the client's website in “Edit setup” first." }, { status: 400 });
  const body = (await req.json().catch(() => null)) as { database?: unknown; apiKey?: unknown } | null;
  try {
    const database = typeof body?.database === "string" ? databaseFor(body.database) : "";
    const plan = await makePlan(project, (await listRuns(project.id))[0], database, typeof body?.apiKey === "string" ? body.apiKey.slice(0, 300) : undefined);
    await savePlan(owner, plan);
    return Response.json({ plan });
  } catch (e) {
    if (e instanceof FillError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  const { owner, project } = await projectOf(ctx);
  if (!project) return unknown();
  const body = (await req.json().catch(() => null)) as { plan?: unknown } | null;
  if (!body?.plan) return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  const plan = coercePlan(body.plan, project.url || project.domain || "");
  await savePlan(owner, plan);
  return Response.json({ plan });
}
