/** What the app adds to the generated proposal stylesheet (proposalCss.ts, which is never edited by hand). */

/**
 * The generated CSS was written for a page of its own and styles html, body and :root. Here it shares the page with a
 * toolbar or the Studio, so those rules move to the wrapper.
 */
export const scoped = (css: string) => css.replace(/html, body/g, ".proposal-root").replace(/:root(, \[data-theme="light"\])?/g, ".proposal-root");

export const PAGE_CSS = `
/* A page is one A4 sheet, but grows rather than cut off text that doesn't fit. In print it then runs on to a next sheet. */
.page { height: auto; min-height: 297mm; overflow: visible; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
/* Set by fitPages on a page that is only slightly too long: its text shrinks until it fits the sheet. */
.page[data-fit] > * { zoom: var(--fit); }
@media print {
  .kpi-card, .pillar-card, .audit-item, .audit-compact-item, .opp-item, .hbar-row, .roadmap-card, .cta-band, .phase-box, .page tr { break-inside: avoid; }
  .proposal-root { background: #fff; }
}

/* Long brand names wrap to two lines instead of being cut. */
.hbar-label, .stack-name { white-space: normal; }
.hbar-name { min-width: 0; line-height: 1.15; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.hbar-label .you-badge { flex-shrink: 0; }
.brand-icon { flex-shrink: 0; }

/* Studio only: a section that still needs data. */
.needs-data { display: flex; flex-direction: column; gap: 4px; width: 100%; padding: 18px; border: 1.5px dashed #9ca3af; border-radius: 10px; background: #fafafa; color: #374151; font: inherit; text-align: left; cursor: pointer; }
.needs-data strong { font-size: 12px; }
.needs-data span { font-size: 10.5px; color: #6b7280; }
.page:has(> .needs-data):not(:has(> .card)) { min-height: 0; }
.needs-data:hover { border-color: #111; background: #fff; }
`;
