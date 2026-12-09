# SEO & GEO Proposal Pitching — AI Implementation Guide for `ai-brand-mention`

> **Purpose:** Complete design, data, and engineering specification to upgrade the existing Proposal Pitching report (`src/components/pitch/PitchReport.tsx`, `/report`, `src/lib/pitch/*`, `src/app/api/pitch/*`) into a full **SEO + GEO Growth Proposal** for both **Heads on Pillows (`hop`)** and **Artemis Digital (`artemis`)**.

---

## 1. Reference Package Inventory (`docs/proposal-pitching-spec/`)

Everything needed to understand the exact visual target, CSS tokens, HTML structure, and JSON data contract is stored in this folder:

| Path | What It Contains |
| :--- | :--- |
| `output/v2/*.pdf` & `*.html` | **Target Visual Blueprint (V2 — Recommended):** 9-page 4-Act Sales Proposal for both **Heads on Pillows** and **Artemis Digital**. |
| `output/*.pdf` & `*.html` | **V1 Comparison Reference:** 8-page thematic sequence (`GEO → SEO → Forecast → Technical`) for both brands. |
| `templates/proposal-base.css` | Shared token-driven A4 layout, typography, heatmap, uniform KPI grid, charts, and print CSS. |
| `templates/proposal-v2.css` | V2 Proposal-First layer: Page 1 Executive Brief, 3 Narrative Pillars, 4-Step active Act Stepper, Part Opener Banners, compact single-page Priority Technical Audit (Page 4), and 4-Workstream Action Timeline (Page 9). |
| `templates/build-proposal-v2.mjs` | Complete HTML + SVG chart + data-binding reference implementation (V2 9-page layout). |
| `templates/build-proposal.mjs` | Complete HTML + SVG chart + data-binding reference implementation (V1 8-page layout). |
| `brands/heads-on-pillows/` | Official HOP tokens (`tokens.css`, `tokens.json`), `proposal-theme.css`, and Poppins fonts. |
| `brands/artemis-digital/` | Official Artemis tokens (`tokens.css`, `tokens.json`), updated soft-rounded `proposal-theme.css`, Archivo fonts, and official Logos. |
| `schema/proposal-data.schema.json` | Strict JSON Schema (Draft 2020-12) covering every field for V1 & V2. |
| `data/trek-indonesia.sample.json` | Mathematically consistent mock dataset (`Trek Indonesia`) demonstrating all invariants. |
| `data/trek-indonesia.v2-addon.json` | V2 narrative pillars, 4-part chapter map, topic execution pillars, and 4-track parallel action timeline. |
| `design-system-components/` | `ProposalBlocks.md` + 5 modular component specs (`CompetitorRanking`, `KeywordRankMatrix`, `TrafficTopicOpportunity`, `TrafficGrowthForecast`, `TechnicalAuditMatrix`) with `README.md` & `preview.html`. |

You can regenerate the static reference HTML/PDFs anytime from inside `docs/proposal-pitching-spec/` with:

```bash
node templates/build-proposal-v2.mjs --all --pdf
```

---

## 2. Target Document Flow — V2 4-Act Sales Proposal (9 A4 Pages)

Non-technical sales reps and clients previously read the old report as an "extended GEO snapshot / audit" rather than a **commercial Proposal**. V2 explicitly separates the report into **4 Sales Acts**, with a running 4-step active stepper on Pages 2–9 (`01 · Audit & Overview` › `02 · Opportunities & Gaps` › `03 · Projected Results` › `04 · Action Timeline`) and tinted `PART 01`–`PART 04` opener banners:

| Page | Act / Chapter | Key Sections & Visual Blocks | Commercial Goal |
| :--- | :--- | :--- | :--- |
| **1** | **Executive Proposal Brief** | Brand Hero Banner · **3 Narrative Pillars** (*Here’s where you are* / *Here’s what we can help you do* / *Here’s what success looks like*) · Uniform 4-Card KPI Strip · *"Why act now"* Callout · 4-Part Chapter Map | Pitch the entire commercial story in 10 seconds before diving into data. |
| **2** | **Part 01 · Audit & Overview** *(pp. 2–4)* | `PART 01` Banner · AI Visibility Score Bars · Share of Voice Donut · Compact Visibility by Engine (Client + Top 3) | Establish current AI Search presence across ChatGPT & Google AI Overview. |
| **3** | **Part 01 · Audit & Overview** | **Competitor Ranking in AI Search** (redesigned with favicons, engine mention chips, Listed-first badge, AI Mention Opportunity callout) · **Brand vs Non-Brand Organic Traffic Benchmark** | Show both AI mention deficit and organic non-brand traffic gap vs competitors. |
| **4** | **Part 01 · Audit & Overview** *(Bridge to Opportunities)* | Dedicated standalone **Technical Website Audit by Priority**: Health Gauge (`0–100`) + 4 Severity Counters (`P1 Critical` / `P2 High` / `P3 Medium` / `Passed`) · P1 Critical 2-Column Action Cards · Compact P2/P3 Priority Table (`SEO` / `GEO` / `SEO + GEO` / `GEO + UX` tags) · 4-Column Verified Passed Strip | Clean bridge between *Audit* and *Opportunities* — replaces dense prose with scannable priorities. |
| **5** | **Part 02 · Opportunities & Gaps** *(pp. 5–7)* | `PART 02` Banner · Prompt & Model Coverage Gaps (with real brand & engine favicons) · Where AI Gets Its Answers (with domain favicons) · 3 Priority GEO Opportunities | Show exact buyer prompts where the brand is missing and domains AI cites. |
| **6** | **Part 02 · Opportunities & Gaps** | **Buyer Keyword Ranking Matrix (Google SEO)**: highlighted buyer keyword tags + color-coded Intent pills (`Transactional`, `Package`, `Commercial`, `Local`) + Search Volume + 4-row grid-aligned competitor headers with favicons + color-coded Top-10 heatmap · 3 SEO Quick-Win Opportunity Cards | Expose high-conversion Google Page-1 keywords captured by competitors today. |
| **7** | **Part 02 · Opportunities & Gaps** | **Non-Brand Topic Architecture**: 100% Priority Topic Allocation Bar · Priority Topic Hubs Table (Priority badge, Hub Path, Representative Keywords + Volumes, Cluster Volume, Site Density %) · 3 Topic Execution Pillars (*How we turn topic demand into direct bookings*) | Map balanced topic clusters and non-brand growth headroom across the site. |
| **8** | **Part 03 · Projected Results** *(p. 8)* | `PART 03` Banner · Uniform 3-Milestone Strip (`Current` → `Month 6` → `Month 12`) · **12-Month Stacked Organic SEO + AI Search GEO SVG Chart** (with right-aligned dashed Current Baseline line) · Transparent CTR Formula Table (`Volume × Scope × Top 5–10 CTR`) · Commercial Impact Callout | Prove realistic 6–12 month traffic and enquiry ROI. |
| **9** | **Part 04 · Action Timeline** *(p. 9)* | `PART 04` Banner · **4-Workstream Parallel 12-Month Action Timeline** (`Technical & AI Entity`, `SEO & Topic Hubs`, `GEO & AI Citations`, `CRO & Measurement` × `Month 1`, `Months 2–3`, `Months 4–6`, `Months 7–12`) · 4 Milestone Checkpoints (`M1`, `M3`, `M6`, `M12`) · Brand Deal-Closing CTA Band · Methodology Footnote | Present a complete multi-action delivery roadmap (not just technical fixes) and close next steps. |

*(Optional enhancement: expose a **Layout Mode** toggle in `/report` (`Proposal V2 · 4-Act` default vs `Classic V1 · 8-Page`) right beside the existing `Heads On Pillows` / `Artemis Digital` branding toggle in `src/app/report/page.tsx`.)*

---

## 3. Codebase Mapping — Exact Files to Extend in `ai-brand-mention`

### 3.1 Types & Data Adapter
- **`src/lib/pitch/types.ts`** — Extend `PitchDetail` with strongly typed optional sections (matching `docs/proposal-pitching-spec/schema/proposal-data.schema.json`):
  1. Enhance `KeywordRankings`:
     - Add per-keyword metadata: `keywordMeta?: Array<{ keyword: string; volume: number | null; intent: "Transactional" | "Commercial" | "Package" | "Local" }>` and `insights?: Array<{ title: string; body: string }>`.
  2. Enhance `TechAuditCheck`:
     - Add `priority?: "P1" | "P2" | "P3" | "passed"` and `impact?: "SEO + GEO" | "GEO" | "SEO" | "GEO + UX"`.
     - Retain backward compatibility with legacy `status: "good" | "warn" | "bad" | "info"` (`bad -> P1`, `warn -> P2`, `info -> P3`, `good -> passed`).
  3. Add `TrafficAndTopics` (`baseline`, `marketBenchmark[]`, `topicClusters[]`, `topicExecutionPillars[]`).
  4. Add `TrafficForecast` (`baselineMonthly`, `assumptions`, `months[12]`, `commercialImpact`).
  5. Add `ProposalPlan` (`pillars[3]`, `workstreamTimeline: { phases[4], tracks[4], milestones[4] }`).
- **`src/lib/pitch/adapter.ts`** — Pass the new fields (`trafficAndTopics`, `forecast`, `proposalPlan`) through `PitchInput` → `buildPitchDetail()`, with deterministic fallback builders when optional fields are absent so older saved runs still render cleanly.

### 3.2 Backend Data Generation & API Routes
- **`src/app/api/pitch/keyword-rankings/route.ts`**:
  - Keep existing SerpApi Top-10 scan (`serpOrganic`).
  - Enrich keywords with **Search Volume** (pull from SE Ranking `src/lib/seranking/*` or Keyword Data provider when available; allow manual override/import from project keywords) and **Buyer Intent** (`Transactional` / `Package` / `Commercial` / `Local` via lightweight classification).
  - Return the top 5 competitors alongside the target brand so `PitchReport` can render the 6-column head-to-head heatmap matrix directly.
- **`src/lib/pitch/techAudit.ts` & `src/app/api/pitch/tech-audit/route.ts`**:
  - Update Claude's JSON prompt to classify every check with:
    - `priority`: `"P1"` (Critical blocker), `"P2"` (High priority), `"P3"` (Medium optimization), or `"passed"` (Verified foundation)
    - `impact`: `"SEO + GEO"` | `"GEO"` | `"SEO"` | `"GEO + UX"`
    - Concise `finding` (max 1–2 sentences) and concrete `recommendation` / `fix` (max 1–2 sentences).
  - Enforce strict sort order: `P1 → P2 → P3`, and keep `passed` separate for the 4-column green footer strip on Page 4.
- **NEW Route: `src/app/api/pitch/traffic-topics/route.ts`**:
  - Combines SE Ranking domain/competitor metrics (`src/lib/seranking/*`) and/or user-supplied keyword research with LLM clustering to produce:
    - **Brand vs Non-Brand organic traffic benchmark** (client vs competitors + market average)
    - **3–5 Priority Topic Clusters** (`P1 · Core`, `P1 · High AOV`, `P2 · Growth`, `P3 · Expand`) with representative keywords, monthly search volumes, and **100% total site allocation** (`sum(allocationPct) === 100`).
- **NEW Helper: `src/lib/pitch/forecast.ts`**:
  - Deterministic, auditable traffic forecast engine (NEVER let an LLM invent forecast numbers arbitrarily):
    - `Projected M12 SEO = totalAddressableDemand × (targetTop10CoveragePct / 100) × (blendedCtrPct / 100)` (using conservative Top 5–10 CTR tiers, e.g. Pos 1–3: 10–14%, Pos 4–6: 5–7%, Pos 7–10: 2–3.5%, blended ~4.5–5.5%).
    - `Projected M12 AI Search (GEO)` modeled conservatively as incremental capture from tracked buyer prompt demand.
    - Generates a smooth 12-month ramp curve (`months[0..11]` with `{ label, organic, aiSearch }`) and commercial estimate (`month12Enquiries = round(m12Total × enquiryConversionRatePct / 100)`).
- **`src/app/api/pitch/report-copy/route.ts`**:
  - Extend GPT/Claude proposal prose generation to also output (grounded strictly in computed facts):
    - 3 Executive Narrative Pillars (`Here's where you are`, `Here's what we can help you do`, `Here's what success looks like`)
    - 3 SEO Keyword Opportunity cards
    - 3 Topic Execution Pillars
    - 4-Workstream Parallel 12-Month Action Timeline (`Technical & AI Entity`, `SEO & Topic Hubs`, `GEO & AI Citations`, `CRO & Measurement`) + 4 Milestone Checkpoints (`M1`, `M3`, `M6`, `M12`).

### 3.3 UI Components, Styling & Print PDF (`src/components/pitch/`)
- **`src/lib/pitch/themes.ts`**:
  - Align both brand themes strictly with our verified reference tokens:
    - **Heads on Pillows (`hop`):** Primary `#2E18CB` (`#2E17CA`), Secondary `#8411EB`, soft pillow radii (`20px` outer cards, `12px` panels/metric cards/callouts, `8px` chips/heatmap cells, `9999px` pills/favicons), **zero shadows**, crisp `#E3E0F5` borders.
    - **Artemis Digital (`artemis`):** Primary `#FF3600` / `#E1451D`, WCAG AA accent text `#C63C18`, Black `#010101`, reversed brand gradient header & CTA (`linear-gradient(60deg, #010101 0%, #A32300 38%, #FF3600 78%)`), **UNIFORM SOFT ROUNDED CORNERS** (`14px` outer hero/cards, `12px` metric cards/panels/callouts/tables, `8px` chips/heatmap cells, `9999px` pills/favicons), delicate `#E6E4E2` hairline borders + subtle soft shadow (`0 1px 3px rgba(17,17,17,0.045)`).
    - **CRITICAL:** Do NOT use sharp `0px` corners on Artemis Digital — match the soft-rounded PDF reference aesthetic uniformly across every card, callout, metric card, chart container, and table!
- **`src/components/pitch/PitchReport.tsx`** (recommend splitting into clean modular components under `src/components/pitch/sections/`):
  - `ProposalCoverPage.tsx` (Page 1: Hero + 3 Narrative Pillars + Uniform 4-KPI Strip + Why Act Now + Chapter Map)
  - `ActStepperHeader.tsx` & `PartOpenerBanner.tsx` (Pages 2–9 navigation chrome)
  - `GeoSnapshotSection.tsx` & `CompetitorRankingCard.tsx` (Pages 2–3: Visibility, SOV, Engine breakdown, redesigned Competitor Ranking with favicons & engine mention chips)
  - `TechnicalAuditPage.tsx` (Page 4: standalone priority audit with Gauge + Severity counters + P1 2-col cards + P2/P3 table + 4-col Passed strip)
  - `PromptGapsSection.tsx` (Page 5: Gaps + Citation sources + 3 GEO actions)
  - `KeywordRankMatrixCard.tsx` (Page 6: Buyer keyword heatmap with highlighted keywords, intent pills, 4-row grid-aligned favicon headers, 3 opportunity cards)
  - `TrafficTopicsSection.tsx` (Pages 3 & 7: Brand vs Non-Brand stacked bars + 100% Topic Allocation bar + Priority Topic Hubs table + 3 execution pillars)
  - `TrafficForecastPage.tsx` (Page 8: Uniform 3-milestone cards + SVG stacked Organic/AI chart + CTR formula + Commercial Impact)
  - `ActionTimelinePage.tsx` (Page 9: 4-Workstream × 4-Phase parallel timeline + 4 checkpoints + Brand CTA + Methodology)
- **`src/app/(dashboard)/proposal-pitching/page.tsx` & `src/components/pitch/ProjectsView.tsx`**:
  - Add UI controls in the Proposal Pitching workflow to trigger / configure the new analysis stages (Traffic & Topic Clusters, Forecast CTR assumptions, Enhanced Priority Tech Audit, Proposal Plan copy) and store them in the run payload (`PitchInput`) passed to `/report`.

---

## 4. Non-Negotiable Visual & Layout Standards (Lessons Verified in PDF Renders)

Every item below was refined through visual inspection of rendered PDFs — **preserve all of them exactly**:

1. **Uniform, Baseline-Aligned Metric Cards (`.kpi-grid`, `.kpi-grid--3`, `.baseline-grid`):**
   - ALL sibling cards in a row MUST have identical background, border, uniform padding (`12px 13px`), and fixed 3-row CSS Grid tracks (`grid-template-rows: 24px 28px 1fr`).
   - Do NOT make the 4th card dark/inverted differently from cards 1–3; keep all 4 cards visually consistent so numbers and multi-line captions (e.g., `"100% branded dependency (9 total)"`) sit on identical horizontal baselines.
2. **Real Brand Logos / Favicons Everywhere:**
   - Use `<BrandMark />` (Google favicon service `https://www.google.com/s2/favicons?domain=...&sz=64` + resolved domain) inside circular `50%` crisp frames for **every** client, competitor, and cited source across Competitor Ranking, Prompt Gaps, Citation Sources, Keyword Matrix headers, and Organic Traffic Benchmark.
   - Use real AI engine icons (`/icons/providers/chatgpt.png`, `/icons/providers/google.svg`) for ChatGPT and Google AI Overview.
3. **Keyword Matrix Formatting:**
   - Highlight every buyer keyword inside a subtle bordered + accent-underlined tag (`.matrix-kw-name`).
   - Display color-coded WCAG-AA Intent pills directly underneath:
     - `Transactional` (emerald), `Package` (violet on HOP / terracotta on Artemis), `Commercial` (ocean blue), `Local` (amber).
   - Align competitor column headers on a strict 4-row CSS Grid (`rank chip` / `favicon` / `brand name` / `top-10 · avg`) so headers stay perfectly level regardless of name wrapping.
4. **No Overlapping Chart Labels or Wrapping Badges:**
   - On the 12-Month Forecast SVG chart, right-align the dashed `"Current baseline"` label (`text-anchor="end"` near the right axis) so it never collides with low early-month curve points (M1–M3).
   - Apply `white-space: nowrap` on engine chips (`.engine-chip`), impact badges (`.impact-tag`: `SEO + GEO`, `GEO + UX`), and headline stat values (`~42 / mo`).
   - On Page 1 `.pillar-card`, reserve explicit grid track height for 2-line titles (`grid-template-rows: 16px 34px 36px 1fr`) so pillar titles never touch the stat pill.
5. **Exact Print / PDF Pagination:**
   - Each page renders cleanly inside A4 (`210mm × 297mm`) with `-webkit-print-color-adjust: exact; print-color-adjust: exact;` and `break-after: page;`.
   - Page 4 (Technical Website Audit) must fit cleanly on a single A4 page with its footer intact even with 2× P1 cards + 4× P2/P3 rows + 4× Passed items.
6. **Data Invariants:**
   - `sum(top6.sovPct) + othersSharePct === 100.0%` (±0.1%)
   - `sum(allBrands.listedFirst) <= promptCount`
   - `sum(topicClusters.allocationPct) === 100%`
   - `sum(topicClusters.monthlyVolume) === baseline.totalAddressableDemand`
   - Never fabricate audit findings or competitor numbers outside real run outputs / explicit mock mode.

---

## 5. Recommended Implementation Order (Phased)

1. **Phase 1 — Data Types, Schema & Deterministic Math:**
   - Update `src/lib/pitch/types.ts` and `src/lib/pitch/adapter.ts`.
   - Create `src/lib/pitch/forecast.ts` with unit-tested deterministic CTR & ramp-curve calculations.
2. **Phase 2 — Backend Enrichment & AI Prompts:**
   - Upgrade `src/lib/pitch/techAudit.ts` (`priority` + `impact` + concise finding/fix).
   - Upgrade `src/app/api/pitch/keyword-rankings/route.ts` (volume + buyer intent + top-5 competitors).
   - Add `src/app/api/pitch/traffic-topics/route.ts` (SE Ranking / AI brand vs non-brand benchmark & topic clusters).
   - Extend `src/app/api/pitch/report-copy/route.ts` (V2 narrative pillars, opportunities, 4-workstream timeline).
3. **Phase 3 — Modular PitchReport V2 UI & Print CSS:**
   - Update `src/lib/pitch/themes.ts` (soft uniform radii for Artemis Digital, exact HOP tokens).
   - Build modular page components in `src/components/pitch/sections/` referencing `docs/proposal-pitching-spec/templates/proposal-base.css`, `proposal-v2.css`, and `build-proposal-v2.mjs` pixel-for-pixel.
   - Wire V2 layout (plus optional V1 toggle) into `src/app/report/page.tsx` and `src/components/pitch/PitchReport.tsx`.
4. **Phase 4 — Dashboard Workflow Integration & Print QA:**
   - Update `src/app/(dashboard)/proposal-pitching/page.tsx` & `ProjectsView.tsx` to run/configure the new sections (with graceful fallback when SE Ranking / optional data isn't configured).
   - Verify `npm run lint`, `npm run build`, and Save-as-PDF A4 pagination for both `Heads On Pillows` and `Artemis Digital`.

---

## 6. Starter Prompt for AI Coding Agent

Copy and paste this prompt when starting implementation in this repository:

> Read `docs/proposal-pitching-spec/IMPLEMENTATION_GUIDE.md`, `docs/proposal-pitching-spec/design-system-components/ProposalBlocks.md`, `docs/proposal-pitching-spec/schema/proposal-data.schema.json`, and inspect the reference templates (`docs/proposal-pitching-spec/templates/build-proposal-v2.mjs`, `proposal-base.css`, `proposal-v2.css`, and both brand themes under `docs/proposal-pitching-spec/brands/`).
>
> Upgrade the Proposal Pitching feature in this Next.js app (`src/lib/pitch/*`, `src/app/api/pitch/*`, `src/components/pitch/PitchReport.tsx`, `src/app/report/page.tsx`, and `src/app/(dashboard)/proposal-pitching/page.tsx`) to implement the **V2 9-page 4-Act SEO & GEO Growth Proposal** for both **Heads on Pillows** and **Artemis Digital** following the phased plan in `IMPLEMENTATION_GUIDE.md`. Preserve backward compatibility with existing saved runs, enforce every visual/print rule in Section 4 (uniform baseline-aligned metric cards, soft rounded 12–14px cards for Artemis Digital, real brand favicons, highlighted buyer keywords + intent pills, standalone Page 4 priority tech audit, Page 9 4-workstream parallel timeline), and verify `npm run lint` and `npm run build`.
