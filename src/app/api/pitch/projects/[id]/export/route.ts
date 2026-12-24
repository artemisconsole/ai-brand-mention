import type { NextRequest } from "next/server";
import { readJob, viewOf } from "@/lib/pitch/auto/job";
import { geoFile, keywordsFile, rankingsFile, trafficFile } from "@/lib/pitch/exportForSkill";
import { getProject } from "@/lib/pitch/projects";
import { listRuns } from "@/lib/pitch/runs";
import { getFill, getKeywords } from "@/lib/pitch/semrush/storage";

/**
 * A project's results for the Claude Code edition.
 * GET → { project, job, files: { geo, keywords, traffic, rankings } }; a file is null when the project hasn't got it.
 */
export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: "Project not found" }, { status: 404 });
  const owner = `project-${id}`;
  const [runs, fill, keywords, job] = await Promise.all([listRuns(id), getFill(owner), getKeywords(owner), readJob(id)]);
  const { url, domain, brandName, category, competitors, locations, markets, prompts } = project;
  return Response.json({
    project: { id, url, domain, brandName, category, competitors, locations, markets: markets ?? [], prompts },
    job: job && viewOf(job),
    files: { geo: runs[0] ? geoFile(runs[0].input) : null, keywords: fill && keywordsFile(keywords, fill), traffic: fill && trafficFile(fill), rankings: fill && rankingsFile(fill) },
  });
}
