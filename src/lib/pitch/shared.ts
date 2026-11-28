// Pitch names shared across the report (ported from seo-console so the AI visibility report matches the agency's
// client-facing pitch exactly). No server imports here.
export type Engine = "chatgpt" | "google_ai";
export const ENGINES: readonly Engine[] = ["chatgpt", "google_ai"];
export const ENGINE_LABEL: Record<Engine, string> = { chatgpt: "ChatGPT", google_ai: "Google AI Overview" };

/** The two agency looks of a pitch report. */
export type Agency = "artemis" | "hop";
export const AGENCIES: readonly Agency[] = ["artemis", "hop"];
