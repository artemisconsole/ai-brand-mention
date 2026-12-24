import type { NextRequest } from "next/server";
import { fillFromFiles } from "@/lib/pitch/semrush/claude";
import { getExtras, isOwner, listFiles, loadFiles, oneSource, saveFill, updateFiles } from "@/lib/pitch/semrush/storage";
import type { ClientInfo } from "@/lib/pitch/semrush/types";
import { UserError } from "@/lib/userError";

/** Turn a project's or report's files into report sections. POST { client, focus?, apiKey? } → { fill, files } */
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest, { params }: { params: Promise<{ owner: string }> }) {
  const { owner } = await params;
  if (!isOwner(owner)) return Response.json({ error: "Unknown project or report." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { client?: Partial<Record<keyof ClientInfo, unknown>>; focus?: unknown; apiKey?: unknown } | null;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const client: ClientInfo = {
    name: text(body?.client?.name, 120),
    domain: text(body?.client?.domain, 200),
    industry: text(body?.client?.industry, 200),
    market: text(body?.client?.market, 200),
    competitors: Array.isArray(body?.client?.competitors) ? body.client.competitors.map((c) => text(c, 120)).filter(Boolean).slice(0, 20) : [],
  };
  if (!client.name || !client.domain) return Response.json({ error: "Add the client's name and website first, so Claude knows which keywords are theirs." }, { status: 400 });
  try {
    const source = oneSource(await loadFiles(owner));
    const extras = source.fetched ? await getExtras(owner) : {};
    const { fill, files, keywords } = await fillFromFiles(source.files, client, text(body?.focus, 600), text(body?.apiKey, 300) || undefined, new Date().toISOString(), extras);
    await Promise.all([saveFill(owner, fill, keywords), updateFiles(owner, files)]);
    return Response.json({ fill, files: await listFiles(owner) });
  } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
