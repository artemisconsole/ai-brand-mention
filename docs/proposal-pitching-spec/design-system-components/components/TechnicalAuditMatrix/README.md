# TechnicalAuditMatrix

Priority-first technical SEO & GEO audit pattern designed to replace dense walls of audit text with scannable decision-maker cards.

## Anatomy

1. **Executive Readiness Summary**:
   - Left: Circular score gauge (`0–100`) + status tag (`Action Required` / `Needs Work` / `Strong`).
   - Centre: 2–3 line executive synthesis of root blockers.
   - Right: 2×2 severity counter grid (`Critical P1`, `High P2`, `Medium P3`, `Passed`).
2. **Priority-Grouped Issue Cards (`P1`, `P2`, `P3`)**:
   - Header bar: Priority badge + Audit check title + right-aligned impact pill (`SEO + GEO`, `GEO`, `SEO`, `GEO + UX`).
   - 2-Column split body: **Finding** (left, max 2–3 lines) | **Recommended Fix** (right, crisp engineering action).
3. **Compact Verified Foundations Grid (`Passed`)**:
   - Collapses all healthy baseline checks into a calm 2×2 green checkmark grid so passed checks never clutter priority issues.

## Usage Rules

- **Do**: Keep every Finding and Fix under 35 words so each issue card reads in under 5 seconds.
- **Do**: Group strictly by severity (`P1` -> `P2` -> `P3`) with clear implementation horizon labels (`Month 1`, `Months 1–2`, `Months 2–3`).
- **Don't**: Mix `Good/Passed` items inline between `Critical` or `Missing` items.

## Data Binding

Reads `technicalAudit` (`score`, `statusLabel`, `summary`, `issues[]`, `passedChecks[]`) from `schema/proposal-data.schema.json`.
