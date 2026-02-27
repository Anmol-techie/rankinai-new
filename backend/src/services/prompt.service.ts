import { z } from 'zod'
import prisma from '../lib/db'
import { openai } from '../lib/openai'
import { trackTokenUsage } from './token-tracking.service'

export interface GeneratedPrompt {
  text: string
  topic?: string
  targetPersona?: string
  intentType?: string
  lengthType?: string
  difficulty?: string
  specificity?: string
  bucket?: string
  brandAwareness?: string
  region?: string
}

// Human-readable region names for prompt injection
const REGION_DISPLAY_NAMES: Record<string, string> = {
  GLOBAL: '',
  US: 'United States',
  UK: 'United Kingdom',
  INDIA: 'India',
  UAE: 'UAE',
  EUROPE: 'Europe',
  CANADA: 'Canada',
  AUSTRALIA: 'Australia',
  GERMANY: 'Germany',
  SINGAPORE: 'Singapore',
  ASIA_PACIFIC: 'Asia Pacific',
  LATAM: 'Latin America',
}

const generatedPromptSchema = z.object({
  text: z.string().optional(),
  script: z.string().optional(),
  prompt: z.string().optional(),
  topic: z.string().optional(),
  targetPersona: z.string().optional().default(''),
  intentType: z.string().optional(),
  lengthType: z.string().optional(),
  difficulty: z.string().optional(),
  specificity: z.string().optional(),
  bucket: z.string().optional(),
  brandAwareness: z.string().optional(),
}).transform((data) => ({
  text: (data.text || data.script || data.prompt || '').trim(),
  topic: data.topic,
  targetPersona: (data.targetPersona ?? '').trim(),
  intentType: data.intentType,
  lengthType: data.lengthType,
  difficulty: data.difficulty,
  specificity: data.specificity,
  bucket: data.bucket,
  brandAwareness: data.brandAwareness,
}))

const promptListSchema = z.object({
  prompts: z.array(generatedPromptSchema),
})

export class PromptService {
  private static readonly MAX_PROMPTS = 75
  private static readonly PROMPTS_PER_TOPIC = 75
  private static readonly MIN_PROMPT_WORDS = Number(process.env.PROMPT_MIN_WORDS || 3)
  private static readonly MIN_PROMPT_LENGTH = Number(process.env.PROMPT_MIN_LENGTH || 8)
  private static readonly MAX_PROMPT_WORDS = Number(process.env.PROMPT_MAX_WORDS || 26)
  private static readonly MAX_PROMPT_LENGTH = Number(process.env.PROMPT_MAX_LENGTH || 200)
  private static readonly MAX_PROMPT_SENTENCES = Number(process.env.PROMPT_MAX_SENTENCES || 1)
  private static readonly TOPIC_CONCURRENCY = Number(process.env.PROMPT_TOPIC_CONCURRENCY || 4)

  /**
   * Generate prompts automatically based on company profile
   */
  async generatePrompts(
    companyId: string,
    personasOverride?: Array<{ name: string; description?: string | null; country?: string | null }>
  ): Promise<GeneratedPrompt[]> {
    try {
      // Get company data with personas
      const [company, personas] = await Promise.all([
        prisma.company.findUnique({
          where: { id: companyId },
          include: {
            competitors: true,
          },
        }),
        prisma.persona.findMany({
          where: {
            companyId,
            isArchived: false,
          },
          orderBy: { createdAt: 'desc' },
        }),
      ])

      if (!company || !company.analyzedData) {
        throw new Error('Company not found or not analyzed')
      }

      const analyzedData = company.analyzedData as any

      // Generate prompts using AI
      const finalPersonas = Array.isArray(personasOverride) && personasOverride.length > 0
        ? personasOverride
        : personas
      const prompts = await this.callOpenAIForPrompts(company, analyzedData, finalPersonas)

      return prompts
    } catch (error) {
      console.error('Prompt generation error:', error)
      throw new Error(`Failed to generate prompts: ${error}`)
    }
  }

  /**
   * Call OpenAI to generate realistic customer prompts
   */
  private async callOpenAIForPrompts(company: any, analyzedData: any, personas: any[]): Promise<GeneratedPrompt[]> {
    const brandHub = analyzedData.brandHub || {}
    const competitorNames = (() => {
      const fromCompany = Array.isArray(company.competitors)
        ? company.competitors.map((c: any) => c.name)
        : []
      const fromBrandHub = Array.isArray(brandHub.competitors)
        ? brandHub.competitors
        : []
      const fromOnboarding = typeof brandHub?.onboardingAnswers?.competitors === 'string'
        ? brandHub.onboardingAnswers.competitors.split(',')
        : []
      const all = [...fromCompany, ...fromBrandHub, ...fromOnboarding]
        .map((name: any) => (typeof name === 'string' ? name.trim() : ''))
        .filter(Boolean)
      return Array.from(new Set(all)).join(', ')
    })()
    const rawTopicList = this.buildTopicList(company, analyzedData)
    const maxTopics = Math.ceil(PromptService.MAX_PROMPTS / PromptService.PROMPTS_PER_TOPIC)
    const topicList = rawTopicList.slice(0, maxTopics)

    // buildTopicList now always returns at least one topic (has fallbacks)
    const topicCountLabel = rawTopicList.length > topicList.length
      ? `${topicList.length} (of ${rawTopicList.length})`
      : `${topicList.length}`
    console.log(`Generating prompts for ${topicCountLabel} topics: ${topicList.slice(0, 5).join(', ')}${topicList.length > 5 ? '...' : ''}`)

    const prompts: GeneratedPrompt[] = []
    let topicIndex = 0

    const runTopic = async () => {
      while (true) {
        if (prompts.length >= PromptService.MAX_PROMPTS) return
        const currentIndex = topicIndex
        if (currentIndex >= topicList.length) return
        topicIndex += 1

        const topic = topicList[currentIndex]
        const topicPrompts = await this.callOpenAIForTopicPrompts(
          company,
          analyzedData,
          brandHub,
          competitorNames,
          topic,
          personas
        )
        prompts.push(...topicPrompts)
      }
    }

    const concurrency = Math.max(1, PromptService.TOPIC_CONCURRENCY)
    const workers = Array.from(
      { length: Math.min(concurrency, topicList.length) },
      () => runTopic()
    )
    await Promise.all(workers)

    const bannedTerms = Array.isArray(brandHub?.brandTerms?.banned)
      ? brandHub.brandTerms.banned
          .map((term: any) => (typeof term === 'string' ? term.trim().toLowerCase() : ''))
          .filter(Boolean)
      : []
    const filteredPrompts = bannedTerms.length > 0
      ? prompts.filter(p => {
          const textLower = p.text.toLowerCase()
          if (bannedTerms.some((term: string) => textLower.includes(term))) {
            console.warn(`Filtered out prompt containing banned brand term: "${p.text}"`)
            return false
          }
          return true
        })
      : prompts

    return this.normalizePrompts(filteredPrompts)
  }

  private collectTopicStrings(input: unknown): string[] {
    if (!input) return []
    if (Array.isArray(input)) {
      return input.flatMap(item => this.collectTopicStrings(item))
    }
    if (typeof input === 'string') {
      return input
        .split(',')
        .map(value => value.trim())
        .filter(Boolean)
    }
    if (typeof input === 'object') {
      const candidate = (input as any).name || (input as any).title || (input as any).keyword
      if (typeof candidate === 'string') {
        return [candidate.trim()].filter(Boolean)
      }
    }
    return []
  }

  private buildTopicList(company: any, analyzedData: any): string[] {
    const brandHub = analyzedData.brandHub || {}
    const brandKeywords = this.collectTopicStrings(brandHub.keywords)
    if (brandKeywords.length > 0) {
      return Array.from(new Set(brandKeywords))
    }

    const topicClusters = this.collectTopicStrings(
      Array.isArray(brandHub.topics)
        ? brandHub.topics.map((topic: any) => [topic?.name, topic?.keywords])
        : []
    )
    const fallbackCandidates = [
      ...topicClusters,
      ...this.collectTopicStrings(brandHub.productLines),
      ...this.collectTopicStrings(brandHub.valueProps),
      ...this.collectTopicStrings(brandHub.targetCustomers),
      ...this.collectTopicStrings(analyzedData.topics),
      ...this.collectTopicStrings(analyzedData.keywords),
      ...this.collectTopicStrings(company.keywords),
      ...this.collectTopicStrings(analyzedData.keyFeatures),
      ...this.collectTopicStrings(analyzedData.uniqueSellingPropositions),
    ]

    if (fallbackCandidates.length > 0) {
      return Array.from(new Set(fallbackCandidates))
    }

    // Ultimate fallback: use industry + company name
    const ultimateFallback: string[] = []
    const analyzedIndustry = typeof analyzedData.industry === 'string' ? analyzedData.industry.trim() : ''
    const companyIndustry = typeof company.industry === 'string' ? company.industry.trim() : ''
    if (analyzedIndustry && analyzedIndustry.toLowerCase() !== 'unknown') {
      ultimateFallback.push(analyzedIndustry)
    }
    if (companyIndustry && companyIndustry.toLowerCase() !== 'unknown') {
      ultimateFallback.push(companyIndustry)
    }
    if (company.name) {
      ultimateFallback.push(`${company.name} services`)
    }

    return ultimateFallback.length > 0 ? Array.from(new Set(ultimateFallback)) : ['general services']
  }

  private async callOpenAIForTopicPrompts(
    company: any,
    analyzedData: any,
    brandHub: any,
    competitorNames: string,
    topic: string,
    personas: any[] = [],
    region?: string
  ): Promise<GeneratedPrompt[]> {
    // Use company's target regions - check both new field and legacy location settings
    const targetRegions = Array.isArray(company.targetRegions) && company.targetRegions.length > 0
      ? company.targetRegions
      : ['GLOBAL']
    const primaryRegion = region || company.primaryRegion || targetRegions[0] || 'GLOBAL'
    const isGlobal = primaryRegion === 'GLOBAL'

    // Get human-readable region name for prompt injection
    const regionDisplayName = REGION_DISPLAY_NAMES[primaryRegion] || primaryRegion

    // Legacy location settings fallback
    const locationSettings = brandHub?.locationSettings || {}
    const primaryLocations = Array.isArray(locationSettings.primaryLocations)
      ? locationSettings.primaryLocations.filter(Boolean)
      : []

    // Determine final location string for prompts (prefer city-level locations if provided)
    const locationList = primaryLocations.length > 0
      ? primaryLocations
      : (!isGlobal ? [regionDisplayName] : [])
    const locationString = locationList.join(', ')
    const isLocationBased = !isGlobal || primaryLocations.length > 0 || Boolean(locationSettings.isLocationBased)

    // Build rich persona descriptions from database
    const personaDescriptions = personas.length > 0
      ? personas.map((p, i) => {
          const countryInfo = p.country && p.country !== 'all' ? ` [${p.country}]` : ''
          return `${i + 1}. ${p.name}${countryInfo}: ${p.description || 'No description provided'}`
        }).join('\n')
      : ''

    const bucketTypes = ['discovery', 'comparison', 'trust_validation']
    const promptsPerBucket = Math.floor(PromptService.PROMPTS_PER_TOPIC / bucketTypes.length)

    const getString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
    const listFrom = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.map(item => getString(item)).filter(Boolean)
        : []
    const brandName = getString(company.name) || getString(analyzedData.companyName)
    const productName = getString(analyzedData.productName)
    const industry = getString(analyzedData.industry) || getString(company.industry)
    const overview = getString(company.overview) || getString(brandHub?.about) || getString(analyzedData.overview)
    const targetAudience = listFrom(analyzedData.targetAudience)
    const keyFeatures = listFrom(analyzedData.keyFeatures)
    const painPoints = listFrom(analyzedData.painPoints)
    const targetCustomer = getString(company.targetCustomer)

    const userPrompt = `
Generate exactly ${PromptService.PROMPTS_PER_TOPIC} UNIQUE, realistic prompts that real people would type into ChatGPT, Gemini, or Perplexity in 2026.

These prompts are for an AEO/GEO platform that measures "share of voice" in AI recommendations.
Prompts must be discovery/recommendation queries where AI would suggest, list, compare, or rank businesses/products/services in this category.

TOPIC / CATEGORY:
${topic}

--- BUSINESS CONTEXT ---
${brandName ? `BRAND NAME: ${brandName}` : ''}
${productName ? `PRODUCT/SERVICE (optional): ${productName}` : ''}
${competitorNames ? `KNOWN COMPETITORS: ${competitorNames}` : ''}
INDUSTRY / CATEGORY: ${industry}
WHAT THIS BUSINESS TYPE OFFERS: ${overview}
${targetCustomer ? `TARGET CUSTOMER: ${targetCustomer}` : ''}
TARGET USERS: ${targetAudience.join(', ')}
KEY CAPABILITIES: ${keyFeatures.join(', ')}
PAIN POINTS (use lightly): ${painPoints.join(', ')}
${isLocationBased ? `REGION / SERVICE AREA (MUST USE): ${locationString}` : ''}
PERSONAS (optional): ${personaDescriptions || ''}
--- END CONTEXT ---

ABSOLUTE REQUIREMENTS:

1) BUCKETS (MANDATORY)
Generate exactly ${PromptService.PROMPTS_PER_TOPIC} prompts total:
- ${promptsPerBucket} discovery (brand-agnostic)
- ${promptsPerBucket} comparison
- ${promptsPerBucket} trust_validation
Each prompt must include "bucket" with one of: ${bucketTypes.join(', ')}.

Bucket guidance:
- discovery: category-only suggestions, brand-agnostic. NEVER mention brand or competitor names.
- comparison: MUST be direct head-to-head comparisons using "${brandName}" vs a specific competitor from the KNOWN COMPETITORS list. Format: "${brandName} vs [Competitor]" style prompts. Compare products, services, features, pricing, quality, experience. Each comparison prompt MUST name both the brand AND one competitor.
  Examples: "${brandName} vs [Competitor] which is better for [use case]", "Compare ${brandName} and [Competitor] for [specific feature]", "${brandName} or [Competitor] — which offers better [aspect]"
- trust_validation: ask about trust, safety, legitimacy, reputation, or reviews. MUST ALWAYS mention the brand name.

2) BRAND AWARENESS LABELING
- Each prompt must include "brandAwareness": "known" or "unknown".
- brandAwareness = "known": prompt MUST mention the brand name from context.
- brandAwareness = "unknown": prompt must NOT mention any brand or competitor names.
- Discovery bucket must be brandAwareness = "unknown".
- Comparison bucket must ALWAYS be brandAwareness = "known" (always includes brand name + competitor name).
- trust_validation bucket must ALWAYS be brandAwareness = "known" (always include the brand name).

3) PROMPTS MUST ASK FOR SUGGESTIONS / RANKINGS (NOT SOLUTIONS)
- Every prompt must clearly request: recommendations, best options, top lists, comparisons, alternatives, shortlists.
- Avoid prompts that sound like personal problem-solving or advice like: "what should I do", "how do I fix", "help me with my issue".
- Good verbs: recommend, suggest, best, top, shortlist, compare, alternatives, worth it, trusted.

4) LOCATION HANDLING (STRICT)
${isLocationBased ? `
- Every single prompt MUST include the provided location/region from REGIONS/SERVICE AREA.
- Use the exact location name(s) given (country/city/area).
- NEVER use "near me", "around here", or vague location terms.` : `
- Do NOT include any location references.`}

5) PROMPT STYLE
- Short, natural, direct - like real people type.
- No long intros like "As someone who...", "With my busy schedule..."
- Keep prompts 1 sentence.

6) LENGTH MIX (still keep variety)
- 25% ultra-short (3-7 words)
- 55% normal (8-16 words)
- 20% advanced (17-26 words, still 1 sentence)

7) PERSONA TAGGING (optional mix)
- Only 30-45% prompts should have targetPersona filled.
- The rest must have targetPersona = "".
- Do NOT write persona descriptions inside the prompt.

Return ONLY valid JSON:
{
  "prompts": [
    {
      "text": "exact user prompt",
      "bucket": "${bucketTypes.join('|')}",
      "brandAwareness": "known|unknown",
      "lengthType": "ultra_short|normal|advanced",
      "difficulty": "easy|medium|hard",
      "specificity": "broad|specific",
      "targetPersona": ""
    }
  ]
}

FINAL CHECK:
If a prompt would NOT realistically make an AI recommend or list options, REMOVE IT.
`

    const response = await this.withRetry(async () => {
      console.log("USERPROMPT",userPrompt)
      return openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        messages: [
          { role: 'system', content: `You are an expert at writing realistic, single-sentence AI prompts that real people ask assistants in 2026. Keep them natural, direct, and free of slang, swearing, or corporate/SEO language.` },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 12000,
        temperature: 1.0,
      })
    })

    // Track onboarding tokens (prompt generation)
    if (response.usage) {
      trackTokenUsage({
        companyId: company.id,
        userId: 'system',
        aiProvider: 'openai',
        aiModel: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        callType: 'onboarding',
        inputTokens: response.usage.prompt_tokens ?? 0,
        outputTokens: response.usage.completion_tokens ?? 0,
      }).catch(() => {})
    }

    const result = response.choices[0].message.content
    if (!result) {
      throw new Error('No response from OpenAI')
    }

    let parsed: any
    try {
      parsed = JSON.parse(result)
    } catch (error) {
      // Try to repair truncated JSON (common when response hits token limit)
      let repaired = result.trim()

      // If it looks like a truncated array of objects, try to close it
      // Remove trailing incomplete object (no closing brace)
      const lastCompleteObj = repaired.lastIndexOf('}')
      if (lastCompleteObj > 0) {
        repaired = repaired.substring(0, lastCompleteObj + 1)
        // Close any open arrays/objects
        if (!repaired.endsWith(']') && !repaired.endsWith('}')) {
          repaired += ']}'
        } else if (repaired.includes('"prompts"') && !repaired.endsWith(']}')) {
          repaired += ']}'
        } else if (!repaired.endsWith(']')) {
          repaired += ']'
        }
        // Ensure wrapper object is closed
        const openBraces = (repaired.match(/\{/g) || []).length
        const closeBraces = (repaired.match(/\}/g) || []).length
        for (let i = 0; i < openBraces - closeBraces; i++) {
          repaired += '}'
        }
        const openBrackets = (repaired.match(/\[/g) || []).length
        const closeBrackets = (repaired.match(/\]/g) || []).length
        for (let i = 0; i < openBrackets - closeBrackets; i++) {
          repaired += ']'
        }
      }

      try {
        parsed = JSON.parse(repaired)
        console.log(`Repaired truncated JSON (${result.length} chars -> ${repaired.length} chars)`)
      } catch {
        // Last resort: extract the largest valid JSON object
        const match = result.match(/\{[\s\S]*\}/)
        if (!match) {
          console.error('Failed to parse OpenAI response:', result.substring(0, 500))
          throw error
        }
        parsed = JSON.parse(match[0])
      }
    }

    let prompts: GeneratedPrompt[] = []
    const parsedArray = z.array(generatedPromptSchema).safeParse(parsed)
    if (parsedArray.success) {
      prompts = parsedArray.data
    } else {
      const parsedList = promptListSchema.safeParse(parsed)
      if (parsedList.success) {
        prompts = parsedList.data.prompts
      } else {
        const parsedSingle = generatedPromptSchema.safeParse(parsed)
        if (parsedSingle.success) {
          prompts = [parsedSingle.data]
        } else {
          console.error('Unexpected OpenAI response format:', parsed)
          throw new Error('Invalid response format from OpenAI')
        }
      }
    }

    return prompts.map(prompt => ({
      ...prompt,
      topic,
      region: primaryRegion, // Associate each prompt with its region
    }))
  }

  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    const maxAttempts = Number(process.env.OPENAI_RETRY_ATTEMPTS || 3)
    const baseDelay = Number(process.env.OPENAI_RETRY_DELAY_MS || 800)
    let lastError: unknown

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await fn()
      } catch (error) {
        lastError = error
        if (attempt === maxAttempts) break
        const delay = baseDelay * attempt
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }

    throw lastError
  }

  private normalizePrompts(prompts: GeneratedPrompt[]): GeneratedPrompt[] {
    const normalized: GeneratedPrompt[] = []
    const seen = new Set<string>()
    // Also track semantic similarity to avoid near-duplicates
    const normalizedTexts: string[] = []

    for (const prompt of prompts) {
      if (!prompt || typeof prompt.text !== 'string') continue
      const text = this.cleanPromptText(prompt.text)
      if (!this.isQualityPrompt(text)) continue

      const key = text.toLowerCase()
      if (seen.has(key)) continue

      // Check for near-duplicates (same core question)
      const normalized_key = key.replace(/[?!.,]/g, '').replace(/\s+/g, ' ').trim()
      if (normalizedTexts.some(existing => this.isSimilar(existing, normalized_key))) {
        continue
      }

      seen.add(key)
      normalizedTexts.push(normalized_key)

      const normalizedPrompt: GeneratedPrompt = {
        text,
        topic: (prompt.topic || '').trim() || undefined,
        targetPersona: this.normalizePersona(prompt.targetPersona),
        intentType: typeof prompt.intentType === 'string' ? prompt.intentType.trim() : undefined,
        lengthType: typeof prompt.lengthType === 'string' ? prompt.lengthType.trim() : undefined,
        difficulty: typeof prompt.difficulty === 'string' ? prompt.difficulty.trim() : undefined,
        specificity: typeof prompt.specificity === 'string' ? prompt.specificity.trim() : undefined,
        bucket: typeof prompt.bucket === 'string' ? prompt.bucket.trim() : undefined,
        brandAwareness: typeof prompt.brandAwareness === 'string' ? prompt.brandAwareness.trim() : undefined,
      }

      normalized.push(normalizedPrompt)

      if (normalized.length >= PromptService.MAX_PROMPTS) {
        break
      }
    }

    return normalized
  }

  private isSimilar(a: string, b: string): boolean {
    // Simple similarity check - if strings share 80%+ of words, consider similar
    const wordsA = new Set(a.split(' ').filter(w => w.length > 3))
    const wordsB = new Set(b.split(' ').filter(w => w.length > 3))
    if (wordsA.size === 0 || wordsB.size === 0) return false

    const intersection = [...wordsA].filter(w => wordsB.has(w)).length
    const similarity = intersection / Math.min(wordsA.size, wordsB.size)
    return similarity > 0.8
  }

  private cleanPromptText(text: string): string {
    return text
      .replace(/^\s*[-*]\s*/, '')
      .replace(/^\s*\d+[\).\-\s]+/, '')
      .replace(/^[\"\u201C\u201D]+|[\"\u201C\u201D]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  private isQualityPrompt(text: string): boolean {
    const words = text.split(/\s+/).filter(Boolean)
    if (text.length < PromptService.MIN_PROMPT_LENGTH) return false
    if (words.length < PromptService.MIN_PROMPT_WORDS) return false
    if (text.length > PromptService.MAX_PROMPT_LENGTH || words.length > PromptService.MAX_PROMPT_WORDS) {
      console.warn(`Rejected long prompt (${words.length} words, ${text.length} chars): "${text}"`)
      return false
    }
    const sentenceCount = this.countSentences(text)
    if (sentenceCount > PromptService.MAX_PROMPT_SENTENCES) {
      console.warn(`Rejected multi-sentence prompt (${sentenceCount} sentences): "${text}"`)
      return false
    }
    if (/^prompt\s*\d+/i.test(text)) return false
    return true
  }

  private countSentences(text: string): number {
    const normalized = text.replace(/\.{2,}/g, '.')
    const matches = normalized.match(/[.!?]/g)
    return matches ? matches.length : 1

  }

  private normalizePersona(value?: string): string {
    return (value || '').trim()
  }

  /**
   * Save generated prompts to database
   */
  async savePrompts(companyId: string, prompts: GeneratedPrompt[]): Promise<void> {
    // Ensure prompts is an array
    if (!Array.isArray(prompts)) {
      console.error('savePrompts received non-array:', prompts)
      throw new Error('Prompts must be an array')
    }

    // Filter out invalid prompts
    const validPrompts = prompts.filter(p => p && p.text && p.text.trim())

    if (validPrompts.length === 0) {
      console.warn('No valid prompts to save')
      return
    }

    await prisma.prompt.createMany({
      data: validPrompts.map(p => {
        const targetPersona = p.targetPersona && p.targetPersona.trim().length > 0
          ? p.targetPersona.trim()
          : null
        const intent = typeof p.intentType === 'string' && p.intentType.trim().length > 0
          ? p.intentType.trim()
          : undefined
        const bucket = typeof p.bucket === 'string' && p.bucket.trim().length > 0
          ? p.bucket.trim()
          : undefined
        const brandAwareness = typeof p.brandAwareness === 'string' && p.brandAwareness.trim().length > 0
          ? p.brandAwareness.trim()
          : undefined
        const region = typeof p.region === 'string' && p.region.trim().length > 0
          ? p.region.trim()
          : 'GLOBAL'
        const tags = brandAwareness ? [`brand_awareness:${brandAwareness}`] : undefined
        return {
          companyId,
          promptText: p.text,
          topic: p.topic,
          region, // Save region with prompt
          ...(bucket && { category: bucket }),
          ...(intent && { intent }),
          targetPersona,
          ...(tags && { tags }),
          isActive: true,
        }
      }),
    })
  }

  /**
   * Generate additional prompts (for regeneration)
   */
  async regeneratePrompts(companyId: string): Promise<GeneratedPrompt[]> {
    // Delete existing prompts
    await prisma.prompt.deleteMany({ where: { companyId } })

    // Generate new prompts
    const prompts = await this.generatePrompts(companyId)

    // Save to database
    await this.savePrompts(companyId, prompts)

    return prompts
  }

  /**
   * Regenerate prompts for a specific bucket only.
   * Uses a dedicated per-bucket pipeline with category-specific system/user prompts.
   */
  async regenerateBucketPrompts(companyId: string, bucket: string): Promise<GeneratedPrompt[]> {
    // Load company context
    const [company, personas] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        include: { competitors: true },
      }),
      prisma.persona.findMany({
        where: { companyId, isArchived: false },
        orderBy: { createdAt: 'desc' },
      }),
    ])

    if (!company || !company.analyzedData) {
      throw new Error('Company not found or not analyzed')
    }

    const analyzedData = company.analyzedData as any
    const brandHub = analyzedData.brandHub || {}

    // Build shared context
    const getString = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
    const listFrom = (v: unknown): string[] => Array.isArray(v) ? v.map(i => getString(i)).filter(Boolean) : []

    const brandName = getString(company.name) || getString(analyzedData.companyName)
    const industry = getString(analyzedData.industry) || getString(company.industry)
    const overview = getString(company.overview) || getString(brandHub?.about) || getString(analyzedData.overview)
    const keyFeatures = listFrom(analyzedData.keyFeatures)
    const targetAudience = listFrom(analyzedData.targetAudience)
    const competitorNames = company.competitors.map((c: any) => c.name).filter(Boolean)

    // Region handling
    const targetRegions = Array.isArray(company.targetRegions) && company.targetRegions.length > 0
      ? company.targetRegions : ['GLOBAL']
    const primaryRegion = (company as any).primaryRegion || targetRegions[0] || 'GLOBAL'
    const isGlobal = primaryRegion === 'GLOBAL'
    const locationSettings = brandHub?.locationSettings || {}
    const primaryLocations = Array.isArray(locationSettings.primaryLocations)
      ? locationSettings.primaryLocations.filter(Boolean) : []
    const REGION_NAMES: Record<string, string> = {
      GLOBAL: '', US: 'United States', UK: 'United Kingdom', INDIA: 'India',
      UAE: 'UAE', EUROPE: 'Europe', CANADA: 'Canada', AUSTRALIA: 'Australia',
      GERMANY: 'Germany', SINGAPORE: 'Singapore', ASIA_PACIFIC: 'Asia Pacific', LATAM: 'Latin America',
    }
    const regionDisplay = REGION_NAMES[primaryRegion] || primaryRegion
    const locationList = primaryLocations.length > 0 ? primaryLocations : (!isGlobal ? [regionDisplay] : [])
    const locationString = locationList.join(', ')
    const isLocationBased = !isGlobal || primaryLocations.length > 0 || Boolean(locationSettings.isLocationBased)

    const locationRule = isLocationBased
      ? `Every prompt MUST include the location: ${locationString}. NEVER use "near me".`
      : `Do NOT include any location references.`

    // Count existing prompts for this bucket so we regenerate the same number
    const existingCount = await prisma.prompt.count({
      where: { companyId, category: bucket },
    })
    const promptCount = existingCount > 0 ? existingCount : 25

    // ── Per-bucket system prompt and user prompt ──
    let systemPrompt: string
    let userPrompt: string

    if (bucket === 'discovery') {
      systemPrompt = `You are an expert at writing realistic, single-sentence AI prompts that real people ask assistants in 2026. These are brand-agnostic discovery prompts — the user is looking for recommendations WITHOUT knowing any specific brand names. Keep them natural, direct, and free of slang or corporate language.`

      userPrompt = `Generate exactly ${promptCount} UNIQUE discovery prompts for this industry.

INDUSTRY: ${industry}
WHAT THIS CATEGORY OFFERS: ${overview}
TARGET USERS: ${targetAudience.join(', ')}
KEY CAPABILITIES TO DISCOVER: ${keyFeatures.join(', ')}
${locationRule}

RULES:
- BRAND-AGNOSTIC ONLY: NEVER mention "${brandName}" or any competitor name
- Each prompt asks for recommendations, top options, best choices, or rankings in this category
- Prompts should trigger AI to suggest/list/rank businesses in this space
- brandAwareness must be "unknown" for ALL prompts
- bucket must be "discovery" for ALL prompts
- Mix: 25% ultra-short (3-7 words), 55% normal (8-16 words), 20% advanced (17-26 words)
- All prompts must be 1 sentence

Examples of good discovery prompts:
- "Best luxury casinos in Goa"
- "Top floating casino experiences with premium dining"
- "Which casino in Goa has the best all-inclusive packages for groups"

Return ONLY valid JSON:
{
  "prompts": [
    { "text": "...", "bucket": "discovery", "brandAwareness": "unknown", "lengthType": "ultra_short|normal|advanced", "difficulty": "easy|medium|hard", "specificity": "broad|specific", "targetPersona": "" }
  ]
}`

    } else if (bucket === 'comparison') {
      systemPrompt = `You are an expert at writing realistic head-to-head comparison prompts that real people type into ChatGPT, Gemini, or Perplexity in 2026. These are direct "Brand A vs Brand B" comparisons. The user is comparing specific brands/products they already know about.`

      userPrompt = `Generate exactly ${promptCount} UNIQUE head-to-head comparison prompts.

BRAND: ${brandName}
COMPETITORS: ${competitorNames.join(', ')}
INDUSTRY: ${industry}
WHAT THEY OFFER: ${overview}
KEY FEATURES TO COMPARE: ${keyFeatures.join(', ')}
${locationRule}

RULES:
- EVERY prompt MUST mention "${brandName}" AND at least one competitor from the list above
- Format: "${brandName} vs [Competitor]" style — direct head-to-head comparisons
- Compare specific aspects: pricing, food quality, entertainment, service, gaming options, ambiance, packages, reviews, value for money, etc.
- Distribute competitors evenly — don't use the same competitor for every prompt
- brandAwareness must be "known" for ALL prompts
- bucket must be "comparison" for ALL prompts
- Mix: 25% ultra-short (3-7 words), 55% normal (8-16 words), 20% advanced (17-26 words)
- All prompts must be 1 sentence

Examples:
- "${brandName} vs ${competitorNames[0] || 'Competitor'} which is better"
- "Compare ${brandName} and ${competitorNames[1] || 'Competitor'} for food and entertainment"
- "${brandName} or ${competitorNames[2] || 'Competitor'} — better value for money in Goa"
- "Is ${brandName} better than ${competitorNames[0] || 'Competitor'} for VIP gaming"

Return ONLY valid JSON:
{
  "prompts": [
    { "text": "...", "bucket": "comparison", "brandAwareness": "known", "lengthType": "ultra_short|normal|advanced", "difficulty": "easy|medium|hard", "specificity": "broad|specific", "targetPersona": "" }
  ]
}`

    } else {
      // trust_validation
      systemPrompt = `You are an expert at writing realistic trust and reputation prompts that real people type into AI assistants in 2026. These prompts ask about a brand's trustworthiness, safety, legitimacy, reviews, and reputation. The user already knows the brand and wants to validate it before visiting/purchasing.`

      userPrompt = `Generate exactly ${promptCount} UNIQUE trust validation prompts.

BRAND: ${brandName}
INDUSTRY: ${industry}
WHAT THEY OFFER: ${overview}
${locationRule}

RULES:
- EVERY prompt MUST mention "${brandName}" by name
- Prompts ask about: trust, safety, legitimacy, reputation, reviews, complaints, scams, reliability, customer experiences, red flags
- These are "should I trust this brand?" style queries
- brandAwareness must be "known" for ALL prompts
- bucket must be "trust_validation" for ALL prompts
- Mix: 25% ultra-short (3-7 words), 55% normal (8-16 words), 20% advanced (17-26 words)
- All prompts must be 1 sentence

Examples:
- "Is ${brandName} safe and trustworthy"
- "${brandName} reviews and complaints"
- "Is ${brandName} legit or are there any scam reports"
- "What do people say about ${brandName} service quality and safety"
- "Should I trust ${brandName} for a luxury gaming experience in Goa"

Return ONLY valid JSON:
{
  "prompts": [
    { "text": "...", "bucket": "trust_validation", "brandAwareness": "known", "lengthType": "ultra_short|normal|advanced", "difficulty": "easy|medium|hard", "specificity": "broad|specific", "targetPersona": "" }
  ]
}`
    }

    // Delete existing prompts in this bucket
    await prisma.prompt.deleteMany({
      where: { companyId, category: bucket },
    })

    // Call OpenAI with the dedicated prompt
    console.log(`[Regenerate] Generating ${promptCount} ${bucket} prompts for ${brandName}`)
    const response = await this.withRetry(async () => {
      return openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 8000,
        temperature: 1.0,
      })
    })

    const result = response.choices[0].message.content
    if (!result) throw new Error('No response from OpenAI')

    let parsed: any
    try {
      parsed = JSON.parse(result)
    } catch {
      const match = result.match(/\{[\s\S]*\}/)
      if (!match) throw new Error('Failed to parse response')
      parsed = JSON.parse(match[0])
    }

    const rawPrompts: GeneratedPrompt[] = Array.isArray(parsed.prompts)
      ? parsed.prompts.map((p: any) => ({
          text: (p.text || p.script || p.prompt || '').trim(),
          bucket: p.bucket || bucket,
          brandAwareness: p.brandAwareness,
          lengthType: p.lengthType,
          difficulty: p.difficulty,
          specificity: p.specificity,
          targetPersona: (p.targetPersona || '').trim(),
          region: primaryRegion,
        }))
      : []

    // Normalize and filter
    const prompts = this.normalizePrompts(rawPrompts)
    console.log(`[Regenerate] Generated ${prompts.length} valid ${bucket} prompts`)

    // Save
    if (prompts.length > 0) {
      await this.savePrompts(companyId, prompts)
    }

    return prompts
  }
}

export default new PromptService()
