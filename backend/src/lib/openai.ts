import OpenAI from 'openai'

// Increased timeout to 120s (2 min) for complex analysis calls
const timeout = Number(process.env.OPENAI_TIMEOUT_MS || 120000)
const maxRetries = Number(process.env.OPENAI_MAX_RETRIES || 3)

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout,
  maxRetries,
})

export const shouldLogLLM = () => process.env.LLM_DEBUG === 'true'
