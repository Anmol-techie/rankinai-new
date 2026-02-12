import { openai } from '../lib/openai'

export enum TrustTier {
  TIER_1 = 'TIER_1',
  TIER_2 = 'TIER_2',
  TIER_3 = 'TIER_3',
}

export const TRUST_TIER_WEIGHTS: Record<TrustTier, number> = {
  [TrustTier.TIER_1]: 3,
  [TrustTier.TIER_2]: 2,
  [TrustTier.TIER_3]: 1,
}

// In-memory cache: domain -> TrustTier (persists for process lifetime)
const tierCache = new Map<string, TrustTier>()

/**
 * Classify a domain's authority tier using AI.
 * Results are cached in-memory so each domain is only classified once per process.
 */
export async function getDomainTrustTier(domain: string): Promise<TrustTier> {
  // Normalize: strip www.
  let normalized = domain.toLowerCase()
  if (normalized.startsWith('www.')) {
    normalized = normalized.slice(4)
  }

  // Check cache first
  const cached = tierCache.get(normalized)
  if (cached) return cached

  // Call AI to classify
  try {
    const tier = await classifyDomainTier(normalized)
    tierCache.set(normalized, tier)
    return tier
  } catch (error) {
    console.error(`Failed to classify domain ${normalized}, defaulting to TIER_3:`, error)
    tierCache.set(normalized, TrustTier.TIER_3)
    return TrustTier.TIER_3
  }
}

/**
 * Classify a batch of domains in a single AI call (for backfill efficiency).
 */
export async function getDomainTrustTierBatch(domains: string[]): Promise<Map<string, TrustTier>> {
  const results = new Map<string, TrustTier>()
  const uncached: string[] = []

  // Separate cached vs uncached
  for (const domain of domains) {
    let normalized = domain.toLowerCase()
    if (normalized.startsWith('www.')) normalized = normalized.slice(4)
    const cached = tierCache.get(normalized)
    if (cached) {
      results.set(domain, cached)
    } else {
      uncached.push(normalized)
    }
  }

  if (uncached.length === 0) return results

  // Process in batches of 30 for efficiency
  for (let i = 0; i < uncached.length; i += 30) {
    const batch = uncached.slice(i, i + 30)
    try {
      const batchResults = await classifyDomainTierBatch(batch)
      for (const [domain, tier] of batchResults) {
        tierCache.set(domain, tier)
        results.set(domain, tier)
      }
    } catch (error) {
      console.error(`Failed to classify domain batch, defaulting to TIER_3:`, error)
      for (const domain of batch) {
        tierCache.set(domain, TrustTier.TIER_3)
        results.set(domain, TrustTier.TIER_3)
      }
    }
  }

  return results
}

async function classifyDomainTier(domain: string): Promise<TrustTier> {
  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL_FAST || 'gpt-4.1-mini',
    messages: [
      {
        role: 'system',
        content: CLASSIFICATION_SYSTEM_PROMPT,
      },
      {
        role: 'user',
        content: `Classify this domain: ${domain}`,
      },
    ],
    response_format: { type: 'json_object' },
    max_completion_tokens: 100,
    temperature: 0,
  })

  const content = response.choices[0]?.message?.content
  if (!content) return TrustTier.TIER_3

  try {
    const parsed = JSON.parse(content)
    return parseTierResponse(parsed.tier)
  } catch {
    return TrustTier.TIER_3
  }
}

async function classifyDomainTierBatch(domains: string[]): Promise<Map<string, TrustTier>> {
  const response = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL_FAST || 'gpt-4.1-mini',
    messages: [
      {
        role: 'system',
        content: CLASSIFICATION_SYSTEM_PROMPT_BATCH,
      },
      {
        role: 'user',
        content: `Classify these domains:\n${domains.join('\n')}`,
      },
    ],
    response_format: { type: 'json_object' },
    max_completion_tokens: 2000,
    temperature: 0,
  })

  const content = response.choices[0]?.message?.content
  const results = new Map<string, TrustTier>()

  if (!content) {
    domains.forEach(d => results.set(d, TrustTier.TIER_3))
    return results
  }

  try {
    const parsed = JSON.parse(content)
    const classifications = parsed.domains || parsed.results || parsed
    if (Array.isArray(classifications)) {
      for (const entry of classifications) {
        results.set(entry.domain, parseTierResponse(entry.tier))
      }
    } else if (typeof classifications === 'object') {
      for (const [domain, tier] of Object.entries(classifications)) {
        results.set(domain, parseTierResponse(tier as string))
      }
    }
  } catch {
    // fallback
  }

  // Fill any missing with TIER_3
  for (const domain of domains) {
    if (!results.has(domain)) {
      results.set(domain, TrustTier.TIER_3)
    }
  }

  return results
}

function parseTierResponse(tier: unknown): TrustTier {
  if (typeof tier !== 'string') return TrustTier.TIER_3
  const upper = tier.toUpperCase().replace(/\s+/g, '_')
  if (upper === 'TIER_1' || upper === '1' || upper === 'TIER1') return TrustTier.TIER_1
  if (upper === 'TIER_2' || upper === '2' || upper === 'TIER2') return TrustTier.TIER_2
  return TrustTier.TIER_3
}

/**
 * Get the numeric weight for a trust tier.
 */
export function getTrustTierWeight(tier: TrustTier): number {
  return TRUST_TIER_WEIGHTS[tier] ?? 1
}

const CLASSIFICATION_SYSTEM_PROMPT = `You are a domain authority classifier. Given a website domain, classify it into one of three tiers based on its authority and trustworthiness as a citation source.

**TIER_1** (Gold - highest authority): Major globally-recognized authoritative sources.
- Major news outlets (nytimes.com, bbc.com, reuters.com, wsj.com, bloomberg.com)
- Premier tech publications (techcrunch.com, wired.com, theverge.com, arstechnica.com)
- Top business publications (forbes.com, fortune.com, hbr.org)
- Top consulting firms (mckinsey.com, bcg.com, deloitte.com)
- Academic/research publishers (nature.com, science.org, arxiv.org, ieee.org)
- Government domains (.gov, .gov.uk, who.int, un.org)
- Major research firms (gartner.com, forrester.com, statista.com)
- Major reference (wikipedia.org, britannica.com)

**TIER_2** (Silver - quality source): Respected industry and specialized sources.
- Quality tech communities (stackoverflow.com, github.com, dev.to)
- Industry publications (searchengineland.com, adweek.com, venturebeat.com)
- Well-known business sites (businessinsider.com, investopedia.com, fastcompany.com)
- Official platform docs (aws.amazon.com, developer.mozilla.org, cloud.google.com)
- Established review/comparison sites (pcmag.com, consumerreports.org, wirecutter.com)
- Known security blogs (krebsonsecurity.com, darkreading.com)
- Leading universities (.edu domains from top institutions)

**TIER_3** (Bronze - standard source): Everything else.
- Personal blogs, unknown domains, small niche sites, forums, random content sites

Respond with JSON: {"tier": "TIER_1"} or {"tier": "TIER_2"} or {"tier": "TIER_3"}`

const CLASSIFICATION_SYSTEM_PROMPT_BATCH = `You are a domain authority classifier. Given a list of website domains, classify each into one of three tiers based on its authority and trustworthiness as a citation source.

**TIER_1** (Gold - highest authority): Major globally-recognized authoritative sources.
- Major news outlets, premier tech/business publications, academic publishers, government domains, major research firms, major reference sites.

**TIER_2** (Silver - quality source): Respected industry and specialized sources.
- Quality tech communities, industry publications, well-known business sites, official platform docs, established review sites, leading universities.

**TIER_3** (Bronze - standard source): Everything else.
- Personal blogs, unknown domains, small niche sites, forums.

Respond with JSON: {"domains": [{"domain": "example.com", "tier": "TIER_1"}, ...]}`
