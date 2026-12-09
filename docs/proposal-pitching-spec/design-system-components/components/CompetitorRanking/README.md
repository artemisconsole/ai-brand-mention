# CompetitorRanking

AI Search competitor leaderboard showing how often each brand is recommended across ChatGPT and Google AI Overview, highlighting the client's rank gap and immediate AI mention opportunity.

## Anatomy

1. **Card header + rank badge** (`You rank #N of M`).
2. **Six-column tabular layout** (`tabular-nums`):
   - `#` — Rank badge (`--p-primary` solid on client row, subtle fill on Top 3).
   - `Brand & Category` — Real brand favicon (`.brand-icon`) + brand name + muted category subtitle (`Global Operator`, `Direct Competitor`, `Local Specialist`) or `You` pill.
   - `AI Visibility` — Inline horizontal bar (0–100%) + bold percentage.
   - `ChatGPT · Google AI` — Compact non-wrapping chips pairing real ChatGPT & Google AI favicons with `X/10` counts.
   - `SOV` — Share of total mentions across all prompts.
   - `Listed 1st` — Number of times AI recommended the brand first (`7×`, `–`).
3. **AI Mention Opportunity strip** — Bottom callout quantifying the commercial upside of climbing into the Top 3.

## Token & Brand Rules

- **Heads on Pillows**: `20px` card radius, pill rank badges (`9999px`), blue client row tint (`#eeebfc`), blue progress bar (`#2e18cb`).
- **Artemis Digital**: `14px` card radius with delicate `1px solid #e6e4e2` hairline + subtle soft shadow, pill rank badges (`9999px`), warm client row tint (`#fff5f2`), orange progress bar (`#e1451d`).
- **Do**: Keep `GPT X/10` and `GAI X/10` chips `white-space: nowrap` so every row stays uniform height.
- **Don't**: Drop the opportunity footer strip — raw tables without a gap takeaway underperform in pitching decks.

## Data Binding

Reads `geoSnapshot.competitors[]` and `geoSnapshot.competitorOpportunityNote` from `schema/proposal-data.schema.json`.
