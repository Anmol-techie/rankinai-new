# Metrics Reference (Dashboard, Visibility, Prompts)

This file documents how metrics are **actually computed in code today**, and which endpoints power each page.

If a metric name appears in multiple places, check the **endpoint + formula** below. Some names are reused with different definitions or time windows.

---

**Core Concepts**

Simulation fields (per run):
- `mentionsCompany`: `true` if the brand appears in the response.
- `recommendationPosition`: numeric rank when the brand is mentioned (1 = first).
- `presenceQuality`: one of `PRIMARY`, `SECONDARY`, `MENTION`, `ABSENT`.
- `sentiment`: `positive`, `neutral`, or `negative` (used for trust prompts).

Prompt categories:
- `discovery`: brand‑agnostic prompts (visibility metrics).
- `comparison`: head‑to‑head prompts (win/tie/loss logic).
- `trust_validation`: brand‑aware prompts (sentiment logic).

Presence quality weights (used in AI Visibility Score):
- `PRIMARY` = 1.0
- `SECONDARY` = 0.7
- `MENTION` = 0.3
- `ABSENT` = 0.0
Defined in `backend/src/routes/analytics.routes.ts`.

Stability label thresholds:
- `High` if probability >= 0.8
- `Medium` if probability >= 0.4
- `Low` otherwise
Defined in `backend/src/routes/analytics.routes.ts`.

---

**Shared Definitions (Discovery‑only unless noted)**

These are used by multiple pages.

- `totalSimulations`: number of discovery simulations in the window.
- `companyMentions`: number of discovery sims where `mentionsCompany === true`.
- `firstPositions`: number of discovery sims where `recommendationPosition === 1`.
- `shareOfVoice` (discovery): `companyMentions / totalSimulations * 100`.
- `firstPositionRate`: `firstPositions / totalSimulations * 100`.
- `avgPosition`: average `recommendationPosition` for simulations where `mentionsCompany` is true.
- `mentionRate`: `mentions / totalSimulations * 100` (per prompt).
- `visibility` (prompts): same as `mentionRate` for discovery prompts.

---

**AI Visibility Score (Visibility > Overview)**

Source: `GET /analytics/company/:companyId/summary?days=30`

Primary metric:
- `discoveryVisibilityScore`:
  - Group discovery simulations by prompt.
  - For each prompt: average `presenceQuality` (using weights above).
  - Average across prompts, multiply by 100, round.
  - Discovery prompts only.

Fallback metric:
- `weightedVisibilityScore` (legacy):
  - `weightedSum = sum(presenceWeight ?? (mentionsCompany ? 40 : 0))`
  - `maxPossible = totalSimulations * 100`
  - `weightedVisibilityScore = round((weightedSum / maxPossible) * 100)`

Related fields from the same endpoint:
- `presenceBreakdown`: counts of discovery sims by `presenceQuality`.
- `stabilityScore`: average of per‑prompt presence probabilities.
- `stabilityLabel`: `High` / `Medium` / `Low` (thresholds above).
- `legacyShareOfVoice`: `companyMentions / totalSimulations * 100`.
- `firstPositionRate`, `firstPositions`, `companyMentions`, `totalSimulations`.

---

**Sentiment Analysis (Dashboard + Visibility Overview)**

Source: `GET /analytics/company/:companyId/summary?days=30`

Two inputs:
- `trustFraming`:
  - Counts from **trust_validation** prompts.
  - `positive` if `sim.sentiment === 'positive'`.
  - `negative` if `sim.sentiment === 'negative'`.
  - `neutral` otherwise (including missing sentiment).
- `comparisonOutcomes`:
  - From **comparison** prompts.
  - `wins` if `recommendationPosition === 1`.
  - `ties` if `recommendationPosition > 1` AND `mentionsCompany`.
  - `losses` otherwise.

UI totals (Dashboard + Visibility Overview):
- `positive = trustFraming.positive + comparisonOutcomes.wins`
- `neutral = trustFraming.neutral + comparisonOutcomes.ties`
- `negative = trustFraming.negative + comparisonOutcomes.losses`

---

**Dashboard Page**

Files:
- `frontend/app/dashboard/page.tsx`
- Data from `/analytics/company/:id/sov` and `/analytics/company/:id/summary?days=30`

Discovery metrics (`/analytics/company/:id/sov`, default 7 days):
- Discovery Share of Voice = `companyMentions / totalSimulations * 100`.
- Discovery First Position Rate = `firstPositions / totalSimulations * 100`.
- Tracked Answers = `totalSimulations`.
- `companyMentions`, `firstPositions`, `totalSimulations` come from discovery prompts only.

Avg. Position (dashboard only):
- Not a true average; derived from first‑position rate:
  - `avgPosition = 1 + max(0, 100 - firstPositionRate) / 40`

Sentiment (dashboard):
- Uses summary endpoint logic described above.

Other sections:
- Latest AI responses: `sim.presenceQuality`, `sim.recommendationPosition`, `citations`.
- Trending competitors: `/leaderboard/company/:id/discovered`.
- Recent runs: `/simulations/company/:id/runs`.

---

**Visibility Page**

File: `frontend/app/companies/[id]/analytics/page.tsx`
Data source hook: `frontend/hooks/use-analytics-data.ts`

Overview tab:
- `/analytics/company/:id/summary?days=30` for AI Visibility Score and sentiment.
- `/analytics/company/:id/sov` for discovery SOV + first position rate (7 days).
- `/analytics/company/:id/sov/history?days=30` for trends.

Competitors tab:
- `/analytics/company/:id/competitors?days=7&compareDays=7`
- Competitor Share of Voice = `mentions / totalDiscoverySimulations * 100`.

Platforms tab:
- `/analytics/company/:id/engine-snapshots?days=30`
- `/analytics/company/:id/platform-trends?days=30`

Topics tab:
- `/analytics/company/:id/topics`
- `/analytics/company/:id/relevant-prompts?days=30`

---

**Visibility Page Formulas (By Tab)**

Overview tab (`frontend/app/companies/[id]/analytics/_components/overview-tab.tsx`):
- **AI Visibility Score** = `summaryData.discoveryVisibilityScore` (or fallback `summaryData.weightedVisibilityScore`) from `/analytics/company/:id/summary?days=30`.
  - `discoveryVisibilityScore`:
    - group discovery simulations by prompt
    - per prompt: avg `presenceQuality` (PRIMARY=1.0, SECONDARY=0.7, MENTION=0.3, ABSENT=0)
    - average across prompts × 100, rounded
  - `weightedVisibilityScore` (legacy):
    - `weightedSum = sum(presenceWeight ?? (mentionsCompany ? 40 : 0))`
    - `maxPossible = totalSimulations * 100`
    - score = `round(weightedSum / maxPossible * 100)`
- **Stability label** (`High`/`Medium`/`Low`) from `/summary`:
  - `stabilityScore` = avg per‑prompt presence probability
  - `High` if >= 0.8, `Medium` if >= 0.4, else `Low`
- **Presence breakdown** = counts of discovery sims by `presenceQuality`.
- **Share of Voice** = `summaryData.legacyShareOfVoice` where:
  - `companyMentions` = count of discovery sims with `mentionsCompany === true`
  - `totalSimulations` = discovery sims in window
  - `legacyShareOfVoice = companyMentions / totalSimulations * 100`
- **Discovery Mentions** = `summaryData.companyMentions`.
- **First Position Rate** = `summaryData.firstPositionRate`:
  - `firstPositions / totalSimulations * 100`
- **First Positions** = `summaryData.firstPositions`:
  - count of discovery sims with `recommendationPosition === 1`
- **Trend delta** (sparkline) from `/analytics/company/:id/sov/history?days=30`:
  - `trendValues = day.shareOfVoice` (clamped 0–100)
  - `trendDelta = avg(last 7) - avg(previous 7)`
- **Sentiment** (combined):
  - `positive = trustFraming.positive + comparisonOutcomes.wins`
  - `neutral = trustFraming.neutral + comparisonOutcomes.ties`
  - `negative = trustFraming.negative + comparisonOutcomes.losses`
- **Top Competitors** (from `/summary`):
  - `mentions` = count of competitor mentions in discovery sims
  - `firstPositions` = count where competitor position == 1
  - `shareOfVoice = mentions / totalSimulations * 100`
  - `presenceScore` per competitor:
    - +100 if position == 1
    - +70 if position <= 3
    - +40 if mentioned (else 0)
    - normalized: `round(presenceScore / totalSimulations)`

Competitors tab (`frontend/app/companies/[id]/analytics/_components/competitors-tab.tsx`):
- Source: `/analytics/company/:id/competitors?days=7&compareDays=7`
- **Competitor Share of Voice**:
  - `mentions / totalSimulations * 100` (discovery sims)
- **Rank**:
  - sort by shareOfVoice desc, rank = index + 1
- **Mentions**:
  - count of competitor mentions in discovery sims
- **First wins**:
  - count of competitor position == 1
- **Movement / deltas**:
  - `shareOfVoice delta = currentSOV - previousSOV`
  - `mentions delta = currentMentions - previousMentions`
  - `rankChange = previousRank - currentRank`
- **Closest competitor**:
  - competitor with smallest absolute diff vs company shareOfVoice
- **Emerging competitor**:
  - highest positive `delta.shareOfVoice`
- **Dead-zone competitors**:
  - competitors with `mentions === 0` in current window
- **Platform wins**:
  - platforms where `visibilityRank === 1` in market view
- **Market heatmap** (from `/analytics/company/:id/market-view?days=30`):
  - `visibilityScore = mentions / totalSimulations * 100`
  - `shareOfVoice = same as visibilityScore`
  - `averagePosition = positionSum / positionCount`
  - `visibilityRank` = rank by shareOfVoice on that platform
  - `delta.visibilityScore = current - previous`

Platforms tab (`frontend/app/companies/[id]/analytics/_components/platforms-tab.tsx`):
- Source: `/analytics/company/:id/engine-snapshots?days=30&compareDays=30`
  - per platform (discovery sims only for SOV/avg pos/first rate):
  - `shareOfVoice = mentions / totalSimulations * 100`
  - `avgPosition = positionSum / positionCount`
  - `firstPositionRate = firstPositions / totalSimulations * 100`
  - `citationShare = citationsCount / totalSimulations * 100`
  - `sentimentScore = positiveSentiment / totalSentiment * 100` (comparison + trust)
  - `delta.* = current - previous` for SOV, avgPosition, citationShare, sentiment
  - `topDomains` = top 3 citation domains by count
- Snapshot average (UI only):
  - `avgSOV = mean(shareOfVoice across platforms)`
- Platform performance rows (from market view):
  - `visibility = cell.visibilityScore`
  - `rank = cell.visibilityRank`
  - `delta = cell.delta.visibilityScore`
  - `performance`:
    - `Overperform` if visibility >= avgVisibility + 5
    - `Underperform` if visibility <= avgVisibility - 5
    - else `On par`

Topics tab (`frontend/app/companies/[id]/analytics/_components/topics-tab.tsx`):
- Source: `/analytics/company/:id/topics`
  - per topic:
  - `visibility = mentions / totalSimulations * 100`
  - `avgPosition = positionSum / positionCount`
  - `mentions` = count of discovery sims with brand mention
- Topic insights (UI aggregation):
  - **Top drivers** = top 3 by mentions
  - **Blind spots** = visibility <= 5 or mentions == 0 (top 3)
  - **Monitor** = 5 < visibility < 40 (top 3)
- Topic wins (UI):
  - topics with `visibility >= 60` (top 3)
- Relevant prompts feed:
  - simulations where `mentionsCompany` or any competitor mentioned

Citations tab (`frontend/app/companies/[id]/analytics/_components/citations-tab.tsx`):
- Source: `/analytics/company/:id/citation-overlap?days=30&compareDays=30`
- **Overlap %** (platform pair):
  - `overlapPercent = intersection(domainsA, domainsB) / union(domainsA, domainsB) * 100`
- **Drift %**:
  - `driftPercent = 100 - overlapPercent` (current vs previous)
  - also includes `currentCount` and `previousCount`

**Prompts Page**

File: `frontend/app/companies/[id]/prompts/page.tsx`

Data sources:
- `/analytics/company/:id/prompts?days=30`
- `/analytics/company/:id/coverage-matrix?days=30`

Per‑prompt discovery metrics:
- `visibility` = `mentions / totalSimulations * 100`.
- `mentionRate` = same as visibility.
- `avgPosition` = average position where brand was mentioned.
- Deltas compare last 30 days vs previous 30 days.

Per‑prompt sentiment metrics:
- Comparison prompts:
  - Win = `recommendationPosition === 1`
  - Tie = `position > 1` AND `mentionsCompany`
  - Loss = otherwise
- Trust prompts:
  - Use `sim.sentiment` (positive/neutral/negative)

Summary cards are **client‑side aggregates** of per‑prompt metrics.

---

**Key Field Definitions (Quick Reference)**

- `companyMentions`: discovery sims with `mentionsCompany === true`.
- `firstPositions`: discovery sims with `recommendationPosition === 1`.
- `firstPositionRate`: `firstPositions / totalSimulations * 100`.
- `shareOfVoice` (discovery): `companyMentions / totalSimulations * 100`.
- `discoveryVisibilityScore`: avg presence quality per prompt × 100.
- `weightedVisibilityScore`: legacy weighted presence score.
- `presenceBreakdown`: counts of PRIMARY / SECONDARY / MENTION / ABSENT.
- `stabilityScore`: average prompt‑level presence probability.
- `stabilityLabel`: High / Medium / Low by thresholds above.

---

**Notes on Consistency**

Dashboard + Visibility + Prompts use **discovery‑based** share‑of‑voice (mentions / discovery simulations).  
Leaderboard uses a **different SOV definition** (mentions / total mentions across tracked competitors), so it will not match dashboard/visibility numbers.
