# Citation Extraction - Quick Start Guide

## TL;DR

Enhanced citation extraction is now **automatic** for all three providers. You get:
- **URLs** (same as before)
- **Titles** (new)
- **Snippets** (new)
- **Confidence scores** (new for Gemini)
- **Text mapping** (new for OpenAI/Gemini)

**No code changes required.** Everything works out of the box.

---

## 30-Second Setup

### 1. Enable OpenAI Web Search (REQUIRED)

```bash
# Add to .env
OPENAI_USE_RESPONSES_API=true
```

### 2. Optional: Enable Debug Logging

```bash
# Add to .env
LLM_DEBUG=true
```

### 3. That's it!

Run your simulations as normal. Enhanced citations are automatically extracted.

---

## What Changed

### Before
```typescript
{
  citations: ['https://example.com', 'https://another.com']
}
```

### After
```typescript
{
  citations: ['https://example.com', 'https://another.com'],  // Still here
  enhancedCitations: [                                         // NEW
    {
      url: 'https://example.com',
      title: 'Example Page Title',
      snippet: 'This is a snippet from the page...',
      position: 1,
      confidence: 0.95  // Gemini only
    }
  ]
}
```

---

## Provider Comparison

| Feature | Gemini | OpenAI | Perplexity |
|---------|--------|--------|------------|
| **URL** | ✅ | ✅ | ✅ |
| **Title** | ✅ | ⚠️ Sometimes | ✅ |
| **Snippet** | ✅ | ❌ | ✅ |
| **Confidence** | ✅ | ❌ | ⚠️ Sometimes |
| **Text Indices** | ✅ (segments) | ✅ (precise) | ❌ |
| **Cited Text** | ❌ | ✅ | ❌ |

**Legend:**
- ✅ Always available
- ⚠️ Sometimes available (depends on API response)
- ❌ Not available

---

## Usage Examples

### Example 1: Run Simulation (No Changes Needed)

```typescript
// This code is UNCHANGED
const result = await simulationService.runSimulation(promptId, model)

// Backward compatible - still works
console.log(result.citations)
// ['https://example.com', 'https://another.com']

// NEW - enhanced citations automatically available
console.log(result.enhancedCitations)
// [{ url: '...', title: '...', snippet: '...', ... }]
```

### Example 2: Validate Citations (Optional)

```typescript
import citationService from './services/citation.service'

// Validate URLs before processing
const validated = await citationService.validateCitationsBulk(
  result.enhancedCitations,
  { checkAccessibility: true, parallelRequests: 10 }
)

// Filter out broken URLs
const validCitations = citationService.filterValidCitations(validated)
console.log(`${validCitations.length}/${result.enhancedCitations.length} citations are accessible`)
```

### Example 3: Access Rich Metadata

```typescript
result.enhancedCitations?.forEach(citation => {
  console.log(`URL: ${citation.url}`)
  console.log(`Title: ${citation.title || 'N/A'}`)
  console.log(`Snippet: ${citation.snippet || 'N/A'}`)
  console.log(`Position: ${citation.position}`)

  // Gemini-specific
  if (citation.confidence) {
    console.log(`Confidence: ${(citation.confidence * 100).toFixed(1)}%`)
  }

  // OpenAI-specific
  if (citation.citationText) {
    console.log(`Cited text: "${citation.citationText}"`)
  }
})
```

---

## Debug Output

Enable debug logging to see what's being extracted:

```bash
LLM_DEBUG=true npm run dev
```

**Expected output:**

```
[Gemini Grounding] Extracted 5 citations with metadata
[OpenAI Web Search] Extracted 3 unique citations
[OpenAI Web Search] Enhanced citations: 3
[Perplexity] Extracted 4 citations with metadata
```

---

## Troubleshooting

### Citations Not Appearing?

1. **Check provider is enabled:**
   ```bash
   # Gemini: Always enabled with googleSearch tool
   # OpenAI: Must enable Responses API
   echo $OPENAI_USE_RESPONSES_API  # Should be 'true'
   # Perplexity: Always enabled
   ```

2. **Check model compatibility:**
   - ❌ OpenAI nano models (no web search)
   - ✅ GPT-4.1 (gpt-4.1-2025-04-14)
   - ✅ Gemini 2.0-flash-exp
   - ✅ Perplexity Sonar/Sonar Pro

3. **Enable debug logs:**
   ```bash
   LLM_DEBUG=true npm run dev
   ```

### Metadata Missing?

**This is normal!** Not all fields are always populated:
- Gemini: Snippets may be missing
- OpenAI: Titles sometimes missing
- Perplexity: Depends on response format

Citations still work with partial metadata.

### Slow Processing?

1. **Increase concurrency:**
   ```bash
   GEMINI_CONCURRENCY=5
   OPENAI_CONCURRENCY=10
   PERPLEXITY_CONCURRENCY=10
   ```

2. **Skip validation during batch runs:**
   - Validation happens in background automatically
   - No need to call it manually during simulations

---

## Key Files

### Implementation
- `/Users/anmol/Documents/geo/backend/src/services/simulation.service.ts` - Main extraction logic
- `/Users/anmol/Documents/geo/backend/src/services/citation.service.ts` - Processing and validation
- `/Users/anmol/Documents/geo/backend/src/types/citations.ts` - Type definitions

### Documentation
- `/Users/anmol/Documents/geo/backend/docs/CITATION_EXTRACTION_GUIDE.md` - Full guide
- `/Users/anmol/Documents/geo/backend/docs/CITATION_IMPROVEMENTS_SUMMARY.md` - Implementation details
- `/Users/anmol/Documents/geo/backend/docs/CITATION_QUICK_START.md` - This file

---

## Configuration Cheat Sheet

### Minimal (Required)
```bash
# OpenAI only
OPENAI_USE_RESPONSES_API=true
```

### Recommended
```bash
# Enable web search
OPENAI_USE_RESPONSES_API=true

# Set timeouts (grounding takes longer)
GEMINI_GROUNDING_TIMEOUT_MS=120000
OPENAI_TIMEOUT_MS=120000
PERPLEXITY_TIMEOUT_MS=120000

# Configure concurrency
GEMINI_CONCURRENCY=3
OPENAI_CONCURRENCY=5
PERPLEXITY_CONCURRENCY=5
```

### Debug
```bash
# Enable detailed logging
LLM_DEBUG=true
```

---

## Testing Checklist

- [ ] Set `OPENAI_USE_RESPONSES_API=true`
- [ ] Enable `LLM_DEBUG=true`
- [ ] Run simulation with Gemini model
- [ ] Run simulation with OpenAI model (gpt-4.1)
- [ ] Run simulation with Perplexity model (sonar-pro)
- [ ] Check logs for "Extracted N citations with metadata"
- [ ] Verify `enhancedCitations` array in response
- [ ] Confirm titles/snippets are populated
- [ ] Check database for stored metadata

---

## FAQ

**Q: Do I need to change my code?**
A: No. Enhanced citations work automatically. Existing code still works.

**Q: Will this slow down simulations?**
A: No. Zero additional API calls. Metadata is extracted from existing responses.

**Q: What if I don't want enhanced citations?**
A: Just ignore the `enhancedCitations` field. Simple `citations` array still works.

**Q: Can I disable validation?**
A: Validation only runs when you explicitly call `validateCitationsBulk()`. It's off by default.

**Q: What about rate limiting?**
A: Each provider has independent concurrency limits. Adjust via environment variables if needed.

**Q: Are there breaking changes?**
A: No. 100% backward compatible.

---

## Quick Links

- **Full Guide:** [CITATION_EXTRACTION_GUIDE.md](./CITATION_EXTRACTION_GUIDE.md)
- **Implementation Summary:** [CITATION_IMPROVEMENTS_SUMMARY.md](./CITATION_IMPROVEMENTS_SUMMARY.md)
- **Provider APIs:**
  - [Gemini Grounding](https://ai.google.dev/gemini-api/docs/grounding)
  - [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses)
  - [Perplexity API](https://docs.perplexity.ai/)

---

## Support

Issues? Check:
1. `LLM_DEBUG=true` logs
2. API keys are set
3. Models are correct
4. `OPENAI_USE_RESPONSES_API=true`

Still stuck? Review the [Full Guide](./CITATION_EXTRACTION_GUIDE.md).
