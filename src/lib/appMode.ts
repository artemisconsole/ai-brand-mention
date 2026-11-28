/**
 * Two app modes decide how much of the dashboard is visible:
 *  - "production": the public MVP. Only the ChatGPT Mentions tab is shown and reachable; every other
 *    section is hidden from the nav and redirected to it (enforced in proxy.ts).
 *  - "preview" / "development": the full dashboard with every tab.
 *
 * The mode follows the Vercel deployment environment (VERCEL_ENV) so the production domain is the MVP
 * automatically and preview deployments keep everything. APP_MODE can override it when set.
 *
 * Dependency-free on purpose: this is imported by proxy.ts, which must stay light.
 */
export type AppMode = "production" | "preview" | "development";

/** The one section kept in production mode; proxy.ts redirects everything else here. */
export const MVP_PATH = "/chatgpt-mentions";

export function appMode(): AppMode {
  const override = process.env.APP_MODE?.trim().toLowerCase();
  if (override === "production" || override === "preview" || override === "development") return override;

  const env = process.env.VERCEL_ENV?.trim().toLowerCase();
  if (env === "production") return "production";
  if (env === "preview") return "preview";
  return "development";
}

/** True when only the ChatGPT Mentions MVP should be exposed. */
export function isMvpMode(): boolean {
  return appMode() === "production";
}

/** Cookie that unlocks the full dashboard on the production (MVP) domain. */
export const PREVIEW_COOKIE = "abm_full";

/** The key that unlocks the full dashboard in production, via ?full=<key>. Unset = no unlock (pure MVP). */
export function previewKey(): string | null {
  const k = process.env.PREVIEW_KEY?.trim();
  return k ? k : null;
}
