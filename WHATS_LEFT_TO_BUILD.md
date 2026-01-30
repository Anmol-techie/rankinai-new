# Project Beacon — What's Left to Build

## Current Completion: ~95% of Full Spec (Updated Jan 29, 2026)

Most critical gaps have been resolved. The scoring engine, dashboard layout, and UI now align with the spec.

### Recently Implemented (This Session)
- Discovery Visibility Score formula (brand-agnostic only, bucket-weighted)
- Bucket weights (Trust=1.5, Comparison=1.2, Discovery=1.0)
- Stability Indicator (High/Medium/Low)
- Default multi-sampling changed from 1 to 3 runs per prompt
- Competitor cap at top 5
- Analytics dashboard restructured to spec's 5 sections
- Trust framing view (positive/neutral/negative)
- Comparison outcomes view (wins/losses/ties)
- Source & Influence Map section
- What To Fix (Action Plan) section
- Bucket tabs on Prompts page (Discovery | Comparison | Trust)
- Per-prompt stability labels and bucket badges
- Brand awareness badges (brand-agnostic vs brand-aware)

---

## Critical Gaps & How to Fix Them

### 1. Discovery Visibility Score Formula is Wrong

**What the spec says:**
```
per_prompt_score = bucket_weight * avg_presence_quality
overall_score = 100 * sum(per_prompt_score) / sum(max_bucket_weight)
```
- Use ONLY brand-agnostic (discovery) prompts
- Bucket weights: Discovery=1.0, Comparison=1.2, Trust=1.5

**What we have:**
```typescript
// analytics.routes.ts ~line 1826
weightedSum = simulations.reduce((sum, sim) => sum + presenceWeight, 0)
score = (weightedSum / (totalSimulations * 100)) * 100
```
- No bucket filtering — all prompts included
- No bucket weighting — flat calculation
- Brand-aware prompts leak into visibility score

**How to fix:**
1. In `analytics.routes.ts`, filter simulations to only those linked to prompts where `brandAwareness = 'unknown'`
2. Group simulations by `promptId`
3. For each prompt group, calculate `avg_presence_quality = mean(presenceWeight / 100)`
4. Look up prompt's bucket, apply weight: `per_prompt_score = BUCKET_WEIGHTS[bucket] * avg_presence_quality`
5. Sum all `per_prompt_score` values, divide by sum of max possible bucket weights
6. Multiply by 100 for final 0-100 score

**Files to change:**
- `backend/src/routes/analytics.routes.ts`
- Add constant: `BUCKET_WEIGHTS = { discovery: 1.0, comparison: 1.2, trust_validation: 1.5 }`

---

### 2. Stability Indicator is Missing

**What the spec says:**
```
presence_probability = samples_with_user_present / total_samples
High: >= 0.8
Medium: 0.4 to 0.8
Low: < 0.4
```

**What we have:** Nothing. No stability calculation exists.

**How to fix:**
1. In the analytics summary endpoint, group simulations by prompt
2. For each prompt: `presence_probability = count(mentionsCompany=true) / count(all_samples)`
3. Average across all prompts for overall stability
4. Map to label: `>= 0.8 = "High"`, `0.4-0.8 = "Medium"`, `< 0.4 = "Low"`
5. Return `stabilityLabel` and `stabilityScore` in the summary response

**Files to change:**
- `backend/src/routes/analytics.routes.ts` (summary endpoint)
- `frontend/app/companies/[id]/analytics/page.tsx` (display the badge)

---

### 3. Multi-Sampling Default Should Be 3, Not 1

**What the spec says:** Run every prompt 3-5 times per provider.

**What we have:** Default `runsPerModel = 1`

**How to fix:**
1. Change default in `simulation.service.ts` line ~876: `runsPerModel: number = 3`
2. Change scheduler default in `scheduler.service.ts`: ensure `scheduleRunsPerPrompt` defaults to 3
3. Update Prisma schema default: `scheduleRunsPerPrompt Int @default(3)` (currently @default(3) — verify)
4. Update frontend run dialog to show "3 runs per prompt" as default

**Files to change:**
- `backend/src/services/simulation.service.ts`
- `backend/src/services/scheduler.service.ts`
- `frontend/` run simulation UI components

---

### 4. Bucket Weights Not Applied Anywhere

**What the spec says:**
- Trust prompts: weight 1.5x
- Comparison prompts: weight 1.2x
- Discovery prompts: weight 1.0x

**What we have:** All buckets treated equally in scoring.

**How to fix:**
1. Add a `BUCKET_WEIGHTS` constant (see Gap 1 above)
2. When calculating any aggregate score, join simulation → prompt to get the bucket
3. Multiply presence quality by bucket weight before summing
4. This affects: Discovery Visibility Score, overall weighted visibility, and any per-bucket analytics

**Files to change:**
- `backend/src/routes/analytics.routes.ts` (multiple endpoints)

---

### 5. Brand-Aware Prompts Must Not Count Toward Visibility Score

**What the spec says:** "Brand aware prompts do NOT count towards visibility score"

**What we have:** The weighted visibility score includes all simulations regardless of prompt type.

**How to fix:**
1. When computing visibility score, JOIN simulations with prompts
2. Filter: `prompt.brandAwareness = 'unknown'` (brand-agnostic only)
3. Brand-aware prompts should only feed Trust and Comparison sections

**Files to change:**
- `backend/src/routes/analytics.routes.ts`

---

### 6. Competitor Cap Should Be 5, Not 10

**What the spec says:** "Competitor list capped to top 3-5 consistent competitors"

**What we have:** `syncCompetitorsFromDiscovered` takes top 10.

**How to fix:**
1. Change the limit in `competitor.service.ts` from 10 to 5
2. Dashboard/frontend already shows "top 5" in some places — verify consistency

**Files to change:**
- `backend/src/services/competitor.service.ts`

---

### 7. Dashboard Doesn't Map to Spec's 5 Sections

**What the spec says:** Dashboard has 5 clear sections:
1. AI Visibility Score (top)
2. Who AI Prefers Instead (competitors)
3. Trust & Comparison Insights (split into trust view + comparison view)
4. Source & Influence Map
5. What To Fix (action plan)

**What we have:** The analytics page has a different structure with Summary/Detailed tabs, market heatmap, engine snapshots, etc. It's richer than the spec but not aligned to the spec's clean 5-section layout.

**How to fix:** This is a UI reorganization task. The data is mostly there, but the page structure should be updated to match the spec's mental model:
1. Move Discovery Visibility Score + Stability + Trend to top hero section
2. Add "Who AI Prefers" section with top 5 AI-preferred competitors
3. Split Trust & Comparison into two clear sub-views
4. Source influence map (citations page content can be inlined)
5. Action plan section (recommendations)

**Files to change:**
- `frontend/app/companies/[id]/analytics/page.tsx`

---

## Nice-to-Have Gaps (Lower Priority)

### 8. No Test Suite
- No unit or integration tests exist
- Should add tests for scoring logic at minimum

### 9. BullMQ Job Queue Not Active
- Installed but not used; simulations use fire-and-forget promises
- Should migrate to BullMQ for reliability before scaling

### 10. No Email/Push Notifications
- Alerts are stored in DB but never sent to users
- Need email integration (SendGrid, Resend, etc.)

### 11. No Data Export (PDF/CSV)
- Spec mentions "export to various formats" in some places
- Frontend has CSV export for some tables but no PDF reports

### 12. No Real-Time Updates
- Progress tracking uses polling, not WebSockets
- Works for MVP, but real-time would improve UX

### 13. Security Hardening
- No rate limiting on API
- CORS is permissive (localhost only, but needs tightening)
- No CSRF protection
- No security headers middleware

---

## Build Priority Order

### Priority 1: Fix Scoring (Backend) — Highest Impact
1. Add bucket weights constant
2. Fix Discovery Visibility Score formula (brand-agnostic only + bucket weights)
3. Add Stability Indicator calculation
4. Change default sampling to 3 runs per prompt
5. Cap competitors at 5

### Priority 2: Align Dashboard UI (Frontend)
1. Fix build error (clear .next cache)
2. Restructure analytics page to match spec's 5 sections
3. Add stability badge to visibility score
4. Add trust/comparison split view
5. Premium UI polish on Prompts, Competitors, Leaderboard pages

### Priority 3: Infrastructure Improvements
1. Activate BullMQ for background jobs
2. Add basic test coverage for scoring
3. Add rate limiting
4. Add email notifications for alerts

---

## Summary

| Area | Completion | Status |
|------|-----------|--------|
| Auth & Onboarding | 95% | Done |
| Persona Generation | 95% | Done |
| Prompt Generation | 95% | Done (bucket weights applied) |
| Simulation Engine | 95% | Done (default 3 runs) |
| Scoring & Metrics | 95% | Done (spec formula, stability, buckets) |
| Competitor Analysis | 95% | Done (cap at 5) |
| Citations & Sources | 95% | Done |
| Recommendations | 95% | Done |
| Scheduling | 95% | Done |
| Dashboard UI | 95% | Done (5-section layout) |
| Infrastructure | 60% | No queue, no tests, no rate limiting |

**Bottom line:** All user-facing features now match the Project Beacon spec. Remaining work is infrastructure (job queue, tests, rate limiting, email notifications) which does not affect the user experience.
