import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isMvpMode, MVP_PATH } from "./lib/appMode";

/**
 * In production (MVP) mode, only the ChatGPT Mentions section is reachable: any other page request is
 * redirected to it, so the rest of the dashboard is hidden end to end, not just in the nav. API routes,
 * static assets and Next internals are excluded by the matcher below, so data calls keep working.
 * In preview/development mode this is a no-op and every route stays available.
 */
export function proxy(request: NextRequest) {
  if (!isMvpMode()) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (pathname === MVP_PATH || pathname.startsWith(`${MVP_PATH}/`)) return NextResponse.next();
  // The standalone report page (opened in its own tab from a run) stays reachable in MVP mode too.
  if (pathname === "/report" || pathname.startsWith("/report/")) return NextResponse.next();
  // Shared Studio reports: the public link and its /embed view are what clients open, so they must resolve here.
  if (pathname.startsWith("/r/")) return NextResponse.next();

  // Never redirect static files (fonts, images, etc. served from /public). They have a file extension in the
  // last path segment; page routes don't. Redirecting them would hand back HTML instead of the asset — which
  // breaks, for example, the PDF export fetching /fonts/*.ttf at runtime.
  if (/\.[^/]+$/.test(pathname)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = MVP_PATH;
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  // Run on page navigations only: skip API routes, Next internals and common metadata files.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
