import prisma from '../lib/db'
import { openai, shouldLogLLM } from '../lib/openai'

export interface MarketAnalysis {
  estimatedMarketShare: number // 0-100
  brandVisibilityScore: number // 0-100
  estimatedShareOfVoice: number // 0-100
  marketPosition: 'leader' | 'challenger' | 'niche' | 'emerging'
  industryPresence: string
  competitiveStrength: number // 0-100
  recommendedActions: string[]
}

export class MarketAnalysisService {
  /**
   * Analyze company's market position and estimate Share of Voice
   */
  async analyzeMarketPosition(companyId: string): Promise<MarketAnalysis> {
    try {
      // Get company data
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        include: {
          competitors: true,
        },
      })

      if (!company) {
        throw new Error('Company not found')
      }

      // If not analyzed yet, return default estimates and save them
      if (!company.analyzedData) {
        const defaultAnalysis: MarketAnalysis = {
          estimatedMarketShare: 5,
          brandVisibilityScore: 30,
          estimatedShareOfVoice: 10,
          marketPosition: 'emerging',
          industryPresence: company.industry || 'Unknown',
          competitiveStrength: 25,
          recommendedActions: [
            'Complete company analysis to get accurate estimates',
            'Run simulations to measure actual Share of Voice',
          ],
        }

        // Save default analysis to database
        await prisma.company.update({
          where: { id: companyId },
          data: { marketAnalysis: defaultAnalysis as any },
        })

        return defaultAnalysis
      }

      const analyzedData = company.analyzedData as any

      // Call AI to estimate market position
      const marketAnalysis = await this.estimateMarketPosition(company, analyzedData)

      // Save to database
      await prisma.company.update({
        where: { id: companyId },
        data: {
          marketAnalysis: marketAnalysis as any,
        },
      })

      return marketAnalysis
    } catch (error) {
      console.error('Market analysis error:', error)
      throw new Error(`Failed to analyze market position: ${error}`)
    }
  }

  /**
   * Use AI to estimate market position and Share of Voice
   */
  private async estimateMarketPosition(company: any, analyzedData: any): Promise<MarketAnalysis> {
    const competitorNames = company.competitors?.map((c: any) => c.name).join(', ') || 'No competitors identified'

    const systemPrompt = `You are a market research analyst specializing in competitive analysis and brand positioning. Your task is to estimate a company's market position, brand visibility, and likely Share of Voice in AI assistant responses.

Consider:
- Company size indicators (website quality, feature depth, pricing model)
- Market maturity and competition
- Brand differentiation and unique positioning
- Industry presence and authority signals
- How likely AI assistants would recommend this brand

Provide realistic estimates based on available data.`

    const userPrompt = `Analyze this company's market position and estimate their Share of Voice:

COMPANY: ${company.name}
WEBSITE: ${company.websiteUrl}
INDUSTRY: ${analyzedData.industry || 'Unknown'}
OVERVIEW: ${company.overview || 'No overview available'}
TARGET AUDIENCE: ${analyzedData.targetAudience?.join(', ') || 'Unknown'}
KEY FEATURES: ${analyzedData.keyFeatures?.join(', ') || 'Unknown'}
UNIQUE VALUE: ${analyzedData.uniqueSellingPropositions?.join(', ') || 'Unknown'}
COMPANY TYPE: ${analyzedData.companyType || 'Unknown'}
PRICING: ${analyzedData.pricingModel || 'Unknown'}
COMPETITORS: ${competitorNames}

Based on this information, estimate:

1. **Estimated Market Share** (0-100): What percentage of the market do they likely capture?
   - Consider company maturity, feature depth, competitor count
   - Large enterprise = higher, small startup = lower
   - Well-established = 15-40%, Growing = 5-15%, Emerging = 1-5%

2. **Brand Visibility Score** (0-100): How well-known is this brand?
   - Consider website quality, content depth, positioning clarity
   - Industry leader = 80-100, Known player = 50-79, Emerging = 20-49, Unknown = 0-19

3. **Estimated Share of Voice** (0-100): How often would AI assistants mention this brand?
   - This is based on brand visibility + unique differentiation + market position
   - Category leader = 40-60%, Strong player = 20-39%, Niche = 10-19%, Emerging = 5-9%

4. **Market Position**: leader, challenger, niche, or emerging

5. **Industry Presence**: Brief description of their market standing

6. **Competitive Strength** (0-100): How strong are they vs competitors?
   - Strong USPs + established = higher
   - Generic offering + new = lower

7. **Recommended Actions**: 3-5 specific recommendations to improve their Share of Voice

Return as JSON:
{
  "estimatedMarketShare": <number 0-100>,
  "brandVisibilityScore": <number 0-100>,
  "estimatedShareOfVoice": <number 0-100>,
  "marketPosition": "leader|challenger|niche|emerging",
  "industryPresence": "<brief description>",
  "competitiveStrength": <number 0-100>,
  "recommendedActions": ["<action 1>", "<action 2>", ...]
}

IMPORTANT:
- Be realistic and conservative with estimates
- New/small companies should get 5-15% Share of Voice
- Only industry leaders get >50% Share of Voice
- Consider the number and strength of competitors
- Factor in differentiation and unique positioning`

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens:4000,
    })

    if (shouldLogLLM()) {
      console.log('Market Analysis Response:', JSON.stringify(response, null, 2))
    }

    const result = response.choices[0].message.content
    if (!result) {
      throw new Error('No response from OpenAI')
    }

    if (shouldLogLLM()) {
      console.log('Market Analysis Result:', result)
    }
    return JSON.parse(result) as MarketAnalysis
  }

  /**
   * Get market analysis for a company
   */
  async getMarketAnalysis(companyId: string): Promise<MarketAnalysis | null> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    })

    if (!company || !company.marketAnalysis) {
      return null
    }

    return company.marketAnalysis as any
  }

  /**
   * Generate initial SOV metrics for dashboard display
   */
  async generateInitialMetrics(companyId: string): Promise<{
    shareOfVoice: number
    estimatedMentions: number
    totalEstimatedQueries: number
    marketPosition: string
  }> {
    const analysis = await this.getMarketAnalysis(companyId)

    if (!analysis) {
      // Trigger analysis if not done
      await this.analyzeMarketPosition(companyId)
      return this.generateInitialMetrics(companyId)
    }

    // Calculate estimated mentions based on Share of Voice
    const totalEstimatedQueries = 1000 // Assume 1000 relevant queries in the market
    const estimatedMentions = Math.round((analysis.estimatedShareOfVoice / 100) * totalEstimatedQueries)

    return {
      shareOfVoice: analysis.estimatedShareOfVoice,
      estimatedMentions,
      totalEstimatedQueries,
      marketPosition: analysis.marketPosition,
    }
  }
}

export default new MarketAnalysisService()
