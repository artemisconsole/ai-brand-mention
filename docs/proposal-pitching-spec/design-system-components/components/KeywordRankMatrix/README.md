# KeywordRankMatrix

Head-to-head Google organic Top-10 ranking heatmap comparing the client (`You`) against top 5 organic competitors across 5–10 high-converting service keywords, enhanced with **Search Volume** and **Buyer Intent** per row.

## Anatomy

1. **Header + missed-keyword badge** (`9 of 10 buyer keywords missed`).
2. **Grid-aligned column headers** (`grid-template-rows: 22px 18px 22px 12px`):
   - `Keyword & Intent` + `Vol/mo`.
   - `You` column: solid primary brand badge + real brand favicon + site name + computed `ranked/N · avg #X.X`.
   - `#1`–`#5` competitor columns: dashed border badge + real brand favicon + site name + computed `ranked/N · avg #X.X`.
3. **Highlighted Buyer Keywords & Colour-Coded Intent Pills**:
   - Each keyword sits inside a bordered, bottom-accented highlight box (`.matrix-kw-name`) staying cleanly on one line.
   - Semantic WCAG-AA intent pills: `Transactional` (emerald green), `Package` (violet on HOP / terracotta on Artemis), `Commercial` (ocean blue), `Local` (warm amber).
4. **5-tier colour-coded heatmap cells**:
   - `#1` (`--p-heat-1-bg` / `--p-heat-1-ink`)
   - `#2–3` (`--p-heat-2-bg` / `--p-heat-2-ink`)
   - `#4–6` (`--p-heat-3-bg` / `--p-heat-3-ink`)
   - `#7–10` (`--p-heat-4-bg` / `--p-heat-4-ink`)
   - `–` Not in Top 10 (`--p-heat-miss-bg` with hairline border)
5. **Legend & missed-demand footer** — Displays all 5 swatches on the left and total missed monthly search volume on the right.

## Contrast & Brand Adaptation

| Tier | Heads on Pillows | Artemis Digital |
| --- | --- | --- |
| `#1` | `#2e18cb` fill · `#ffffff` text (9.9:1) | `#e1451d` fill · `#ffffff` bold text (matching PDF reference) |
| `#2–3` | `#6a54e8` fill · `#ffffff` text (5.5:1) | `#141414` fill · `#ffffff` text (18.4:1) |
| `#4–6` | `#b9aef6` fill · `#111111` text (9.3:1) | `#f4a48f` fill · `#000000` text (9.4:1) |
| `#7–10` | `#ece9fc` fill · `#2e18cb` text (8.3:1) | `#ebebeb` fill · `#1a1a1a` text (14:1) |
| `–` | `#ffffff` fill · `#e3e0f5` border | `#ffffff` fill · `#d9d9d9` border |

## Data Binding

Reads `keywordMatrix` from `schema/proposal-data.schema.json`. Always compute `rankedCount`, `avgPos` and `missedVol` dynamically from `rows`.
