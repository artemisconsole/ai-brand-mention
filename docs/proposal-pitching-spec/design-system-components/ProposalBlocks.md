# Proposal Blocks — AI Design System Specification (v2)

This guide teaches AI design tools (Claude Design, Antigravity, Figma AI, or automated HTML-to-PDF pipelines) how to generate consistent, brand-faithful **SEO & GEO Growth Proposals** for **Heads on Pillows** and **Artemis Digital** from a single JSON payload (`schema/proposal-data.schema.json`).

---

## 1. Document Architecture — Two Supported Layouts (V2 Recommended & V1 Classic)

Always output explicit A4 containers (`210mm × 297mm`, `padding: 12.5mm 14mm 11mm 14mm`, `break-after: page`). Never allow tables or audit cards to split unpredictably across pages.

### V2 · 9-Page 4-Act Sales Proposal (Recommended for Sales Pitching)

Designed so non-technical sales reps and clients immediately recognise a **growth proposal** (not just an audit). Every page from 2–9 carries a fixed 4-step progress stepper (`01 · Audit & Overview` → `02 · Opportunities & Gaps` → `03 · Projected Results` → `04 · Action Timeline`), and each act opens with a tinted `PART 01`–`PART 04` banner.

| Page | Act / Chapter | Core Blocks | Pitch Narrative |
| --- | --- | --- | --- |
| **1** | Executive Proposal Brief | Brand Hero Banner · 3 Narrative Pillars (*Here's where you are / What we can help you do / What success looks like*) · Uniform 4-KPI Strip · "Why act now" Callout · 4-Part Chapter Map | Pitch the entire commercial case in 10 seconds before showing raw charts. |
| **2** | **Part 01 · Audit & Overview** *(pp. 2–4)* | Part 01 Banner · AI Visibility Score · Share of Voice Donut · Compact Visibility by Engine | Establish AI Search baseline across ChatGPT & Google AI Overview. |
| **3** | **Part 01 · Audit & Overview** | **CompetitorRanking** (real favicons + engine chips) · Brand vs Non-Brand Organic Traffic Benchmark | Compare both AI mentions and organic traffic split against key competitors. |
| **4** | **Part 01 · Audit & Overview** *(Bridge to Opportunities)* | Standalone **TechnicalAuditMatrix** — Score Gauge + 4 Severity Counters · P1 Critical 2-Col Cards · Compact P2/P3 Priority Table (`SEO`/`GEO`/`SEO + GEO`/`GEO + UX` tags) · 4-Col Passed Strip | Dedicated priority audit page bridging *Where you are* → *What we fix first*. |
| **5** | **Part 02 · Opportunities & Gaps** *(pp. 5–7)* | Part 02 Banner · AI Prompt Coverage Gaps · Where AI Gets Its Answers · 3 Priority GEO Actions | Pinpoint exact missing buyer prompts and third-party sources AI cites. |
| **6** | **Part 02 · Opportunities & Gaps** | **KeywordRankMatrix** (highlighted keywords + colour-coded intent pills + real favicons + heatmap) · 3 SEO Quick-Win Cards | Expose high-intent Google Page-1 opportunities where competitors win today. |
| **7** | **Part 02 · Opportunities & Gaps** | **TrafficTopicOpportunity** — 100% Priority Topic Allocation Bar · 5 Regional Topic Hubs (145 KWs / 38,000 vol/mo) · 3 Topic Execution Pillars | Show exact topic architecture to capture non-branded commercial demand. |
| **8** | **Part 03 · Projected Results** *(p. 8)* | Part 03 Banner · Uniform 3-Milestone Strip · 12-Month Stacked Organic + AI SVG Chart · Transparent CTR Formula & Commercial Impact | Show *"Here's what success looks like"* at 6 & 12 months (`Volume × Scope × Top 5–10 CTR + AI`). |
| **9** | **Part 04 · Action Timeline** *(p. 9)* | Part 04 Banner · **4-Workstream Parallel 12-Month Timeline** (*Technical & AI Entity*, *SEO & Topic Hubs*, *GEO & AI Citations*, *CRO & Measurement* × 4 Phases) · 4 Checkpoints (`M1/M3/M6/M12`) · Brand CTA Band · Methodology | Show coordinated multi-workstream delivery and close the next-step meeting. |

### V1 · 8-Page Classic Thematic Layout (GEO → SEO → Forecast → Technical)

| Page | Section | Core Blocks | Pitch Narrative |
| --- | --- | --- | --- |
| **1** | Executive AI & Search Visibility | Brand Header Banner · Uniform Grid-Aligned 4-KPI Strip · Strategic Takeaway · Visibility Score Bars · Share of Voice Donut | Establish current baseline and total upside at a glance (GEO Part 1). |
| **2** | 01 · GEO Competitive Landscape | Visibility by Engine (ChatGPT vs Google AI favicons) · **CompetitorRanking** (real brand favicons + engine chips) | Show exact brand mention deficit vs competitors + Top-3 AI opportunity (GEO Part 2). |
| **3** | 02 · GEO Prompt Gaps & AI Citations | Query Coverage Gaps (real brand & engine favicons) · Where AI Gets Its Answers (with domain favicons) · 3 Priority GEO Opportunities | Pinpoint exact missing buyer prompts and the domains AI trusts (GEO Part 3). |
| **4** | 03 · SEO Keyword Rankings | **KeywordRankMatrix** (highlighted keywords + colour-coded intent pills + real favicons + heatmap) · 3-Column Opportunity Takeaways | Transition cleanly into Google SEO and expose page-1 gaps vs competitors (SEO Part 1). |
| **5** | 04 · SEO Benchmark & Topic Architecture | **TrafficTopicOpportunity** — Brand vs Non-Brand Benchmark (with favicons + uniform 2×2 tiles) · Priority Topic Clusters & Allocation | Quantify market non-brand traffic benchmark and map balanced topic hubs (SEO Part 2). |
| **6** | 05 · Traffic Growth Forecast | **TrafficGrowthForecast** — Uniform 3-Milestone Strip · 12-Month Stacked Organic + AI SVG Chart · CTR Formula & Commercial Impact | Prove conservative 6–12 month traffic ROI (`Volume × Scope × Top 5–10 CTR + AI`). |
| **7** | 06 · Technical Website Audit | **TechnicalAuditMatrix** — Readiness Score Gauge + Severity Chips · P1 Critical & P2 High 2-Column Issue Cards | Replace long prose with scannable Priority · Impact · Finding · Fix cards. |
| **8** | 07 · Roadmap & Next Steps | P3 Medium Cards · Compact 2×2 Passed Foundations Grid · 3-Phase 90-Day Roadmap · Brand CTA Band · Methodology | Build trust on what already works, show clear rollout plan, close the pitch. |

---

## 1.5 Cross-Component UI Standards

1. **Section Ordering**: Always complete all **GEO** pages (Pages 1–3) before starting **SEO** pages (Pages 4–5), followed by combined **Forecast** (Page 6) and **Technical Audit + Roadmap** (Pages 7–8).
2. **Real Brand Logos / Favicons Everywhere**: Never use plain 2-letter text monograms when a domain favicon exists. Resolve `assets/favicons/<domain>.png` (64–128px PNG) inside crisp circular `.brand-icon` frames (`50%`) for every client, competitor, cited domain, and AI engine (`chatgpt.com`, `google.com`).
3. **Uniform, Baseline-Aligned Metric Cards**: All sibling metric cards in a row (`.kpi-grid`, `.kpi-grid--3`, `.baseline-grid`) MUST share identical surface, border, padding (`12px 13px`), and fixed 3-row CSS Grid tracks (`grid-template-rows: 24px 28px 1fr`) so (a) titles, (b) big numbers, and (c) captions align on identical horizontal baselines even when labels or captions wrap onto 2 lines.
4. **Keyword Highlight & Colour-Coded Intent Pills**: Highlight buyer keywords inside bordered/accent-underlined `.matrix-kw-name` tags (`--p-kw-bg`, `--p-kw-border`, `--p-kw-accent`) and distinguish buyer intent with semantic WCAG-AA pills (`Transactional` emerald, `Package` violet/terracotta, `Commercial` ocean blue, `Local` amber).

---

## 2. Multi-Brand Token Mapping (`--p-*`)

Build every block using semantic `--p-*` tokens so switching brands requires **zero markup changes**—only swapping `tokens.css` + `proposal-theme.css` + logo asset.

| Semantic Token | Heads on Pillows (`HOP`) | Artemis Digital | Design Rule |
| --- | --- | --- | --- |
| `--p-font` | `"Poppins"` (`400/500/600/700`) | `"Archivo"` variable (`400–800`) | Load shipped local font files; never mix families. |
| `--p-primary` | `#2e18cb` (Brand Blue) | `#e1451d` (Artemis Orange) | Primary client highlight, rank `#1`, key accents. |
| `--p-primary-text` | `#2e18cb` (9.9:1 on white) | `#c63c18` (`--accent-text`, 5.2:1) | Small accent text & links on white (WCAG AA). |
| `--p-on-primary` | `#ffffff` (9.9:1) | `#ffffff` (crisp pill/badge fill on orange) | White text on primary brand fill and rank `#1` cells. |
| `--p-secondary` | `#8411eb` (`--gradient-end`) | `#000000` (`--brand-black`) | Secondary chart series (AI Search / SEO contrast). |
| `--p-radius-card` | `20px` (soft pillow) | `14px` (soft uniform rounded card) | Uniform card radius across all top-level section cards. |
| `--p-radius-panel` | `12px` | `12px` | Uniform panel radius across all KPI cards, callouts, audit items and roadmap cards. |
| `--p-radius-chip` | `8px` | `8px` | Uniform chip radius across heatmap cells, keyword highlights and priority tags. |
| `--p-card-top-rule` | `1px solid #e3e0f5` | `1px solid #e6e4e2` | Clean delicate hairline border on all cards. |
| `--p-eyebrow-transform` | `none` (sentence case) | `none` (sentence case, matching reference PDF) | Crisp sentence-case section kickers. |
| **Shadows** | None | Subtle (`0 1px 3px rgba(17,17,17,0.045)`) | Soft card separation matching Artemis Digital PDF reference. |
| **Emoji / Exclamations** | Forbidden | Forbidden | Use crisp inline 1.8–2px SVG line icons only. |

---

## 3. Data Integrity Rules for AI Generation

When populating `proposal-data.schema.json` from raw audit outputs, enforce these invariants:

1. **Share of Voice sum**: `sum(top6.sovPct) + othersSharePct === 100.0%` (±0.1% rounding).
2. **Listed-first sum**: `sum(allBrands.listedFirst) <= promptCount`.
3. **Keyword Matrix stats**: Compute `rankedCount`, `avgPos`, and `missedVolume` directly from `keywordMatrix.rows` rather than estimating.
4. **Topic Allocation sum**: `sum(topicClusters.allocationPct) === 100%` and `sum(topicClusters.monthlyVolume) === trafficAndTopics.baseline.totalAddressableDemand`.
5. **Conservative Forecast formula**:
   - `Projected M12 SEO ≈ addressableVolume × (targetTop10CoveragePct / 100) × (blendedCtrPct / 100)`
   - Always render both **Organic Search (SEO)** and **AI Search (GEO)** series plus the horizontal dashed **Current Baseline** line.
6. **Technical Audit ordering**: Always sort issues strictly `P1 (Critical)` -> `P2 (High)` -> `P3 (Medium)`. Never mix `Passed` items into issue lists; render all `Passed` items in the compact 2×2 green grid on Page 8.
