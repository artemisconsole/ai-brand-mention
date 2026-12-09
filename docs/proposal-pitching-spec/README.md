# SEO & GEO Growth Proposal Pitching System

> **Start Here (AI Implementation Blueprint):** Read [`IMPLEMENTATION_GUIDE.md`](./IMPLEMENTATION_GUIDE.md) for the complete mapping to `ai-brand-mention`'s Next.js codebase (`src/lib/pitch/*`, `src/app/api/pitch/*`, `src/components/pitch/PitchReport.tsx`, `/report`).

Multi-brand, token-driven proposal generator & Design System specification built for **Heads on Pillows** and **Artemis Digital**.

## What Is Included

```
seo-geo-proposal-system/
├── output/
│   ├── Heads_on_Pillows_SEO_GEO_Proposal_Trek_Indonesia.pdf    # V1: 8-page A4 PDF (Poppins, soft pillow geometry)
│   ├── Heads_on_Pillows_SEO_GEO_Proposal_Trek_Indonesia.html   # V1 Standalone HTML source
│   ├── Artemis_Digital_SEO_GEO_Proposal_Trek_Indonesia.pdf     # V1: 8-page A4 PDF (Archivo, soft rounded PDF aesthetic)
│   ├── Artemis_Digital_SEO_GEO_Proposal_Trek_Indonesia.html    # V1 Standalone HTML source
│   └── v2/
│       ├── Heads_on_Pillows_Proposal_V2_Trek_Indonesia.pdf     # V2: 9-page 4-Act Sales Proposal PDF (HOP)
│       ├── Heads_on_Pillows_Proposal_V2_Trek_Indonesia.html    # V2 Standalone HTML source (HOP)
│       ├── Artemis_Digital_Proposal_V2_Trek_Indonesia.pdf      # V2: 9-page 4-Act Sales Proposal PDF (Artemis)
│       └── Artemis_Digital_Proposal_V2_Trek_Indonesia.html     # V2 Standalone HTML source (Artemis)
├── schema/
│   └── proposal-data.schema.json                               # Strict JSON Schema for AI data pipelines
├── data/
│   ├── trek-indonesia.sample.json                              # Mathematically verified sample client dataset
│   └── trek-indonesia.v2-addon.json                            # V2 executive narrative, chapter map & 4-track timeline
├── brands/
│   ├── heads-on-pillows/                                       # Official HOP tokens.css + fonts + proposal-theme.css
│   └── artemis-digital/                                        # Official Artemis tokens.css + fonts + logos + proposal-theme.css
├── templates/
│   ├── proposal-base.css                                       # Shared A4 token-driven layout & print CSS
│   ├── proposal-v2.css                                         # V2 Proposal-First 4-Act layout, stepper & timeline CSS
│   ├── build-proposal.mjs                                      # V1 zero-dependency Node.js HTML + PDF generator
│   └── build-proposal-v2.mjs                                   # V2 zero-dependency Node.js HTML + PDF generator
└── design-system-components/                                   # Drop-in manifestVersion 3 specs for AI learning
    ├── ProposalBlocks.md                                       # Master AI authoring & token mapping specification
    ├── manifest-snippet.json                                   # Snippet to register the 5 new blocks in manifest.json
    └── components/                                             # README.md + @dsCard preview.html for each block
        ├── CompetitorRanking/
        ├── KeywordRankMatrix/
        ├── TrafficTopicOpportunity/
        ├── TrafficGrowthForecast/
        └── TechnicalAuditMatrix/
```

## Quickstart — Generate Proposals for Any New Client

1. Ask your AI workflow (ChatGPT / Claude / Gemini / n8n) to output client audit data conforming strictly to `schema/proposal-data.schema.json` and save it as `data/<client-slug>.json`.
2. Run one command from this directory (requires Node.js 18+ and Chrome or Edge installed):

```powershell
# V1 (8-page GEO -> SEO -> Forecast -> Technical layout)
node templates/build-proposal.mjs --all --data data/trek-indonesia.sample.json --pdf

# V2 (9-page 4-Act Proposal-First layout: Audit -> Opportunities -> Results -> Multi-Workstream Timeline)
node templates/build-proposal-v2.mjs --all --pdf

# Or generate a single brand
node templates/build-proposal-v2.mjs --brand heads-on-pillows --pdf
node templates/build-proposal-v2.mjs --brand artemis-digital --pdf
```

## Plugging Into Your Design System (AI Learning)

- Copy the 5 folders inside `design-system-components/components/` into the `components/` directory of either `Heads on Pillows` or `Artemis Digital` Design System bundle.
- Merge `design-system-components/manifest-snippet.json` into each bundle's `manifest.json`.
- Attach `design-system-components/ProposalBlocks.md` + `schema/proposal-data.schema.json` to your AI Design / Proposal prompt so any LLM follows the exact 8-page cadence, WCAG AA contrast pairings, and brand-specific geometry automatically.
