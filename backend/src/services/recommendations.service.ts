import prisma from '../lib/db'

type GapType =
  | 'PRICING_MISSING'
  | 'REVIEWS_MISSING'
  | 'CASE_STUDIES_MISSING'
  | 'FAQ_COVERAGE'
  | 'TECHNICAL_DOCS'
  | 'COMPARISON_PAGES'
  | 'INTEGRATION_INFO'
  | 'LOW_VISIBILITY'
  | 'COMPETITOR_DOMINANCE'
  | 'WEAK_SENTIMENT'
  | 'CITATION_GAP'
  | 'TOPIC_GAP'

type Priority = 'HIGH' | 'MEDIUM' | 'LOW'

interface Recommendation {
  id: string
  type: GapType
  priority: Priority
  title: string
  whatIsWrong: string
  whyItHappens: string
  whatToFix: string
  whereToFix: string[]
  impact: string
  effort: 'LOW' | 'MEDIUM' | 'HIGH'
  data?: any
}

const GAP_DEFINITIONS: Record<GapType, {
  title: string
  keywords: string[]
  checkFunction?: string
}> = {
  PRICING_MISSING: {
    title: 'Pricing information not surfaced',
    keywords: ['pricing', 'cost', 'price', 'plans', 'subscription', 'free', 'trial'],
  },
  REVIEWS_MISSING: {
    title: 'Customer reviews and social proof lacking',
    keywords: ['review', 'rating', 'testimonial', 'customer', 'feedback', 'g2', 'capterra'],
  },
  CASE_STUDIES_MISSING: {
    title: 'Case studies and success stories not visible',
    keywords: ['case study', 'success story', 'example', 'implementation', 'roi'],
  },
  FAQ_COVERAGE: {
    title: 'Common questions not answered',
    keywords: ['how', 'what', 'why', 'when', 'faq', 'question'],
  },
  TECHNICAL_DOCS: {
    title: 'Technical documentation gaps',
    keywords: ['api', 'documentation', 'integration', 'technical', 'developer', 'sdk'],
  },
  COMPARISON_PAGES: {
    title: 'Competitor comparisons not available',
    keywords: ['vs', 'versus', 'alternative', 'compare', 'comparison', 'better than'],
  },
  INTEGRATION_INFO: {
    title: 'Integration capabilities not highlighted',
    keywords: ['integrate', 'integration', 'connect', 'plugin', 'app', 'zapier'],
  },
  LOW_VISIBILITY: {
    title: 'Overall visibility below threshold',
    keywords: [],
  },
  COMPETITOR_DOMINANCE: {
    title: 'Competitor consistently ranks higher',
    keywords: [],
  },
  WEAK_SENTIMENT: {
    title: 'Negative or neutral sentiment detected',
    keywords: [],
  },
  CITATION_GAP: {
    title: 'Lack of authoritative citations',
    keywords: [],
  },
  TOPIC_GAP: {
    title: 'Not appearing in relevant topic clusters',
    keywords: [],
  },
}

class RecommendationsService {
  /**
   * Generate recommendations for a company based on simulation analysis
   */
  async generateRecommendations(companyId: string): Promise<Recommendation[]> {
    const recommendations: Recommendation[] = []

    // Get company data
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        competitors: { take: 10 },
        prompts: { where: { isActive: true }, take: 50 },
      },
    })

    if (!company) throw new Error('Company not found')

    // Get recent simulations (last 30 days)
    const simulations = await prisma.simulation.findMany({
      where: {
        companyId,
        createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      include: { prompt: { select: { category: true } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    })

    if (simulations.length === 0) {
      return [{
        id: 'no-data',
        type: 'LOW_VISIBILITY',
        priority: 'HIGH',
        title: 'Run simulations to generate recommendations',
        whatIsWrong: 'No recent simulation data available to analyze.',
        whyItHappens: 'Simulations need to be run to collect AI response data.',
        whatToFix: 'Run a batch simulation to collect data about how AI engines talk about your brand.',
        whereToFix: ['Dashboard - Click "Run Simulations"'],
        impact: 'Cannot generate personalized recommendations without data',
        effort: 'LOW',
      }]
    }

    const discoverySims = simulations.filter(s => (s.prompt?.category || '').toLowerCase() === 'discovery')
    const sentimentSims = simulations.filter(s =>
      ['comparison', 'trust_validation'].includes((s.prompt?.category || '').toLowerCase())
    )

    // Calculate overall metrics (discovery only)
    const mentionCount = discoverySims.filter(s => s.mentionsCompany).length
    const mentionRate = discoverySims.length > 0 ? (mentionCount / discoverySims.length) * 100 : 0
    const avgPosition = this.calculateAvgPosition(discoverySims)
    const sentimentBreakdown = sentimentSims.length > 0
      ? this.calculateSentiment(sentimentSims)
      : { positive: 0, neutral: 0, negative: 0 }

    // 1. Check low visibility
    if (mentionRate < 30) {
      recommendations.push({
        id: 'low-visibility',
        type: 'LOW_VISIBILITY',
        priority: 'HIGH',
        title: 'Your brand visibility is below 30%',
        whatIsWrong: `${company.name} is only mentioned in ${mentionRate.toFixed(1)}% of AI responses.`,
        whyItHappens: 'AI models may not have enough training data about your brand, or competitors have stronger content presence.',
        whatToFix: 'Increase authoritative content about your brand across the web. Focus on creating high-quality, keyword-rich content.',
        whereToFix: [
          'Blog posts on industry topics',
          'Guest articles on authoritative sites',
          'Updated product documentation',
          'Press releases and news coverage',
        ],
        impact: `Improving visibility by 20% could increase organic AI referrals significantly`,
        effort: 'HIGH',
        data: { mentionRate, mentionCount, totalSimulations: discoverySims.length },
      })
    }

    // 2. Check weak sentiment
    if (sentimentBreakdown.negative > 15 || (sentimentBreakdown.neutral > 60 && sentimentBreakdown.positive < 20)) {
      recommendations.push({
        id: 'weak-sentiment',
        type: 'WEAK_SENTIMENT',
        priority: sentimentBreakdown.negative > 25 ? 'HIGH' : 'MEDIUM',
        title: 'AI responses show weak or negative sentiment',
        whatIsWrong: `${sentimentBreakdown.negative.toFixed(1)}% negative sentiment, ${sentimentBreakdown.neutral.toFixed(1)}% neutral.`,
        whyItHappens: 'The content AI models reference may contain criticism, concerns, or lack positive endorsements.',
        whatToFix: 'Address negative reviews, create more positive customer stories, and update outdated information.',
        whereToFix: [
          'Review sites (G2, Capterra, TrustPilot)',
          'Social media mentions',
          'Customer success stories',
          'Product update announcements',
        ],
        impact: 'Improving sentiment can increase recommendation likelihood by up to 40%',
        effort: 'MEDIUM',
        data: sentimentBreakdown,
      })
    }

    // 3. Check competitor dominance
    const competitorMentions = this.analyzeCompetitorMentions(discoverySims)
    const dominantCompetitors = competitorMentions.filter(c => c.mentionRate > mentionRate + 10)

    if (dominantCompetitors.length > 0) {
      const topCompetitor = dominantCompetitors[0]
      recommendations.push({
        id: 'competitor-dominance',
        type: 'COMPETITOR_DOMINANCE',
        priority: 'HIGH',
        title: `${topCompetitor.name} dominates your market in AI responses`,
        whatIsWrong: `${topCompetitor.name} is mentioned ${topCompetitor.mentionRate.toFixed(1)}% of the time vs your ${mentionRate.toFixed(1)}%.`,
        whyItHappens: 'Competitor has stronger content presence, better SEO, or more authoritative citations.',
        whatToFix: 'Create comparison content, strengthen unique value propositions, and build more backlinks.',
        whereToFix: [
          `Create "${company.name} vs ${topCompetitor.name}" comparison page`,
          'Highlight differentiators in product pages',
          'Build case studies showing advantages',
          'Target competitor keywords in content',
        ],
        impact: `Closing the gap could shift ${(topCompetitor.mentionRate - mentionRate).toFixed(0)}% of recommendations to your brand`,
        effort: 'MEDIUM',
        data: { competitor: topCompetitor.name, theirRate: topCompetitor.mentionRate, yourRate: mentionRate },
      })
    }

    // 4. Analyze topic gaps
    const topicGaps = await this.findTopicGaps(companyId, discoverySims)
    if (topicGaps.length > 0) {
      const topGap = topicGaps[0]
      recommendations.push({
        id: 'topic-gap',
        type: 'TOPIC_GAP',
        priority: 'MEDIUM',
        title: `Not appearing in "${topGap.topic}" queries`,
        whatIsWrong: `Your brand is mentioned in only ${topGap.mentionRate.toFixed(1)}% of "${topGap.topic}" related queries.`,
        whyItHappens: 'You may lack targeted content for this topic cluster.',
        whatToFix: `Create dedicated content addressing "${topGap.topic}" use cases and keywords.`,
        whereToFix: [
          `Blog post: "How to use ${company.name} for ${topGap.topic}"`,
          `Landing page for ${topGap.topic} use case`,
          `FAQ section addressing ${topGap.topic} questions`,
        ],
        impact: `Could capture ${topGap.totalQueries} additional queries per month`,
        effort: 'MEDIUM',
        data: topGap,
      })
    }

    // 5. Check citation gaps
    const citationAnalysis = await this.analyzeCitations(companyId)
    if (citationAnalysis.ownedCitationRate < 10) {
      recommendations.push({
        id: 'citation-gap',
        type: 'CITATION_GAP',
        priority: 'MEDIUM',
        title: 'Your website is rarely cited as a source',
        whatIsWrong: `Only ${citationAnalysis.ownedCitationRate.toFixed(1)}% of citations reference your domain.`,
        whyItHappens: 'AI models may not consider your content authoritative enough to cite directly.',
        whatToFix: 'Improve content authority through better SEO, external backlinks, and structured data.',
        whereToFix: [
          'Add schema markup to key pages',
          'Build high-quality backlinks',
          'Create linkable assets (research, tools)',
          'Update meta descriptions and titles',
        ],
        impact: 'Direct citations can increase brand trust and click-through rates',
        effort: 'HIGH',
        data: citationAnalysis,
      })
    }

    // 6. Check for pricing info gap
    const pricingGap = this.checkKeywordGap(discoverySims, GAP_DEFINITIONS.PRICING_MISSING.keywords)
    if (pricingGap.gapPercentage > 50) {
      recommendations.push({
        id: 'pricing-missing',
        type: 'PRICING_MISSING',
        priority: 'MEDIUM',
        title: 'Pricing queries not showing your brand',
        whatIsWrong: `In ${pricingGap.gapPercentage.toFixed(0)}% of pricing-related queries, your brand is not mentioned.`,
        whyItHappens: 'Pricing information may not be easily accessible or well-indexed.',
        whatToFix: 'Make pricing transparent and easy to find. Create dedicated pricing pages.',
        whereToFix: [
          'Dedicated pricing page with clear tiers',
          'Comparison tables with competitors',
          'FAQ about pricing and billing',
        ],
        impact: 'Pricing queries have high purchase intent',
        effort: 'LOW',
        data: pricingGap,
      })
    }

    // Sort by priority
    const priorityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 }
    recommendations.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority])

    return recommendations
  }

  private calculateAvgPosition(simulations: any[]): number | null {
    const withPosition = simulations.filter(s => s.recommendationPosition !== null)
    if (withPosition.length === 0) return null
    return withPosition.reduce((sum, s) => sum + s.recommendationPosition, 0) / withPosition.length
  }

  private calculateSentiment(simulations: any[]): { positive: number; neutral: number; negative: number } {
    const total = simulations.length
    const positive = simulations.filter(s => s.sentiment === 'positive').length
    const negative = simulations.filter(s => s.sentiment === 'negative').length
    const neutral = total - positive - negative

    return {
      positive: (positive / total) * 100,
      neutral: (neutral / total) * 100,
      negative: (negative / total) * 100,
    }
  }

  private analyzeCompetitorMentions(simulations: any[]): Array<{ name: string; mentionRate: number; mentions: number }> {
    const competitorCounts: Record<string, number> = {}

    for (const sim of simulations) {
      const mentions = (sim.mentionsCompetitors as any[]) || []
      for (const mention of mentions) {
        if (mention.mentioned) {
          competitorCounts[mention.name] = (competitorCounts[mention.name] || 0) + 1
        }
      }
    }

    return Object.entries(competitorCounts)
      .map(([name, mentions]) => ({
        name,
        mentions,
        mentionRate: (mentions / simulations.length) * 100,
      }))
      .sort((a, b) => b.mentionRate - a.mentionRate)
  }

  private async findTopicGaps(companyId: string, simulations: any[]): Promise<Array<{ topic: string; mentionRate: number; totalQueries: number }>> {
    // Group by topic and calculate mention rate
    const topicStats: Record<string, { mentions: number; total: number }> = {}

    for (const sim of simulations) {
      const topic = sim.prompt?.topic || 'general'
      if (!topicStats[topic]) {
        topicStats[topic] = { mentions: 0, total: 0 }
      }
      topicStats[topic].total += 1
      if (sim.mentionsCompany) {
        topicStats[topic].mentions += 1
      }
    }

    return Object.entries(topicStats)
      .filter(([_, stats]) => stats.total >= 3) // Only topics with enough data
      .map(([topic, stats]) => ({
        topic,
        mentionRate: (stats.mentions / stats.total) * 100,
        totalQueries: stats.total,
      }))
      .filter(t => t.mentionRate < 20) // Topics where we're underperforming
      .sort((a, b) => a.mentionRate - b.mentionRate)
  }

  private async analyzeCitations(companyId: string): Promise<{ ownedCitationRate: number; totalCitations: number }> {
    const company = await prisma.company.findUnique({ where: { id: companyId } })
    if (!company) return { ownedCitationRate: 0, totalCitations: 0 }

    const citationSources = await prisma.citationSource.findMany({
      where: { companyId },
      select: { domain: true, citationCount: true, mediaType: true },
    })

    const totalCitations = citationSources.reduce((sum, c) => sum + c.citationCount, 0)
    const ownedCitations = citationSources
      .filter(c => c.mediaType === 'OWNED')
      .reduce((sum, c) => sum + c.citationCount, 0)

    return {
      ownedCitationRate: totalCitations > 0 ? (ownedCitations / totalCitations) * 100 : 0,
      totalCitations,
    }
  }

  private checkKeywordGap(simulations: any[], keywords: string[]): { gapPercentage: number; matchedQueries: number } {
    const keywordRegex = new RegExp(keywords.join('|'), 'i')
    const matchingSimulations = simulations.filter(s =>
      s.prompt?.promptText && keywordRegex.test(s.prompt.promptText)
    )

    if (matchingSimulations.length === 0) {
      return { gapPercentage: 0, matchedQueries: 0 }
    }

    const notMentioned = matchingSimulations.filter(s => !s.mentionsCompany).length
    return {
      gapPercentage: (notMentioned / matchingSimulations.length) * 100,
      matchedQueries: matchingSimulations.length,
    }
  }

  /**
   * Get cached/stored recommendations for a company
   */
  async getRecommendations(companyId: string): Promise<Recommendation[]> {
    // For now, generate on demand. Later we can cache these.
    return this.generateRecommendations(companyId)
  }
}

export default new RecommendationsService()
