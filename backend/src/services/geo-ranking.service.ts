import prisma from '../lib/db'
import { openai } from '../lib/openai'

export interface VisibilityBreakdown {
  brandAuthority: number      // 0-100
  contentCoverage: number     // 0-100
  localRelevance: number      // 0-100
  reviewsReputation: number   // 0-100
  technicalTrust: number      // 0-100
  differentiation: number     // 0-100
}

export interface CompetitorShare {
  name: string
  shareOfVoice: number
  rank: number
  geoScore: number
}

export interface GeoRankingResult {
  geo: string
  geoType: 'GLOBAL' | 'COUNTRY' | 'CITY'
  geoDisplayName: string
  industry: string
  geoScore: number
  industryRank: number
  shareOfVoice: number
  totalCompetitors: number
  visibilityBreakdown: VisibilityBreakdown
  competitorShares: CompetitorShare[]
  recommendedActions: string[]
}

export interface GeoSummary {
  company: string
  industry: string
  geoRankings: GeoRankingResult[]
  topMarkets: string[]
  overallRecommendations: string[]
}

// Map of common geo codes to display names
const GEO_DISPLAY_NAMES: Record<string, string> = {
  'global': 'Global',
  'AE': 'UAE',
  'AE-Dubai': 'Dubai',
  'AE-AbuDhabi': 'Abu Dhabi',
  'US': 'United States',
  'US-NYC': 'New York',
  'US-LA': 'Los Angeles',
  'US-SF': 'San Francisco',
  'UK': 'United Kingdom',
  'UK-London': 'London',
  'SA': 'Saudi Arabia',
  'SA-Riyadh': 'Riyadh',
  'SA-Jeddah': 'Jeddah',
  'IN': 'India',
  'IN-Mumbai': 'Mumbai',
  'IN-Delhi': 'Delhi',
  'SG': 'Singapore',
}

function getGeoType(geo: string): 'GLOBAL' | 'COUNTRY' | 'CITY' {
  if (geo === 'global') return 'GLOBAL'
  if (geo.includes('-')) return 'CITY'
  return 'COUNTRY'
}

function getGeoDisplayName(geo: string): string {
  return GEO_DISPLAY_NAMES[geo] || geo
}

export class GeoRankingService {
  /**
   * Analyze company's ranking for a specific geo location
   */
  async analyzeGeoRanking(
    companyId: string,
    geo: string = 'global'
  ): Promise<GeoRankingResult> {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        include: {
          competitors: true,
        },
      })

      if (!company || !company.analyzedData) {
        throw new Error('Company not found or not analyzed')
      }

      const analyzedData = company.analyzedData as any
      const industry = analyzedData.industry || company.industry || 'General'

      // Call AI to generate geo-specific ranking
      const geoRanking = await this.generateGeoRanking(
        company,
        analyzedData,
        geo,
        industry
      )

      // Save to database
      await prisma.geoRanking.upsert({
        where: {
          companyId_geo: {
            companyId,
            geo,
          },
        },
        update: {
          geoType: geoRanking.geoType,
          geoDisplayName: geoRanking.geoDisplayName,
          industry: geoRanking.industry,
          geoScore: geoRanking.geoScore,
          industryRank: geoRanking.industryRank,
          shareOfVoice: geoRanking.shareOfVoice,
          totalCompetitors: geoRanking.totalCompetitors,
          visibilityBreakdown: geoRanking.visibilityBreakdown as any,
          competitorShares: geoRanking.competitorShares as any,
          recommendedActions: geoRanking.recommendedActions,
          updatedAt: new Date(),
        },
        create: {
          companyId,
          geo,
          geoType: geoRanking.geoType,
          geoDisplayName: geoRanking.geoDisplayName,
          industry: geoRanking.industry,
          geoScore: geoRanking.geoScore,
          industryRank: geoRanking.industryRank,
          shareOfVoice: geoRanking.shareOfVoice,
          totalCompetitors: geoRanking.totalCompetitors,
          visibilityBreakdown: geoRanking.visibilityBreakdown as any,
          competitorShares: geoRanking.competitorShares as any,
          recommendedActions: geoRanking.recommendedActions,
        },
      })

      return geoRanking
    } catch (error) {
      console.error('Geo ranking analysis error:', error)
      throw new Error(`Failed to analyze geo ranking: ${error}`)
    }
  }

  /**
   * Analyze multiple geo locations at once
   */
  async analyzeMultipleGeos(
    companyId: string,
    geos: string[] = ['global', 'AE', 'AE-Dubai']
  ): Promise<GeoSummary> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { competitors: true },
    })

    if (!company) {
      throw new Error('Company not found')
    }

    const analyzedData = company.analyzedData as any
    const industry = analyzedData?.industry || company.industry || 'General'

    // Analyze all geos in parallel
    const geoRankings = await Promise.all(
      geos.map(geo => this.analyzeGeoRanking(companyId, geo))
    )

    // Find top markets (sorted by rank, best first)
    const topMarkets = [...geoRankings]
      .sort((a, b) => a.industryRank - b.industryRank)
      .slice(0, 3)
      .map(r => r.geoDisplayName)

    // Generate overall recommendations
    const overallRecommendations = this.generateOverallRecommendations(geoRankings)

    return {
      company: company.name,
      industry,
      geoRankings,
      topMarkets,
      overallRecommendations,
    }
  }

  /**
   * Get existing geo rankings for a company
   */
  async getGeoRankings(companyId: string): Promise<GeoRankingResult[]> {
    const rankings = await prisma.geoRanking.findMany({
      where: { companyId },
      orderBy: { industryRank: 'asc' },
    })

    return rankings.map(r => ({
      geo: r.geo,
      geoType: r.geoType as 'GLOBAL' | 'COUNTRY' | 'CITY',
      geoDisplayName: r.geoDisplayName,
      industry: r.industry,
      geoScore: r.geoScore,
      industryRank: r.industryRank,
      shareOfVoice: r.shareOfVoice,
      totalCompetitors: r.totalCompetitors,
      visibilityBreakdown: r.visibilityBreakdown as unknown as VisibilityBreakdown,
      competitorShares: r.competitorShares as unknown as CompetitorShare[],
      recommendedActions: r.recommendedActions,
    }))
  }

  /**
   * Get geo ranking for a specific location
   */
  async getGeoRanking(companyId: string, geo: string): Promise<GeoRankingResult | null> {
    const ranking = await prisma.geoRanking.findUnique({
      where: {
        companyId_geo: {
          companyId,
          geo,
        },
      },
    })

    if (!ranking) return null

    return {
      geo: ranking.geo,
      geoType: ranking.geoType as 'GLOBAL' | 'COUNTRY' | 'CITY',
      geoDisplayName: ranking.geoDisplayName,
      industry: ranking.industry,
      geoScore: ranking.geoScore,
      industryRank: ranking.industryRank,
      shareOfVoice: ranking.shareOfVoice,
      totalCompetitors: ranking.totalCompetitors,
      visibilityBreakdown: ranking.visibilityBreakdown as unknown as VisibilityBreakdown,
      competitorShares: ranking.competitorShares as unknown as CompetitorShare[],
      recommendedActions: ranking.recommendedActions,
    }
  }

  /**
   * Use AI to generate geo-specific ranking
   */
  private async generateGeoRanking(
    company: any,
    analyzedData: any,
    geo: string,
    industry: string
  ): Promise<GeoRankingResult> {
    const geoType = getGeoType(geo)
    const geoDisplayName = getGeoDisplayName(geo)
    const competitorNames = company.competitors?.map((c: any) => c.name) || []

    const locationContext = geo === 'global'
      ? 'globally across all markets'
      : geoType === 'COUNTRY'
        ? `in ${geoDisplayName} (country-level)`
        : `in ${geoDisplayName} (city-level, local market)`

    const systemPrompt = `You are a GEO (Generative Engine Optimization) analyst specializing in geographic market analysis and AI visibility rankings. Your task is to estimate how a company ranks in AI assistant responses for a specific geographic location.

For location-specific analysis, consider:
- Local market presence (local domains, local content, local listings)
- Geographic-specific brand authority
- Local reviews and reputation
- Content that explicitly targets this location
- Local directory listings and citations
- How AI assistants would rank this brand for location-specific queries

Be realistic and differentiate between global vs local performance - a company may be #1 locally but #5 globally, or vice versa.`

    const userPrompt = `Analyze this company's GEO ranking ${locationContext}:

COMPANY: ${company.name}
WEBSITE: ${company.websiteUrl}
INDUSTRY: ${industry}
OVERVIEW: ${company.overview || 'No overview available'}
TARGET AUDIENCE: ${analyzedData.targetAudience?.join(', ') || 'Unknown'}
KEY FEATURES: ${analyzedData.keyFeatures?.join(', ') || 'Unknown'}
UNIQUE VALUE: ${analyzedData.uniqueSellingPropositions?.join(', ') || 'Unknown'}
COMPETITORS: ${competitorNames.join(', ') || 'No competitors identified'}

GEOGRAPHIC SCOPE: ${geoDisplayName} (${geoType})

For "${geoDisplayName}", estimate the following considering ${geoType === 'CITY' ? 'local city-level' : geoType === 'COUNTRY' ? 'country-level' : 'global'} factors:

1. **GEO Score** (0-100): Overall visibility score for this geography
   - For local markets: weight local presence, local reviews, local content heavily
   - For global: weight overall brand authority and reach

2. **Industry Rank**: Where does this company rank among competitors in ${geoDisplayName}?
   - Consider only competitors active in this geographic market
   - Rank 1 = best in market, higher numbers = lower rank

3. **Share of Voice** (%): What percentage of AI recommendations would mention this brand for ${geoDisplayName}-specific queries?
   - Local leader = 25-40%, Strong local = 15-24%, Present = 8-14%, Weak = 3-7%

4. **Visibility Breakdown** (each 0-100):
   - brandAuthority: How authoritative is this brand ${locationContext}?
   - contentCoverage: How much ${geoDisplayName}-relevant content do they have?
   - localRelevance: How well do they target this specific market?
   - reviewsReputation: Rating/review presence ${locationContext}?
   - technicalTrust: Technical SEO signals for this market
   - differentiation: How unique are they vs local competitors?

5. **Competitor Shares**: Estimate SOV and rank for top 5 competitors in this market
   - Include the company itself in the ranking
   - Each competitor needs: name, shareOfVoice (%), rank, geoScore

6. **Recommended Actions**: 4-5 specific actions to improve ranking in ${geoDisplayName}
   - Be specific to this geography
   - Include local optimization tactics

Return JSON:
{
  "geoScore": <number 0-100>,
  "industryRank": <number>,
  "shareOfVoice": <number 0-100>,
  "totalCompetitors": <number of competitors in this market>,
  "visibilityBreakdown": {
    "brandAuthority": <0-100>,
    "contentCoverage": <0-100>,
    "localRelevance": <0-100>,
    "reviewsReputation": <0-100>,
    "technicalTrust": <0-100>,
    "differentiation": <0-100>
  },
  "competitorShares": [
    {"name": "<company name>", "shareOfVoice": <number>, "rank": <number>, "geoScore": <number>},
    ...
  ],
  "recommendedActions": ["<action 1>", "<action 2>", ...]
}

IMPORTANT:
- Rankings should realistically differ by geography
- Local-focused companies should rank better locally
- Global brands may have lower local relevance
- Include the target company in competitorShares list
- Sort competitorShares by rank (1 = best)
- Be conservative with estimates`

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
      throw new Error('No response from OpenAI')
    }

    const parsed = JSON.parse(result)

    return {
      geo,
      geoType,
      geoDisplayName,
      industry,
      geoScore: parsed.geoScore,
      industryRank: parsed.industryRank,
      shareOfVoice: parsed.shareOfVoice,
      totalCompetitors: parsed.totalCompetitors,
      visibilityBreakdown: parsed.visibilityBreakdown,
      competitorShares: parsed.competitorShares,
      recommendedActions: parsed.recommendedActions,
    }
  }

  /**
   * Generate overall recommendations based on all geo rankings
   */
  private generateOverallRecommendations(rankings: GeoRankingResult[]): string[] {
    const recommendations: string[] = []

    // Find best and worst markets
    const sorted = [...rankings].sort((a, b) => a.industryRank - b.industryRank)
    const best = sorted[0]
    const worst = sorted[sorted.length - 1]

    if (best && worst && best.geoDisplayName !== worst.geoDisplayName) {
      recommendations.push(
        `Double down on ${best.geoDisplayName} where you're #${best.industryRank} - this is your strongest market`
      )
      recommendations.push(
        `Focus improvement efforts on ${worst.geoDisplayName} where you're #${worst.industryRank} to expand reach`
      )
    }

    // Check for low local relevance
    const lowLocalRelevance = rankings.filter(
      r => r.visibilityBreakdown.localRelevance < 50 && r.geoType !== 'GLOBAL'
    )
    if (lowLocalRelevance.length > 0) {
      recommendations.push(
        `Create location-specific landing pages for: ${lowLocalRelevance.map(r => r.geoDisplayName).join(', ')}`
      )
    }

    // Check review gaps
    const lowReviews = rankings.filter(r => r.visibilityBreakdown.reviewsReputation < 40)
    if (lowReviews.length > 0) {
      recommendations.push(
        `Improve review presence in: ${lowReviews.map(r => r.geoDisplayName).join(', ')}`
      )
    }

    // Generic recommendations if not enough specific ones
    if (recommendations.length < 3) {
      recommendations.push('Publish geo-tagged content for each target market')
      recommendations.push('List your business in local directories for each city/country')
    }

    return recommendations.slice(0, 5)
  }
}

export default new GeoRankingService()
