import axios from 'axios'
import prisma from '../lib/db'
import { openai } from '../lib/openai'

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

      // Take top 12 by confidence
      return uniqueCompetitors
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, 12)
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

          const userPrompt = `Identify 10-12 likely competitors for this company:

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
    const MAX_COMPETITORS = 10

    // Get company info for relevance scoring
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    })

    if (!company) return

    const analyzedData = (company.analyzedData as any) || {}
    const brandHub = analyzedData.brandHub || {}

    // Get all discovered competitors (not ignored)
    const discovered = await prisma.discoveredCompetitor.findMany({
      where: { companyId, isIgnored: false },
      orderBy: [{ mentionCount: 'desc' }, { confidenceScore: 'desc' }],
    })

    if (discovered.length === 0) return

    // Score each discovered competitor for relevance
    const scored = await this.scoreCompetitorsForRelevance(
      company,
      analyzedData,
      brandHub,
      discovered
    )

    // Get top 10 by combined score
    const top10 = scored
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, MAX_COMPETITORS)

    // Update Competitor table - remove old auto-discovered ones, add new top 10
    await prisma.$transaction(async (tx) => {
      // Delete all auto-synced competitors (keep manual ones)
      await tx.competitor.deleteMany({
        where: {
          companyId,
          source: { in: ['AUTO_DISCOVERED', 'SIMULATION_DISCOVERED', 'AUTO_SYNCED'] },
        },
      })

      // Add new top 10
      if (top10.length > 0) {
        await tx.competitor.createMany({
          data: top10.map(c => ({
            companyId,
            name: c.name,
            overview: c.reason || 'Discovered from AI responses',
            source: 'AUTO_SYNCED',
            confidenceScore: c.combinedScore,
          })),
          skipDuplicates: true,
        })
      }

      // Mark them as tracked in discovered table
      await tx.discoveredCompetitor.updateMany({
        where: {
          companyId,
          name: { in: top10.map(c => c.name) },
        },
        data: { isTracked: true },
      })

      // Mark others as not tracked
      await tx.discoveredCompetitor.updateMany({
        where: {
          companyId,
          name: { notIn: top10.map(c => c.name) },
        },
        data: { isTracked: false },
      })
    })

    console.log(`Synced top ${top10.length} competitors for company ${companyId}`)
  }

  /**
   * Score discovered competitors for relevance to the company
   */
  private async scoreCompetitorsForRelevance(
    company: any,
    analyzedData: any,
    brandHub: any,
    discovered: any[]
  ): Promise<Array<{ name: string; combinedScore: number; reason: string }>> {
    // Get location info
    const locationSettings = brandHub?.locationSettings || {}
    const companyLocations = [
      ...(locationSettings.primaryLocations || []),
      ...(locationSettings.serviceAreas || []),
    ].filter(Boolean).join(', ')

    // Build context for AI scoring
    const companyContext = `
Company: ${company.name}
Industry: ${analyzedData.industry || 'Unknown'}
Business: ${company.overview || ''}
Locations: ${companyLocations || 'Global'}
Target Audience: ${(analyzedData.targetAudience || []).join(', ') || 'General'}
`

    // For efficiency, batch score all competitors with one AI call
    const competitorList = discovered.map(d => ({
      name: d.name,
      mentionCount: d.mentionCount,
      confidenceScore: d.confidenceScore,
      contexts: ((d.sampleContexts as string[]) || []).slice(0, 2).join(' | '),
    }))

    try {
      const response = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        messages: [
          {
            role: 'system',
            content: `You are a competitive intelligence analyst. Score how relevant each competitor is to the company based on:
1. Same industry/business type (0-0.4)
2. Same geographic market/location (0-0.3)
3. Same target audience (0-0.3)

Return a relevance score from 0 to 1 for each competitor.`,
          },
          {
            role: 'user',
            content: `Score these competitors for relevance to this company:

${companyContext}

Competitors to score:
${competitorList.map((c, i) => `${i + 1}. ${c.name} (mentioned ${c.mentionCount}x): ${c.contexts}`).join('\n')}

Return JSON:
{
  "scores": [
    { "name": "Competitor Name", "relevanceScore": 0.85, "reason": "Brief reason" }
  ]
}

IMPORTANT:
- Score 0.7+ for direct competitors (same business, same market)
- Score 0.4-0.7 for indirect competitors (related business or different market)
- Score below 0.4 for tangentially related companies
- Consider if they serve the same geographic market
- Return scores for ALL competitors listed`,
          },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 2000,
        temperature: 0.3,
      })

      const result = response.choices[0].message.content
      if (!result) {
        // Fall back to mention-based scoring
        return this.fallbackScoring(discovered)
      }

      const parsed = JSON.parse(result)
      const aiScores = new Map<string, { relevanceScore: number; reason: string }>()

      for (const score of parsed.scores || []) {
        aiScores.set(score.name.toLowerCase(), {
          relevanceScore: score.relevanceScore,
          reason: score.reason,
        })
      }

      // Combine AI relevance score with mention frequency
      return discovered.map(d => {
        const aiScore = aiScores.get(d.name.toLowerCase())
        const relevance = aiScore?.relevanceScore || 0.5
        const reason = aiScore?.reason || 'Discovered from AI responses'

        // Combined score: 50% relevance, 30% mention frequency, 20% confidence
        const mentionScore = Math.min(d.mentionCount / 20, 1) // Cap at 20 mentions
        const combinedScore = (relevance * 0.5) + (mentionScore * 0.3) + (d.confidenceScore * 0.2)

        return {
          name: d.name,
          combinedScore: Math.round(combinedScore * 100) / 100,
          reason,
        }
      })
    } catch (error) {
      console.error('AI scoring failed, using fallback:', error)
      return this.fallbackScoring(discovered)
    }
  }

  /**
   * Fallback scoring based on mention count and confidence only
   */
  private fallbackScoring(discovered: any[]): Array<{ name: string; combinedScore: number; reason: string }> {
    return discovered.map(d => {
      const mentionScore = Math.min(d.mentionCount / 20, 1)
      const combinedScore = (mentionScore * 0.6) + (d.confidenceScore * 0.4)

      return {
        name: d.name,
        combinedScore: Math.round(combinedScore * 100) / 100,
        reason: 'Discovered from AI responses',
      }
    })
  }

  /**
   * Get current active competitors (for leaderboard)
   */
  async getActiveCompetitors(companyId: string): Promise<any[]> {
    // First try to get synced competitors
    let competitors = await prisma.competitor.findMany({
      where: { companyId },
      orderBy: { confidenceScore: 'desc' },
      take: 10,
    })

    // If no competitors, try to sync from discovered
    if (competitors.length === 0) {
      const discovered = await prisma.discoveredCompetitor.findMany({
        where: { companyId, isIgnored: false },
        orderBy: [{ mentionCount: 'desc' }],
        take: 10,
      })

      if (discovered.length > 0) {
        await this.syncCompetitorsFromDiscovered(companyId)
        competitors = await prisma.competitor.findMany({
          where: { companyId },
          orderBy: { confidenceScore: 'desc' },
          take: 10,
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
