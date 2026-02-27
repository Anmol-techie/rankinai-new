import axios from 'axios'
import prisma from '../lib/db'
import { openai } from '../lib/openai'
import { trackTokenUsage } from './token-tracking.service'

export interface DiscoveredCompetitor {
  name: string
  website?: string
  reason: string
  confidence: number
}

export class CompetitorService {
  /**
   * Discover competitors using multiple methods
   */
  async discoverCompetitors(companyId: string): Promise<DiscoveredCompetitor[]> {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      })

      if (!company || !company.analyzedData) {
        throw new Error('Company not found or not analyzed')
      }

      const analyzedData = company.analyzedData as any

      // Method 1: AI-based competitor extraction
      const aiCompetitors = await this.discoverWithAI(company, analyzedData)

      // Method 2: Search-based discovery (if SERPER_API_KEY is available)
      let searchCompetitors: DiscoveredCompetitor[] = []
      if (process.env.SERPER_API_KEY) {
        searchCompetitors = await this.discoverWithSearch(company.name, analyzedData.industry)
      }

      // Combine and deduplicate
      const allCompetitors = [...aiCompetitors, ...searchCompetitors]
      const uniqueCompetitors = this.deduplicateCompetitors(allCompetitors)

      // Take top 5 by confidence
      return uniqueCompetitors
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 5)
    } catch (error) {
      console.error('Competitor discovery error:', error)
      throw new Error(`Failed to discover competitors: ${error}`)
    }
  }

  /**
   * Use AI to identify likely competitors
   */
  private async discoverWithAI(company: any, analyzedData: any): Promise<DiscoveredCompetitor[]> {
    const systemPrompt = `You are a competitive intelligence analyst. Identify likely competitors based on company information.

      Focus on:
      - Direct competitors (same problem, same audience)
      - Similar products in the market
      - Well-known alternatives
      - Both established players and emerging startups`

          const userPrompt = `Identify 5 likely competitors for this company:

      COMPANY: ${company.name}
      WEBSITE: ${company.websiteUrl}
      INDUSTRY: ${analyzedData.industry}
      DESCRIPTION: ${company.overview}
      KEY FEATURES: ${analyzedData.keyFeatures?.join(', ')}
      TARGET AUDIENCE: ${analyzedData.targetAudience?.join(', ')}

      Return as JSON:
      {
        "competitors": [
          {
            "name": "Company Name",
            "website": "https://company.com",
            "reason": "Why they're a competitor (1 sentence)",
            "confidence": 0.85
          }
        ]
      }

      IMPORTANT:
      - Focus on DIRECT competitors (solving the same problem for the same audience)
      - Include both well-known and emerging competitors
      - Be realistic - only include actual competitors, not loosely related companies
      - Confidence should be 0.7+ for direct competitors, lower for tangential ones
      - Include actual website URLs if you know them`

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: 4000,
    })

    // Track onboarding tokens (competitor discovery)
    if (company?.id) {
      trackTokenUsage({
        companyId: company.id,
        userId: 'system',
        aiProvider: 'openai',
        aiModel: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        callType: 'onboarding',
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
      }).catch(() => {})
    }

    const result = response.choices[0].message.content
    if (!result) {
      return []
    }

    const parsed = JSON.parse(result)
    return parsed.competitors || []
  }

  /**
   * Use search API to find competitors
   */
  private async discoverWithSearch(companyName: string, industry: string): Promise<DiscoveredCompetitor[]> {
    const competitors: DiscoveredCompetitor[] = []

    try {
      const queries = [
        `${companyName} alternatives`,
        `${companyName} competitors`,
        `best ${industry} tools`,
      ]

      for (const query of queries) {
        const results = await this.searchGoogle(query)
        // Parse results and extract competitor names
        // This is simplified - in production, you'd parse the search results more carefully
        competitors.push(...results)
      }
    } catch (error) {
      console.log('Search-based discovery failed:', error)
    }

    return competitors
  }

  /**
   * Search using Serper API
   */
  private async searchGoogle(query: string): Promise<DiscoveredCompetitor[]> {
    if (!process.env.SERPER_API_KEY) {
      return []
    }

    try {
      const response = await axios.post(
        'https://google.serper.dev/search',
        { q: query, num: 10 },
        {
          headers: {
            'X-API-KEY': process.env.SERPER_API_KEY,
            'Content-Type': 'application/json',
          },
        }
      )

      // Extract company names from results
      // This is simplified - you'd want more sophisticated parsing
      const competitors: DiscoveredCompetitor[] = []

      response.data.organic?.forEach((result: any) => {
        if (result.title && result.link) {
          competitors.push({
            name: result.title.split('|')[0].trim(),
            website: result.link,
            reason: 'Found via search',
            confidence: 0.6,
          })
        }
      })

      return competitors
    } catch (error) {
      console.log('Serper API error:', error)
      return []
    }
  }

  /**
   * Deduplicate competitors by name similarity
   */
  private deduplicateCompetitors(competitors: DiscoveredCompetitor[]): DiscoveredCompetitor[] {
    const unique = new Map<string, DiscoveredCompetitor>()

    competitors.forEach(comp => {
      const key = comp.name.toLowerCase().replace(/[^a-z0-9]/g, '')

      if (!unique.has(key) || (unique.get(key)!.confidence < comp.confidence)) {
        unique.set(key, comp)
      }
    })

    return Array.from(unique.values())
  }

  /**
   * Save discovered competitors to database
   */
  async saveCompetitors(companyId: string, competitors: DiscoveredCompetitor[]): Promise<void> {
    await prisma.competitor.createMany({
      data: competitors.map(c => ({
        companyId,
        name: c.name,
        websiteUrl: c.website,
        logoUrl: buildLogoUrl(c.website),
        overview: c.reason,
        source: 'AUTO_DISCOVERED',
        confidenceScore: c.confidence,
      })),
      skipDuplicates: true,
    })
  }

  /**
   * Sync competitors from discovered competitors - get top 10 most relevant
   * This should be called after running simulations to keep competitors dynamic
   */
  async syncCompetitorsFromDiscovered(companyId: string): Promise<void> {
    // Get all discovered competitors (not ignored)
    const discovered = await prisma.discoveredCompetitor.findMany({
      where: { companyId, isIgnored: false },
      orderBy: [{ mentionCount: 'desc' }, { confidenceScore: 'desc' }],
    })

    if (discovered.length === 0) return

    // Get existing competitor names to avoid duplicates
    const existing = await prisma.competitor.findMany({
      where: { companyId },
      select: { name: true },
    })
    const existingNames = new Set(existing.map(c => c.name.toLowerCase()))

    // Add any newly discovered competitors that don't already exist — never delete anything
    const newEntries = discovered.filter(d => !existingNames.has(d.name.toLowerCase()))

    if (newEntries.length > 0) {
      await prisma.competitor.createMany({
        data: newEntries.map(d => ({
          companyId,
          name: d.name,
          overview: ((d.sampleContexts as string[]) || [])[0] || 'Discovered from AI responses',
          source: 'SIMULATION_DISCOVERED',
          confidenceScore: d.confidenceScore,
        })),
        skipDuplicates: true,
      })
    }

    // Update confidence scores for existing simulation-discovered competitors based on mention data
    for (const d of discovered) {
      if (existingNames.has(d.name.toLowerCase())) {
        await prisma.competitor.updateMany({
          where: {
            companyId,
            name: { equals: d.name, mode: 'insensitive' },
            source: { in: ['SIMULATION_DISCOVERED', 'AUTO_SYNCED'] },
          },
          data: { confidenceScore: d.confidenceScore },
        })
      }
    }

    // Mark all as tracked
    await prisma.discoveredCompetitor.updateMany({
      where: { companyId, isIgnored: false },
      data: { isTracked: true },
    })

    console.log(`Synced ${newEntries.length} new competitors for company ${companyId} (total discovered: ${discovered.length})`)
  }

  /**
   * Get current active competitors (for leaderboard)
   */
  async getActiveCompetitors(companyId: string): Promise<any[]> {
    // Return ALL competitors sorted by confidence — never cap or delete
    let competitors = await prisma.competitor.findMany({
      where: { companyId },
      orderBy: { confidenceScore: 'desc' },
    })

    // If no competitors yet, try to sync from discovered
    if (competitors.length === 0) {
      const discovered = await prisma.discoveredCompetitor.findMany({
        where: { companyId, isIgnored: false },
        orderBy: [{ mentionCount: 'desc' }],
      })

      if (discovered.length > 0) {
        await this.syncCompetitorsFromDiscovered(companyId)
        competitors = await prisma.competitor.findMany({
          where: { companyId },
          orderBy: { confidenceScore: 'desc' },
        })
      }
    }

    return competitors
  }
}

function buildLogoUrl(websiteUrl?: string): string | null {
  if (!websiteUrl) return null
  try {
    const hostname = new URL(websiteUrl).hostname.replace(/^www\./, '')
    return `https://img.logo.dev/${hostname}?token=pk_E1mk71wCR7y9xzZUyr3Q3Q`
  } catch (error) {
    return null
  }
}

export default new CompetitorService()
