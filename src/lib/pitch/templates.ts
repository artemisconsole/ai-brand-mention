/**
 * The report designs, in the order they are offered. To add one: write its renderer (a function like renderProposalV1
 * built from proposal/parts, or a component like PitchReport), list it here, and add it to ReportCanvas. Text editing,
 * brands, added data, client links and PDF then work for it.
 */

export const TEMPLATES = [
  { id: "geo", name: "GEO snapshot", hint: "AI visibility only", title: "GEO visibility snapshot", a4: false },
  { id: "v2", name: "Proposal · 4-Act", hint: "Audit, opportunities, results, timeline", title: "SEO & GEO growth proposal", a4: true },
  { id: "v1", name: "Proposal · Thematic", hint: "GEO, SEO, forecast, audit, roadmap", title: "SEO & GEO growth proposal", a4: true },
] as const;

export type TemplateId = (typeof TEMPLATES)[number]["id"];
export const isTemplate = (v: unknown): v is TemplateId => TEMPLATES.some((t) => t.id === v);
export const templateOf = (id: TemplateId) => TEMPLATES.find((t) => t.id === id)!;

/** A report's name until someone changes it. Clients see it as the page title and the PDF's file name. */
export const defaultTitle = (client: string, id: TemplateId) => `${client}: ${templateOf(id).title}`;
