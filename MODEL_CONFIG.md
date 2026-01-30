# AI Model Configuration

This document defines the model IDs and environment variables used in V1.

## Environment Variables

Add these to `backend/.env`:

```env
# OpenAI
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-4.1-2025-04-14
OPENAI_MODEL_FAST=gpt-4.1-mini

# Gemini
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-pro

# Perplexity
PERPLEXITY_API_KEY=your-perplexity-api-key
PERPLEXITY_MODEL=sonar-pro
```

Optional unpinned (if you do not want a snapshot):

```env
OPENAI_MODEL=gpt-4.1
```

## Supported Models (V1)

OpenAI:
- gpt-4.1
- gpt-4.1-2025-04-14
- gpt-4.1-mini

Gemini:
- gemini-2.5-pro
- gemini-2.5-flash-lite

Perplexity:
- sonar-pro
- sonar
- sonar-deep-research
- sonar-reasoning-pro

## Recommended Setups

Balanced (default):
```env
OPENAI_MODEL=gpt-4.1-2025-04-14
OPENAI_MODEL_FAST=gpt-4.1-mini
GEMINI_MODEL=gemini-2.5-pro
PERPLEXITY_MODEL=sonar-pro
```

Lower cost:
```env
OPENAI_MODEL=gpt-4.1-mini
OPENAI_MODEL_FAST=gpt-4.1-mini
GEMINI_MODEL=gemini-2.5-flash-lite
PERPLEXITY_MODEL=sonar
```

Research-heavy:
```env
OPENAI_MODEL=gpt-4.1-2025-04-14
GEMINI_MODEL=gemini-2.5-pro
PERPLEXITY_MODEL=sonar-deep-research
```

## Notes
- OpenAI models are used for analysis, prompt generation, and response analysis.
- Gemini and Perplexity models are used for simulations; the exact selection is set per run.
