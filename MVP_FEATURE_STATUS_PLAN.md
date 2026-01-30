# MVP Status and Delivery Plan

This doc captures the requested features (Siddharth, 2026-01-21), what is already in the repo, and a plan to deliver the gaps.

## Current Status (Done / Partial / Not started)

### 9. MVP Dashboard
- Visibility Score: Done. Share-of-voice / visibility metrics exist in the API and UI.
  - Refs: `backend/src/routes/analytics.routes.ts`, `frontend/app/companies/[id]/analytics/page.tsx`
- Top competitors: Partial. Competitor ranking exists, but no single "top competitors" widget on the MVP dashboard.
  - Refs: `backend/src/services/competitor.service.ts`, `backend/src/services/leaderboard.service.ts`, `frontend/app/companies/[id]/leaderboard/page.tsx`
- Prompt-level results: Done. Prompt metrics table and filters exist.
  - Refs: `backend/src/routes/analytics.routes.ts`, `frontend/app/companies/[id]/prompts/page.tsx`
- Prompt detail view: Done. Expanded prompt rows show responses, citations, and mentions.
  - Refs: `frontend/app/companies/[id]/prompts/page.tsx`

### Presence Quality Classification
- Primary / Secondary / Mention / Absent: Not started (raw fields exist: mentionsCompany, recommendationPosition).
  - Refs: `backend/prisma/schema.prisma`, `backend/src/services/simulation.service.ts`
- Weighted presence scoring: Not started (current metrics are mention rate / SOV only).
  - Refs: `backend/src/routes/analytics.routes.ts`

### 11. Comparison Engine
- Win / Lose / Tie detection: Done (head-to-head logic exists).
  - Refs: `backend/src/services/leaderboard.service.ts`
- Head-to-head tables: Done (endpoint + UI).
  - Refs: `backend/src/routes/leaderboard.routes.ts`, `frontend/app/companies/[id]/leaderboard/page.tsx`

### 12. Trust Analysis Engine
- Positive / Neutral / Negative framing: Done (sentiment stored and charted).
  - Refs: `backend/src/services/simulation.service.ts`, `backend/src/routes/analytics.routes.ts`, `frontend/app/companies/[id]/analytics/page.tsx`
- Hallucination detection: Not started.
- Risk / warning extraction: Not started.

### 13. Multi-Sampling Engine
- 3-5 runs per prompt: Partial (runs per prompt supported and configurable).
  - Refs: `backend/src/routes/simulation.routes.ts`, `backend/src/services/simulation.service.ts`, `frontend/components/company-onboarding.tsx`
- Probability-based presence calculation: Partial (mention rate / SOV already computed).
  - Refs: `backend/src/routes/analytics.routes.ts`

### 14. Scoring System Upgrade
- Weighted bucket scoring: Not started (bucket metrics exist, no weighting layer).
  - Refs: `backend/src/services/prompt.service.ts`, `backend/src/routes/analytics.routes.ts`
- Stability logic: Partial (basic stability indicator in prompt detail view).
  - Refs: `frontend/app/companies/[id]/prompts/page.tsx`
- Competitor frequency aggregation: Partial (mention counts aggregated in services).
  - Refs: `backend/src/services/competitor.service.ts`, `backend/src/services/leaderboard.service.ts`

### 15. Source & Influence Mapping
- Extract domains from citations: Done.
  - Refs: `backend/src/services/citation.service.ts`, `backend/src/routes/analytics.routes.ts`
- Classify sources (blogs, reviews, Reddit, etc.): Partial (media type classification exists; taxonomy needs expansion).
  - Refs: `backend/src/services/citation.service.ts`
- Show which sources favor competitors: Not started.

### 16. Recommendations Engine v1
- Detect gaps (pricing missing, reviews missing, etc.): Not started.
- Generate: what's wrong / why AI behaves this way / what to fix / where to fix: Not started.

### Run Scheduler
- Daily / Weekly / Fortnightly scheduling: Not started (no scheduler; only cron mention in comments).
  - Refs: `backend/src/routes/leaderboard.routes.ts`
- Auto execution: Not started.

### 19. Trend & History Tracking
- Visibility trend graphs: Done (SOV history endpoint + charts).
  - Refs: `backend/src/routes/analytics.routes.ts`, `frontend/app/companies/[id]/analytics/page.tsx`
- Competitor appearance trends: Partial (weekly snapshots exist, no dedicated competitor trend UI).
  - Refs: `backend/src/services/leaderboard.service.ts`, `backend/src/routes/leaderboard.routes.ts`
- Score changes over time: Partial (weekly change in leaderboard + deltas in analytics).
  - Refs: `backend/src/services/leaderboard.service.ts`, `frontend/app/companies/[id]/leaderboard/page.tsx`

### 20. Alert System
- Big visibility drops: Done (alerts endpoint + UI).
  - Refs: `backend/src/routes/analytics.routes.ts`, `frontend/app/companies/[id]/analytics/page.tsx`
- New strong competitors detected: Not started.

### 21. Advanced Dashboard
- Tab-based views (Discovery / Comparison / Trust / Sources / Actions): Not started.

### 22. Export & Reporting
- PDF reports: Not started.
- Shareable dashboards: Not started.
- CSV exports: Partial (visibility, prompts, citations).
  - Refs: `frontend/app/companies/[id]/analytics/page.tsx`, `frontend/app/companies/[id]/prompts/page.tsx`, `frontend/app/companies/[id]/citations/page.tsx`

## Delivery Plan (How to achieve each)

### 9. MVP Dashboard
- Add a "Top competitors" card to the dashboard or analytics landing.
- Add/extend an API endpoint that returns top competitors by SOV/mentions for a time window.
- Link the card to the competitor/leaderboard detail pages.

### Presence Quality Classification
- Define rules: Primary (pos 1), Secondary (pos 2-3), Mention (mentioned but not ranked), Absent.
- Compute classification during simulation analysis and store in `Simulation.analysisData` or a new column.
- Add weighted presence score in analytics aggregation (configurable weights).
- Update UI to show classification in prompt details and summary cards.

### 11. Comparison Engine
- Add filters by date range, platform, and bucket to head-to-head results.
- Add tests for win/lose/tie logic and edge cases (no mentions, mixed ranks).

### 12. Trust Analysis Engine
- Add hallucination detection (e.g., citation coverage checks + LLM verification pass).
- Add risk/warning extraction into structured fields (safety, compliance, reliability).
- Surface a Trust panel or tab in analytics and prompt detail views.

### 13. Multi-Sampling Engine
- Enforce default 3-5 runs per prompt in settings and onboarding copy.
- Compute probability + confidence intervals (binomial) from run counts.
- Add UI badges for confidence and sampling size.

### 14. Scoring System Upgrade
- Define bucket weights (discovery/comparison/trust) and compute combined score server-side.
- Move stability logic into analytics service using variance over time.
- Unify competitor frequency across tracked + discovered competitors for scoring.

### 15. Source & Influence Mapping
- Expand media type taxonomy (blogs, reviews, forums, news, gov, edu).
- Detect competitor mentions on cited pages to infer "favoring" competitors.
- Add a Sources view that shows domain share, type, and competitor skew.

### 16. Recommendations Engine v1
- Build a gap taxonomy (pricing info, reviews, proof, FAQs, integrations, etc.).
- Use rules + LLM to generate "what/why/fix/where" outputs per gap.
- Store recommendations and display them in an Actions tab with priority.

### Run Scheduler
- Add schedule config (frequency, timezone, nextRunAt, enabled) per company.
- Implement a worker/cron job to enqueue simulations on schedule.
- Add UI settings and audit logs for scheduled runs.

### 19. Trend & History Tracking
- Add competitor appearance trend series from simulation history.
- Add bucket score trends and deltas.
- Store weekly snapshots for competitor stats to power charts.

### 20. Alert System
- Detect new strong competitors (SOV growth or new high-rank entrants).
- Add user-configurable alert thresholds and notification channels.
- Surface alert history and resolve actions in UI.

### 21. Advanced Dashboard
- Build tabbed views for Discovery / Comparison / Trust / Sources / Actions.
- Route tabs to existing analytics endpoints and add missing data for each.

### 22. Export & Reporting
- Add server-side PDF generation (summary + charts).
- Create shareable read-only dashboards via tokenized links.
- Expand CSV exports to include bucket scores, head-to-head, and trends.
