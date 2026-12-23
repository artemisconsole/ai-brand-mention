import type { NextRequest } from "next/server";
import { listReports } from "@/lib/report-builder/storage";

/** Studio reports, newest first; ?projectId= for one project's. New ones come from /from-run and /import. */
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return Response.json(await listReports(req.nextUrl.searchParams.get("projectId") || undefined));
}
