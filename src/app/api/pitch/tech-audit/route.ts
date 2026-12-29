import { after, type NextRequest } from "next/server";
import { AuditError } from "@/lib/audit/types";
import { getAudit, saveAudit } from "@/lib/pitch/auditStorage";
import { getProject } from "@/lib/pitch/projects";
import { runTechAudit } from "@/lib/pitch/techAudit";

/**
 * Website audits.
 *  GET ?project=<id> → { audit } the project's latest, or null; with &part=proposal only what a report shows of it, as
 *    { proposal, finishedAt }
 *  POST { url, projectId?, anthropicKey?, pageSpeedKey? } → one JSON object per line: { pages, found } while it reads the
 *    site, then { audit } or { error }. With a project, the audit is kept there.
 */
export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams;
  const audit = await getAudit(query.get("project") ?? "");
  return Response.json({ audit: audit && query.get("part") === "proposal" ? { proposal: audit.proposal, finishedAt: audit.site.finishedAt } : audit });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Record<"url" | "projectId" | "anthropicKey" | "pageSpeedKey", unknown> | null;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const url = text(body?.url, 2000);
  if (!url) return Response.json({ error: "Add the website's address first." }, { status: 400 });
  const project = body?.projectId ? await getProject(text(body.projectId, 60)) : null;

  // The audit runs on its own and the response only follows it, so closing the tab doesn't stop it.
  let send: (line: object) => void = () => {};
  let last = 0;
  const job = runTechAudit(url, {
    anthropicKey: text(body?.anthropicKey, 300) || undefined,
    pageSpeedKey: text(body?.pageSpeedKey, 300) || undefined,
    onProgress: (pages, found) => {
      if (Date.now() - last < 500) return;
      last = Date.now();
      send({ pages, found });
    },
  }).then(
    async (audit) => {
      if (project) await saveAudit(project.id, audit);
      return { audit };
    },
    (e: unknown) => {
      if (!(e instanceof AuditError)) console.error("tech-audit", e);
      return { error: e instanceof AuditError ? e.message : "The audit stopped because of an unexpected error. Try again." };
    },
  );
  after(() => job);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      send = (line) => controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      const result = await job.catch(() => ({ error: "The audit is done but couldn't be saved. Try again." }));
      try {
        send(result);
        controller.close();
      } catch {
        // The tab was closed; the audit is on the project.
      }
    },
    cancel() {
      send = () => {};
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
