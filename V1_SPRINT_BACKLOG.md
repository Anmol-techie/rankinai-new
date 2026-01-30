# V1 Sprint Backlog (Profound Parity)

Scope: V1 parity for Market View, Platform Trends, Prompt Intelligence, Coverage Matrix, Drivers/Citations, Brand Hub, Opportunities, and simulation run management.

Assumptions:
- Providers: OpenAI, Gemini, Perplexity.
- Competitor list is fixed per company in V1.
- Cadence: daily top-20 + weekly full + triggered top-10.
- Geo rankings remain separate; Region is a future overlay filter.

## Epics and Deliverables

Epic A: Provider Integration + Simulation Metadata
- Add Perplexity provider support (API client + response parser).
- Normalize responseMetadata: citationsPresent, citationsCount, retrievalMode, retrievalProvider.
- Add retrieval badges and filters in Prompts and Citations views.
Acceptance: citations filter works and retrieval metadata is visible per simulation.

Epic B: Brand Hub + Topic Setup
- Brand Hub UI: profile, value prop, product lines, target customers.
- Competitor list management + keywords + topic clustering UI.
- Keywords act as topics (one per line, 5 prompts per topic).
- Persist brand profile and topic clusters with edit history.
Acceptance: users can edit brand inputs and topic clusters without re-onboarding.

Epic C: Market View (Heatmap)
- Backend endpoint for companyScores by platform + competitor set.
- UI heatmap with deltas, sort, filters, export.
Acceptance: heatmap renders with rank and delta per cell.

Epic D: Platform Trends
- Rollups for daily platform metrics.
- Time-series API + UI for visibility, SOV, avg position, sentiment, citations.
Acceptance: 30-day trends with deltas and platform compare.

Epic E: Prompt Intelligence + Coverage Matrix
- Prompt filters: category, intent, persona, platform, collection.
- Show competitor mentions inside prompt responses (fixed competitor list).
- Prompt x platform coverage matrix with gap flags.
Acceptance: filters and matrix work across all three providers.

Epic F: Opportunities (Citation Gaps)
- Endpoint for UNDETECTED citation sources.
- UI list with sort by share and count.
Acceptance: top 25 gaps visible with suggested action.

Epic G: Run Management
- SimulationRun tracking in batch and triggered runs.
- Run history view + status.
Acceptance: last 10 runs displayed with counts and failures.

## Sprint Plan (6 Weeks)

Sprint 1 (Foundation)
- Epic A: Perplexity integration + simulation metadata.
- Epic G: SimulationRun tracking + run history endpoint.
- Epic B: Brand Hub API + minimal UI (profile + topics + competitors).

Sprint 2 (Competitive Analytics)
- Epic C: Market View API + heatmap UI.
- Epic D: Platform rollups + trends UI.
- Add CSV exports for Market View and Trends.

Sprint 3 (Prompt and Opportunities)
- Epic E: Prompt filters + coverage matrix.
- Epic F: Opportunities list (citation gaps).
- Citations reliability filter + retrieval badges polish.

## Dependencies
- Perplexity API key and model config in backend.
- Rollup jobs or materialized views for daily trends.
- Brand Hub storage (extend Company.analyzedData or new table).

## Risks
- Provider rate limits and latency.
- Rollup cost with large prompt counts.
- Incomplete citations from non-retrieval responses.
