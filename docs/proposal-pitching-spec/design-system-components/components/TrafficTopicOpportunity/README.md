# TrafficTopicOpportunity

Combines two linked commercial cards on one A4 page:
1. **Organic Traffic Split (Branded vs Non-Branded Market Benchmark)** — Stacked horizontal bar chart comparing client organic visits against direct local competitors and OTAs, paired with a 2×2 current baseline scorecard (`Branded Share`, `Non-Brand Visits/mo`, `Keywords Ranked`, `Addressable Demand`).
2. **Priority Non-Brand Topic Clusters & Site Allocation** — Proportional 100% segmented volume bar + priority-ranked topic table pairing each hub URL, 3–4 representative keywords with individual monthly search volumes, cluster volume/keyword count, and recommended site content share (%).

## Usage Rules

- **Do**: Ensure `sum(topicClusters.allocationPct) === 100%` so the client sees a balanced, disciplined content architecture rather than an unstructured keyword dump.
- **Do**: Display both total traffic AND `% non-brand` beside each competitor bar so brand-dependent prospects immediately understand how rivals acquire net-new customers.
- **Don't**: List more than 4 representative keyword chips per topic row on print A4; roll the rest into the `KW Count` total (`38 KWs`).

## Data Binding

Reads `trafficAndTopics` (`baseline`, `marketBenchmark[]`, `topicClusters[]`) from `schema/proposal-data.schema.json`.
