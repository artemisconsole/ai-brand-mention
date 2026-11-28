import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isMvpMode, MVP_PATH, PREVIEW_COOKIE, previewKey } from "./lib/appMode";

/**
 * In production (MVP) mode, only the ChatGPT Mentions section is reachable: any other page request is redirected
 * to it. The full dashboard can be unlocked on the same domain with ?full=<PREVIEW_KEY>, which stores a cookie;
 * requests carrying that cookie skip the redirect. API routes, static assets and Next internals are excluded by
 * the matcher and the file-extension check, so data calls and assets keep working.
 * In preview/development mode this is a no-op and every route stays available.
 */
export function proxy(request: NextRequest) {
  if (!isMvpMode()) return NextResponse.next();

  const key = previewKey();
  if (key) {
    // ?full=<key> unlocks (stores the cookie); ?full=anything-else locks again. Then the URL is cleaned.
    const param = request.nextUrl.searchParams.get("full");
    if (param !== null) {
      const clean = request.nextUrl.clone();
      clean.searchParams.delete("full");
      const res = NextResponse.redirect(clean);
      if (param === key) res.cookies.set(PREVIEW_COOKIE, key, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
      else res.cookies.delete(PREVIEW_COOKIE);
      return res;
    }
    if (request.cookies.get(PREVIEW_COOKIE)?.value === key) return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (pathname === MVP_PATH || pathname.startsWith(`${MVP_PATH}/`)) return NextResponse.next();

  // Never redirect static files (fonts, images, etc. served from /public). They have a file extension in the
  // last path segment; page routes don't. Redirecting them would hand back HTML instead of the asset.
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
