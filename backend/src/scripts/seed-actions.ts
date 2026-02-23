import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

interface ActionSeed {
  priority: 'HIGH' | 'MEDIUM' | 'LOW'
  title: string
  reason: string
  impactArea: string
  evidenceType: string
}

function analyzeGapsForCompany(stats: {
  mentionRate: number
  avgPosition: number | null
  negSentimentPct: number
  ownedCitationPct: number
  topCompetitor: { name: string; rate: number } | null
  weakTopics: string[]
  totalSimulations: number
  companyName: string
}): ActionSeed[] {
  const actions: ActionSeed[] = []

  // Visibility actions
  if (stats.mentionRate < 30) {
    actions.push({
      priority: 'HIGH',
      title: 'Publish authoritative long-form content on core product topics',
      reason: `Brand visibility is only ${stats.mentionRate.toFixed(1)}% across ${stats.totalSimulations} simulations. AI models lack sufficient training data about your offering.`,
      impactArea: 'content',
      evidenceType: 'prompt',
    })
    actions.push({
      priority: 'HIGH',
      title: 'Secure guest posts on high-authority industry publications',
      reason: `Low mention rate (${stats.mentionRate.toFixed(1)}%) suggests weak content footprint. Third-party coverage builds the citation graph AI models rely on.`,
      impactArea: 'seo',
      evidenceType: 'source',
    })
  } else if (stats.mentionRate < 60) {
    actions.push({
      priority: 'MEDIUM',
      title: 'Expand content coverage to underperforming topic clusters',
      reason: `Mention rate of ${stats.mentionRate.toFixed(1)}% is moderate but leaves room for improvement in topic breadth.`,
      impactArea: 'content',
      evidenceType: 'prompt',
    })
  }

  // Position actions
  if (stats.avgPosition !== null && stats.avgPosition > 3) {
    actions.push({
      priority: 'HIGH',
      title: 'Strengthen unique differentiators on product and landing pages',
      reason: `Average recommendation position is ${stats.avgPosition.toFixed(1)}, indicating competitors are preferred. Clearer value props improve ranking.`,
      impactArea: 'content',
      evidenceType: 'model',
    })
  }

  // Sentiment actions
  if (stats.negSentimentPct > 15) {
    actions.push({
      priority: 'HIGH',
      title: 'Address negative reviews on G2, Capterra, and TrustPilot',
      reason: `${stats.negSentimentPct.toFixed(1)}% of AI responses carry negative sentiment. Review platforms are a primary signal for AI model opinions.`,
      impactArea: 'reviews',
      evidenceType: 'model',
    })
  } else if (stats.negSentimentPct > 5) {
    actions.push({
      priority: 'MEDIUM',
      title: 'Respond to and resolve outstanding customer complaints publicly',
      reason: `Negative sentiment at ${stats.negSentimentPct.toFixed(1)}% is above healthy thresholds. Public resolution improves perceived brand quality.`,
      impactArea: 'reviews',
      evidenceType: 'model',
    })
  }

  // Citation actions
  if (stats.ownedCitationPct < 10) {
    actions.push({
      priority: 'MEDIUM',
      title: 'Add structured data markup (schema.org) to key product pages',
      reason: `Only ${stats.ownedCitationPct.toFixed(1)}% of citations reference your domain. Structured data helps AI models identify and cite your content.`,
      impactArea: 'technical',
      evidenceType: 'source',
    })
    actions.push({
      priority: 'MEDIUM',
      title: 'Create linkable research assets and original data studies',
      reason: `Low owned citation rate (${stats.ownedCitationPct.toFixed(1)}%) indicates your content is not seen as authoritative enough to reference directly.`,
      impactArea: 'content',
      evidenceType: 'source',
    })
  }

  // Competitor dominance actions
  if (stats.topCompetitor && stats.topCompetitor.rate > stats.mentionRate + 10) {
    actions.push({
      priority: 'HIGH',
      title: `Create a detailed "${stats.companyName} vs ${stats.topCompetitor.name}" comparison page`,
      reason: `${stats.topCompetitor.name} appears in ${stats.topCompetitor.rate.toFixed(1)}% of responses vs your ${stats.mentionRate.toFixed(1)}%. Direct comparison content captures high-intent queries.`,
      impactArea: 'content',
      evidenceType: 'prompt',
    })
  }

  // Topic gap actions
  for (const topic of stats.weakTopics.slice(0, 2)) {
    actions.push({
      priority: 'MEDIUM',
      title: `Write a comprehensive guide targeting "${topic}" queries`,
      reason: `Your brand underperforms in "${topic}" related queries. Dedicated content for this topic cluster can capture new audience segments.`,
      impactArea: 'content',
      evidenceType: 'prompt',
    })
  }

  // General best practices (always useful)
  if (actions.length < 5) {
    actions.push({
      priority: 'LOW',
      title: 'Audit and update meta descriptions across all product pages',
      reason: 'Well-crafted meta descriptions improve how AI models summarize and reference your content.',
      impactArea: 'seo',
      evidenceType: 'source',
    })
  }

  if (actions.length < 5) {
    actions.push({
      priority: 'LOW',
      title: 'Build a comprehensive FAQ section addressing common buyer questions',
      reason: 'FAQ content directly matches the question-answer format AI models use, increasing the chance of being cited.',
      impactArea: 'content',
      evidenceType: 'prompt',
    })
  }

  if (actions.length < 5) {
    actions.push({
      priority: 'LOW',
      title: 'Optimize page load speed and Core Web Vitals scores',
      reason: 'Technical performance is a signal AI models consider when evaluating content quality and trustworthiness.',
      impactArea: 'technical',
      evidenceType: 'source',
    })
  }

  return actions.slice(0, 10)
}

async function seedActions() {
  console.log('=== Seed Actions from Simulation Data ===\n')

  const companies = await prisma.company.findMany({
    select: { id: true, name: true },
  })

  if (companies.length === 0) {
    console.log('No companies found. Nothing to seed.')
    return
  }

  let totalCreated = 0

  for (const company of companies) {
    // Check for existing actions — skip if already seeded
    const existingCount = await prisma.action.count({
      where: { companyId: company.id },
    })
    if (existingCount > 0) {
      console.log(`[${company.name}] Already has ${existingCount} actions, skipping.`)
      continue
    }

    // Get recent simulations
    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: company.id,
        createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      include: { prompt: { select: { category: true, topic: true, promptText: true } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    })

    if (simulations.length === 0) {
      console.log(`[${company.name}] No recent simulations, skipping.`)
      continue
    }

    // Calculate stats
    const discoverySims = simulations.filter(
      (s) => (s.prompt?.category || '').toLowerCase() === 'discovery'
    )
    const evalSims = discoverySims.length > 0 ? discoverySims : simulations

    const mentionCount = evalSims.filter((s) => s.mentionsCompany).length
    const mentionRate = (mentionCount / evalSims.length) * 100

    const withPosition = evalSims.filter((s) => s.recommendationPosition !== null)
    const avgPosition =
      withPosition.length > 0
        ? withPosition.reduce((sum, s) => sum + (s.recommendationPosition || 0), 0) / withPosition.length
        : null

    const sentimentSims = simulations.filter((s) => s.sentiment)
    const negSentimentPct =
      sentimentSims.length > 0
        ? (sentimentSims.filter((s) => s.sentiment === 'negative').length / sentimentSims.length) * 100
        : 0

    // Owned citation rate
    const citationSources = await prisma.citationSource.findMany({
      where: { companyId: company.id },
      select: { citationCount: true, mediaType: true },
    })
    const totalCitations = citationSources.reduce((sum, c) => sum + c.citationCount, 0)
    const ownedCitations = citationSources
      .filter((c) => c.mediaType === 'OWNED')
      .reduce((sum, c) => sum + c.citationCount, 0)
    const ownedCitationPct = totalCitations > 0 ? (ownedCitations / totalCitations) * 100 : 0

    // Top competitor
    const competitorCounts: Record<string, number> = {}
    for (const sim of evalSims) {
      const mentions = (sim.mentionsCompetitors as any[]) || []
      for (const m of mentions) {
        if (m.mentioned) {
          competitorCounts[m.name] = (competitorCounts[m.name] || 0) + 1
        }
      }
    }
    const sortedCompetitors = Object.entries(competitorCounts)
      .map(([name, count]) => ({ name, rate: (count / evalSims.length) * 100 }))
      .sort((a, b) => b.rate - a.rate)
    const topCompetitor = sortedCompetitors[0] || null

    // Weak topics
    const topicStats: Record<string, { mentions: number; total: number }> = {}
    for (const sim of evalSims) {
      const topic = sim.prompt?.topic || 'general'
      if (!topicStats[topic]) topicStats[topic] = { mentions: 0, total: 0 }
      topicStats[topic].total++
      if (sim.mentionsCompany) topicStats[topic].mentions++
    }
    const weakTopics = Object.entries(topicStats)
      .filter(([_, s]) => s.total >= 3 && (s.mentions / s.total) * 100 < 20)
      .map(([topic]) => topic)

    const actionSeeds = analyzeGapsForCompany({
      mentionRate,
      avgPosition,
      negSentimentPct,
      ownedCitationPct,
      topCompetitor,
      weakTopics,
      totalSimulations: evalSims.length,
      companyName: company.name,
    })

    if (actionSeeds.length === 0) {
      console.log(`[${company.name}] No gaps detected, skipping.`)
      continue
    }

    // Create actions
    const created = await prisma.action.createMany({
      data: actionSeeds.map((a) => ({
        companyId: company.id,
        priority: a.priority,
        title: a.title,
        reason: a.reason,
        impactArea: a.impactArea,
        evidenceType: a.evidenceType,
        status: 'open',
      })),
    })

    console.log(`[${company.name}] Created ${created.count} actions.`)
    totalCreated += created.count
  }

  console.log(`\nTotal actions created: ${totalCreated}`)
}

seedActions()
  .catch((error) => {
    console.error('Seeding failed:', error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
