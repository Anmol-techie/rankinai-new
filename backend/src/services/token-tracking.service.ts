import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

// Cost per 1M tokens (USD)
const TOKEN_COST: Record<string, { input: number; output: number }> = {
  // OpenAI
  'gpt-4.1-2025-04-14':       { input: 2.00, output: 8.00 },
  'gpt-4.1-mini-2025-04-14':  { input: 0.40, output: 1.60 },
  'gpt-4.1-nano-2025-04-14':  { input: 0.10, output: 0.40 },
  'gpt-4o':                    { input: 2.50, output: 10.00 },
  'gpt-4o-mini':               { input: 0.15, output: 0.60 },
  // Gemini
  'gemini-2.0-flash':          { input: 0.10, output: 0.40 },
  'gemini-2.0-flash-lite':     { input: 0.02, output: 0.08 },
  'gemini-1.5-pro':            { input: 1.25, output: 5.00 },
  'gemini-1.5-flash':          { input: 0.075, output: 0.30 },
  // Perplexity
  'sonar':                     { input: 1.00, output: 1.00 },
  'sonar-pro':                 { input: 3.00, output: 15.00 },
}

// OpenAI web search: $25 per 1000 search queries (Responses API)
const OPENAI_SEARCH_COST_PER_QUERY = 0.025

// Gemini grounding: $35 per 1000 grounding requests
const GEMINI_GROUNDING_COST_PER_REQUEST = 0.035

function getTokenCost(model: string): { input: number; output: number } {
  let rates = TOKEN_COST[model]
  if (!rates) {
    const key = Object.keys(TOKEN_COST).find(k => model.includes(k))
    rates = key ? TOKEN_COST[key] : { input: 1.0, output: 4.0 }
  }
  return rates
}

function estimateCost(model: string, inputTokens: number, outputTokens: number, searchQueries: number, provider: string): number {
  const rates = getTokenCost(model)
  let cost = (inputTokens * rates.input + outputTokens * rates.output) / 1_000_000

  // Add search/grounding costs
  if (searchQueries > 0) {
    if (provider === 'openai') {
      cost += searchQueries * OPENAI_SEARCH_COST_PER_QUERY
    } else if (provider === 'gemini') {
      cost += searchQueries * GEMINI_GROUNDING_COST_PER_REQUEST
    }
  }

  return cost
}

export interface TokenUsageInput {
  companyId: string
  userId: string
  promptId?: string
  simulationId?: string
  aiProvider: string
  aiModel: string
  callType: 'onboarding' | 'simulation' | 'citation'
  region?: string
  inputTokens: number
  outputTokens: number
  searchQueries?: number
}

export async function trackTokenUsage(input: TokenUsageInput): Promise<void> {
  const totalTokens = input.inputTokens + input.outputTokens
  const costUsd = estimateCost(
    input.aiModel,
    input.inputTokens,
    input.outputTokens,
    input.searchQueries || 0,
    input.aiProvider
  )

  try {
    await prisma.tokenUsage.create({
      data: {
        companyId: input.companyId,
        userId: input.userId,
        promptId: input.promptId || null,
        simulationId: input.simulationId || null,
        aiProvider: input.aiProvider,
        aiModel: input.aiModel,
        callType: input.callType,
        region: input.region || 'GLOBAL',
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        totalTokens,
        searchQueries: input.searchQueries || 0,
        costUsd,
      },
    })
  } catch (err) {
    console.error('[TokenTracking] Failed to store usage:', err)
  }
}

// Rough token estimate from text (~4 chars per token for English)
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}
