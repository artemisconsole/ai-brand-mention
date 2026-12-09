# TrafficGrowthForecast

Visualises projected 6–12 month monthly traffic growth split across **Organic Search (SEO)** and **AI Search (GEO)**, paired with transparent CTR formula assumptions (`Search Volume × Coverage Scope × Achievable Top 5–10 CTR`) and indicative commercial impact.

## Anatomy

1. **3-Card Milestone Strip**: `Current Baseline (M0)` · `6-Month Milestone (M6)` · `12-Month Run Rate (M12)` (accented).
2. **Dual-Channel Stacked SVG Chart**:
   - Bottom curve + shaded area: **Organic Search (SEO)** (`#2e18cb` for HOP; `#000000` for Artemis).
   - Stacked top ribbon + curve: **AI Search (GEO)** (`#8411eb` for HOP; `#e1451d` for Artemis).
   - Dashed red baseline line positioned with its label on the right-middle open area (never overlapping M1–M3).
   - Vertical M6 milestone rule with badge + right-side direct end labels (`Total`, `AI`, `SEO`).
   - 3 phase annotations beneath the chart (`Months 1–3`, `Months 4–6`, `Months 7–12`).
3. **Bottom 2-Column Credibility Panel**:
   - Left: Explicit formula callout + CTR position tier table (`Top 1–3`, `Pos 4–5`, `Pos 6–10`, `Blended Model`).
   - Right: Cumulative 12-month visits (Total / SEO / AI), estimated monthly booking enquiries, and conservative guardrails note.

## Data Binding

Reads `forecast` (`baselineMonthly`, `assumptions`, `months[12]`, `commercialImpact`) from `schema/proposal-data.schema.json`.
