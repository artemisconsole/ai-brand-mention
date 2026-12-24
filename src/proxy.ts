import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isMvpMode, MVP_PATH } from "./lib/appMode";
import { isCron, SESSION_COOKIE, signedIn } from "./lib/teamAuth";

/** Open to everyone: the client's report link, signing in, and files from /public (they have an extension). */
const isPublic = (path: string) => path.startsWith("/r/") || path === "/login" || path === "/api/session" || (!path.startsWith("/api/") && /\.[^/]+$/.test(path));
const CRON_PATHS = ["/api/tracking/run", "/api/brand/run", "/api/seranking/sync"];

/**
 * Two checks before any page or API route:
 *  1. The team password, once TEAM_PASSWORD is set. Pages go to /login; API calls get a 401.
 *  2. In production (MVP) mode only the pitching section is reachable; any other page goes there.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isPublic(pathname)) return NextResponse.next();

  const authorization = request.headers.get("authorization");
  if (!signedIn(request.cookies.get(SESSION_COOKIE)?.value, authorization) && !(CRON_PATHS.includes(pathname) && isCron(authorization))) {
    if (pathname.startsWith("/api/")) return Response.json({ error: "Sign in with the team password first." }, { status: 401 });
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(login);
  }

  if (!isMvpMode() || pathname.startsWith("/api/")) return NextResponse.next();
  const kept = [MVP_PATH, "/report"].some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (kept) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = MVP_PATH;
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except Next internals and common metadata files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
