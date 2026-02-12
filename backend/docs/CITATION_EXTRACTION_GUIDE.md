# Enhanced Citation Extraction Guide

## Overview

This guide documents the optimized citation extraction implementation for the GEO platform across three AI providers: Gemini, OpenAI (GPT), and Perplexity.

## Architecture

### Provider-Specific Implementation

#### 1. Gemini (Google Search Grounding)

**Location:** `/Users/anmol/Documents/geo/backend/src/services/simulation.service.ts` (lines 732-834)

**API Used:** Google Gemini API with `googleSearch` tool

**How It Works:**
- Enables grounding via `tools: [{ googleSearch: {} }]`
- Extracts citations from `groundingMetadata.groundingChunks[]`
- Each chunk contains: `web.uri`, `web.title`, `web.snippet`
- Maps `groundingSupports` to track which citations support which text segments

**Metadata Extracted:**
```typescript
{
  url: string              // chunk.web.uri
  title: string            // chunk.web.title
  snippet: string          // chunk.web.snippet
  position: number         // Index-based position
  confidence: number       // From groundingSupports confidenceScores
  metadata: {
    chunkIndex: number
    source: 'gemini_grounding'
    groundingSupports: [{
      startIndex: number   // Text segment start
      endIndex: number     // Text segment end
      confidence: number   // Support confidence score
    }]
  }
}
```

**Best Practices:**
- Gemini's grounding is most accurate for recent information
- Confidence scores indicate how strongly the source supports the claim
- Title and snippet are always populated when available
- Use `LLM_DEBUG=true` to see full grounding metadata

**Example Usage:**
```bash
# Enable debug logging to see all metadata
LLM_DEBUG=true

# Configure timeout for grounding requests (default 120s)
GEMINI_GROUNDING_TIMEOUT_MS=120000
```

---

#### 2. OpenAI (Responses API with Web Search)

**Location:** `/Users/anmol/Documents/geo/backend/src/services/simulation.service.ts` (lines 495-598)

**API Used:** OpenAI Responses API with `web_search_preview` tool

**How It Works:**
- Uses `openai.responses.create()` with `tools: [{ type: 'web_search_preview' }]`
- Extracts citations from `content.annotations[]` where `type === 'url_citation'`
- Annotations include text indices showing exactly where citation is used

**Metadata Extracted:**
```typescript
{
  url: string              // annotation.url
  title: string            // annotation.title
  startIndex: number       // annotation.start_index
  endIndex: number         // annotation.end_index
  citationText: string     // Extracted from answer using indices
  position: number         // Deduplication-aware position
  metadata: {
    source: 'openai_web_search'
  }
}
```

**Best Practices:**
- Responses API is the ONLY way to get web-grounded citations from OpenAI
- Legacy Chat Completions API does NOT support web search
- Start/end indices allow precise text-to-citation mapping
- Set `OPENAI_USE_RESPONSES_API=false` to disable (not recommended)

**Example Usage:**
```bash
# Enable Responses API (enabled by default)
OPENAI_USE_RESPONSES_API=true

# Model selection (nano models will auto-fallback)
OPENAI_MODEL=gpt-4.1-2025-04-14
OPENAI_WEB_SEARCH_MODEL=gpt-4.1-2025-04-14  # Override for web search
```

**Known Limitations:**
- Nano models don't support web search (will auto-fallback to main model)
- Title may sometimes be missing

---

#### 3. Perplexity (Sonar API)

**Location:** `/Users/anmol/Documents/geo/backend/src/services/simulation.service.ts` (lines 631-723)

**API Used:** Perplexity Chat Completions API (compatible with Sonar models)

**How It Works:**
- Standard chat completions API call
- Citations returned in response metadata
- Checks three possible locations:
  - `response.data.citations`
  - `response.data.choices[0].citations`
  - `response.data.choices[0].message.citations`
- Citations can be strings OR objects with metadata

**Metadata Extracted:**
```typescript
{
  url: string              // citation.url / citation.source / citation.link
  title: string            // citation.title
  snippet: string          // citation.text / citation.snippet / citation.summary
  position: number         // Array index
  metadata: {
    source: 'perplexity'
    relevanceScore: number // citation.score (if available)
  }
}
```

**Best Practices:**
- Perplexity has the most flexible citation format
- Always returns citations for Sonar models
- Snippet/text field contains relevant excerpt from source
- Use Sonar Pro for highest citation quality

**Example Usage:**
```bash
# Configure Perplexity
PERPLEXITY_API_KEY=your_key_here
PERPLEXITY_MODEL=sonar-pro  # or sonar, sonar-reasoning
PERPLEXITY_API_URL=https://api.perplexity.ai  # Optional override
```

---

## Enhanced Citation Types

### Type Definitions

Location: `/Users/anmol/Documents/geo/backend/src/types/citations.ts`

```typescript
export interface EnhancedCitationInput {
  url: string              // Required: The citation URL
  title?: string           // Page title
  snippet?: string         // Content excerpt
  position?: number        // Citation rank/position
  startIndex?: number      // Text start position (OpenAI)
  endIndex?: number        // Text end position (OpenAI)
  citationText?: string    // Exact cited text (OpenAI)
  confidence?: number      // Confidence score (Gemini)
  metadata?: Record<string, any>  // Provider-specific metadata
}
```

---

## Citation Processing Flow

### 1. Extraction Phase (Simulation Service)

```typescript
// In runSimulation()
const response = await this.getAIResponse(promptText, model, context)

// Response includes:
{
  answer: string,
  citations: string[],           // Simple URLs (backward compatible)
  enhancedCitations?: EnhancedCitationInput[],  // Full metadata
  provider: 'gemini' | 'openai' | 'perplexity',
  model: string
}
```

### 2. Processing Phase (Citation Service)

Location: `/Users/anmol/Documents/geo/backend/src/services/citation.service.ts`

**For Enhanced Citations:**
```typescript
citationService.processEnhancedCitationsBackground(
  simulationId,
  companyId,
  result.enhancedCitations
)
```

**Fallback for Simple Citations:**
```typescript
citationService.processCitationsBackground(
  simulationId,
  companyId,
  result.citations.map((url, index) => ({ url, position: index + 1 }))
)
```

### 3. Storage Phase

- **CitationSource** table: Tracks unique URLs per company
  - Stores: url, domain, pageTitle, mediaType, citationCount, shareOfVoice
  - Deduplicated by `companyId_url` unique constraint

- **Citation** table: Individual citation instances
  - Links to: Simulation, CitationSource
  - Stores: url, title, position, metadata (JSON)
  - Metadata includes: snippet, providerMetadata, groundingSupports

### 4. Validation Phase (Optional)

**URL Accessibility Check:**
```typescript
const validated = await citationService.validateCitationsBulk(
  enhancedCitations,
  {
    checkAccessibility: true,
    parallelRequests: 10,
    timeoutMs: 10000
  }
)

const validCitations = citationService.filterValidCitations(validated)
```

**Brand Mention Verification:**
```typescript
// Automatic for UNCHECKED citations
await citationService.batchCheckMentions(companyId, limit)

// Manual for specific source
const status = await citationService.checkMentionStatus(
  citationSourceId,
  companyName,
  companyKeywords,
  companyDomain
)
```

---

## Configuration Options

### Environment Variables

```bash
# Gemini Configuration
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.0-flash-exp
GEMINI_GROUNDING_TIMEOUT_MS=120000  # Grounding takes longer
GEMINI_MAX_ATTEMPTS=3
GEMINI_RETRY_DELAY_MS=400
GEMINI_THROTTLE_MS=0  # Min interval between requests
GEMINI_CONCURRENCY=3  # Parallel request limit

# OpenAI Configuration
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4.1-2025-04-14
OPENAI_MODEL_FAST=gpt-4.1-mini
OPENAI_USE_RESPONSES_API=true  # Enable web search
OPENAI_WEB_SEARCH_MODEL=gpt-4.1-2025-04-14  # Override for web search
OPENAI_TIMEOUT_MS=120000
OPENAI_CONCURRENCY=5

# Perplexity Configuration
PERPLEXITY_API_KEY=your_key_here
PERPLEXITY_MODEL=sonar-pro
PERPLEXITY_API_URL=https://api.perplexity.ai
PERPLEXITY_TIMEOUT_MS=120000
PERPLEXITY_MAX_ATTEMPTS=3
PERPLEXITY_RETRY_DELAY_MS=400
PERPLEXITY_CONCURRENCY=5

# Debug
LLM_DEBUG=true  # Enable detailed logging
```

---

## Data Quality Improvements

### What Was Missing Before

1. **Gemini:**
   - ❌ Only extracted URLs
   - ✅ Now extracts: title, snippet, confidence scores, text segment mapping

2. **OpenAI:**
   - ❌ Only extracted URLs from annotations
   - ✅ Now extracts: title, start/end indices, cited text context

3. **Perplexity:**
   - ❌ Treated citations as plain strings
   - ✅ Now extracts: title, snippet/text, relevance scores (when available)

### New Capabilities

1. **Text-to-Citation Mapping:**
   - OpenAI: Exact character positions (`startIndex`, `endIndex`)
   - Gemini: Segment-level grounding (`groundingSupports`)

2. **Citation Quality Signals:**
   - Gemini: Confidence scores (0-1)
   - Perplexity: Relevance scores
   - All: Position/rank information

3. **Content Preview:**
   - Gemini: `snippet` field (search result snippet)
   - Perplexity: `text` field (relevant excerpt)
   - OpenAI: `citationText` (extracted from response)

4. **Validation Layer:**
   - URL accessibility checks (HTTP HEAD)
   - Brand mention verification
   - Bulk validation with parallelism

---

## Usage Examples

### Example 1: Run Simulation with Enhanced Citations

```typescript
import simulationService from './services/simulation.service'

const result = await simulationService.runSimulation(promptId, 'gemini-2.0-flash-exp')

console.log('Simple citations:', result.citations)
// ['https://example.com', 'https://another.com']

console.log('Enhanced citations:', result.enhancedCitations)
// [
//   {
//     url: 'https://example.com',
//     title: 'Example Page',
//     snippet: 'This is a snippet from the page...',
//     position: 1,
//     confidence: 0.95,
//     metadata: { source: 'gemini_grounding', ... }
//   }
// ]
```

### Example 2: Validate Citations Before Processing

```typescript
import citationService from './services/citation.service'

// Validate accessibility
const validated = await citationService.validateCitationsBulk(
  result.enhancedCitations,
  { checkAccessibility: true, parallelRequests: 10 }
)

// Filter out broken URLs
const validCitations = citationService.filterValidCitations(validated)

// Process only valid citations
await citationService.processEnhancedCitations(
  simulationId,
  companyId,
  validCitations
)
```

### Example 3: Debug Citation Extraction

```bash
# Enable debug mode
export LLM_DEBUG=true

# Run simulation
npm run dev
```

**Debug Output:**
```
[Gemini Grounding] Raw metadata: { ... }
[Gemini Grounding] Extracted 5 citations with metadata
[OpenAI Web Search] Using model: gpt-4.1-2025-04-14
[OpenAI Web Search] Found 3 annotations
[OpenAI Web Search] Extracted 3 unique citations
[OpenAI Web Search] Enhanced citations: 3
[Perplexity] Raw response data: { ... }
[Perplexity] Extracted 4 citations with metadata
```

---

## Performance Considerations

### Concurrency Settings

Each provider has independent concurrency limits to prevent rate limiting:

- **Gemini:** Default 3 concurrent requests (Google is conservative)
- **OpenAI:** Default 5 concurrent requests
- **Perplexity:** Default 5 concurrent requests

Adjust via environment variables:
```bash
GEMINI_CONCURRENCY=3
OPENAI_CONCURRENCY=5
PERPLEXITY_CONCURRENCY=5
```

### Timeout Configuration

Grounding/web search requests take longer than standard LLM calls:

- **Gemini Grounding:** 120s default (can take 30-60s)
- **OpenAI Web Search:** 120s default
- **Perplexity:** 120s default

### Validation Performance

URL validation uses HTTP HEAD (fast):
- Parallel requests: 10 by default
- Timeout: 10s per URL
- For 100 citations: ~10-20 seconds total

---

## Troubleshooting

### Citations Not Appearing

1. **Check if grounding is enabled:**
   ```bash
   # Gemini: googleSearch tool must be included
   # OpenAI: Responses API must be enabled
   echo $OPENAI_USE_RESPONSES_API  # Should be 'true'
   ```

2. **Check model compatibility:**
   - OpenAI: Nano models don't support web search
   - Gemini: Use 2.0-flash-exp or newer
   - Perplexity: Use sonar or sonar-pro models

3. **Enable debug logging:**
   ```bash
   LLM_DEBUG=true npm run dev
   ```

### Missing Metadata

1. **Gemini snippets missing:**
   - Normal - not all search results have snippets
   - Check `chunk.web` structure in debug logs

2. **OpenAI titles missing:**
   - Known limitation - not always populated
   - URL is always present

3. **Perplexity citations as strings:**
   - Older API format - still works
   - Newer responses include objects with metadata

### Performance Issues

1. **Slow citation processing:**
   - Increase concurrency limits
   - Disable validation for batch runs
   - Use background processing (already default)

2. **Rate limiting:**
   - Add throttle delays: `GEMINI_THROTTLE_MS=500`
   - Reduce concurrency
   - Increase retry delays

---

## Migration Notes

### Backward Compatibility

The implementation maintains full backward compatibility:

1. **Simple citations still work:**
   ```typescript
   result.citations  // Still returns string[]
   ```

2. **Legacy processing still supported:**
   ```typescript
   citationService.processCitationsBackground(...)  // Still works
   ```

3. **Enhanced citations are optional:**
   ```typescript
   result.enhancedCitations  // undefined if not available
   ```

### Upgrade Path

1. **No code changes required** - enhanced citations work automatically
2. **Database schema unchanged** - metadata stored in JSON fields
3. **Existing citations unaffected** - new fields are additive

---

## Testing

### Manual Testing

```bash
# Test Gemini
curl -X POST http://localhost:3001/api/simulations/run \
  -H "Content-Type: application/json" \
  -d '{"promptId": "...", "model": "gemini-2.0-flash-exp"}'

# Test OpenAI
curl -X POST http://localhost:3001/api/simulations/run \
  -H "Content-Type: application/json" \
  -d '{"promptId": "...", "model": "gpt-4.1-2025-04-14"}'

# Test Perplexity
curl -X POST http://localhost:3001/api/simulations/run \
  -H "Content-Type: application/json" \
  -d '{"promptId": "...", "model": "sonar-pro"}'
```

### Validation Testing

```typescript
// Test URL validation
const testCitations = [
  { url: 'https://google.com' },
  { url: 'https://invalid-domain-xyz.com' }
]

const validated = await citationService.validateCitationsBulk(testCitations)
console.log(validated)
// [
//   { url: 'https://google.com', validation: { accessible: true, status: 200 } },
//   { url: 'https://invalid-domain-xyz.com', validation: { accessible: false, error: '...' } }
// ]
```

---

## API Reference

### SimulationService

#### `runSimulation(promptId: string, model: string): Promise<SimulationResult>`

Returns enhanced simulation result with citations.

**Response:**
```typescript
{
  promptId: string
  aiModel: string
  aiProvider: 'openai' | 'gemini' | 'perplexity'
  responseText: string
  citations: string[]  // Simple URLs
  enhancedCitations?: EnhancedCitationInput[]  // Full metadata
  mentionsCompany: boolean
  recommendationPosition: number | null
  // ... other fields
}
```

### CitationService

#### `processEnhancedCitationsBackground(simulationId, companyId, citations): void`

Process enhanced citations in background (non-blocking).

#### `validateCitationsBulk(citations, options): Promise<ValidatedCitation[]>`

Validate citations with accessibility checks.

**Options:**
```typescript
{
  checkAccessibility?: boolean  // Default: true
  parallelRequests?: number     // Default: 10
  timeoutMs?: number            // Default: 10000
}
```

#### `filterValidCitations(validatedCitations): EnhancedCitationInput[]`

Filter out broken/inaccessible citations.

#### `batchCheckMentions(companyId, limit): Promise<void>`

Check brand mentions for unchecked citation sources.

---

## Future Enhancements

### Planned Improvements

1. **Smart Caching:**
   - Cache validated URLs to reduce redundant checks
   - TTL-based invalidation for broken URLs

2. **Citation Scoring:**
   - Combine confidence, position, and accessibility into quality score
   - Rank citations by quality for display

3. **Content Analysis:**
   - Extract key quotes from snippets
   - Sentiment analysis on citation context

4. **Real-time Monitoring:**
   - Webhook notifications for broken citations
   - Automatic revalidation schedules

### Contribution Guidelines

To extend citation extraction:

1. Add provider-specific types to `/types/citations.ts`
2. Implement extraction in `simulation.service.ts`
3. Update `citation.service.ts` for processing
4. Add tests and documentation
5. Update this guide

---

## Support

For issues or questions:
1. Check debug logs with `LLM_DEBUG=true`
2. Review provider-specific troubleshooting sections
3. Verify API keys and environment variables
4. Test with simple citations first
