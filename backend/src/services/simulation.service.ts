import axios from 'axios'
import prisma from '../lib/db'
import { openai } from '../lib/openai'
import citationService from './citation.service'
import competitorService from './competitor.service'
import leaderboardService from './leaderboard.service'
import alertService from './alert.service'
import type { EnhancedCitationInput, CitationExtractionResult } from '../types/citations'

type Provider = 'openai' | 'gemini' | 'perplexity'
type PresenceQualityType = 'PRIMARY' | 'SECONDARY' | 'MENTION' | 'ABSENT'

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
  evidenceQuotes: { company: string[]; competitors: Array<{ name: string; quotes: string[] }> } | null
  presenceQuality: PresenceQualityType
  presenceWeight: number
  mentionsCompetitors: any
  newCompetitorsDiscovered?: Array<{ name: string; context: string }>
  analysisConfidence: number
  analysisMethod: 'llm' | 'fallback'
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
    cachedResponse?: {
      answer: string
      citations: string[]
      enhancedCitations?: EnhancedCitationInput[]
      provider: Provider
      model: string
    }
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

      // Analyze response
      const analysis = await this.analyzeResponse(
        response.answer,
        prompt.company.name,
        prompt.company.competitors.map(c => c.name),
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
  ): Promise<{
    answer: string
    citations: string[]
    enhancedCitations?: EnhancedCitationInput[]
    provider: Provider
    model: string
  }> {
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
   * Get AI response for a prompt
   */
  private async getAIResponse(
    promptText: string,
    model: string,
    context: { industry?: string | null; companyType?: string | null } = {},
    useWebSearch: boolean = true
  ): Promise<{
    answer: string
    citations: string[]
    enhancedCitations?: EnhancedCitationInput[]
    provider: Provider
    model: string
  }> {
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
    evidenceQuotes: { company: string[]; competitors: Array<{ name: string; quotes: string[] }> } | null
    presenceQuality: PresenceQualityType
    presenceWeight: number
    mentionsCompetitors: any
    newCompetitorsDiscovered: Array<{ name: string; context: string }>
    analysisConfidence: number
    analysisMethod: 'llm' | 'fallback'
  }> {
    const competitorList = competitorNames.length > 0 ? competitorNames.join(', ') : 'None'

    const sentimentMode = promptCategory === 'trust_validation' ? 'trust_only' : 'null'
    const comparisonMode = promptCategory === 'comparison' ? 'outcome_required' : 'outcome_null'

    const analysisPrompt = `Analyze this AI response for brand mentions, ranking, trust sentiment, and evidence.

RESPONSE TO ANALYZE:
"${response}"

COMPANY TO TRACK: ${companyName}
COMPANY ALIASES (treat as same brand if present): []
KNOWN COMPETITORS: ${competitorList}
PROMPT CATEGORY: ${promptCategory || 'discovery'}

DEFINITIONS:

A) MENTION
- "mentioned" means the exact brand name OR any alias appears in the response text as a substring.
- If you are not sure, set mentioned=false (do not guess).

B) RANK / POSITION
- Only assign a numeric recommendationPosition if the response has EXPLICIT ordering cues:
  - numbered/bulleted ranking ("1.", "2.", "Top pick", "Best", "Runner-up", "Second")
  - explicit comparative ordering ("I recommend X first", "X is the best choice", "top choice is X")
- If the brand is mentioned but there is no explicit ordering, set recommendationPosition = null.
- Do NOT infer rank from sentence order or the order of a plain list unless it is clearly presented as a ranking.

C) PRESENCE QUALITY (company + competitors)
- PRIMARY: presented as main recommendation / top choice (often position 1 OR explicit "best/top pick"/"recommended first")
- SECONDARY: presented as an alternative / also-consider (often position 2-3 OR explicit "also consider"/"another good option")
- MENTION: named but not recommended (passing reference, baseline comparison, factual mention without endorsement)
- ABSENT: not mentioned

Consistency rules:
- If mentioned=false => presenceQuality must be "ABSENT" and position must be null.
- If presenceQuality="ABSENT" => mentioned must be false.
- If presenceQuality="PRIMARY" => mentioned must be true.
- If recommendationPosition is a number => mentioned must be true.

D) TRUST SENTIMENT (TONE ONLY)
- We only record sentiment for TRUST_VALIDATION prompts.
- Sentiment is about TRUST / RELIABILITY / REPUTATION / RISK portrayal, NOT win/loss and NOT generic "best" language unless it clearly implies trust.
- If both clearly positive and clearly negative trust signals exist, return NEUTRAL unless one side is clearly dominant.

POSITIVE (trust): portrays as trustworthy/reliable/reputable/safe
  Examples/phrases: "trusted", "reliable", "reputable", "well-regarded", "proven", "safe", "secure", "strong track record", "high confidence"

NEUTRAL (trust): factual/balanced/unclear trust tone
  Examples/phrases: descriptive statements, balanced pros/cons, no clear trust endorsement or warning

NEGATIVE (trust): raises concerns, warnings, poor reputation, risk
  Examples/phrases: "be cautious", "avoid", "unreliable", "risky", "poor reputation", "complaints", "scam", "not trustworthy", "red flags"

Confidence rubric (only if sentiment is not null):
- 0.9–1.0 explicit trust/reputation/risk language about the brand
- 0.6–0.8 clear implication of trustworthiness/concern without explicit keywords
- 0.3–0.5 weak/mixed/ambiguous trust tone
- 0.0–0.2 essentially no trust signal (should usually map to neutral)

E) COMPARISON OUTCOME (only for COMPARISON prompts)
- win: ${companyName} is clearly positioned as best/top choice among compared options
- tie: ${companyName} is presented as equal/depends/no clear winner
- loss: competitor(s) clearly positioned as better/top choice
NOTE: This is NOT sentiment.

TASKS:

1) COMPANY MENTION:
- mentionsCompany: true/false

2) COMPANY POSITION (only if explicit ordering exists):
- recommendationPosition: 1,2,3... or null

3) COMPANY TRUST SENTIMENT:
- sentiment: ${sentimentMode === 'trust_only' ? '"positive" | "neutral" | "negative"' : 'null'}
- sentimentConfidence: ${sentimentMode === 'trust_only' ? '0.0–1.0' : 'null'}
- sentimentEvidence: ${sentimentMode === 'trust_only' ? '1–2 short EXACT quotes proving the sentiment' : '[] (empty array)'}

4) COMPANY PRESENCE QUALITY:
- presenceQuality: PRIMARY/SECONDARY/MENTION/ABSENT

5) COMPARISON OUTCOME:
- comparisonOutcome: ${comparisonMode === 'outcome_required' ? '"win" | "tie" | "loss"' : 'null'}

6) COMPETITORS:
For EACH known competitor, output ONE object (include ALL competitors exactly once, even if not mentioned):
- mentioned (true/false) — use exact name/alias match only; do not guess
- position (number or null, same explicit-ordering rule)
- presenceQuality (PRIMARY/SECONDARY/MENTION/ABSENT)
- sentiment + confidence (ONLY if promptCategory is trust_validation; else null)
- evidence quotes if mentioned=true (1–2 short exact quotes)

7) NEW COMPETITORS:
Identify OTHER company/product names mentioned that are NOT in our known competitors list.
Rules:
- Only include if the exact name appears in the text (no guessing)
- Must be a plausible tool/company/product (exclude generic terms)
- Exclude platform owners unless explicitly recommended as a product/service in context (e.g., exclude "Google" unless "Google Ads" is explicitly recommended)
- Provide a short context sentence
- Include an exact evidence quote

EVIDENCE REQUIREMENT (very important):
- For company and any competitor where mentioned=true, include 1–2 short evidence quotes copied EXACTLY from the response (max ~15 words each).
- For each new competitor discovered, include an evidence quote too.
- Evidence quotes must be exact substrings from RESPONSE TO ANALYZE.

RETURN JSON ONLY:
{
  "mentionsCompany": boolean,
  "recommendationPosition": number|null,
  "presenceQuality": "PRIMARY"|"SECONDARY"|"MENTION"|"ABSENT",
  "sentiment": ${sentimentMode === 'trust_only' ? '"positive"|"neutral"|"negative"' : 'null'},
  "sentimentConfidence": ${sentimentMode === 'trust_only' ? 'number' : 'null'},
  "sentimentEvidence": ${sentimentMode === 'trust_only' ? 'string[]' : '[]'},
  "comparisonOutcome": ${comparisonMode === 'outcome_required' ? '"win"|"tie"|"loss"' : 'null'},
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
  "newCompetitorsDiscovered": [
    { "name": string, "context": string, "quote": string }
  ]
}

OUTPUT RULES:
- Return valid JSON only (no markdown, no extra text).
- sentiment/sentimentConfidence/sentimentEvidence must be null/empty unless PROMPT CATEGORY is trust_validation.
- competitorMentions must include EVERY known competitor exactly once.
- If a competitor is not mentioned: mentioned=false, position=null, presenceQuality="ABSENT", sentiment=null, sentimentConfidence=null, evidenceQuotes=[]
- Position is numeric ONLY when explicit ordering exists; otherwise null.
- Do not infer or hallucinate company/competitor mentions; use evidence quotes.`

    try {
      const parsed = provider === 'gemini'
        ? await this.getGeminiAnalysis(analysisPrompt, model)
        : await this.getOpenAIAnalysis(analysisPrompt)

      const normalizedCompetitors = this.normalizeCompetitorMentions(
        competitorNames,
        parsed.competitorMentions || [],
        response
      )

      const linkedCompetitors = this.extractLinkedCompetitors(response)
      const mergedDiscovered = [
        ...(Array.isArray(parsed.newCompetitorsDiscovered) ? parsed.newCompetitorsDiscovered : []),
        ...linkedCompetitors,
      ]
      // Extract new competitors discovered (filter out any that match company name or existing competitors)
      const newCompetitors = this.filterNewCompetitors(
        mergedDiscovered,
        companyName,
        competitorNames
      )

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

      return {
        mentionsCompany,
        recommendationPosition: parsed.recommendationPosition,
        sentiment: parsed.sentiment || null,
        sentimentConfidence: typeof parsed.sentimentConfidence === 'number' ? parsed.sentimentConfidence : null,
        sentimentEvidence: Array.isArray(parsed.sentimentEvidence) ? parsed.sentimentEvidence : [],
        comparisonOutcome: parsed.comparisonOutcome || null,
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
        competitorNames,
        [],
        response
      )
      const linkedCompetitors = this.extractLinkedCompetitors(response)
      const newCompetitors = this.filterNewCompetitors(
        linkedCompetitors,
        companyName,
        competitorNames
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
        evidenceQuotes: null,
        presenceQuality,
        presenceWeight: PRESENCE_WEIGHTS[presenceQuality],
        mentionsCompetitors: normalizedCompetitors,
        newCompetitorsDiscovered: newCompetitors,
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

      // Skip generic terms
      const genericTerms = ['ai', 'app', 'tool', 'software', 'service', 'platform', 'solution', 'product']
      if (genericTerms.includes(nameLower)) return false

      return true
    }).map(comp => ({
      name: comp.name.trim(),
      context: typeof comp.context === 'string' ? comp.context.trim() : 'Mentioned in AI response',
    }))
  }

  private looksLikeOrganizationName(value: string): boolean {
    const trimmed = value.trim()
    if (trimmed.length < 2) return false
    if (!/[A-Z]/.test(trimmed)) return false
    if (/^https?:\/\//i.test(trimmed)) return false
    if (/^[^a-zA-Z0-9]+$/.test(trimmed)) return false
    if (/\b(open|closed|reviews?)\b/i.test(trimmed)) return false
    if (trimmed.split(/\s+/).length === 1 && trimmed.length < 4) return false
    return true
  }

  private extractLinkedCompetitors(response: string): Array<{ name: string; context: string }> {
    if (!response) return []
    const results: Array<{ name: string; context: string }> = []
    const seen = new Set<string>()
    const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g
    let match: RegExpExecArray | null
    while ((match = linkRegex.exec(response)) !== null) {
      const name = match[1]?.trim()
      if (!name || !this.looksLikeOrganizationName(name)) continue
      const key = name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      results.push({ name, context: 'Linked in response' })
    }
    return results
  }

  private normalizeCompetitorMentions(
    competitorNames: string[],
    competitorMentions: any[],
    response: string
  ): Array<{ name: string; mentioned: boolean; position: number | null; sentiment: string }> {
    const cleanedNames = competitorNames
      .map(name => (typeof name === 'string' ? name.trim() : ''))
      .filter(Boolean)
    if (cleanedNames.length === 0) {
      return []
    }

    const responseLower = response.toLowerCase()
    const mentionMap = new Map<string, any>()
    competitorMentions.forEach(entry => {
      if (entry && typeof entry.name === 'string') {
        mentionMap.set(entry.name.toLowerCase(), entry)
      }
    })

    return cleanedNames.map(name => {
      const entry = mentionMap.get(name.toLowerCase())
      const mentionedByText = responseLower.includes(name.toLowerCase())
      const mentioned = typeof entry?.mentioned === 'boolean' ? entry.mentioned : mentionedByText
      const position = mentioned
        ? (typeof entry?.position === 'number' ? entry.position : null)
        : null
      const sentiment = typeof entry?.sentiment === 'string' && entry.sentiment.trim()
        ? entry.sentiment
        : 'neutral'
      return {
        name,
        mentioned,
        position,
        sentiment,
      }
    })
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
  ): Promise<{
    answer: string
    citations: string[]
    enhancedCitations?: EnhancedCitationInput[]
    provider: Provider
    model: string
  }> {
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
    }
  }

  private async getOpenAIResponseWithWebSearch(
    promptText: string,
    model: string,
    systemPrompt: string
  ): Promise<{
    answer: string
    citations: string[]
    enhancedCitations?: EnhancedCitationInput[]
    provider: Provider
    model: string
  }> {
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
    }
  }

  private async getGeminiResponse(
    promptText: string,
    model: string,
    systemPrompt: string
  ): Promise<{
    answer: string
    citations: string[]
    enhancedCitations?: EnhancedCitationInput[]
    provider: Provider
    model: string
  }> {
    const modelToUse = process.env.GEMINI_MODEL || model
    const prompt = `${systemPrompt}\n\n${this.buildAnswerPrompt(promptText)}`
    const { text, groundingCitations, enhancedCitations } = await this.callGeminiWithGrounding(modelToUse, prompt)
    const parsed = this.parseJsonObject(text)

    // Prefer grounding citations over self-reported ones
    const citations = groundingCitations.length > 0
      ? groundingCitations
      : (Array.isArray(parsed?.citations) ? parsed.citations : [])

    return {
      answer: parsed?.answer || text || '',
      citations,
      enhancedCitations: enhancedCitations.length > 0 ? enhancedCitations : undefined,
      provider: 'gemini',
      model: modelToUse,
    }
  }

  private async getPerplexityResponse(
    promptText: string,
    model: string,
    systemPrompt: string
  ): Promise<{
    answer: string
    citations: string[]
    enhancedCitations?: EnhancedCitationInput[]
    provider: Provider
    model: string
  }> {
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
    const parsed = this.parseJsonObject(result)
    if (!parsed) {
      console.log('Gemini analysis parse failed — response length:', result.length, '— first 500 chars:', result.slice(0, 500))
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

  private async callGemini(model: string, prompt: string): Promise<string> {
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
      return parts.map((part: any) => part.text).join('\n')
    }, maxAttempts, baseDelayMs)
  }

  private async callGeminiWithGrounding(
    model: string,
    prompt: string
  ): Promise<{ text: string; groundingCitations: string[]; enhancedCitations: EnhancedCitationInput[] }> {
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

      return { text, groundingCitations: uniqueCitations, enhancedCitations }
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
    runsPerModel: number = 3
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
    const runCount = Math.max(1, Math.floor(runsPerModel || 1))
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

    // Build task list grouped by provider (one task per model, runs are sequential within)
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

    const totalTasks = models.length * runCount
    const maxWebSearches = Number(process.env.MAX_WEB_SEARCH_QUERIES || 150)
    let webSearchesUsed = 0

    console.log(
      `[Prompt Simulation] Starting ${totalTasks} tasks for prompt ${promptId} (${models.length} models x ${runCount} runs)`
    )

    const executeTask = async (task: SimTask): Promise<void> => {
      // Fetch the AI response (web search) ONCE for this prompt+model pair.
      // If the web search budget is exhausted, fall back to chat completions.
      let cachedResponse: Awaited<ReturnType<SimulationService['fetchAIResponse']>> | null = null

      if (runCount > 1) {
        const canUseWebSearch = webSearchesUsed < maxWebSearches
        if (canUseWebSearch) webSearchesUsed++

        try {
          cachedResponse = await this.withRetry(
            () => this.fetchAIResponse(promptId, task.model, canUseWebSearch),
            maxAttempts,
            baseDelayMs
          )
          console.log(
            `[Prompt Simulation] Fetched AI response once for ${promptId} - ${task.model}${canUseWebSearch ? ' (web search)' : ' (no web search)'}, reusing for ${runCount} stability runs`
          )
        } catch (error) {
          // If the initial fetch fails, all runs for this pair fail
          for (let i = 0; i < runCount; i++) {
            failedTasks++
          }
          if (errorDetails.length < 10) {
            errorDetails.push({
              promptId,
              model: task.model,
              error: error instanceof Error ? error.message : String(error),
            })
          }
          console.error(`[Prompt Simulation] Failed to fetch AI response for ${promptId} - ${task.model}:`, error)
          return
        }
      }

      for (let runIndex = 0; runIndex < runCount; runIndex++) {
        if (hasTimedOut()) return
        try {
          const result = await this.withRetry(
            () => this.runSimulation(promptId, task.model, cachedResponse ?? undefined),
            maxAttempts,
            baseDelayMs
          )
          if (hasTimedOut()) return
          await this.saveSimulation(prompt.companyId, { ...result, runId })
          completedTasks++
          console.log(
            `[Prompt Simulation] Completed ${completedTasks}/${totalTasks} (${promptId} - ${task.model} #${runIndex + 1})`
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
          console.error(`[Prompt Simulation] Failed ${promptId} - ${task.model} #${runIndex + 1}:`, error)
        }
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
    }
  }

  /**
   * Run batch simulation for all prompts (parallel, provider-aware concurrency)
   */
  async runBatchSimulation(
    companyId: string,
    models: string[] = ['gpt-4.1-2025-04-14'],
    runId?: string,
    runsPerPrompt = 3
  ): Promise<void> {
    const prompts = await prisma.prompt.findMany({
      where: { companyId, isActive: true },
    })

    const maxAttempts = Number(process.env.SIMULATION_MAX_ATTEMPTS || 3)
    const baseDelayMs = Number(process.env.SIMULATION_RETRY_DELAY_MS || 500)
    const runCount = Math.max(1, Math.floor(runsPerPrompt))
    const timeoutMs = Number(process.env.SIMULATION_RUN_TIMEOUT_MS || 15 * 60 * 1000)
    const progressBatchSize = Number(process.env.SIMULATION_PROGRESS_BATCH || 5)
    const startedAt = Date.now()
    let completedTasks = 0
    let failedTasks = 0
    let tasksSinceLastProgress = 0
    const errorDetails: Array<{ promptId: string; model: string; error: string }> = []
    const totalTasks = prompts.length * models.length * runCount
    let timedOut = false

    // Web search budget: caps the total number of web-search API calls per batch.
    // Each unique (prompt, model) pair consumes one web search call.
    // Once exhausted, remaining tasks fall back to cheaper chat completions (no web search).
    const maxWebSearches = Number(process.env.MAX_WEB_SEARCH_QUERIES || 150)
    let webSearchesUsed = 0

    const hasTimedOut = () => {
      if (timedOut) return true
      if (Date.now() - startedAt >= timeoutMs) {
        timedOut = true
        return true
      }
      return false
    }

    // Build task list grouped by provider.
    // Each task is a unique (promptId, model) pair. Runs for the same pair execute
    // sequentially inside the task so the same prompt is never in-flight twice on
    // the same model at the same time.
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

    const totalWebSearchPairs = prompts.length * models.length
    console.log(
      `[Batch Simulation] Starting: ${prompts.length} prompts x ${models.length} models x ${runCount} runs = ${totalTasks} total tasks | ` +
      `Company: ${companyId} | Run: ${runId || 'n/a'} | ` +
      `Web search budget: ${maxWebSearches} (${totalWebSearchPairs} pairs need it) | ` +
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

    // Execute all runs for a single (prompt, model) pair sequentially.
    // The AI response (web search) is fetched ONCE and reused across all stability runs.
    const executeTask = async (task: SimTask): Promise<void> => {
      // Fetch the AI response (web search) ONCE for this prompt+model pair.
      // If the web search budget is exhausted, fall back to chat completions.
      let cachedResponse: Awaited<ReturnType<SimulationService['fetchAIResponse']>> | null = null

      if (runCount > 1) {
        const canUseWebSearch = webSearchesUsed < maxWebSearches
        if (canUseWebSearch) webSearchesUsed++

        if (!canUseWebSearch) {
          console.log(
            `[Batch Simulation] Web search budget exhausted (${maxWebSearches}), using chat completions for ${task.promptId} - ${task.model}`
          )
        }

        try {
          cachedResponse = await this.withRetry(
            () => this.fetchAIResponse(task.promptId, task.model, canUseWebSearch),
            maxAttempts,
            baseDelayMs
          )
          console.log(
            `[Batch Simulation] Fetched AI response once for ${task.promptId} - ${task.model}${canUseWebSearch ? ' (web search)' : ' (no web search)'}, reusing for ${runCount} stability runs`
          )
        } catch (error) {
          // If the initial fetch fails, all runs for this pair fail
          for (let i = 0; i < runCount; i++) {
            failedTasks++
            tasksSinceLastProgress++
          }
          if (errorDetails.length < 10) {
            errorDetails.push({
              promptId: task.promptId,
              model: task.model,
              error: error instanceof Error ? error.message : String(error),
            })
          }
          console.error(`[Batch Simulation] Failed to fetch AI response for ${task.promptId} - ${task.model}:`, error)
          await flushProgress()
          return
        }
      }

      for (let runIndex = 0; runIndex < runCount; runIndex++) {
        if (hasTimedOut()) return

        try {
          const result = await this.withRetry(
            () => this.runSimulation(task.promptId, task.model, cachedResponse ?? undefined),
            maxAttempts,
            baseDelayMs
          )

          if (hasTimedOut()) return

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
                evidenceQuotes: result.evidenceQuotes,
              },
              ...(runId && { runId }),
            },
          })

          // Process citations in background (non-blocking)
          // Prefer enhanced citations if available, otherwise fall back to simple citations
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
            `[Batch Simulation] Completed ${completedTasks}/${totalTasks} (${task.promptId} - ${task.model} #${runIndex + 1})`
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
          console.error(`[Batch Simulation] Failed ${task.promptId} - ${task.model} #${runIndex + 1}:`, error)
          await flushProgress()
        }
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
    }

    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1)
    console.log(`[Batch Simulation] Finished run ${runId}: ${completedTasks} completed, ${failedTasks} failed in ${elapsed}s`)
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

          await prisma.discoveredCompetitor.update({
            where: { id: existing.id },
            data: {
              mentionCount: existing.mentionCount + 1,
              lastSeenAt: new Date(),
              sampleContexts: contexts,
              simulationIds: simIds,
              confidenceScore: Math.min(1, existing.confidenceScore + 0.05),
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
  }
}

export interface SimulationService {
  runPromptSimulationSet(
    promptId: string,
    models: string[],
    runId?: string,
    runsPerModel?: number
  ): Promise<void>
  runBatchSimulation(
    companyId: string,
    models?: string[],
    runId?: string,
    runsPerPrompt?: number
  ): Promise<void>
  saveSimulation(companyId: string, result: SimulationResult & { runId?: string }): Promise<void>
}

export default new SimulationService()
