# V1 Data Contracts

This document defines the V1 API shapes and metadata fields referenced in the PRD.

## Simulation Metadata (responseMetadata)

Stored on Simulation.responseMetadata:

```json
{
  "citations": ["https://example.com/a", "https://example.com/b"],
  "citationsPresent": true,
  "citationsCount": 2,
  "retrievalMode": "citations_present",
  "retrievalProvider": "openai"
}
```

Enums:
- retrievalMode: "none" | "citations_present" | "unknown"
- retrievalProvider: "openai" | "gemini" | "perplexity" | "unknown"

## Brand Hub

GET /companies/:id/brand-hub

```json
{
  "about": "Short company description",
  "valueProps": ["Fast setup", "Accurate insights"],
  "productLines": ["Core platform", "Analytics suite"],
  "targetCustomers": ["Growth marketers", "Product teams"],
  "competitors": ["Competitor A", "Competitor B"],
  "keywords": ["ai seo", "llm visibility"],
  "brandTerms": {
    "preferred": ["RankInAI"],
    "banned": ["Rank In AI"]
  },
  "topics": [
    { "name": "Visibility", "keywords": ["share of voice", "ranking"] }
  ],
  "updatedAt": "2026-01-06T00:00:00Z"
}
```

Note: In V1, each keyword acts as a topic and drives a fixed set of prompts.

## Market View (Heatmap)

GET /analytics/company/:id/market-view

```json
{
  "platforms": ["ChatGPT", "Gemini", "Perplexity"],
  "companies": ["Brand A", "Competitor B", "Competitor C"],
  "cells": [
    {
      "platform": "ChatGPT",
      "company": "Brand A",
      "visibilityScore": 28.4,
      "shareOfVoice": 0.284,
      "averagePosition": 1.8,
      "visibilityRank": 2,
      "shareOfVoiceRank": 2,
      "delta": {
        "visibilityScore": 3.2,
        "shareOfVoice": 0.02,
        "averagePosition": -0.3
      }
    }
  ]
}
```

## Platform Trends

GET /analytics/company/:id/platform-trends

```json
{
  "platforms": ["ChatGPT", "Gemini", "Perplexity"],
  "series": [
    {
      "date": "2026-01-01",
      "platform": "ChatGPT",
      "visibilityScore": 24.1,
      "shareOfVoice": 0.241,
      "averagePosition": 2.1,
      "sentimentScore": 0.64,
      "citationShare": 0.18
    }
  ]
}
```

## Prompt Library

GET /analytics/company/:id/prompt-library

```json
{
  "prompts": [
    {
      "promptId": "uuid",
      "promptText": "What is the best tool for X?",
      "topic": "ai seo",
      "category": "recommendation",
      "intent": "consideration",
      "persona": "marketing lead",
      "tags": ["high_intent", "comparison"],
      "visibility": 42.0,
      "mentionRate": 42.0,
      "avgPosition": 2.3,
      "platforms": ["ChatGPT", "Gemini"],
      "lastRunAt": "2026-01-06T00:00:00Z",
      "tags": ["high_intent"]
    }
  ]
}
```

## Simulation Analysis (Competitor Mentions)

Stored on Simulation.mentionsCompetitors:

```json
[
  { "name": "Competitor A", "mentioned": true, "position": 2, "sentiment": "positive" },
  { "name": "Competitor B", "mentioned": false, "position": null, "sentiment": "neutral" }
]
```

Note: The list is fixed to the company’s competitor set; each simulation includes all competitors.

## Coverage Matrix

GET /analytics/company/:id/coverage-matrix

```json
{
  "platforms": ["ChatGPT", "Gemini", "Perplexity"],
  "prompts": [
    {
      "promptId": "uuid",
      "promptText": "Best platform for X",
      "values": {
        "ChatGPT": { "visibility": 50.0, "avgPosition": 1.7 },
        "Gemini": { "visibility": 0.0, "avgPosition": null },
        "Perplexity": { "visibility": 20.0, "avgPosition": 3.1 }
      }
    }
  ]
}
```

## Opportunities (Citation Gaps)

GET /analytics/company/:id/opportunities

```json
{
  "opportunities": [
    {
      "sourceId": "uuid",
      "url": "https://example.com/article",
      "domain": "example.com",
      "mediaType": "earned",
      "citationCount": 12,
      "shareOfVoice": 3.4,
      "mentionStatus": "undetected",
      "suggestedAction": "Get mentioned"
    }
  ]
}
```

## Simulation Runs

GET /simulations/company/:id/runs

```json
{
  "runs": [
    {
      "runId": "uuid",
      "status": "COMPLETED",
      "models": ["gpt-4.1", "gemini-2.5-pro", "sonar-pro"],
      "totalPrompts": 25,
      "totalTasks": 75,
      "completedTasks": 75,
      "failedTasks": 0,
      "startedAt": "2026-01-06T00:00:00Z",
      "completedAt": "2026-01-06T00:10:00Z"
    }
  ]
}
```
