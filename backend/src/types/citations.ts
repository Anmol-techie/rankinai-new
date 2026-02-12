/**
 * Enhanced citation types for multi-provider citation extraction
 */

export interface BaseCitation {
  url: string
  title?: string
  position?: number
}

export interface GeminiCitation extends BaseCitation {
  snippet?: string
  confidence?: number
  groundingSupports?: Array<{
    startIndex: number
    endIndex: number
    confidence: number
  }>
}

export interface OpenAICitation extends BaseCitation {
  startIndex?: number
  endIndex?: number
  citationText?: string
}

export interface PerplexityCitation extends BaseCitation {
  text?: string
  snippet?: string
}

export interface EnhancedCitationInput {
  url: string
  title?: string
  snippet?: string
  position?: number
  startIndex?: number
  endIndex?: number
  citationText?: string
  confidence?: number
  metadata?: Record<string, any>
}

export interface CitationExtractionResult {
  citations: EnhancedCitationInput[]
  metadata: {
    provider: string
    model: string
    totalCitations: number
    hasGrounding: boolean
    groundingMethod?: string
  }
}
