# PRD: Profound-parity Competitive Analysis for RankInAI

Status: Draft
Owner: Product
Date: 2026-01-06

## Summary
Build a Profound-level competitive analysis experience inside RankInAI. The target outcome is a multi-platform, competitor-aware, time-series-rich analytics suite with prompt-level intelligence, coverage gaps, and driver attribution. This PRD defines scope, requirements, data needs, and milestones to reach parity and set up differentiation.

## Goals
- Provide multi-platform competitive benchmarks with visibility, share of voice, average position, sentiment, and citations.
- Add time-series trends and deltas for all core metrics.
- Deliver a prompt library with ranking, coverage, and performance filters.
- Surface coverage gaps via prompt x platform matrix and topic clusters.
- Explain performance shifts with drivers (sources, entities, topics, citations).

## Non-goals
- Full redesign of onboarding or company setup flows.
- Additional AI model providers beyond OpenAI, Gemini, and Perplexity (Phase 1 scope).
- Query Fanouts, Prompt Volumes, Personas/Regions segmentation, Agent Analytics, and GA4 attribution (Phase 2+).
- Enterprise reporting or scheduled email delivery (optional Phase 2).

## Users and Use Cases
- Growth/marketing leads: benchmark vs competitors, find gaps, plan content.
- Product/PR teams: see which sources and mentions drive visibility.
- Analysts: export data and track trend deltas across platforms.

Primary workflows:
- "How do we compare to competitors across AI platforms?"
- "Which prompts and topics are we winning or losing on?"
- "What sources and citations are driving our visibility?"
- "Where are the biggest gaps and quickest wins?"

## Current State (from RankInAI UI)
- Visibility page: single-brand SOV stats, competitor list, topic clusters, geo rankings.
- Platforms page: single-brand, limited platforms (often only one populated).
- Citations page: sources list with mention status and share.
- Prompts page: prompt list with metrics (limited coverage and taxonomy).

## Current Implementation Inventory (Deep Dive)
### Data model (Prisma)
- Company, Competitor, Prompt, Simulation, SimulationRun, ShareOfVoice, GeoRanking.
- CitationSource and Citation models with mention status, share of voice, deltas.

### Backend services and capabilities
- Prompt generation via OpenAI (categories, intent, persona).
- Simulation pipeline (OpenAI + Gemini), mention analysis, sentiment, competitor mentions.
- Citation processing: domain normalization, media type, share of voice ranking, deltas, mention checking.
- Market analysis (AI-estimated baseline metrics).
- Geo ranking (AI-estimated competitive share by geography).
- Analytics endpoints: SOV, SOV history, competitor comparison (windowed, fixed list), prompt metrics, topic metrics, platform metrics, citations list.

### Frontend screens and features
- Dashboard: SOV snapshot, latest simulations, run batch simulations.
- Visibility: SOV summary, competitor list, topics, geo rankings, CSV export.
- Prompts: prompt list + filters, run simulation, expanded prompt responses.
- Platforms: platform summary cards and CSV export.
- Citations: source leaderboard, mention checking, response list.

### Operational constraints
- Simulations run in-process (no queue orchestration yet).
- No daily rollups or materialized metrics for time series.
- Multi-platform coverage depends on provider integration and model configs.
- Perplexity provider integration is implemented; coverage depends on model config and API keys.

## Target Providers (Phase 1)
- OpenAI (ChatGPT), Gemini, Perplexity.
- Unified response schema: answer + citations + sentiment + ranking analysis.
- Provider-specific model mapping and rate limit handling.

Model IDs (V1):
- OpenAI default (pinned): gpt-4.1-2025-04-14.
- OpenAI unpinned: gpt-4.1.
- OpenAI cost tier: gpt-4.1-mini.
- Gemini default: gemini-2.5-pro.
- Gemini cost tier: gemini-2.5-flash-lite.
- Perplexity default: sonar-pro.
- Perplexity cost tier: sonar.
- Perplexity research: sonar-deep-research.
- Perplexity reasoning: sonar-reasoning-pro.

## Decisions Locked (V1)
- Providers: OpenAI, Gemini, Perplexity.
- Competitor cohort: fixed list per company (manual or curated, no auto-refresh in V1).
- Simulation cadence: hybrid (daily light + weekly full).
- Prompt taxonomy: category + intent + persona.
- Topics: Brand Hub keywords (one per line), 5 prompts per topic.
- Geo rankings remain separate; Region becomes a future overlay filter once sampling is reliable.

## Competitive Benchmark (Profound)
Profound provides:
- Market view heatmap (competitor x platform) with ranks and deltas.
- Platform-level time-series for visibility, share of voice, average position, sentiment, citations.
- Prompt library with categories, metrics, and rankings.
- Coverage matrix (prompt x platform) to expose gaps.
- Drivers and citations panels that explain movement.

## Data Foundations (available signals)
Existing RankInAI endpoints and signals:
- /analytics/company/:id/sov and /sov/history (share of voice and trends).
- /analytics/company/:id/platforms (platform metrics).
- /analytics/company/:id/prompts (prompt metrics).
- /analytics/company/:id/topics (topic metrics).
- /analytics/company/:id/citations (citations list).
- simulation, prompt, and citation pipelines already exist.

Observed API payloads (from pasted calls) indicate:
- companyScores[] per platform with:
  - visibilityScore, shareOfVoice, averagePosition
  - visibilityRank, shareOfVoiceRank
  - previous period values
- companyScores[] lists including multiple companies per platform (leaderboards).
- time-series arrays with date and platform scores per day.

Implication: We can build heatmaps, leaderboards, and time-series from existing or near-term data models, provided we resolve ID-to-label mappings (platform IDs, topic/cluster IDs).

## Achieved vs Missing (Gap Map)
### Brand hub and setup
Achieved:
- Company profile, competitor list, keywords in analyzedData.
- Brand Hub UI with edit flow and change history.
Missing:
- Topic clustering governance and brand-term enforcement.

### Market view and competition
Achieved:
- Competitor list and share-of-voice metrics per company.
- Competitor mention rollup (company vs competitors).
Missing:
- Competitor x platform heatmap, ranks, and deltas.
- Competitor leaderboards per platform and per topic.

### Platform trends
Achieved:
- Platform summary with current metrics.
Missing:
- Time-series trends (visibility, SOV, avg position, sentiment, citations).
- Multi-platform comparison in a single view.

### Prompt intelligence
Achieved:
- Prompt library, category filter, simulation details.
- Fixed-competitor analysis captured per response, with mention chips in prompt responses.
Missing:
- Prompt taxonomy (intent/persona), ranking, deltas, platform filters.
- Prompt x platform coverage matrix and gap flags.
- Prompt collections and run history.

### Citations and drivers
Achieved:
- Citation sources leaderboard, deltas, mention checking.
Missing:
- Citation trends over time, platform-level citation share.
- Driver attribution for visibility change (sources, entities, topics).

### Reporting and exports
Achieved:
- CSV exports for prompts/platforms/citations.
Missing:
- Market view and trend exports, unified report snapshots.

## Scope and Requirements (Parity MVP)

### 0) Brand Hub and Topic Setup
Purpose: centralize brand inputs that drive prompts, topics, and competitor context.
Requirements:
- Brand profile: about, value prop, product lines, target customers.
- Competitor list (fixed for V1) + important keywords.
- Keywords act as topics (one per line) and drive prompt generation (5 prompts per topic).
- Brand terms: preferred naming, banned terms (optional V1).
- Topic cluster setup: group keywords into tracked topics.
- Edit flow with change history (simple audit log).
Data needs:
- Store in Company.analyzedData or a new BrandProfile entity.
Acceptance:
- Users can edit brand inputs and topic clusters without re-onboarding.

### 0.5) Simulation Metadata and Data Quality
Purpose: interpret citations and retrieval reliability.
Requirements:
- Persist in Simulation.responseMetadata:
  - citationsPresent (boolean)
  - citationsCount (number)
  - retrievalMode: none | citations_present | unknown
  - retrievalProvider (openai | gemini | perplexity | unknown)
- UI filter: show runs with citations only.
- Data-quality note: citations are only reliable when citationsPresent is true.
Acceptance:
- Citations filter works on Prompts and Citations views.
- Each simulation row shows a retrieval badge.

### 0.6) Prompt Collections and Run Management (V1 Light)
Purpose: organize prompts and understand run history.
Requirements:
- Prompt collections or tags (e.g., "High intent", "Competitor comparison").
- Run history list using SimulationRun (date, status, models, counts).
- Triggered run action from prompt list and collection views.
Acceptance:
- Users can tag prompts and filter by collection.
- Run history shows last 10 runs and their status.

### 1) Market View (Competitive Heatmap)
Purpose: Instant competitive comparison across platforms.
Requirements:
- Heatmap grid: platforms (columns) x competitor set (rows).
- Cells show visibilityScore and shareOfVoice with deltas.
- Sorting by visibilityRank/shareOfVoiceRank.
- Filters: time range, platform set, competitor set, topic/cluster.
- Export CSV for heatmap view.
Data needs:
- companyScores per platform and competitor set.
- Platform ID-to-label mapping.
UI notes:
- Hover tooltips with current/previous metrics.

Acceptance:
- Heatmap renders from companyScores data.
- Rank and delta are visible per cell.

### 2) Platform Trends (Time-Series)
Purpose: Trend visibility and compare platforms.
Requirements:
- Time-series charts per platform for:
  - visibilityScore
  - shareOfVoice
  - averagePosition
  - sentimentScore
  - citationShare (optional if data exists)
- Toggle metrics and compare platforms.
- Date range selector and granularity (daily, weekly).
Data needs:
- Daily rollups by platform and competitor set.
UI notes:
- Summary delta cards for selected period.

Acceptance:
- Chart supports at least 30-day daily data.
- Deltas vs previous period visible in summary.

### 3) Prompt Intelligence Library
Purpose: Competitive performance at prompt level.
Requirements:
- Prompt list with filters: category, intent, persona, platform, competitor.
- Metrics per prompt: visibility, mentions, avg position, platforms, last run.
- Rank prompts by visibility or position.
- Drill-down to prompt detail: responses, citations, competitors mentioned.
Data needs:
- Prompt metadata (category/intent/persona).
- Prompt x platform metrics.
UI notes:
- Bulk select prompts for re-run or export.

Acceptance:
- Prompt list supports pagination and search.
- Prompt detail shows latest responses and citations.

### 4) Coverage Matrix (Prompt x Platform)
Purpose: Identify gaps and wins at a glance.
Requirements:
- Matrix of prompts (rows) by platforms (columns).
- Cell shows visibilityScore or mention rate.
- Sort/cluster by topic or intent.
- Flag "missing data" vs "not mentioned."
Data needs:
- Prompt x platform metrics from simulations.
UI notes:
- Toggle between visibility and avg position.

Acceptance:
- Matrix uses prompt metrics and platform breakdowns.
- Filters align with Prompt Library.

### 5) Drivers and Citations
Purpose: Explain "why" the metrics moved.
Requirements:
- Drivers panel: top sources, entities, topics impacting visibility.
- Citation leaderboard by domain and media type (owned/earned/social).
- Share of voice by citation source with rank and delta.
- Link citations to prompts and platforms.
Data needs:
- Citation rollups by platform and prompt.
- Entity extraction for driver attribution (Phase 1 can start with sources).

Acceptance:
- Citation leaderboards match source SOV data.
- Drivers view shows at least top 10 sources with deltas.

### 6) Opportunities (Citation Gaps)
Purpose: surface pages cited by AI that do not mention the brand.
Requirements:
- Opportunity list: citation sources with mentionStatus = UNDETECTED.
- Sort by citationCount and shareOfVoice.
- Suggested action: "Get mentioned" with page metadata.
Acceptance:
- Opportunities list shows top 25 sources with UNDETECTED status.

### 7) Exports and Reporting
Purpose: Make analysis portable.
Requirements:
- CSV export for heatmap, platforms, prompts, citations.
- Snapshot PDF (optional Phase 2).

## Data Model and Metric Definitions
Core entities:
- Company, Competitor, Platform, Prompt, Topic/Cluster, Simulation, Citation

Metrics:
- visibilityScore: shareOfVoice expressed as 0-100 (or normalized index).
- shareOfVoice: % of simulations where company is mentioned.
- averagePosition: average ranking when mentioned.
- visibilityRank/shareOfVoiceRank: rank within competitor set for platform.
- sentimentScore: % positive mentions (platform or prompt level).
- citationShare: % of citations by source/domain.
- delta: current vs previous period.

Metric glossary (V1):
- mentionRate: % of simulations where the company is mentioned.
- averagePosition: mean of recommendationPosition only when mentioned.
- visibilityScore: index derived from shareOfVoice (defaults to shareOfVoice * 100).
- citationsPresent: boolean based on extracted citations.
- retrievalMode: inferred (citations_present) when citationsPresent is true.

Data requirements:
- Platform ID to label mapping.
- Topic/cluster ID to label mapping.
- Company set per competitive cohort.
- Time-series rollups (daily).
- Source classification (owned/earned/social).

## Data Pipeline and Aggregations (Proposed)
Ingestion flow:
1) Company analysis -> competitors -> prompt generation.
2) Simulations per prompt x platform -> response capture.
3) Mention/sentiment analysis -> citation extraction.
4) Aggregations for SOV and trend metrics.

Proposed rollup tables or materialized views:
- company_platform_daily (companyId, platform, date, visibilityScore, shareOfVoice, avgPosition, sentimentScore, citationShare)
- company_competitor_platform_daily (companyId, competitorId, platform, date, visibilityScore, shareOfVoice, avgPosition)
- prompt_platform_daily (promptId, platform, date, visibilityScore, shareOfVoice, avgPosition)
- topic_platform_daily (topicId, platform, date, visibilityScore, shareOfVoice, avgPosition)
- citation_source_daily (companyId, sourceId, platform, date, citationCount, shareOfVoice)

Computation rules:
- visibilityScore = shareOfVoice * 100 (unless a weighted index is defined).
- avgPosition = mean of recommendationPosition when mentioned.
- sentimentScore = positive / (positive + neutral + negative).
- deltas = current period minus previous period of equal length.

## Simulation Cadence (V1 Recommendation)
Objective: balance trend freshness with cost.
- Daily light run: top 20 prompts per company across 3 providers.
- Weekly full run: all active prompts across 3 providers.
- Triggered run: on prompt edits or competitor changes (run top 10 prompts).
Rationale:
- Daily trend lines exist for the most business-critical prompts.
- Weekly full runs preserve broad coverage for heatmaps and matrices.
- Triggered runs keep the analysis responsive without full reruns.
Defaults (can be tuned per plan):
- Top prompts selected by visibility impact or by manual pinning.

## API Requirements (Proposed)
- GET /analytics/company/:id/market-view?platforms=&competitors=&days=
- GET /analytics/company/:id/platform-trends?platforms=&days=&metric=
- GET /analytics/company/:id/prompt-library?filters...
- GET /analytics/company/:id/coverage-matrix?platforms=&topic=
- GET /analytics/company/:id/drivers?platform=&days=
- GET /analytics/company/:id/citations/summary?days=
- GET /analytics/company/:id/competitors/trends?platforms=&days=
- GET /analytics/company/:id/prompts/:promptId/detail
- GET /analytics/company/:id/opportunities?limit=
- GET /simulations/company/:id/runs?limit=
- GET /companies/:id/brand-hub
- PUT /companies/:id/brand-hub
- PATCH /prompts/:id (tags/collections)

Existing endpoints can be extended where possible.

## UX and Navigation
- New "Market View" tab next to Visibility/Prompts/Platforms/Citations.
- Platform Trends embedded in Platforms page as expandable sections.
- Prompt Library as primary list with drill-down.
- Coverage Matrix accessible from Prompts and Platforms.
- Drivers panel in Visibility overview and platform detail.
- Brand Hub entry in main navigation (setup + topic clustering).
- Opportunities tab within Citations or Visibility.

## Success Metrics
- 2x increase in time spent in analytics views.
- >60% of active customers export data monthly.
- 30% reduction in "why did this change" support questions.

## Milestones
Phase 1 (Parity spine, 4-6 weeks):
- Market View heatmap + platform trends.
- Prompt library v1 + coverage matrix.
- Citation leaderboard + drivers v1.
- Opportunities v1 (citation gaps).

Phase 2 (Action layer, 2-4 weeks):
- Opportunity scoring (lift x effort).
- Recommendations (content gaps, advanced citation gaps).
- Alerts for competitive shifts.

Phase 3 (Moat, ongoing):
- Response quality scoring.
- Impact simulation and forecasting.
- Workflow integrations (tasks/briefs).

## Risks and Dependencies
- Data volume and simulation costs per platform.
- Mapping unknown IDs to platform and topic labels.
- Sentiment accuracy and citation extraction quality.
- Competitor list quality and cadence of updates.
- Provider-specific rate limits and latency (OpenAI, Gemini, Perplexity).

## Open Questions
None for V1 scope. Remaining items are Phase 2+ decisions.

## Appendix: Source Artifacts
- Profound benchmark screenshots: profound_new/*
- Current RankInAI screenshots: rank_in_ai_status/*
- API payloads: companyScores with current/previous metrics and time-series.
