import axios from 'axios'
import prisma from '../lib/db'
import { openai } from '../lib/openai'
import { simulationQueue, type SimulationJobData } from '../lib/queue'
import citationService from './citation.service'
import competitorService from './competitor.service'
import leaderboardService from './leaderboard.service'
import alertService from './alert.service'
import { invalidateBeaconCaches } from '../lib/cache'
import type { EnhancedCitationInput, CitationExtractionResult } from '../types/citations'
import { trackTokenUsage, estimateTokens } from './token-tracking.service'

type Provider = 'openai' | 'gemini' | 'perplexity'

interface AIResponse {
  answer: string
  citations: string[]
  enhancedCitations?: EnhancedCitationInput[]
  provider: Provider
  model: string
  inputTokens?: number
  outputTokens?: number
  searchQueries?: number
}
type PresenceQualityType = 'PRIMARY' | 'SECONDARY' | 'MENTION' | 'ABSENT'

const BLOCKED_COMPETITOR_NAMES = new Set([
  // Original generic terms
  'ai', 'app', 'tool', 'software', 'service', 'platform', 'solution', 'product',
  // Social media / forums
  'reddit', 'facebook', 'twitter', 'x', 'instagram', 'tiktok', 'linkedin',
  'pinterest', 'snapchat', 'quora', 'threads', 'discord', 'telegram', 'whatsapp',
  // Search engines
  'google', 'bing', 'yahoo', 'duckduckgo', 'baidu', 'yandex',
  // Video platforms
  'youtube', 'vimeo', 'twitch', 'dailymotion',
  // Reference / knowledge
  'wikipedia', 'wikihow', 'medium', 'substack',
  // News / media
  'bbc', 'cnn', 'reuters', 'bloomberg', 'forbes', 'techcrunch',
  'the verge', 'wired', 'mashable', 'huffpost',
  // Dev / tech platforms
  'github', 'stackoverflow', 'stack overflow', 'gitlab', 'npm',
  // E-commerce (non-industry-specific)
  'amazon', 'ebay', 'alibaba', 'etsy', 'shopify',
  // Cloud / infra
  'aws', 'azure', 'cloudflare',
  // Mapping / utilities
  'google maps', 'apple maps', 'waze',
  // App stores
  'app store', 'google play', 'play store',
  // Other generic
  'website', 'blog', 'article', 'review', 'reviews', 'guide',
  'tutorial', 'comparison', 'list', 'company', 'business', 'agency',
])

const PRESENCE_WEIGHTS: Record<PresenceQualityType, number> = {
  PRIMARY: 100,
  SECONDARY: 70,
  MENTION: 40,
  ABSENT: 0,
}

/**
 * Simple concurrency limiter (like p-limit but CJS compatible)
 */
function pLimit(concurrency: number) {
  let active = 0
  const queue: Array<() => void> = []

  const next = () => {
    if (queue.length > 0 && active < concurrency) {
      active++
      const resolve = queue.shift()!
      resolve()
    }
  }

  return <T>(fn: () => Promise<T>): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        fn().then(resolve, reject).finally(() => {
          active--
          next()
        })
      }
      queue.push(run)
      next()
    })
  }
}

/** Read provider concurrency from env, with sensible defaults */
function getProviderConcurrency(provider: Provider): number {
  const envMap: Record<Provider, string> = {
    openai: 'OPENAI_CONCURRENCY',
    gemini: 'GEMINI_CONCURRENCY',
    perplexity: 'PERPLEXITY_CONCURRENCY',
  }
  const defaults: Record<Provider, number> = {
    openai: 5,
    gemini: 3,
    perplexity: 5,
  }
  const val = parseInt(process.env[envMap[provider]] || '', 10)
  return Number.isFinite(val) && val > 0 ? val : defaults[provider]
}

export interface SimulationResult {
  promptId: string
  aiModel: string
  aiProvider: string
  responseText: string
  citations?: string[]
  enhancedCitations?: EnhancedCitationInput[]
  mentionsCompany: boolean
  recommendationPosition: number | null
  sentiment: string | null
  sentimentConfidence: number | null
  sentimentEvidence: string[]
  comparisonOutcome: string | null
  outcomeReason: string | null
  featureBreakdown: Array<{ feature: string; winner: string; detail: string }>
  comparisonTone: { tone: string; reason: string } | null
  evidenceQuotes: { company: string[]; competitors: Array<{ name: string; quotes: string[] }> } | null
  presenceQuality: PresenceQualityType
  presenceWeight: number
  mentionsCompetitors: any
  newCompetitorsDiscovered?: Array<{ name: string; context: string }>
  analysisConfidence: number
  analysisMethod: 'llm' | 'fallback'
  inputTokens?: number
  outputTokens?: number
  searchQueries?: number
}

export class SimulationService {
  private providerLastCall: Record<string, number> = {}

  /**
   * Run a simulation for a specific prompt.
   * Optionally accepts a pre-fetched AI response to avoid redundant web-search
   * calls when running multiple stability runs for the same prompt+model pair.
   */
  async runSimulation(
    promptId: string,
    model: string = 'gpt-4.1-2025-04-14',
    cachedResponse?: AIResponse
  ): Promise<SimulationResult> {
    try {
      // Get prompt and company data
      const prompt = await prisma.prompt.findUnique({
        where: { id: promptId },
        include: {
          company: {
            include: {
              competitors: true,
            },
          },
        },
      })

      if (!prompt) {
        throw new Error('Prompt not found')
      }

      // Reuse cached response if provided (avoids duplicate web-search calls),
      // otherwise fetch a fresh one.
      const response = cachedResponse ?? await this.getAIResponse(prompt.promptText, model, {
        industry: (prompt.company.analyzedData as any)?.industry || prompt.company.industry,
        companyType: (prompt.company.analyzedData as any)?.companyType,
      })

      // Send top competitors (by confidence) to AI for position analysis;
      // pass ALL competitor names for text-based mention matching.
      const allCompetitorNames = prompt.company.competitors.map(c => c.name)
      const topCompetitors = [...prompt.company.competitors]
        .sort((a, b) => (b.confidenceScore ?? 0) - (a.confidenceScore ?? 0))
        .slice(0, 20)
        .map(c => c.name)

      const analysis = await this.analyzeResponse(
        response.answer,
        prompt.company.name,
        topCompetitors,
        allCompetitorNames,
        response.provider,
        response.model,
        prompt.category || undefined
      )

      return {
        promptId,
        aiModel: response.model,
        aiProvider: response.provider,
        responseText: response.answer,
        citations: response.citations,
        enhancedCitations: response.enhancedCitations,
        inputTokens: (response as any).inputTokens ?? 0,
        outputTokens: (response as any).outputTokens ?? 0,
        searchQueries: (response as any).searchQueries ?? 0,
        ...analysis,
      }
    } catch (error) {
      console.error('Simulation error:', error)
      throw new Error(`Failed to run simulation: ${error}`)
    }
  }

  /**
   * Fetch just the AI response for a prompt (web search / grounded call).
   * Used to pre-fetch once and share across multiple stability runs.
   * Pass useWebSearch=false to skip web search and use cheaper chat completions.
   */
  async fetchAIResponse(
    promptId: string,
    model: string = 'gpt-4.1-2025-04-14',
    useWebSearch: boolean = true
  ): Promise<AIResponse> {
    const prompt = await prisma.prompt.findUnique({
      where: { id: promptId },
      include: {
        company: true,
      },
    })

    if (!prompt) {
      throw new Error('Prompt not found')
    }

    const analyzedData = (prompt.company.analyzedData as any) || {}
    return this.getAIResponse(prompt.promptText, model, {
      industry: analyzedData.industry || prompt.company.industry,
      companyType: analyzedData.companyType,
    }, useWebSearch)
  }

  /**
   * Re-analyze an existing simulation's response text (Stage 2 only).
   * Does NOT make a new AI call — just re-runs the analysis on the stored response.
   */
  async reAnalyzeSimulation(simulationId: string): Promise<{
    simulation: any
    analysis: any
  }> {
    const sim = await prisma.simulation.findUnique({
      where: { id: simulationId },
      include: {
        prompt: {
          include: {
            company: {
              include: { competitors: true },
            },
          },
        },
      },
    })

    if (!sim) throw new Error('Simulation not found')
    if (!sim.responseText) throw new Error('No response text to re-analyze')

    const company = sim.prompt.company
    const allCompetitorNames = company.competitors.map(c => c.name)
    const topCompetitors = [...company.competitors]
      .sort((a, b) => (b.confidenceScore ?? 0) - (a.confidenceScore ?? 0))
      .slice(0, 20)
      .map(c => c.name)

    const provider = this.resolveProvider(sim.aiModel)
    const analysis = await this.analyzeResponse(
      sim.responseText,
      company.name,
      topCompetitors,
      allCompetitorNames,
      provider,
      sim.aiModel,
      sim.prompt.category || undefined
    )

    // Update the simulation record with new analysis
    const updated = await prisma.simulation.update({
      where: { id: simulationId },
      data: {
        mentionsCompany: analysis.mentionsCompany,
        recommendationPosition: analysis.recommendationPosition,
        sentiment: analysis.sentiment,
        presenceQuality: analysis.presenceQuality,
        presenceWeight: analysis.presenceWeight,
        mentionsCompetitors: analysis.mentionsCompetitors,
        analysisData: {
          analysisConfidence: analysis.analysisConfidence,
          analysisMethod: analysis.analysisMethod,
          newCompetitorsDiscovered: analysis.newCompetitorsDiscovered || [],
          sentimentConfidence: analysis.sentimentConfidence,
          sentimentEvidence: analysis.sentimentEvidence,
          comparisonOutcome: analysis.comparisonOutcome,
          outcomeReason: analysis.outcomeReason,
          featureBreakdown: analysis.featureBreakdown,
          comparisonTone: analysis.comparisonTone,
          evidenceQuotes: analysis.evidenceQuotes,
          reAnalyzedAt: new Date().toISOString(),
        },
        analysisConfidence: analysis.analysisConfidence,
      },
    })

    return { simulation: updated, analysis }
  }

  /**
   * Re-analyze ALL simulations for a given prompt (all models/runs).
   */
  async reAnalyzePrompt(promptId: string): Promise<{ updated: number; errors: number }> {
    const sims = await prisma.simulation.findMany({
      where: { promptId, responseText: { not: null } },
      select: { id: true },
    })

    let updated = 0
    let errors = 0

    for (const sim of sims) {
      try {
        await this.reAnalyzeSimulation(sim.id)
        updated++
      } catch (err) {
        console.error(`Re-analysis failed for sim ${sim.id}:`, err)
        errors++
      }
    }

    // Invalidate caches for this prompt's company
    const prompt = await prisma.prompt.findUnique({
      where: { id: promptId },
      select: { companyId: true },
    })
    if (prompt) {
      invalidateBeaconCaches(prompt.companyId)
    }

    return { updated, errors }
  }

  /**
   * Get AI response for a prompt
   */
  private async getAIResponse(
    promptText: string,
    model: string,
    context: { industry?: string | null; companyType?: string | null } = {},
    useWebSearch: boolean = true
  ): Promise<AIResponse> {
    const provider = this.resolveProvider(model)
    const contextHints = [
      context.industry ? `Industry focus: ${context.industry}.` : null,
      context.companyType ? `Company type: ${context.companyType}.` : null,
    ].filter(Boolean).join(' ')
    const systemPrompt = `You are a real-time grounded research assistant. Answer the user's question about products and services with accurate, up-to-date information.

GROUNDING RULES:
1. For EVERY factual claim or recommendation, verify if the information might be outdated (post-2024 or time-sensitive)
2. If information might be stale, use web search/grounding before answering
3. Only cite URLs you have verified exist - NEVER fabricate or guess URLs
4. Prioritize recent, authoritative sources over older ones
5. When recommending products/services, base recommendations on current market data

Be specific, provide recommendations when asked, and explain your reasoning.${contextHints ? ` ${contextHints}` : ''}`

    if (provider === 'gemini') {
      return this.getGeminiResponse(promptText, model, systemPrompt)
    }
    if (provider === 'perplexity') {
      return this.getPerplexityResponse(promptText, model, systemPrompt)
    }

    return this.getOpenAIResponse(promptText, model, systemPrompt, useWebSearch)
  }

  /**
   * Analyze AI response for mentions and positioning
   */
  private async analyzeResponse(
    response: string,
    companyName: string,
    competitorNames: string[],
    allCompetitorNames: string[],
    provider: Provider,
    model: string,
    promptCategory?: string
  ): Promise<{
    mentionsCompany: boolean
    recommendationPosition: number | null
    sentiment: string | null
    sentimentConfidence: number | null
    sentimentEvidence: string[]
    comparisonOutcome: string | null
    outcomeReason: string | null
    featureBreakdown: Array<{ feature: string; winner: string; detail: string }>
    comparisonTone: { tone: string; reason: string } | null
    evidenceQuotes: { company: string[]; competitors: Array<{ name: string; quotes: string[] }> } | null
    presenceQuality: PresenceQualityType
    presenceWeight: number
    mentionsCompetitors: any
    newCompetitorsDiscovered: Array<{ name: string; context: string }>
    analysisConfidence: number
    analysisMethod: 'llm' | 'fallback'
  }> {
    const competitorList = competitorNames.length > 0 ? competitorNames.join(', ') : 'None'

    // Strip citation links from the response before analysis so the LLM
    // doesn't confuse citation source domains with actual competitors.
    // "[sitename.com](https://...)" → "sitename.com", "[Some Text](https://...)" → "Some Text"
    const strippedResponse = response
      .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, '$1')  // keep link text, drop URL
      .replace(/https?:\/\/[^\s)]+/g, '')                      // drop any remaining bare URLs

    let analysisPrompt: string

    if (promptCategory === 'comparison') {
      // ── COMPARISON: HEAD-TO-HEAD ANALYSIS ──
      analysisPrompt = `Analyze this AI response for a direct head-to-head comparison between brands.

RESPONSE TO ANALYZE:
"${strippedResponse}"

COMPANY TO TRACK: ${companyName}
KNOWN COMPETITORS: ${competitorList}

YOUR GOAL: Determine who wins the comparison and WHY, with detailed feature-level analysis.

DEFINITIONS:

A) MENTION — brand name appears as substring in response. If absent → mentioned=false.

B) RANK / POSITION — based on how the AI positions each brand:
  - #1 = top recommendation / winner / best choice
  - #2-3 = alternative / runner-up
  - null = mentioned but no clear ranking

C) PRESENCE QUALITY
  - PRIMARY: clearly the winner / best recommendation
  - SECONDARY: strong but not top
  - MENTION: referenced without recommendation
  - ABSENT: not mentioned

D) WIN / TIE / LOSS (strict logic):
  1. Company NOT mentioned → LOSS
  2. Explicit ranking exists → company has best rank = WIN, tied = TIE, else LOSS
  3. No ranking → compare presenceQuality: company highest = WIN, equal = TIE, lower = LOSS

E) FEATURE COMPARISON (important — read the response carefully)
Identify every feature/aspect the response compares (e.g., pricing, food quality, entertainment, ambiance, service, gaming options, location, customer reviews). For EACH feature:
  - Determine which brand the AI says is better for that feature
  - "company" if ${companyName} wins, "competitor" if competitor wins, "tie" if equal/no winner

F) COMPARISON TONE
How does the AI frame the comparison overall?
  - "recommends_company": clearly recommends ${companyName}
  - "recommends_competitor": clearly recommends the competitor
  - "balanced": presents both fairly without strong preference
  - "conditional": recommends different brands for different use cases ("X for premium, Y for budget")

TASKS:

1) COMPANY:
- mentionsCompany: true/false
- recommendationPosition: number|null
- presenceQuality: PRIMARY|SECONDARY|MENTION|ABSENT
- comparisonOutcome: "win"|"tie"|"loss"
- outcomeReason: One concise sentence explaining the outcome (e.g., "Ranked #1 for entertainment and dining but #2 for gaming variety")
- evidenceQuotes: 1–2 exact quotes (max 15 words) proving positioning

2) FEATURE BREAKDOWN:
For each feature/aspect compared in the response:
- feature: name of the feature (e.g., "food quality", "gaming options", "pricing")
- winner: "company"|"competitor"|"tie"
- detail: brief explanation (max 20 words)

3) COMPARISON TONE:
- tone: "recommends_company"|"recommends_competitor"|"balanced"|"conditional"
- toneReason: one sentence explaining why

4) COMPETITORS:
For EACH known competitor (include all exactly once):
- mentioned: true/false
- recommendationPosition: number|null
- presenceQuality: PRIMARY|SECONDARY|MENTION|ABSENT
- evidenceQuotes: 1–2 exact quotes if mentioned

5) NEW COMPETITORS:
- Only real brands explicitly mentioned, not in known list
- Must be direct competitors in the same category

RETURN JSON ONLY:
{
  "mentionsCompany": boolean,
  "recommendationPosition": number|null,
  "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
  "comparisonOutcome": "win"|"tie"|"loss",
  "outcomeReason": string,
  "featureBreakdown": [
    { "feature": string, "winner": "company"|"competitor"|"tie", "detail": string }
  ],
  "comparisonTone": {
    "tone": "recommends_company"|"recommends_competitor"|"balanced"|"conditional",
    "reason": string
  },
  "evidenceQuotes": string[],
  "competitorMentions": [
    {
      "name": string,
      "mentioned": boolean,
      "recommendationPosition": number|null,
      "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
      "evidenceQuotes": string[]
    }
  ],
  "newCompetitorsDiscovered": [
    { "name": string, "context": string, "quote": string }
  ]
}

OUTPUT RULES:
- Return valid JSON only.
- Evidence quotes must be exact substrings from RESPONSE.
- featureBreakdown should cover ALL features/aspects compared in the response.
- Do NOT hallucinate mentions or features not discussed.`

    } else if (promptCategory === 'trust_validation') {
      // ── TRUST VALIDATION DEDICATED PROMPT ──
      analysisPrompt = `Analyze this AI response for TRUST and REPUTATION signals about a specific brand.

RESPONSE TO ANALYZE:
"${strippedResponse}"

COMPANY TO TRACK: ${companyName}
COMPANY ALIASES (treat as same brand if present): []
KNOWN COMPETITORS: ${competitorList}

YOUR GOAL: Determine how the AI portrays this brand's trustworthiness, reliability, and reputation.

DEFINITIONS:

A) MENTION
- "mentioned" means the exact brand name OR any alias appears in the response text as a substring.
- If not explicitly present, set mentioned=false. Do NOT infer or guess.

B) PRESENCE QUALITY
- PRIMARY: brand is the main focus of the trust discussion
- SECONDARY: brand is discussed but not the primary focus
- MENTION: brand is named but trust/reputation not specifically discussed
- ABSENT: not mentioned

Consistency: If mentioned=false → presenceQuality="ABSENT"

C) TRUST SENTIMENT (CRITICAL — analyze carefully)
Read the ENTIRE response and determine the overall trust portrayal of ${companyName}.

POSITIVE: portrays as trustworthy/reliable/reputable/safe
  Signal words: "trusted", "reliable", "reputable", "well-regarded", "proven", "safe", "secure", "strong track record", "established", "industry leader", "certified", "compliant"

NEUTRAL: factual/balanced/unclear trust tone
  Signal words: descriptive statements, balanced pros/cons, no clear trust endorsement or warning

NEGATIVE: raises concerns, warnings, poor reputation, risk
  Signal words: "be cautious", "avoid", "unreliable", "risky", "poor reputation", "complaints", "scam", "not trustworthy", "red flags", "controversial", "mixed reviews", "concerns"

Rules:
- Focus ONLY on trust/reliability/reputation language, not generic product quality
- If both positive and negative trust signals exist, return "neutral" unless one side clearly dominates
- sentimentEvidence MUST be exact quotes copied verbatim from the response

Confidence rubric:
- 0.9–1.0: explicit trust/reputation/risk language about the brand
- 0.6–0.8: clear implication of trustworthiness/concern without explicit keywords
- 0.3–0.5: weak/mixed/ambiguous trust tone
- 0.0–0.2: essentially no trust signal (should map to neutral)

D) RANK / POSITION
- If the response ranks or recommends brands, assign position (1, 2, 3...)
- If no ranking exists, position = null

TASKS:

1) COMPANY:
- mentionsCompany: true/false
- recommendationPosition: number|null
- presenceQuality: PRIMARY|SECONDARY|MENTION|ABSENT
- sentiment: "positive"|"neutral"|"negative"
- sentimentConfidence: 0.0–1.0
- sentimentEvidence: 1–2 short EXACT quotes from the response proving the sentiment (max ~15 words each)
- evidenceQuotes: 1–2 short exact quotes proving mention/positioning

2) COMPETITORS:
For EACH known competitor (include ALL exactly once, even if not mentioned):
- mentioned: true/false
- position: number|null
- presenceQuality: PRIMARY|SECONDARY|MENTION|ABSENT
- sentiment: "positive"|"neutral"|"negative"|null (only if mentioned)
- sentimentConfidence: number|null
- evidenceQuotes: 1–2 short exact quotes if mentioned=true

RETURN JSON ONLY:
{
  "mentionsCompany": boolean,
  "recommendationPosition": number|null,
  "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
  "sentiment": "positive"|"neutral"|"negative",
  "sentimentConfidence": number,
  "sentimentEvidence": string[],
  "comparisonOutcome": null,
  "evidenceQuotes": {
    "company": string[],
    "competitors": { "name": string, "quotes": string[] }[]
  },
  "competitorMentions": [
    { "name": string, "mentioned": boolean, "position": number|null,
      "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
      "sentiment": "positive"|"neutral"|"negative"|null,
      "sentimentConfidence": number|null,
      "evidenceQuotes": string[]
    }
  ],
  "newCompetitorsDiscovered": []
}

OUTPUT RULES:
- Return valid JSON only (no markdown, no extra text).
- sentiment MUST be one of "positive", "neutral", "negative" — never null for trust_validation.
- sentimentEvidence MUST contain exact substrings from the RESPONSE. Do NOT fabricate quotes.
- competitorMentions must include EVERY known competitor exactly once.
- newCompetitorsDiscovered is always empty for trust prompts.
- Do not infer or hallucinate company/competitor mentions.`

    } else {
      // ── DISCOVERY DEDICATED PROMPT ──
      analysisPrompt = `Analyze this AI response for brand discovery, ranking, and competitive landscape.

RESPONSE TO ANALYZE:
"${strippedResponse}"

COMPANY TO TRACK: ${companyName}
COMPANY ALIASES (treat as same brand if present): []
KNOWN COMPETITORS: ${competitorList}

YOUR GOAL: Determine if and how prominently this brand appears in AI-generated recommendations/rankings.

DEFINITIONS:

A) MENTION
- "mentioned" means the exact brand name OR any alias appears in the response text as a substring.
- If not explicitly present, set mentioned=false. Do NOT infer or guess.

B) RANK / POSITION
Assign recommendationPosition based on how prominently the brand is positioned:
  - If the brand is the FIRST listed, most featured, or clearly top recommendation → position 1
  - If the brand is a strong alternative but not the top → position 2 or 3
  - If the brand is only briefly mentioned without recommendation → position = null
Use these signals:
  - Numbered/bulleted ranking ("1.", "2.", "Top pick", "Best", "Runner-up")
  - Explicit comparative ordering ("I recommend X first", "top choice is X")
  - Order of presentation (first listed = position 1)
  - Amount of detail/praise given (most detailed = higher position)
If mentioned but no ordering determinable → position = null.

C) PRESENCE QUALITY
- PRIMARY: main recommendation / top choice (position 1 OR explicit "best/top pick")
- SECONDARY: alternative / also-consider (position 2-3 OR "also consider"/"another good option")
- MENTION: named but not recommended (passing reference, factual mention)
- ABSENT: not mentioned

Consistency rules:
- mentioned=false → presenceQuality="ABSENT", position=null
- presenceQuality="PRIMARY" → mentioned=true, position should be 1
- presenceQuality="SECONDARY" → position should be 2 or 3
- recommendationPosition is a number → mentioned=true

TASKS:

1) COMPANY:
- mentionsCompany: true/false
- recommendationPosition: number|null
- presenceQuality: PRIMARY|SECONDARY|MENTION|ABSENT
- evidenceQuotes: 1–2 short exact quotes from the response (max ~15 words each)

2) COMPETITORS:
For EACH known competitor (include ALL exactly once, even if not mentioned):
- mentioned: true/false
- position: number|null
- presenceQuality: PRIMARY|SECONDARY|MENTION|ABSENT
- evidenceQuotes: 1–2 short exact quotes if mentioned=true

3) NEW COMPETITORS:
Identify OTHER brands mentioned in the response NOT in our known list.
A "competitor" = a brand in the SAME solution category as ${companyName} that would compete for the same AI recommendations.

INCLUDE only if ALL true:
- Exact brand name appears in the response (no guessing)
- Solves the SAME core problem for the SAME customer type
- Would realistically appear as an alternative to ${companyName}
- 90%+ overlap in business model and solution category

EXCLUDE (NEVER competitors):
- Adjacent but DIFFERENT categories (manufacturers vs marketplace, consultancies vs SaaS)
- Citation sources / reference URLs
- Social media, search engines, video platforms, reference sites
- News/media outlets, developer platforms, cloud/infra
- General e-commerce (Amazon, eBay, etc. unless ${companyName} is in e-commerce)
- App stores, maps/utilities
- Generic terms ("AI", "tool", "platform", "website", etc.)
- Generic descriptive phrases ("property portals", "leading platforms", etc.)

For each valid new competitor: short context sentence + exact evidence quote.

EVIDENCE REQUIREMENT:
- All evidence quotes MUST be exact substrings copied from RESPONSE TO ANALYZE.
- Do NOT fabricate or paraphrase quotes.

RETURN JSON ONLY:
{
  "mentionsCompany": boolean,
  "recommendationPosition": number|null,
  "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
  "sentiment": null,
  "sentimentConfidence": null,
  "sentimentEvidence": [],
  "comparisonOutcome": null,
  "evidenceQuotes": {
    "company": string[],
    "competitors": { "name": string, "quotes": string[] }[]
  },
  "competitorMentions": [
    { "name": string, "mentioned": boolean, "position": number|null,
      "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
      "sentiment": null,
      "sentimentConfidence": null,
      "evidenceQuotes": string[]
    }
  ],
  "newCompetitorsDiscovered": [
    { "name": string, "context": string, "quote": string }
  ]
}

OUTPUT RULES:
- Return valid JSON only (no markdown, no extra text).
- sentiment, sentimentConfidence, sentimentEvidence are ALWAYS null/empty for discovery.
- competitorMentions must include EVERY known competitor exactly once.
- Position is numeric ONLY when explicit ordering exists; otherwise null.
- Do not infer or hallucinate mentions; use evidence quotes.`
    }

    try {
      const parsed = provider === 'gemini'
        ? await this.getGeminiAnalysis(analysisPrompt, model)
        : await this.getOpenAIAnalysis(analysisPrompt)

      // ── Verify evidence quotes are actual substrings of the response ──
      const responseLower = response.toLowerCase()
      if (parsed.evidenceQuotes) {
        if (Array.isArray(parsed.evidenceQuotes)) {
          parsed.evidenceQuotes = parsed.evidenceQuotes.filter((q: string) =>
            typeof q === 'string' && responseLower.includes(q.toLowerCase())
          )
        } else if (parsed.evidenceQuotes?.company) {
          parsed.evidenceQuotes.company = (parsed.evidenceQuotes.company || []).filter((q: string) =>
            typeof q === 'string' && responseLower.includes(q.toLowerCase())
          )
          if (parsed.evidenceQuotes.competitors) {
            parsed.evidenceQuotes.competitors = parsed.evidenceQuotes.competitors.map((c: any) => ({
              ...c,
              quotes: (c.quotes || []).filter((q: string) =>
                typeof q === 'string' && responseLower.includes(q.toLowerCase())
              ),
            }))
          }
        }
      }
      if (Array.isArray(parsed.sentimentEvidence)) {
        parsed.sentimentEvidence = parsed.sentimentEvidence.filter((q: string) =>
          typeof q === 'string' && responseLower.includes(q.toLowerCase())
        )
      }
      if (Array.isArray(parsed.competitorMentions)) {
        parsed.competitorMentions = parsed.competitorMentions.map((c: any) => ({
          ...c,
          evidenceQuotes: Array.isArray(c.evidenceQuotes)
            ? c.evidenceQuotes.filter((q: string) =>
                typeof q === 'string' && responseLower.includes(q.toLowerCase())
              )
            : [],
        }))
      }

      // Normalize comparison response format differences:
      // - competitor mentions use "recommendationPosition" → map to "position"
      // - evidenceQuotes is flat string[] → wrap into { company, competitors }
      if (promptCategory === 'comparison') {
        if (Array.isArray(parsed.competitorMentions)) {
          parsed.competitorMentions = parsed.competitorMentions.map((c: any) => ({
            ...c,
            position: c.recommendationPosition ?? c.position ?? null,
          }))
        }
        if (Array.isArray(parsed.evidenceQuotes)) {
          parsed.evidenceQuotes = { company: parsed.evidenceQuotes, competitors: [] }
        }
      }

      // Normalize against ALL competitor names (text matching), not just the top ones
      // sent to the AI prompt. The AI returns position data for the top competitors,
      // and text search catches mentions of the rest.
      const normalizedCompetitors = this.normalizeCompetitorMentions(
        allCompetitorNames,
        parsed.competitorMentions || [],
        response
      )

      // Only discover new competitors from discovery/comparison prompts;
      // trust_validation prompts surface Reddit, review sites, etc.
      const shouldDiscoverCompetitors = promptCategory !== 'trust_validation'
      const newCompetitors = shouldDiscoverCompetitors
        ? this.filterNewCompetitors(
            Array.isArray(parsed.newCompetitorsDiscovered) ? parsed.newCompetitorsDiscovered : [],
            companyName,
            allCompetitorNames
          )
        : []

      // Determine presence quality from parsed result or derive from existing data
      const mentionsCompany = parsed.mentionsCompany || false
      let presenceQuality: PresenceQualityType = parsed.presenceQuality as PresenceQualityType
      if (!presenceQuality || !['PRIMARY', 'SECONDARY', 'MENTION', 'ABSENT'].includes(presenceQuality)) {
        // Derive from other fields if not provided or invalid
        if (!mentionsCompany) {
          presenceQuality = 'ABSENT'
        } else if (parsed.recommendationPosition === 1) {
          presenceQuality = 'PRIMARY'
        } else if (parsed.recommendationPosition && parsed.recommendationPosition <= 3) {
          presenceQuality = 'SECONDARY'
        } else {
          presenceQuality = 'MENTION'
        }
      }

      // Derive recommendationPosition from presenceQuality when position is null
      // This ensures avg position calculations work even when the AI response
      // doesn't use explicit numeric ranking (e.g. side-by-side comparisons)
      let recommendationPosition: number | null = parsed.recommendationPosition ?? null
      if (recommendationPosition == null && mentionsCompany) {
        if (presenceQuality === 'PRIMARY') recommendationPosition = 1
        else if (presenceQuality === 'SECONDARY') recommendationPosition = 2
        else if (presenceQuality === 'MENTION') recommendationPosition = 3
      }

      return {
        mentionsCompany,
        recommendationPosition,
        sentiment: parsed.sentiment || null,
        sentimentConfidence: typeof parsed.sentimentConfidence === 'number' ? parsed.sentimentConfidence : null,
        sentimentEvidence: Array.isArray(parsed.sentimentEvidence) ? parsed.sentimentEvidence : [],
        comparisonOutcome: parsed.comparisonOutcome || null,
        outcomeReason: parsed.outcomeReason || null,
        featureBreakdown: Array.isArray(parsed.featureBreakdown) ? parsed.featureBreakdown : [],
        comparisonTone: parsed.comparisonTone || null,
        evidenceQuotes: parsed.evidenceQuotes || null,
        presenceQuality,
        presenceWeight: PRESENCE_WEIGHTS[presenceQuality],
        mentionsCompetitors: normalizedCompetitors,
        newCompetitorsDiscovered: newCompetitors,
        analysisConfidence: 1,
        analysisMethod: 'llm',
      }
    } catch (error) {
      console.log('Analysis error:', error)
      const normalizedCompetitors = this.normalizeCompetitorMentions(
        allCompetitorNames,
        [],
        response
      )
      const mentionsCompany = response.toLowerCase().includes(companyName.toLowerCase())
      const presenceQuality: PresenceQualityType = mentionsCompany ? 'MENTION' : 'ABSENT'
      return {
        mentionsCompany,
        recommendationPosition: null,
        sentiment: null,
        sentimentConfidence: null,
        sentimentEvidence: [],
        comparisonOutcome: null,
        outcomeReason: null,
        featureBreakdown: [],
        comparisonTone: null,
        evidenceQuotes: null,
        presenceQuality,
        presenceWeight: PRESENCE_WEIGHTS[presenceQuality],
        mentionsCompetitors: normalizedCompetitors,
        newCompetitorsDiscovered: [],
        analysisConfidence: 0.2,
        analysisMethod: 'fallback',
      }
    }
  }

  /**
   * Filter and validate newly discovered competitors
   */
  private filterNewCompetitors(
    discovered: Array<{ name: string; context: string }>,
    companyName: string,
    existingCompetitors: string[]
  ): Array<{ name: string; context: string }> {
    if (!Array.isArray(discovered)) return []

    const companyNameLower = companyName.toLowerCase()
    const existingLower = new Set(existingCompetitors.map(c => c.toLowerCase()))

    return discovered.filter(comp => {
      if (!comp || typeof comp.name !== 'string') return false
      const nameLower = comp.name.toLowerCase().trim()

      // Skip if empty, too short, or matches company/existing competitors
      if (nameLower.length < 2) return false
      if (nameLower === companyNameLower) return false
      if (existingLower.has(nameLower)) return false

      // Skip blocked names (social media, search engines, generic terms, etc.)
      if (BLOCKED_COMPETITOR_NAMES.has(nameLower)) return false

      // Skip domain names / URLs — these are citation sources, not competitors
      if (/\.(com|org|net|io|co|ai|dev|app|xyz|info|biz|me|us|uk|ae|in|ca|au|de|fr|es|it|nl|se|no|dk|fi|pt|pl|cz|ru|jp|kr|cn|hk|sg|my|ph|th|vn|id|za|ng|ke|eg|sa|qa|kw|bh|om|jo)(\/|$)/i.test(nameLower)) return false

      // Skip generic descriptive phrases (e.g. "property portals", "leading Dubai property portals")
      if (/^(top|best|leading|major|popular|other|various|several|local|online|dubai|new)\s/i.test(nameLower)) return false
      if (/\b(portals?|platforms?|websites?|sites?|blogs?|directories|aggregators?|marketplaces?|listing sites?)\s*$/i.test(nameLower)) return false

      return true
    }).map(comp => ({
      name: comp.name.trim(),
      context: typeof comp.context === 'string' ? comp.context.trim() : 'Mentioned in AI response',
    }))
  }

  private normalizeCompetitorMentions(
    competitorNames: string[],
    competitorMentions: any[],
    response: string
  ): Array<{ name: string; mentioned: boolean; position: number | null; sentiment: string }> {
    const responseLower = response.toLowerCase()
    const mentionMap = new Map<string, any>()
    competitorMentions.forEach(entry => {
      if (entry && typeof entry.name === 'string') {
        mentionMap.set(entry.name.toLowerCase().trim(), entry)
      }
    })

    const processedKeys = new Set<string>()

    const buildEntry = (name: string) => {
      const key = name.toLowerCase().trim()
      const entry = mentionMap.get(key)
      const mentionedByText = key.length >= 3 && responseLower.includes(key)
      // Text evidence is ground truth — if the name literally appears in the response,
      // it IS mentioned regardless of what the AI says (AI gets overwhelmed with large lists).
      // Only fall back to AI's judgment when text search doesn't find it (handles aliases).
      const mentioned = mentionedByText || (typeof entry?.mentioned === 'boolean' ? entry.mentioned : false)
      const rawPos = entry?.position ?? entry?.recommendationPosition
      let position: number | null = mentioned
        ? (typeof rawPos === 'number' ? rawPos : null)
        : null
      // Derive position from presenceQuality when explicit position is missing
      if (position == null && mentioned && entry?.presenceQuality) {
        if (entry.presenceQuality === 'PRIMARY') position = 1
        else if (entry.presenceQuality === 'SECONDARY') position = 2
        else if (entry.presenceQuality === 'MENTION') position = 3
      }
      const sentiment = typeof entry?.sentiment === 'string' && entry.sentiment.trim()
        ? entry.sentiment
        : 'neutral'
      processedKeys.add(key)
      return { name, mentioned, position, sentiment }
    }

    // 1. Process all tracked competitors
    const cleanedNames = competitorNames
      .map(name => (typeof name === 'string' ? name.trim() : ''))
      .filter(Boolean)
    const results = cleanedNames.map(buildEntry)

    // 2. Append any EXTRA entries the AI returned that aren't tracked competitors.
    //    This preserves position data for entities discovered after this sim runs.
    mentionMap.forEach((entry, key) => {
      if (processedKeys.has(key)) return
      const name = typeof entry.name === 'string' ? entry.name.trim() : ''
      if (!name) return
      results.push(buildEntry(name))
    })

    return results
  }

  private resolveProvider(model: string): Provider {
    const normalized = model.toLowerCase()
    if (normalized.includes('gemini')) {
      return 'gemini'
    }
    if (normalized.includes('sonar') || normalized.includes('perplexity')) {
      return 'perplexity'
    }
    return 'openai'
  }

  private resolveWebSearchModel(model: string): string {
    const override = process.env.OPENAI_WEB_SEARCH_MODEL
    if (override) {
      return override
    }

    const normalized = model.toLowerCase()
    if (normalized.includes('nano')) {
      const fallback = process.env.OPENAI_MODEL
      if (fallback && !fallback.toLowerCase().includes('nano')) {
        return fallback
      }
      return 'gpt-4.1-2025-04-14'
    }

    return model
  }

  private buildAnswerPrompt(promptText: string): string {
    return `Answer the user question and return JSON with the following shape:\n{\n  \"answer\": \"<your answer>\",\n  \"citations\": [\"<url>\"]\n}\n\nRules:\n- citations must be URL strings only\n- provide 3-5 distinct citations when possible\n- if you cannot provide sources, return an empty array\n- do not include any additional keys\n\nQUESTION:\n${promptText}`
  }

  private async getOpenAIResponse(
    promptText: string,
    model: string,
    systemPrompt: string,
    useWebSearch: boolean = true
  ): Promise<AIResponse> {
    const normalized = model.toLowerCase()
    const modelToUse = normalized.includes('gpt-4')
      ? (process.env.OPENAI_MODEL || model || 'gpt-4.1-2025-04-14')
      : (process.env.OPENAI_MODEL_FAST || model || 'gpt-4.1-mini')

    // Use Responses API with web_search for grounded citations
    const useResponsesApi = process.env.OPENAI_USE_RESPONSES_API !== 'false'

    if (useResponsesApi && useWebSearch) {
      return this.getOpenAIResponseWithWebSearch(promptText, modelToUse, systemPrompt)
    }

    // Fallback to chat completions (legacy behavior) - no enhanced citations
    const response = await openai.chat.completions.create({
      model: modelToUse,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: this.buildAnswerPrompt(promptText) },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: 4000,
    })

    const result = response.choices[0].message.content || ''
    const parsed = this.parseJsonObject(result)

    return {
      answer: parsed?.answer || result || '',
      citations: Array.isArray(parsed?.citations) ? parsed.citations : [],
      provider: 'openai',
      model: modelToUse,
      inputTokens: response.usage?.prompt_tokens ?? 0,
      outputTokens: response.usage?.completion_tokens ?? 0,
    }
  }

  private async getOpenAIResponseWithWebSearch(
    promptText: string,
    model: string,
    systemPrompt: string
  ): Promise<AIResponse> {
    const modelForSearch = this.resolveWebSearchModel(model)

    if (process.env.LLM_DEBUG === 'true') {
      console.log(`[OpenAI Web Search] Using model: ${modelForSearch}`)
    }

    const response = await openai.responses.create({
      model: modelForSearch,
      instructions: systemPrompt,
      input: promptText,
      tools: [{ type: 'web_search_preview' }],
    })

    if (process.env.LLM_DEBUG === 'true') {
      console.log('[OpenAI Web Search] Response output items:', response.output?.length || 0)
    }

    // Extract text content and citations from the response
    let answer = ''
    const citations: string[] = []
    const enhancedCitations: EnhancedCitationInput[] = []
    const citationMap = new Map<string, EnhancedCitationInput>()

    for (const item of response.output) {
      if (item.type === 'message') {
        for (const content of item.content) {
          if (content.type === 'output_text') {
            answer += content.text

            // Extract URL citations from annotations with full metadata
            if (content.annotations && content.annotations.length > 0) {
              if (process.env.LLM_DEBUG === 'true') {
                console.log(`[OpenAI Web Search] Found ${content.annotations.length} annotations`)
              }

              for (const annotation of content.annotations) {
                if (annotation.type === 'url_citation' && annotation.url) {
                  citations.push(annotation.url)

                  // Extract enhanced metadata
                  const enhanced: EnhancedCitationInput = {
                    url: annotation.url,
                    title: annotation.title || undefined,
                    startIndex: annotation.start_index,
                    endIndex: annotation.end_index,
                    metadata: {
                      source: 'openai_web_search',
                    },
                  }

                  // Extract the citation text from the answer using indices
                  if (
                    typeof annotation.start_index === 'number' &&
                    typeof annotation.end_index === 'number' &&
                    annotation.start_index >= 0 &&
                    annotation.end_index <= answer.length
                  ) {
                    enhanced.citationText = answer.substring(
                      annotation.start_index,
                      annotation.end_index
                    )
                  }

                  // Deduplicate by URL, keep earliest occurrence
                  if (!citationMap.has(annotation.url)) {
                    citationMap.set(annotation.url, enhanced)
                  }
                }
              }
            }
          }
        }
      }
    }

    // Convert map to array and assign positions
    enhancedCitations.push(
      ...Array.from(citationMap.values()).map((citation, index) => ({
        ...citation,
        position: index + 1,
      }))
    )

    // Deduplicate simple citations array (backward compatibility)
    const uniqueCitations = [...new Set(citations)]

    if (process.env.LLM_DEBUG === 'true') {
      console.log(`[OpenAI Web Search] Extracted ${uniqueCitations.length} unique citations`)
      console.log(`[OpenAI Web Search] Enhanced citations:`, enhancedCitations.length)
    }

    // Try to parse JSON from answer if it contains our expected format
    const parsed = this.parseJsonObject(answer)

    return {
      answer: parsed?.answer || answer || '',
      citations: uniqueCitations.length > 0 ? uniqueCitations : (Array.isArray(parsed?.citations) ? parsed.citations : []),
      enhancedCitations: enhancedCitations.length > 0 ? enhancedCitations : undefined,
      provider: 'openai',
      model: modelForSearch,
      inputTokens: (response as any).usage?.input_tokens ?? 0,
      outputTokens: (response as any).usage?.output_tokens ?? 0,
      searchQueries: response.output?.filter((item: any) => item.type === 'web_search_call').length || (uniqueCitations.length > 0 ? 1 : 0),
    }
  }

  private async getGeminiResponse(
    promptText: string,
    model: string,
    systemPrompt: string
  ): Promise<AIResponse> {
    const modelToUse = process.env.GEMINI_MODEL || model
    const prompt = `${systemPrompt}\n\n${this.buildAnswerPrompt(promptText)}`
    const gemResult = await this.callGeminiWithGrounding(modelToUse, prompt)
    const parsed = this.parseJsonObject(gemResult.text)

    // Prefer grounding citations over self-reported ones
    const citations = gemResult.groundingCitations.length > 0
      ? gemResult.groundingCitations
      : (Array.isArray(parsed?.citations) ? parsed.citations : [])

    return {
      answer: parsed?.answer || gemResult.text || '',
      citations,
      enhancedCitations: gemResult.enhancedCitations.length > 0 ? gemResult.enhancedCitations : undefined,
      provider: 'gemini',
      model: modelToUse,
      inputTokens: gemResult.inputTokens,
      outputTokens: gemResult.outputTokens,
      searchQueries: gemResult.searchQueries,
    }
  }

  private async getPerplexityResponse(
    promptText: string,
    model: string,
    systemPrompt: string
  ): Promise<AIResponse> {
    const modelToUse = process.env.PERPLEXITY_MODEL || model
    const result = await this.callPerplexity(modelToUse, systemPrompt, promptText)
    const content = result.content || ''
    const parsed = this.parseJsonObject(content)
    const citations = Array.isArray(result.citations)
      ? result.citations
      : (Array.isArray(parsed?.citations) ? parsed.citations : [])

    return {
      answer: parsed?.answer || content,
      citations,
      enhancedCitations: result.enhancedCitations.length > 0 ? result.enhancedCitations : undefined,
      provider: 'perplexity',
      model: modelToUse,
      inputTokens: 0,
      outputTokens: 0,
    }
  }

  private async getOpenAIAnalysis(analysisPrompt: string): Promise<any> {
    const analysisResponse = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
      messages: [{ role: 'user', content: analysisPrompt }],
      response_format: { type: 'json_object' },
      max_completion_tokens: 8000,
    })

    const result = analysisResponse.choices[0].message.content || ''
    const finishReason = analysisResponse.choices[0].finish_reason
    const parsed = this.parseJsonObject(result)
    if (!parsed) {
      console.log('OpenAI analysis parse failed — finish_reason:', finishReason, '— response length:', result.length, '— first 500 chars:', result.slice(0, 500))
      throw new Error('No analysis result')
    }
    return parsed
  }

  private async getGeminiAnalysis(analysisPrompt: string, model: string): Promise<any> {
    const modelToUse = process.env.GEMINI_MODEL || model
    const result = await this.callGemini(modelToUse, analysisPrompt)
    const parsed = this.parseJsonObject(result.text)
    if (!parsed) {
      console.log('Gemini analysis parse failed — response length:', result.text.length, '— first 500 chars:', result.text.slice(0, 500))
      throw new Error('No analysis result')
    }
    return parsed
  }

  private async callPerplexity(
    model: string,
    systemPrompt: string,
    promptText: string
  ): Promise<{ content: string; citations: string[]; enhancedCitations: EnhancedCitationInput[] }> {
    const apiKey = process.env.PERPLEXITY_API_KEY
    if (!apiKey) {
      throw new Error('PERPLEXITY_API_KEY is not configured')
    }

    const timeoutMs = Number(process.env.PERPLEXITY_TIMEOUT_MS || process.env.OPENAI_TIMEOUT_MS || 120000)
    const maxAttempts = Number(process.env.PERPLEXITY_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.PERPLEXITY_RETRY_DELAY_MS || 400)
    const baseUrl = process.env.PERPLEXITY_API_URL || 'https://api.perplexity.ai'

    return this.withRetry(async () => {
      const response = await axios.post(
        `${baseUrl}/chat/completions`,
        {
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: this.buildAnswerPrompt(promptText) },
          ],
          temperature: 0.2,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: timeoutMs,
        }
      )

      if (process.env.LLM_DEBUG === 'true') {
        console.log('[Perplexity] Raw response data:', JSON.stringify(response.data, null, 2))
      }

      const message = response.data?.choices?.[0]?.message?.content || ''

      // Extract citations from all possible locations
      const rawCitations = Array.isArray(response.data?.citations)
        ? response.data.citations
        : Array.isArray(response.data?.choices?.[0]?.citations)
          ? response.data.choices[0].citations
          : Array.isArray(response.data?.choices?.[0]?.message?.citations)
            ? response.data.choices[0].message.citations
            : []

      // Parse enhanced citations with metadata
      const enhancedCitations: EnhancedCitationInput[] = []
      const citations: string[] = []

      rawCitations.forEach((citation: any, index: number) => {
        // Perplexity returns either strings or objects with { url, title, text }
        if (typeof citation === 'string') {
          citations.push(citation)
          enhancedCitations.push({
            url: citation,
            position: index + 1,
            metadata: {
              source: 'perplexity',
            },
          })
        } else if (citation && typeof citation === 'object') {
          const url = citation.url || citation.source || citation.link
          if (url) {
            citations.push(url)
            enhancedCitations.push({
              url,
              title: citation.title || undefined,
              snippet: citation.text || citation.snippet || citation.summary || undefined,
              position: index + 1,
              metadata: {
                source: 'perplexity',
                ...(citation.score && { relevanceScore: citation.score }),
              },
            })
          }
        }
      })

      if (process.env.LLM_DEBUG === 'true') {
        console.log(`[Perplexity] Extracted ${enhancedCitations.length} citations with metadata`)
      }

      return { content: message, citations, enhancedCitations }
    }, maxAttempts, baseDelayMs)
  }

  private parseJsonObject(raw: string): any | null {
    if (!raw) return null
    try {
      return JSON.parse(raw)
    } catch (error) {
      const start = raw.indexOf('{')
      const end = raw.lastIndexOf('}')
      if (start === -1 || end === -1 || end <= start) {
        return null
      }
      try {
        return JSON.parse(raw.slice(start, end + 1))
      } catch (innerError) {
        return null
      }
    }
  }

  private async callGemini(model: string, prompt: string): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured')
    }

    const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || process.env.OPENAI_TIMEOUT_MS || 120000)
    const maxAttempts = Number(process.env.GEMINI_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.GEMINI_RETRY_DELAY_MS || 400)
    const minIntervalMs = Number(process.env.GEMINI_THROTTLE_MS || 0)

    return this.withRetry(async () => {
      await this.throttleProvider('gemini', minIntervalMs)
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
          },
        },
        {
          timeout: timeoutMs,
        }
      )

      const parts = response.data?.candidates?.[0]?.content?.parts || []
      const text = parts.map((part: any) => part.text).join('\n')
      const usage = response.data?.usageMetadata
      return {
        text,
        inputTokens: usage?.promptTokenCount ?? 0,
        outputTokens: usage?.candidatesTokenCount ?? 0,
      }
    }, maxAttempts, baseDelayMs)
  }

  private async callGeminiWithGrounding(
    model: string,
    prompt: string
  ): Promise<{ text: string; groundingCitations: string[]; enhancedCitations: EnhancedCitationInput[]; inputTokens: number; outputTokens: number; searchQueries: number }> {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured')
    }

    // Grounding requests take longer - use 120s default
    const timeoutMs = Number(process.env.GEMINI_GROUNDING_TIMEOUT_MS || 120000)
    const maxAttempts = Number(process.env.GEMINI_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.GEMINI_RETRY_DELAY_MS || 400)
    const minIntervalMs = Number(process.env.GEMINI_THROTTLE_MS || 0)

    return this.withRetry(async () => {
      await this.throttleProvider('gemini', minIntervalMs)
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
          },
          // Enable Google Search grounding for real-time citations
          tools: [{ googleSearch: {} }],
        },
        {
          timeout: timeoutMs,
        }
      )

      const candidate = response.data?.candidates?.[0]
      const parts = candidate?.content?.parts || []
      const text = parts.map((part: any) => part.text).join('\n')

      // Extract grounding citations with full metadata
      const groundingMetadata = candidate?.groundingMetadata
      const groundingCitations: string[] = []
      const enhancedCitations: EnhancedCitationInput[] = []

      if (process.env.LLM_DEBUG === 'true') {
        console.log('[Gemini Grounding] Raw metadata:', JSON.stringify(groundingMetadata, null, 2))
      }

      // Build chunk index for mapping supports to chunks
      const chunkMap = new Map<number, any>()

      // Extract from groundingChunks (web search results with full metadata)
      if (groundingMetadata?.groundingChunks) {
        groundingMetadata.groundingChunks.forEach((chunk: any, index: number) => {
          chunkMap.set(index, chunk)

          if (chunk.web?.uri) {
            groundingCitations.push(chunk.web.uri)

            enhancedCitations.push({
              url: chunk.web.uri,
              title: chunk.web.title || undefined,
              snippet: chunk.web.snippet || undefined,
              position: index + 1,
              metadata: {
                chunkIndex: index,
                source: 'gemini_grounding',
              },
            })
          }
        })
      }

      // Map groundingSupports to add confidence and text range info
      if (groundingMetadata?.groundingSupports) {
        for (const support of groundingMetadata.groundingSupports) {
          if (support.groundingChunkIndices && Array.isArray(support.groundingChunkIndices)) {
            for (const chunkIndex of support.groundingChunkIndices) {
              const citation = enhancedCitations.find(c => c.metadata?.chunkIndex === chunkIndex)
              if (citation) {
                // Add grounding support information
                if (!citation.metadata) citation.metadata = {}
                if (!citation.metadata.groundingSupports) {
                  citation.metadata.groundingSupports = []
                }

                citation.metadata.groundingSupports.push({
                  startIndex: support.segment?.startIndex,
                  endIndex: support.segment?.endIndex,
                  confidence: support.confidenceScores?.[0] || undefined,
                })

                // Update citation confidence to highest support confidence
                const confidences = citation.metadata.groundingSupports
                  .map((s: any) => s.confidence)
                  .filter((c: any) => typeof c === 'number')

                if (confidences.length > 0) {
                  citation.confidence = Math.max(...confidences)
                }
              }
            }
          }
        }
      }

      // Deduplicate simple citations array (backward compatibility)
      const uniqueCitations = [...new Set(groundingCitations)]

      if (process.env.LLM_DEBUG === 'true') {
        console.log(`[Gemini Grounding] Extracted ${enhancedCitations.length} citations with metadata`)
      }

      const usage = response.data?.usageMetadata
      return {
        text,
        groundingCitations: uniqueCitations,
        enhancedCitations,
        inputTokens: usage?.promptTokenCount ?? 0,
        outputTokens: usage?.candidatesTokenCount ?? 0,
        searchQueries: groundingMetadata?.webSearchQueries?.length ?? (uniqueCitations.length > 0 ? 1 : 0),
      }
    }, maxAttempts, baseDelayMs)
  }

  private async withRetry<T>(
    fn: () => Promise<T>,
    maxAttempts: number,
    baseDelayMs: number
  ): Promise<T> {
    let attempt = 0
    let lastError: unknown
    while (attempt < maxAttempts) {
      try {
        return await fn()
      } catch (error) {
        lastError = error
        attempt += 1
        if (attempt >= maxAttempts) {
          break
        }
        const delay = this.getRetryDelayMs(error, baseDelayMs, attempt)
        await this.sleep(delay)
      }
    }
    throw lastError
  }

  private getRetryDelayMs(error: unknown, baseDelayMs: number, attempt: number): number {
    const exponentialDelayMs = baseDelayMs * Math.pow(2, attempt - 1)
    const retryAfterMs = this.getRetryAfterMs(error)
    const retryInfoMs = this.getGeminiRetryDelayMs(error)
    const delayMs = Math.max(exponentialDelayMs, retryAfterMs ?? 0, retryInfoMs ?? 0)
    return this.addJitter(delayMs)
  }

  private getRetryAfterMs(error: unknown): number | null {
    if (!axios.isAxiosError(error)) return null
    const retryAfter = error.response?.headers?.['retry-after']
    return this.parseRetryAfterHeader(retryAfter)
  }

  private parseRetryAfterHeader(value: unknown): number | null {
    if (!value) return null
    const rawValue = Array.isArray(value) ? value[0] : value
    if (typeof rawValue !== 'string') return null
    const seconds = Number(rawValue)
    if (!Number.isNaN(seconds)) {
      return Math.max(0, Math.ceil(seconds * 1000))
    }
    const dateMs = Date.parse(rawValue)
    if (!Number.isNaN(dateMs)) {
      return Math.max(0, dateMs - Date.now())
    }
    return null
  }

  private getGeminiRetryDelayMs(error: unknown): number | null {
    if (!axios.isAxiosError(error)) return null
    const details = (error.response?.data as any)?.error?.details
    if (!Array.isArray(details)) return null
    for (const detail of details) {
      if (!detail || typeof detail !== 'object') continue
      const delayMs = this.parseRetryDelayMs((detail as any).retryDelay)
      if (delayMs !== null) return delayMs
    }
    return null
  }

  private parseRetryDelayMs(value: unknown): number | null {
    if (value == null) return null
    if (typeof value === 'string') {
      const match = value.match(/^(\d+(\.\d+)?)s$/)
      if (!match) return null
      const seconds = Number(match[1])
      if (Number.isNaN(seconds)) return null
      return Math.max(0, Math.ceil(seconds * 1000))
    }
    if (typeof value === 'number') {
      if (Number.isNaN(value)) return null
      return Math.max(0, Math.ceil(value * 1000))
    }
    if (typeof value === 'object') {
      const secondsRaw = (value as any).seconds
      const nanosRaw = (value as any).nanos
      const seconds = Number(secondsRaw ?? 0)
      const nanos = Number(nanosRaw ?? 0)
      if (Number.isNaN(seconds) && Number.isNaN(nanos)) return null
      const ms = (Number.isNaN(seconds) ? 0 : seconds * 1000)
        + (Number.isNaN(nanos) ? 0 : Math.floor(nanos / 1_000_000))
      return Math.max(0, ms)
    }
    return null
  }

  private addJitter(delayMs: number): number {
    if (!delayMs || delayMs <= 0) return 0
    const jitterCap = Math.min(250, Math.ceil(delayMs * 0.1))
    const jitter = jitterCap > 0 ? Math.floor(Math.random() * jitterCap) : 0
    return delayMs + jitter
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms))
  }

  private async throttleProvider(provider: Provider, minIntervalMs: number): Promise<void> {
    if (!minIntervalMs || minIntervalMs <= 0) return
    const lastCall = this.providerLastCall[provider] || 0
    const elapsed = Date.now() - lastCall
    if (elapsed < minIntervalMs) {
      await this.sleep(minIntervalMs - elapsed)
    }
    this.providerLastCall[provider] = Date.now()
  }

  /**
   * Run simulation for a single prompt across multiple models (parallel, provider-aware)
   */
  async runPromptSimulationSet(
    promptId: string,
    models: string[],
    runId?: string,
  ): Promise<void> {
    const prompt = await prisma.prompt.findUnique({
      where: { id: promptId },
      select: { companyId: true },
    })

    if (!prompt) {
      throw new Error('Prompt not found')
    }

    const maxAttempts = Number(process.env.SIMULATION_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.SIMULATION_RETRY_DELAY_MS || 500)
    const timeoutMs = Number(process.env.SIMULATION_RUN_TIMEOUT_MS || 15 * 60 * 1000)
    const startedAt = Date.now()
    let completedTasks = 0
    let failedTasks = 0
    const errorDetails: Array<{ promptId: string; model: string; error: string }> = []
    let timedOut = false

    const hasTimedOut = () => {
      if (timedOut) return true
      if (Date.now() - startedAt >= timeoutMs) {
        timedOut = true
        return true
      }
      return false
    }

    // Build task list grouped by provider
    interface SimTask { model: string; provider: Provider }
    const tasksByProvider: Record<Provider, SimTask[]> = { openai: [], gemini: [], perplexity: [] }

    for (const model of models) {
      const provider = this.resolveProvider(model)
      tasksByProvider[provider].push({ model, provider })
    }

    const limiters: Record<Provider, ReturnType<typeof pLimit>> = {
      openai: pLimit(getProviderConcurrency('openai')),
      gemini: pLimit(getProviderConcurrency('gemini')),
      perplexity: pLimit(getProviderConcurrency('perplexity')),
    }

    const totalTasks = models.length

    console.log(
      `[Prompt Simulation] Starting ${totalTasks} tasks for prompt ${promptId} (${models.length} models)`
    )

    const executeTask = async (task: SimTask): Promise<void> => {
      if (hasTimedOut()) return
      try {
        const result = await this.withRetry(
          () => this.runSimulation(promptId, task.model),
          maxAttempts,
          baseDelayMs
        )
        if (hasTimedOut()) return
        await this.saveSimulation(prompt.companyId, { ...result, runId })
        completedTasks++
        console.log(
          `[Prompt Simulation] Completed ${completedTasks}/${totalTasks} (${promptId} - ${task.model})`
        )
      } catch (error) {
        failedTasks++
        if (errorDetails.length < 10) {
          errorDetails.push({
            promptId,
            model: task.model,
            error: error instanceof Error ? error.message : String(error),
          })
        }
        console.error(`[Prompt Simulation] Failed ${promptId} - ${task.model}:`, error)
      }
    }

    // Run all provider pools in parallel; runs within same model are sequential
    const allProviderPromises: Promise<void>[] = []
    for (const provider of ['openai', 'gemini', 'perplexity'] as Provider[]) {
      const tasks = tasksByProvider[provider]
      if (tasks.length === 0) continue
      const limiter = limiters[provider]
      allProviderPromises.push(
        Promise.all(tasks.map(task => limiter(() => executeTask(task)))).then(() => {})
      )
    }

    await Promise.all(allProviderPromises)

    if (runId) {
      const finalStatus = timedOut
        ? 'STALE'
        : failedTasks > 0
          ? 'COMPLETED_WITH_ERRORS'
          : 'COMPLETED'

      await prisma.simulationRun.update({
        where: { id: runId },
        data: {
          completedTasks,
          failedTasks,
          status: finalStatus,
          errorDetails: errorDetails.length > 0 ? errorDetails : undefined,
          completedAt: new Date(),
        },
      })

      // Post-simulation tasks (non-blocking)
      competitorService.syncCompetitorsFromDiscovered(prompt.companyId).catch(err => {
        console.error('Failed to sync competitors after simulation:', err)
      })
      leaderboardService.autoTrackTopCompetitors(prompt.companyId, 15).catch(err => {
        console.error('Failed to auto-track competitors after simulation:', err)
      })
      invalidateBeaconCaches(prompt.companyId).catch(() => {})
    }
  }

  /**
   * Run batch simulation for all prompts (parallel, provider-aware concurrency)
   */
  async runBatchSimulation(
    companyId: string,
    models: string[] = ['gpt-4.1-2025-04-14'],
    runId?: string,
    userId?: string,
  ): Promise<void> {
    // Resolve userId from company's org if not provided
    let resolvedUserId = userId
    if (!resolvedUserId) {
      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { organizationId: true } })
      if (company) {
        const member = await prisma.organizationMember.findFirst({ where: { organizationId: company.organizationId }, select: { userId: true } })
        resolvedUserId = member?.userId || 'unknown'
      }
    }

    const prompts = await prisma.prompt.findMany({
      where: { companyId, isActive: true },
    })

    const maxAttempts = Number(process.env.SIMULATION_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.SIMULATION_RETRY_DELAY_MS || 500)
    const timeoutMs = Number(process.env.SIMULATION_RUN_TIMEOUT_MS || 15 * 60 * 1000)
    const progressBatchSize = Number(process.env.SIMULATION_PROGRESS_BATCH || 5)
    const startedAt = Date.now()
    let completedTasks = 0
    let failedTasks = 0
    let tasksSinceLastProgress = 0
    const errorDetails: Array<{ promptId: string; model: string; error: string }> = []
    const totalTasks = prompts.length * models.length
    let timedOut = false

    const hasTimedOut = () => {
      if (timedOut) return true
      if (Date.now() - startedAt >= timeoutMs) {
        timedOut = true
        return true
      }
      return false
    }

    // Build prompt region lookup
    const promptRegionMap = new Map(prompts.map(p => [p.id, p.region || 'GLOBAL']))

    // Build task list grouped by provider.
    interface SimTask { promptId: string; model: string; provider: Provider }
    const tasksByProvider: Record<Provider, SimTask[]> = { openai: [], gemini: [], perplexity: [] }

    for (const prompt of prompts) {
      for (const model of models) {
        const provider = this.resolveProvider(model)
        tasksByProvider[provider].push({ promptId: prompt.id, model, provider })
      }
    }

    // Create per-provider concurrency limiters
    const limiters: Record<Provider, ReturnType<typeof pLimit>> = {
      openai: pLimit(getProviderConcurrency('openai')),
      gemini: pLimit(getProviderConcurrency('gemini')),
      perplexity: pLimit(getProviderConcurrency('perplexity')),
    }

    console.log(
      `[Batch Simulation] Starting: ${prompts.length} prompts x ${models.length} models = ${totalTasks} total tasks | ` +
      `Company: ${companyId} | Run: ${runId || 'n/a'} | ` +
      `Concurrency: OpenAI=${getProviderConcurrency('openai')}, Gemini=${getProviderConcurrency('gemini')}, Perplexity=${getProviderConcurrency('perplexity')}`
    )

    // Flush progress to DB (batched to reduce writes)
    const flushProgress = async (force = false) => {
      if (!runId) return
      if (!force && tasksSinceLastProgress < progressBatchSize) return
      tasksSinceLastProgress = 0
      await prisma.simulationRun.update({
        where: { id: runId },
        data: {
          completedTasks,
          failedTasks,
          ...(errorDetails.length > 0 ? { errorDetails } : {}),
        },
      }).catch(err => console.error('Failed to update run progress:', err))
    }

    const executeTask = async (task: SimTask): Promise<void> => {
      if (hasTimedOut()) return

      try {
        const result = await this.withRetry(
          () => this.runSimulation(task.promptId, task.model),
          maxAttempts,
          baseDelayMs
        )

        if (hasTimedOut()) return

        const citations = result.citations || []
        const simulation = await prisma.simulation.create({
          data: {
            promptId: result.promptId,
            companyId,
            region: promptRegionMap.get(result.promptId) || 'GLOBAL',
            aiModel: result.aiModel,
            aiProvider: result.aiProvider,
            responseText: result.responseText,
            responseMetadata: {
              citations,
              citationsPresent: citations.length > 0,
              citationsCount: citations.length,
              retrievalMode: citations.length > 0 ? 'citations_present' : 'unknown',
              retrievalProvider: result.aiProvider || 'unknown',
            },
            mentionsCompany: result.mentionsCompany,
            recommendationPosition: result.recommendationPosition,
            sentiment: result.sentiment,
            presenceQuality: result.presenceQuality,
            presenceWeight: result.presenceWeight,
            mentionsCompetitors: result.mentionsCompetitors,
            analysisData: {
              analysisConfidence: result.analysisConfidence,
              analysisMethod: result.analysisMethod,
              newCompetitorsDiscovered: result.newCompetitorsDiscovered || [],
              sentimentConfidence: result.sentimentConfidence,
              sentimentEvidence: result.sentimentEvidence,
              comparisonOutcome: result.comparisonOutcome,
              outcomeReason: result.outcomeReason,
              featureBreakdown: result.featureBreakdown,
              comparisonTone: result.comparisonTone,
              evidenceQuotes: result.evidenceQuotes,
            },
            ...(runId && { runId }),
          },
        })

        // Track token usage (non-blocking) — split into simulation + citation buckets
        const inputTk = result.inputTokens || estimateTokens(result.responseText || '')
        const outputTk = result.outputTokens || estimateTokens(result.responseText || '')
        const region = promptRegionMap.get(result.promptId) || 'GLOBAL'
        const queries = result.searchQueries || 0

        // Simulation tokens (the LLM call itself)
        trackTokenUsage({
          companyId,
          userId: resolvedUserId || 'unknown',
          promptId: result.promptId,
          simulationId: simulation.id,
          aiProvider: result.aiProvider,
          aiModel: result.aiModel,
          callType: 'simulation',
          region,
          inputTokens: inputTk,
          outputTokens: outputTk,
        }).catch(() => {})

        // Citation tokens (web search / grounding) — separate bucket
        if (queries > 0) {
          trackTokenUsage({
            companyId,
            userId: resolvedUserId || 'unknown',
            promptId: result.promptId,
            simulationId: simulation.id,
            aiProvider: result.aiProvider,
            aiModel: result.aiModel,
            callType: 'citation',
            region,
            inputTokens: 0,
            outputTokens: 0,
            searchQueries: queries,
          }).catch(() => {})
        }

        // Process citations in background (non-blocking)
        if (result.enhancedCitations && result.enhancedCitations.length > 0) {
          citationService.processEnhancedCitationsBackground(
            simulation.id,
            companyId,
            result.enhancedCitations
          )
        } else if (result.citations && result.citations.length > 0) {
          citationService.processCitationsBackground(
            simulation.id,
            companyId,
            result.citations.map((url, index) => ({ url, position: index + 1 }))
          )
        }

        // Save newly discovered competitors (non-blocking)
        if (result.newCompetitorsDiscovered && result.newCompetitorsDiscovered.length > 0) {
          this.saveDiscoveredCompetitors(companyId, result.newCompetitorsDiscovered, simulation.id).catch(err => {
            console.error('Failed to save discovered competitors:', err)
          })
        }

        completedTasks++
        tasksSinceLastProgress++
        console.log(
          `[Batch Simulation] Completed ${completedTasks}/${totalTasks} (${task.promptId} - ${task.model})`
        )
        await flushProgress()
      } catch (error) {
        failedTasks++
        tasksSinceLastProgress++
        if (errorDetails.length < 10) {
          errorDetails.push({
            promptId: task.promptId,
            model: task.model,
            error: error instanceof Error ? error.message : String(error),
          })
        }
        console.error(`[Batch Simulation] Failed ${task.promptId} - ${task.model}:`, error)
        await flushProgress()
      }
    }

    // Run all provider pools in parallel - each pool has its own concurrency limit.
    // Different (prompt, model) pairs run concurrently; runs within the same pair are sequential.
    const allProviderPromises: Promise<void>[] = []
    for (const provider of ['openai', 'gemini', 'perplexity'] as Provider[]) {
      const tasks = tasksByProvider[provider]
      if (tasks.length === 0) continue
      const limiter = limiters[provider]
      const poolPromises = tasks.map(task => limiter(() => executeTask(task)))
      allProviderPromises.push(
        Promise.all(poolPromises).then(() => {
          console.log(`[Batch Simulation] ${provider} pool finished (${tasks.length} prompt-model pairs)`)
        })
      )
    }

    await Promise.all(allProviderPromises)

    // Final update
    if (runId) {
      const finalStatus = timedOut
        ? 'STALE'
        : failedTasks > 0
          ? 'COMPLETED_WITH_ERRORS'
          : 'COMPLETED'

      await prisma.simulationRun.update({
        where: { id: runId },
        data: {
          completedTasks,
          failedTasks,
          status: finalStatus,
          errorDetails: errorDetails.length > 0 ? errorDetails : undefined,
          completedAt: new Date(),
        },
      })

      // Post-simulation tasks (non-blocking)
      competitorService.syncCompetitorsFromDiscovered(companyId).catch(err => {
        console.error('Failed to sync competitors after simulation:', err)
      })
      leaderboardService.autoTrackTopCompetitors(companyId, 15).catch(err => {
        console.error('Failed to auto-track competitors after batch simulation:', err)
      })
      alertService.runAllChecks(companyId).catch(err => {
        console.error('Failed to run alert checks after batch simulation:', err)
      })
      invalidateBeaconCaches(companyId).catch(() => {})
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1)
    console.log(`[Batch Simulation] Finished run ${runId}: ${completedTasks} completed, ${failedTasks} failed in ${elapsed}s`)
  }

  /**
   * Enqueue a batch simulation via BullMQ instead of running inline.
   * Returns the BullMQ job ID for progress tracking.
   */
  async enqueueSimulation(
    companyId: string,
    models: string[],
    runId: string,
    promptId?: string,
  ): Promise<string> {
    const job = await simulationQueue.add(
      promptId ? 'prompt-simulation' : 'batch-simulation',
      { companyId, models, runId, promptId } satisfies SimulationJobData,
      { jobId: `sim-${runId}` },
    )
    console.log(`[SimulationService] Enqueued job ${job.id} for run ${runId}`)
    return job.id!
  }

  /**
   * Save simulation result
   */
  async saveSimulation(companyId: string, result: SimulationResult & { runId?: string }): Promise<void> {
    const citations = result.citations || []
    const simulation = await prisma.simulation.create({
      data: {
        promptId: result.promptId,
        companyId,
        aiModel: result.aiModel,
        aiProvider: result.aiProvider,
        responseText: result.responseText,
        responseMetadata: {
          citations,
          citationsPresent: citations.length > 0,
          citationsCount: citations.length,
          retrievalMode: citations.length > 0 ? 'citations_present' : 'unknown',
          retrievalProvider: result.aiProvider || 'unknown',
        },
        mentionsCompany: result.mentionsCompany,
        recommendationPosition: result.recommendationPosition,
        sentiment: result.sentiment,
        presenceQuality: result.presenceQuality,
        presenceWeight: result.presenceWeight,
        mentionsCompetitors: result.mentionsCompetitors,
        analysisData: {
          analysisConfidence: result.analysisConfidence,
          analysisMethod: result.analysisMethod,
          newCompetitorsDiscovered: result.newCompetitorsDiscovered || [],
          sentimentConfidence: result.sentimentConfidence,
          sentimentEvidence: result.sentimentEvidence,
          comparisonOutcome: result.comparisonOutcome,
          outcomeReason: result.outcomeReason,
          featureBreakdown: result.featureBreakdown,
          comparisonTone: result.comparisonTone,
          evidenceQuotes: result.evidenceQuotes,
        },
        ...(result.runId && { runId: result.runId }),
      },
    })

    // Process citations in background (non-blocking)
    // Optionally validate citations before processing (controlled by env var)
    const shouldValidate = process.env.CITATION_VALIDATION_ENABLED === 'true'

    // Prefer enhanced citations if available, otherwise fall back to simple citations
    if (result.enhancedCitations && result.enhancedCitations.length > 0) {
      if (shouldValidate) {
        // Validate and filter citations before processing
        this.processValidatedCitationsBackground(
          simulation.id,
          companyId,
          result.enhancedCitations
        )
      } else {
        citationService.processEnhancedCitationsBackground(
          simulation.id,
          companyId,
          result.enhancedCitations
        )
      }
    } else if (result.citations && result.citations.length > 0) {
      if (shouldValidate) {
        // Convert to enhanced format and validate
        const enhancedFromSimple: EnhancedCitationInput[] = result.citations.map((url, index) => ({
          url,
          position: index + 1,
        }))
        this.processValidatedCitationsBackground(
          simulation.id,
          companyId,
          enhancedFromSimple
        )
      } else {
        citationService.processCitationsBackground(
          simulation.id,
          companyId,
          result.citations.map((url, index) => ({ url, position: index + 1 }))
        )
      }
    }

    // Save newly discovered competitors (non-blocking) - pass simulation ID for tracking
    if (result.newCompetitorsDiscovered && result.newCompetitorsDiscovered.length > 0) {
      this.saveDiscoveredCompetitors(companyId, result.newCompetitorsDiscovered, simulation.id).catch(err => {
        console.error('Failed to save discovered competitors:', err)
      })
    }
  }

  /**
   * Validate citations and process only valid ones (background, non-blocking)
   */
  private processValidatedCitationsBackground(
    simulationId: string,
    companyId: string,
    citations: EnhancedCitationInput[]
  ): void {
    this.processValidatedCitations(simulationId, companyId, citations).catch(err => {
      console.error('Background validated citation processing failed:', err)
    })
  }

  /**
   * Validate citations for accessibility and process only valid ones
   */
  private async processValidatedCitations(
    simulationId: string,
    companyId: string,
    citations: EnhancedCitationInput[]
  ): Promise<void> {
    if (!citations || citations.length === 0) return

    const parallelRequests = Number(process.env.CITATION_VALIDATION_PARALLEL || 10)
    const timeoutMs = Number(process.env.CITATION_VALIDATION_TIMEOUT_MS || 10000)

    if (process.env.LLM_DEBUG === 'true') {
      console.log(`[Citation Validation] Validating ${citations.length} citations...`)
    }

    // Validate all citations in parallel batches
    const validated = await citationService.validateCitationsBulk(citations, {
      checkAccessibility: true,
      parallelRequests,
      timeoutMs,
    })

    // Filter out broken/inaccessible citations
    const validCitations = citationService.filterValidCitations(validated)

    // Log validation results
    const invalidCount = citations.length - validCitations.length
    if (process.env.LLM_DEBUG === 'true' || invalidCount > 0) {
      console.log(
        `[Citation Validation] ${validCitations.length}/${citations.length} citations valid (${invalidCount} filtered out)`
      )

      // Log details of filtered citations in debug mode
      if (process.env.LLM_DEBUG === 'true' && invalidCount > 0) {
        const invalid = validated.filter(c => !c.validation.accessible)
        for (const c of invalid) {
          console.log(
            `[Citation Validation] Filtered: ${c.url} - ${c.validation.error || `HTTP ${c.validation.status}`}`
          )
        }
      }
    }

    // Process only valid citations
    if (validCitations.length > 0) {
      await citationService.processEnhancedCitations(simulationId, companyId, validCitations)
    }
  }

  /**
   * Save newly discovered competitors from simulation analysis to DiscoveredCompetitor table
   */
  private async saveDiscoveredCompetitors(
    companyId: string,
    newCompetitors: Array<{ name: string; context: string }>,
    simulationId?: string
  ): Promise<void> {
    if (!newCompetitors || newCompetitors.length === 0) return

    // Get existing tracked competitor names to avoid duplicates
    const existingCompetitors = await prisma.competitor.findMany({
      where: { companyId },
      select: { name: true },
    })
    const existingNames = new Set(existingCompetitors.map(c => c.name.toLowerCase()))

    // Filter out any that are already tracked
    const trulyNew = newCompetitors.filter(c => !existingNames.has(c.name.toLowerCase()))

    if (trulyNew.length === 0) return

    // Save to DiscoveredCompetitor table (upsert to handle duplicates)
    for (const comp of trulyNew) {
      const normalizedName = comp.name.toLowerCase().replace(/[^a-z0-9]/g, '')

      try {
        const existing = await prisma.discoveredCompetitor.findUnique({
          where: {
            companyId_normalizedName: { companyId, normalizedName },
          },
        })

        if (existing) {
          // Update existing
          const contexts = (existing.sampleContexts as string[]) || []
          if (!contexts.includes(comp.context) && contexts.length < 5) {
            contexts.push(comp.context)
          }
          const simIds = existing.simulationIds || []
          if (simulationId && !simIds.includes(simulationId)) {
            simIds.push(simulationId)
          }

          // Apply time-based decay before boosting: -0.1 per 7 days, floor 0.1
          const daysSinceLastSeen = (Date.now() - existing.lastSeenAt.getTime()) / (1000 * 60 * 60 * 24)
          const decayPeriods = Math.floor(daysSinceLastSeen / 7)
          const decayedConfidence = Math.max(0.1, existing.confidenceScore - (decayPeriods * 0.1))
          const newConfidence = Math.min(1, decayedConfidence + 0.05)

          await prisma.discoveredCompetitor.update({
            where: { id: existing.id },
            data: {
              mentionCount: existing.mentionCount + 1,
              lastSeenAt: new Date(),
              sampleContexts: contexts,
              simulationIds: simIds,
              confidenceScore: newConfidence,
            },
          })
        } else {
          // Create new
          await prisma.discoveredCompetitor.create({
            data: {
              companyId,
              name: comp.name,
              normalizedName,
              mentionCount: 1,
              sampleContexts: [comp.context],
              simulationIds: simulationId ? [simulationId] : [],
              confidenceScore: 0.5,
            },
          })
        }
      } catch (err) {
        // Skip duplicates silently
        console.log(`Skipping duplicate discovered competitor: ${comp.name}`)
      }
    }

    console.log(`Processed ${trulyNew.length} discovered competitors from simulation for company ${companyId}`)

    // Cap pool at 50 per company — prune lowest-value entries
    const MAX_DISCOVERED = 50
    const totalCount = await prisma.discoveredCompetitor.count({ where: { companyId } })
    if (totalCount > MAX_DISCOVERED) {
      const excess = totalCount - MAX_DISCOVERED
      const prunable = await prisma.discoveredCompetitor.findMany({
        where: {
          companyId,
          isTracked: false,
          isIgnored: false,
        },
        orderBy: [
          { confidenceScore: 'asc' },
          { lastSeenAt: 'asc' },
        ],
        take: excess,
        select: { id: true },
      })
      if (prunable.length > 0) {
        await prisma.discoveredCompetitor.deleteMany({
          where: { id: { in: prunable.map(p => p.id) } },
        })
        console.log(`Pruned ${prunable.length} low-value discovered competitors for company ${companyId} (cap: ${MAX_DISCOVERED})`)
      }
    }
  }

  /**
   * Run batch simulation for a specific set of prompt IDs only (used after regenerating a bucket).
   */
  async runBatchSimulationForPrompts(
    companyId: string,
    promptIds: string[],
    models: string[] = ['gpt-4.1-2025-04-14'],
    runId?: string,
  ): Promise<void> {
    const prompts = await prisma.prompt.findMany({
      where: { id: { in: promptIds }, companyId, isActive: true },
    })

    if (prompts.length === 0) {
      if (runId) {
        await prisma.simulationRun.update({ where: { id: runId }, data: { status: 'COMPLETED', completedAt: new Date() } })
      }
      return
    }

    const maxAttempts = Number(process.env.SIMULATION_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.SIMULATION_RETRY_DELAY_MS || 500)
    let completedTasks = 0
    let failedTasks = 0
    const totalTasks = prompts.length * models.length
    const promptRegionMap = new Map(prompts.map(p => [p.id, p.region || 'GLOBAL']))

    // Resolve userId
    let resolvedUserId = 'unknown'
    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { organizationId: true } })
    if (company) {
      const member = await prisma.organizationMember.findFirst({ where: { organizationId: company.organizationId }, select: { userId: true } })
      resolvedUserId = member?.userId || 'unknown'
    }

    console.log(`[Batch Simulation - Bucket] Starting: ${prompts.length} prompts x ${models.length} models = ${totalTasks} tasks`)

    for (const prompt of prompts) {
      for (const model of models) {
        try {
          const result = await this.withRetry(
            () => this.runSimulation(prompt.id, model),
            maxAttempts,
            baseDelayMs,
          )

          const citations = result.citations || []
          await prisma.simulation.create({
            data: {
              promptId: result.promptId,
              companyId,
              region: promptRegionMap.get(result.promptId) || 'GLOBAL',
              aiModel: result.aiModel,
              aiProvider: result.aiProvider,
              responseText: result.responseText,
              responseMetadata: {
                citations,
                citationsPresent: citations.length > 0,
                citationsCount: citations.length,
                retrievalMode: citations.length > 0 ? 'citations_present' : 'unknown',
                retrievalProvider: result.aiProvider || 'unknown',
              },
              mentionsCompany: result.mentionsCompany,
              recommendationPosition: result.recommendationPosition,
              sentiment: result.sentiment,
              presenceQuality: result.presenceQuality,
              presenceWeight: result.presenceWeight,
              mentionsCompetitors: result.mentionsCompetitors,
              analysisData: {
                analysisConfidence: result.analysisConfidence,
                analysisMethod: result.analysisMethod,
                newCompetitorsDiscovered: result.newCompetitorsDiscovered || [],
                sentimentConfidence: result.sentimentConfidence,
                sentimentEvidence: result.sentimentEvidence,
                comparisonOutcome: result.comparisonOutcome,
                outcomeReason: result.outcomeReason,
                featureBreakdown: result.featureBreakdown,
                comparisonTone: result.comparisonTone,
                evidenceQuotes: result.evidenceQuotes,
              },
              ...(runId && { runId }),
            },
          })

          completedTasks++
        } catch (err: any) {
          failedTasks++
          console.error(`[Batch Sim - Bucket] Failed: prompt=${prompt.id} model=${model}: ${err.message}`)
        }

        // Update progress
        if (runId) {
          await prisma.simulationRun.update({
            where: { id: runId },
            data: { completedTasks, failedTasks },
          }).catch(() => {})
        }
      }
    }

    if (runId) {
      await prisma.simulationRun.update({
        where: { id: runId },
        data: {
          status: failedTasks === totalTasks ? 'FAILED' : 'COMPLETED',
          completedTasks,
          failedTasks,
          completedAt: new Date(),
        },
      }).catch(() => {})
    }

    console.log(`[Batch Simulation - Bucket] Done: ${completedTasks} completed, ${failedTasks} failed`)
  }
}

export interface SimulationService {
  runPromptSimulationSet(
    promptId: string,
    models: string[],
    runId?: string,
  ): Promise<void>
  runBatchSimulation(
    companyId: string,
    models?: string[],
    runId?: string,
  ): Promise<void>
  runBatchSimulationForPrompts(
    companyId: string,
    promptIds: string[],
    models?: string[],
    runId?: string,
  ): Promise<void>
  enqueueSimulation(
    companyId: string,
    models: string[],
    runId: string,
    promptId?: string,
  ): Promise<string>
  saveSimulation(companyId: string, result: SimulationResult & { runId?: string }): Promise<void>
}

export default new SimulationService()
