# Complete AI Call Flow — RankInAI (GEO)

## Phase 1: Company Onboarding

```
POST /companies (user submits websiteUrl)
      │
      ▼
┌─────────────────────────────────────────────────┐
│  1. Scrape Website (NO AI)                      │
│     scraping.service.ts                         │
│     Axios/Cheerio/Playwright → raw HTML         │
│     Output → Company.rawScrapedContent          │
└────────────────────┬────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────┐
│  2. AI CALL: Analyze Company Website            │
│     analysis.service.ts:110                     │
│     Model: gpt-4.1                              │
│     Input: scraped HTML (up to 15k chars)       │  Keywords editable and location to be used in personna generated ! so if 
│     Prompt: "Extract business info..."          │  Dubai then use some releatb;e personna
│     Output → Company.analyzedData               │
│       (name, industry, targetAudience,          │
│        keyFeatures, USPs, keywords)             │
└────────────────────┬────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────┐
│  3. AI CALL: Discover Competitors               │
│     competitor.service.ts:91                    │
│     Model: gpt-4.1                              │    
│     (ONLY if ALLOW_COMPETITOR_DISCOVERY=true)   │  check on the competitors also in the brand hub , clearly distinguish the
│     Input: company name/industry/features       │   competitors!
│     Prompt: "Identify 10-12 competitors..."     │
│     Output → Competitor table (top 12)          │
└────────────────────┬────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────┐
│  4. AI CALL: Market Position Analysis           │
│     market-analysis.service.ts:149              │
│     Model: gpt-4.1                              │
│     Input: company + analyzedData + competitors │   we dont need this, anyways we do it from pormpts!
│     Prompt: "Estimate market share, SOV..."     │
│     Output → Company.marketAnalysis             │
│       (marketShare, brandVisibility, SOV,       │
│        marketPosition, competitiveStrength)      │
└─────────────────────────────────────────────────┘
```

## Phase 2: Interactive Onboarding (User-Driven)

```
POST /companies/:id/onboarding-answers
      │
      ▼
┌─────────────────────────────────────────────────┐
│  5. AI CALL: Generate Personas                  │
│     analysis.service.ts:186 / company.routes:895│
│     Model: gpt-4.1, temp 0.8                    │  
│     Input: company data + user answers          │  
│       (target audience, use cases, geo, comps)  │  the geo did not work here ! it used doha for dubai
│     Prompt: "Create 3-5 customer personas..."   │
│     Output → Persona table                      │
└─────────────────────────────────────────────────┘

POST /companies/:id/finalize-onboarding
      │
      ▼
┌─────────────────────────────────────────────────┐
│  6. AI CALL: Generate Prompts                   │
│     prompt.service.ts:407                       │
│     Model: gpt-4.1, temp 1.0, 12k tokens       │
│     Input: company profile, personas, brand hub │
│     Prompt: "Generate 75 prompts per topic      │
│       across 3 buckets: discovery, comparison,  │   
│       trust_validation..."                      │
│     Called ONCE per topic (4 concurrent workers) │  Trust bucket only needs the brand specific no brand agnosstic
│     Output → Prompt table                       │
│       (promptText, topic, category, intent,     │
│        persona, region, tags)                   │
└─────────────────────────────────────────────────┘
```

## Phase 3: Simulation Execution (the big loop)

```
POST /simulations/batch  OR  scheduler auto-trigger
      │
      ▼
  For each (prompt, model) pair:
      │
      ▼
┌─────────────────────────────────────────────────┐
│  7. AI CALL: Get AI Response (ALL OF 3 providers) │
│                                                 │
│  ┌─ OpenAI (web search) ───────────────────┐    │
│  │  simulation.service.ts:679              │    │
│  │  openai.responses.create() + web_search │    │
│  │  Model: gpt-4.1                         │    │
│  │  Falls back to chat completions (:641)  │    │
│  │  when web search budget exhausted       │    │
│  └─────────────────────────────────────────┘    │
│                                                 │
│  ┌─ Gemini (Google Search grounding) ──────┐    │
│  │  simulation.service.ts:1025             │    │
│  │  REST API + googleSearch tool           │    │
│  │  Model: gemini-2.5-pro                  │    │
│  └─────────────────────────────────────────┘    │
│                                                 │
│  ┌─ Perplexity ───────────────────────────┐     │
│  │  simulation.service.ts:879             │     │
│  │  chat/completions API                  │     │  Update the key
│  │  Model: sonar-pro                      │     │
│  └─────────────────────────────────────────┘    │
│                                                 │
│  Input: promptText + system prompt              │
│    ("grounded research assistant")              │
│  Output: answer text + citation URLs            │
│  → Simulation.responseText                      │
│  → Simulation.responseMetadata                  │
└────────────────────┬────────────────────────────┘
                     ▼
┌─────────────────────────────────────────────────┐
│  8. AI CALL: Analyze Response                   │
│     simulation.service.ts:260-394 (prompt)      │
│     simulation.service.ts:835 (OpenAI call)     │
│     simulation.service.ts:854 (Gemini call)     │
│     Model: gpt-4.1 (or Gemini for Gemini sims) │
│                                                 │
│     Input: AI response + company name +         │
│            competitor names + prompt category    │    
│                                                 │
│     Extracts ALL of:                            │
│     ├─ mentionsCompany (bool)                   │
│     ├─ recommendationPosition (number|null)     │
│     ├─ presenceQuality (PRIMARY/SECONDARY/      │
│     │                   MENTION/ABSENT)         │
│     ├─ sentiment + confidence (trust_validation │
│     │                          prompts only)    │
│     ├─ comparisonOutcome (win/tie/loss)         │
│     ├─ evidenceQuotes (company + competitors)   │ what is evidence quotes if nt required lets remove it
│     ├─ competitorMentions[] (per competitor:    │
│     │    mentioned, position, presenceQuality,  │
│     │    sentiment, evidenceQuotes)             │
│     └─ newCompetitorsDiscovered[] ──────────┐   │
│                                             │   │
│     Output → Simulation.analysisData        │   │
│            → Simulation.mentionsCompetitors  │   │
└────────────────────┬────────────────────────┘   │
                     │                            │
                     ▼                            ▼
┌──────────────────────────┐  ┌───────────────────────────┐
│  9. Process Citations    │  │  10. Save Discovered      │
│     (NO AI directly)     │  │      Competitors          │
│     citation.service.ts  │  │      simulation.service   │
│                          │  │      :1848                │
│  Extracts URLs, domains, │  │                          │
│  detects media type      │  │  Two sources:            │
│  → Citation table        │  │  ├─ newCompetitorsDisc.  │
│  → CitationSource table  │  │  │  (from analysis)      │
│                          │  │  └─ extractLinkedComps() │ this function has mm ajor problem 
│  For each NEW domain:    │  │    (regex on markdown    │
│  ┌──────────────────┐    │  │     links in response)   │
│  │ AI CALL: Domain  │    │  │                          │
│  │ Trust Classify   │    │  │  Upsert into             │
│  │ domain-authority  │    │  │  → DiscoveredCompetitor  │
│  │ .ts:88           │    │  │    table (mentionCount   │
│  │ Model: gpt-4.1   │    │  │    +1 each time)        │
│  │ -mini            │    │  │                          │
│  │ Output: TIER_1/  │    │  │  ⚠️ NO CAP on growth!   │
│  │ TIER_2/TIER_3    │    │  │  confidence only goes UP │
│  │ → CitationSource │    │  │  (+0.05 per mention)     │
│  │   .trustTier     │    │  │                          │
│  └──────────────────┘    │  └───────────────────────────┘
│                          │
│  → recalcShareOfVoice() │
└──────────────────────────┘
```

## Phase 4: Post-Simulation Tasks (non-blocking)

```
After batch completes:
      │
      ├──► AI CALL: Score Competitor Relevance
      │    competitor.service.ts:331
      │    Model: gpt-4.1, temp 0.3
      │    Input: all DiscoveredCompetitors + company context
      │    Scoring: 50% AI relevance + 30% mention freq + 20% confidence
      │    → Syncs top 10 to Competitor table (source: AUTO_SYNCED)
      │
      ├──► Leaderboard auto-track (NO AI)
      │    Promotes top discovered competitors to tracked
      │
      └──► Alert checks (NO AI)
           Detects: new strong competitors, competitor surges,
           visibility drops → Alert table
```

## Phase 5: On-Demand Analysis

```
┌─────────────────────────────────────────────────┐
│  AI CALL: GEO Ranking                           │
│  geo-ranking.service.ts:346                     │
│  Model: gpt-4.1                                 │
│  Input: company data + specific geography       │
│  Output → GeoRanking table                      │
│    (geoScore, industryRank, SOV,                │
│     6 visibility sub-scores,                    │
│     competitor shares, recommendations)          │
└─────────────────────────────────────────────────┘
```

---

## All 14 AI Calls Summary

| # | Purpose | File | Model | Trigger |
|---|---|---|---|---|
| 1 | Response generation (OpenAI web search) | simulation.service:679 | gpt-4.1 | Per simulation |
| 2 | Response generation (OpenAI fallback) | simulation.service:641 | gpt-4.1 | When web search budget exhausted |
| 3 | Response generation (Gemini grounded) | simulation.service:1025 | gemini-2.5-pro | Per simulation (Gemini models) |
| 4 | Response generation (Perplexity) | simulation.service:879 | sonar-pro | Per simulation (Perplexity models) |
| 5 | Response analysis (mentions/rank/sentiment) | simulation.service:835 | gpt-4.1 | After **every** response |
| 6 | Company website analysis | analysis.service:110 | gpt-4.1 | Onboarding (once) |
| 7 | Persona generation | analysis.service:186 | gpt-4.1 | Onboarding (once) |
| 8 | Prompt generation | prompt.service:407 | gpt-4.1 | Onboarding / regenerate |
| 9 | Competitor discovery | competitor.service:91 | gpt-4.1 | Onboarding (if enabled) |
| 10 | Competitor relevance scoring | competitor.service:331 | gpt-4.1 | After each batch sim |
| 11 | Market position analysis | market-analysis.service:149 | gpt-4.1 | Onboarding / on-demand |
| 12 | GEO ranking | geo-ranking.service:346 | gpt-4.1 | On-demand |
| 13 | Domain trust classification (single) | domain-authority.ts:88 | gpt-4.1-mini | Per new citation domain |
| 14 | Domain trust classification (batch) | domain-authority.ts:117 | gpt-4.1-mini | Backfill job |

## Services with NO AI Calls

| Service | What it does |
|---|---|
| `scraping.service.ts` | Pure HTML scraping (Axios/Cheerio/Playwright) |
| `leaderboard.service.ts` | DB aggregation for rankings |
| `alert.service.ts` | Threshold-based DB checks |
| `recommendations.service.ts` | Heuristic rules, no AI |
| `scheduler.service.ts` | Orchestration only, delegates to simulationService |
| `citation.service.ts` | URL processing + math (but triggers domain trust AI call) |

## DB Tables Populated by AI Calls

| DB Table | Populated By | Key Fields |
|---|---|---|
| `Company.analyzedData` | #6 (website analysis) | companyName, industry, targetAudience, keyFeatures, USPs, keywords |
| `Company.marketAnalysis` | #11 (market analysis) | estimatedMarketShare, brandVisibilityScore, estimatedSOV, marketPosition |
| `Persona` | #7 (persona generation) | name, description, country |
| `Prompt` | #8 (prompt generation) | promptText, topic, category, intent, targetPersona, region, tags |
| `Competitor` | #9 (discovery), #10 (relevance scoring) | name, websiteUrl, source, confidenceScore |
| `Simulation` | #1-4 (response), #5 (analysis) | responseText, mentionsCompany, recommendationPosition, sentiment, presenceQuality, mentionsCompetitors, analysisData |
| `Citation` | post-processing of #1-4 | simulationId, citationSourceId, url, title, position |
| `CitationSource` | post-processing + #13/#14 | url, domain, mediaType, trustTier, citationCount, shareOfVoice, mentionStatus |
| `DiscoveredCompetitor` | #5 (new competitors from analysis) | name, mentionCount, confidenceScore, sampleContexts |
| `GeoRanking` | #12 (geo ranking) | geo, geoScore, industryRank, shareOfVoice, visibilityBreakdown, competitorShares |
| `LeaderboardSnapshot` | pure DB computation (no AI) | rankings, yourRank, yourShareOfVoice |
| `Alert` | pure DB computation (no AI) | type, severity, title, message |
