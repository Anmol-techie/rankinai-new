import { Router } from 'express'
import prisma from '../lib/db'
import { getPlatformLabel } from '../lib/platforms'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import geoRankingService from '../services/geo-ranking.service'

// =============================================================================
// Category helpers (visibility = discovery only; sentiment = comparison + trust)
// =============================================================================
const normalizeCategory = (category: string | null | undefined) =>
  (category || '').toLowerCase()

function isDiscoveryCategory(category: string | null | undefined): boolean {
  return normalizeCategory(category) === 'discovery'
}

function isComparisonCategory(category: string | null | undefined): boolean {
  return normalizeCategory(category) === 'comparison'
}

function isTrustCategory(category: string | null | undefined): boolean {
  return normalizeCategory(category) === 'trust_validation'
}

function isSentimentCategory(category: string | null | undefined): boolean {
  return isComparisonCategory(category) || isTrustCategory(category)
}

function isDiscoverySimulation(sim: { prompt?: { category?: string | null } }): boolean {
  return isDiscoveryCategory(sim.prompt?.category)
}

function isSentimentSimulation(sim: { prompt?: { category?: string | null } }): boolean {
  return isSentimentCategory(sim.prompt?.category)
}

/** Bucket weights for scoring — trust prompts matter most */
const BUCKET_WEIGHTS: Record<string, number> = {
  discovery: 1.0,
  comparison: 1.2,
  trust_validation: 1.5,
}

/** Brand-agnostic = brandAwareness tag is 'unknown' or absent */
function isBrandAgnostic(tags: string[] | null | undefined): boolean {
  if (!tags || !Array.isArray(tags)) return true
  const tag = tags.find(t => t.startsWith('brand_awareness:'))
  if (!tag) return true
  return tag.split(':')[1] === 'unknown'
}

function getBucketWeight(category: string | null | undefined): number {
  const key = normalizeCategory(category) || 'discovery'
  return BUCKET_WEIGHTS[key] ?? BUCKET_WEIGHTS.discovery
}

/** Presence quality to 0-1 scale */
const PRESENCE_QUALITY_SCORE: Record<string, number> = {
  PRIMARY: 1.0,
  SECONDARY: 0.7,
  MENTION: 0.3,
  ABSENT: 0.0,
}

function getPresenceQualityScore(quality: string | null | undefined): number {
  if (!quality) return 0.0
  return PRESENCE_QUALITY_SCORE[quality] ?? 0.0
}

function getStabilityLabel(probability: number): 'High' | 'Medium' | 'Low' {
  if (probability >= 0.8) return 'High'
  if (probability >= 0.4) return 'Medium'
  return 'Low'
}

type MarketStats = {
  mentions: number
  firstPositions: number
  positionSum: number
  positionCount: number
}

type MarketCell = {
  platform: string
  company: string
  visibilityScore: number
  shareOfVoice: number
  averagePosition: number | null
  visibilityRank: number
  shareOfVoiceRank: number
  mentions: number
  totalSimulations: number
}

type CompetitorStats = {
  name: string
  mentions: number
  firstPositions: number
  totalSimulations: number
  positionSum: number
  positionCount: number
}

type CitationSummary = {
  platform: string
  domains: Set<string>
}

const router = Router()
router.use(authenticate)

const createMarketStats = (): MarketStats => ({
  mentions: 0,
  firstPositions: 0,
  positionSum: 0,
  positionCount: 0,
})

const buildMarketView = (
  simulations: Array<{
    aiModel: string
    aiProvider: string
    mentionsCompany: boolean
    recommendationPosition: number | null
    mentionsCompetitors: any
  }>,
  companyName: string,
  competitorNames: string[]
): { platforms: string[]; companies: string[]; cells: MarketCell[] } => {
  const platformSet = new Set<string>()
  const companyNames = Array.from(new Set([companyName, ...competitorNames].filter(Boolean)))
  const competitorLookup = new Map<string, string>()
  competitorNames.forEach(name => {
    if (name) {
      competitorLookup.set(name.toLowerCase(), name)
    }
  })

  const platformStats = new Map<string, { totalSimulations: number; stats: Map<string, MarketStats> }>()

  simulations.forEach(sim => {
    const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
    platformSet.add(platform)
    if (!platformStats.has(platform)) {
      const statsMap = new Map<string, MarketStats>()
      companyNames.forEach(name => statsMap.set(name, createMarketStats()))
      platformStats.set(platform, { totalSimulations: 0, stats: statsMap })
    }

    const platformEntry = platformStats.get(platform)!
    platformEntry.totalSimulations += 1

    if (sim.mentionsCompany) {
      const companyStats = platformEntry.stats.get(companyName) || createMarketStats()
      companyStats.mentions += 1
      if (sim.recommendationPosition) {
        companyStats.positionSum += sim.recommendationPosition
        companyStats.positionCount += 1
        if (sim.recommendationPosition === 1) {
          companyStats.firstPositions += 1
        }
      }
      platformEntry.stats.set(companyName, companyStats)
    }

    if (Array.isArray(sim.mentionsCompetitors)) {
      sim.mentionsCompetitors.forEach((comp: any) => {
        const name = typeof comp?.name === 'string' ? comp.name : ''
        if (!name) return
        const canonical = competitorLookup.get(name.toLowerCase())
        if (!canonical) return
        const compStats = platformEntry.stats.get(canonical) || createMarketStats()
        if (comp?.mentioned) {
          compStats.mentions += 1
          if (typeof comp?.position === 'number') {
            compStats.positionSum += comp.position
            compStats.positionCount += 1
            if (comp.position === 1) {
              compStats.firstPositions += 1
            }
          }
        }
        platformEntry.stats.set(canonical, compStats)
      })
    }
  })

  const cells: MarketCell[] = []
  const platforms = Array.from(platformSet)

  platforms.forEach(platform => {
    const platformEntry = platformStats.get(platform)
    const totalSimulations = platformEntry?.totalSimulations || 0
    const platformCells = companyNames.map(company => {
      const stats = platformEntry?.stats.get(company) || createMarketStats()
      const shareOfVoice = totalSimulations > 0
        ? (stats.mentions / totalSimulations) * 100
        : 0
      const avgPosition = stats.positionCount > 0
        ? stats.positionSum / stats.positionCount
        : null
      return {
        platform,
        company,
        visibilityScore: Number(shareOfVoice.toFixed(1)),
        shareOfVoice: Number(shareOfVoice.toFixed(1)),
        averagePosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
        visibilityRank: 0,
        shareOfVoiceRank: 0,
        mentions: stats.mentions,
        totalSimulations,
      }
    })

    const ranked = [...platformCells].sort((a, b) => b.shareOfVoice - a.shareOfVoice)
    ranked.forEach((cell, index) => {
      cell.visibilityRank = index + 1
      cell.shareOfVoiceRank = index + 1
    })

    cells.push(...platformCells)
  })

  return { platforms, companies: companyNames, cells }
}

const buildCompetitorStats = (
  simulations: Array<{
    mentionsCompetitors: any
    responseText?: string | null
  }>,
  competitorNames: string[]
): { stats: Map<string, CompetitorStats>; totalSimulations: number } => {
  const stats = new Map<string, CompetitorStats>()
  const competitorKeyMap = new Map<string, string>()

  competitorNames.forEach(name => {
    if (!name) return
    stats.set(name, {
      name,
      mentions: 0,
      firstPositions: 0,
      totalSimulations: 0,
      positionSum: 0,
      positionCount: 0,
    })
    competitorKeyMap.set(name.toLowerCase(), name)
  })

  const totalSimulations = simulations.length
  stats.forEach(value => {
    value.totalSimulations = totalSimulations
  })

  simulations.forEach(sim => {
    // Track which competitors were found in the mentionsCompetitors JSON
    const foundInJson = new Set<string>()

    if (Array.isArray(sim.mentionsCompetitors)) {
      sim.mentionsCompetitors.forEach((comp: any) => {
        const compName = typeof comp?.name === 'string' ? comp.name : ''
        if (!compName) return
        const canonicalName = competitorKeyMap.get(compName.toLowerCase())
        if (!canonicalName) return
        foundInJson.add(canonicalName)
        const entry = stats.get(canonicalName)
        if (!entry) return
        if (comp.mentioned) {
          entry.mentions += 1
          if (comp.position === 1) {
            entry.firstPositions += 1
          }
          if (typeof comp.position === 'number') {
            entry.positionSum += comp.position
            entry.positionCount += 1
          }
        }
      })
    }

    // For competitors not found in the JSON (added after simulation ran),
    // fall back to text search in the raw AI response
    const responseLower = (sim.responseText || '').toLowerCase()
    if (responseLower) {
      competitorNames.forEach(name => {
        if (!name || foundInJson.has(name)) return
        if (responseLower.includes(name.toLowerCase())) {
          const entry = stats.get(name)
          if (entry) {
            entry.mentions += 1
          }
        }
      })
    }
  })

  return { stats, totalSimulations }
}

const extractCitationUrls = (metadata: any, responseText: string | null): string[] => {
  if (metadata && Array.isArray(metadata.citations) && metadata.citations.length > 0) {
    return metadata.citations
  }
  return extractCitations(responseText || '')
}

const toDomain = (url: string): string | null => {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return null
  }
}

const buildCitationSetsByPlatform = (simulations: Array<{
  aiModel: string
  aiProvider: string
  responseMetadata: any
  responseText: string | null
}>): Map<string, Set<string>> => {
  const map = new Map<string, Set<string>>()

  simulations.forEach(sim => {
    const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
    if (!map.has(platform)) {
      map.set(platform, new Set())
    }
    const citations = extractCitationUrls(sim.responseMetadata, sim.responseText)
    citations.forEach(citation => {
      const domain = toDomain(citation)
      if (domain) {
        map.get(platform)!.add(domain)
      }
    })
  })

  return map
}

const compareCitationSets = (current: Set<string>, previous: Set<string>) => {
  if (!current.size && !previous.size) {
    return { overlapPercent: 0, driftPercent: 0, currentCount: 0, previousCount: 0 }
  }
  const intersection = new Set<string>()
  current.forEach(item => {
    if (previous.has(item)) intersection.add(item)
  })
  const union = new Set<string>([...Array.from(current), ...Array.from(previous)])
  const overlapPercent = union.size > 0 ? (intersection.size / union.size) * 100 : 0
  const driftPercent = 100 - overlapPercent
  return {
    overlapPercent: Number(overlapPercent.toFixed(1)),
    driftPercent: Number(driftPercent.toFixed(1)),
    currentCount: current.size,
    previousCount: previous.size,
  }
}

const toCompetitorComparison = (stats: Map<string, CompetitorStats>) => {
  const rows = Array.from(stats.values()).map(comp => {
    const shareOfVoice = comp.totalSimulations > 0
      ? (comp.mentions / comp.totalSimulations) * 100
      : 0
    const avgPosition = comp.positionCount > 0
      ? comp.positionSum / comp.positionCount
      : null
    return {
      name: comp.name,
      mentions: comp.mentions,
      firstPositions: comp.firstPositions,
      totalSimulations: comp.totalSimulations,
      shareOfVoice: Number(shareOfVoice.toFixed(1)),
      avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
      rank: 0,
    }
  })

  rows.sort((a, b) => b.shareOfVoice - a.shareOfVoice)
  rows.forEach((row, index) => {
    row.rank = index + 1
  })

  return rows
}

// Get Share of Voice metrics
router.get('/company/:companyId/sov', async (req: AuthRequest, res, next) => {
  try {
    const { days = 7 } = req.query

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - Number(days))

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: req.params.companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: { select: { id: true, category: true } },
      },
    })

    const discoverySimulations = simulations.filter(isDiscoverySimulation)
    const totalSimulations = discoverySimulations.length
    const companyMentions = discoverySimulations.filter(s => s.mentionsCompany).length
    const firstPositions = discoverySimulations.filter(s => s.recommendationPosition === 1).length

    const shareOfVoice = totalSimulations > 0
      ? (companyMentions / totalSimulations) * 100
      : 0

    // First Choice Rate: prompts where company was #1 / total discovery+comparison prompts
    const dcSims = simulations.filter(s =>
      isDiscoveryCategory(s.prompt?.category) || isComparisonCategory(s.prompt?.category)
    )
    const promptFirstChoice = new Map<string, boolean>()
    dcSims.forEach(sim => {
      if (!sim.prompt) return
      const pid = sim.prompt.id
      if (!promptFirstChoice.has(pid)) promptFirstChoice.set(pid, false)
      if (sim.recommendationPosition === 1) promptFirstChoice.set(pid, true)
    })
    const totalDcPrompts = promptFirstChoice.size
    const firstChoicePrompts = Array.from(promptFirstChoice.values()).filter(Boolean).length
    const firstPositionRate = totalDcPrompts > 0
      ? (firstChoicePrompts / totalDcPrompts) * 100
      : 0

    const mentionedWithPosition = discoverySimulations.filter(
      s => s.mentionsCompany && s.recommendationPosition != null
    )
    const averageRank = mentionedWithPosition.length > 0
      ? mentionedWithPosition.reduce((sum, s) => sum + s.recommendationPosition!, 0) / mentionedWithPosition.length
      : null

    // Share of Voice (AI): simple average of presenceWeight across discovery sims
    const shareOfVoiceAI = discoverySimulations.length > 0
      ? discoverySimulations.reduce((sum, s) => sum + ((s as any).presenceWeight ?? 0), 0) / discoverySimulations.length
      : 0

    // Trust Sentiment: positive% from trust_validation-only prompts
    const trustSims = simulations.filter(s => isTrustCategory(s.prompt?.category))
    const trustPositive = trustSims.filter(s => (s as any).sentiment === 'positive').length
    const trustNeutral = trustSims.filter(s => (s as any).sentiment === 'neutral' || !(s as any).sentiment).length
    const trustNegative = trustSims.filter(s => (s as any).sentiment === 'negative').length
    const trustTotal = trustSims.length
    const trustScore = trustTotal > 0 ? Number(((trustPositive / trustTotal) * 100).toFixed(1)) : 0

    res.json({
      shareOfVoice: Number(shareOfVoice.toFixed(1)),
      firstPositionRate: Number(firstPositionRate.toFixed(1)),
      totalSimulations,
      companyMentions,
      firstPositions,
      periodDays: Number(days),
      averageRank: averageRank !== null ? Number(averageRank.toFixed(1)) : null,
      shareOfVoiceAI: Number(shareOfVoiceAI.toFixed(1)),
      trustSentiment: {
        positive: trustPositive,
        neutral: trustNeutral,
        negative: trustNegative,
        total: trustTotal,
        score: trustScore,
      },
    })
  } catch (error) {
    next(error)
  }
})

// Get SOV history
router.get('/company/:companyId/sov/history', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - Number(days))

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: req.params.companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: { select: { category: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    // Group by day
    const dailyMetrics = new Map<string, any>()

    simulations.filter(isDiscoverySimulation).forEach(sim => {
      const date = sim.createdAt.toISOString().split('T')[0]

      if (!dailyMetrics.has(date)) {
        dailyMetrics.set(date, {
          date,
          total: 0,
          mentions: 0,
          firstPositions: 0,
        })
      }

      const day = dailyMetrics.get(date)!
      day.total++
      if (sim.mentionsCompany) day.mentions++
      if (sim.recommendationPosition === 1) day.firstPositions++
    })

    const history = Array.from(dailyMetrics.values()).map(day => ({
      date: day.date,
      shareOfVoice: day.total > 0 ? (day.mentions / day.total) * 100 : 0,
      firstPositionRate: day.total > 0 ? (day.firstPositions / day.total) * 100 : 0,
      totalSimulations: day.total,
    }))

    res.json({ history })
  } catch (error) {
    next(error)
  }
})

// Get competitor comparison
router.get('/company/:companyId/competitors', async (req: AuthRequest, res, next) => {
  try {
    const { days = 7, compareDays } = req.query
    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const periodDays = Number(days)
    const comparisonDays = Number(compareDays) || 0

    const periodEnd = new Date()
    const periodStart = new Date()
    periodStart.setDate(periodEnd.getDate() - periodDays)

    const dateFilter = { createdAt: { gte: periodStart } }

    const simulations = await prisma.simulation.findMany({
      where: { companyId: req.params.companyId, ...dateFilter },
      include: {
        prompt: { select: { category: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const discoverySimulations = simulations.filter(isDiscoverySimulation)
    const competitorNames = company.competitors.map(comp => comp.name).filter(Boolean)
    const currentStats = buildCompetitorStats(discoverySimulations, competitorNames)
    const currentComparison = toCompetitorComparison(currentStats.stats)

    let previousComparison: Array<any> = []
    if (comparisonDays > 0) {
      const previousEnd = new Date(periodStart)
      const previousStart = new Date(previousEnd)
      previousStart.setDate(previousEnd.getDate() - comparisonDays)

      const previousSims = await prisma.simulation.findMany({
        where: {
          companyId: req.params.companyId,
          createdAt: { gte: previousStart, lt: previousEnd },
        },
        include: {
          prompt: { select: { category: true } },
        },
        orderBy: { createdAt: 'desc' },
      })

      const previousStats = buildCompetitorStats(previousSims.filter(isDiscoverySimulation), competitorNames)
      previousComparison = toCompetitorComparison(previousStats.stats)
    }

    const previousMap = new Map<string, any>()
    previousComparison.forEach(comp => {
      previousMap.set(comp.name.toLowerCase(), comp)
    })

    const comparison = currentComparison.map(comp => {
      const previous = previousMap.get(comp.name.toLowerCase()) || null
      const delta = previous
        ? {
            mentions: comp.mentions - previous.mentions,
            firstPositions: comp.firstPositions - previous.firstPositions,
            shareOfVoice: Number((comp.shareOfVoice - previous.shareOfVoice).toFixed(1)),
            rankChange: previous.rank - comp.rank,
          }
        : null

      return {
        ...comp,
        previous: previous
          ? {
              mentions: previous.mentions,
              firstPositions: previous.firstPositions,
              totalSimulations: previous.totalSimulations,
              shareOfVoice: previous.shareOfVoice,
              avgPosition: previous.avgPosition,
              rank: previous.rank,
            }
          : null,
        delta,
      }
    })

    res.json({
      comparison,
      totalSimulations: discoverySimulations.length,
      periodDays,
      comparePeriodDays: comparisonDays || null,
    })
  } catch (error) {
    next(error)
  }
})

// Get competitor detail insights
router.get('/company/:companyId/competitors/:competitorId/details', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query
    const periodDays = Number(days)

    const competitor = await prisma.competitor.findFirst({
      where: { id: req.params.competitorId, companyId: req.params.companyId },
    })

    if (!competitor) {
      return res.status(404).json({ message: 'Competitor not found' })
    }

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - periodDays)

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: req.params.companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: { select: { topic: true, category: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const discoverySimulations = simulations.filter(isDiscoverySimulation)

    const nameKey = competitor.name.toLowerCase()
    const platformStats = new Map<string, any>()
    const topicStats = new Map<string, any>()
    const outrankedDates = new Set<string>()
    const citationSet = new Set<string>()

    let totalMentions = 0
    let firstPositions = 0

    discoverySimulations.forEach(sim => {
      const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
      if (!platformStats.has(platform)) {
        platformStats.set(platform, {
          platform,
          mentions: 0,
          totalSimulations: 0,
          firstPositions: 0,
          positionSum: 0,
          positionCount: 0,
        })
      }
      const platformEntry = platformStats.get(platform)!
      platformEntry.totalSimulations += 1

      const topicLabel = sim.prompt?.topic || sim.prompt?.category || 'Uncategorized'
      if (!topicStats.has(topicLabel)) {
        topicStats.set(topicLabel, {
          topic: topicLabel,
          mentions: 0,
          totalSimulations: 0,
        })
      }
      const topicEntry = topicStats.get(topicLabel)!
      topicEntry.totalSimulations += 1

      const competitorEntries = Array.isArray(sim.mentionsCompetitors)
        ? (sim.mentionsCompetitors as any[])
        : []
      if (competitorEntries.length === 0) return

      const competitorMention = competitorEntries.find((entry: any) => {
        const entryName = typeof entry?.name === 'string' ? entry.name.toLowerCase() : ''
        return entryName === nameKey
      })

      if (!competitorMention?.mentioned) return

      totalMentions += 1
      platformEntry.mentions += 1
      topicEntry.mentions += 1

      if (competitorMention.position === 1) {
        firstPositions += 1
        platformEntry.firstPositions += 1
      }

      if (typeof competitorMention.position === 'number') {
        platformEntry.positionSum += competitorMention.position
        platformEntry.positionCount += 1
      }

      const companyPosition = sim.mentionsCompany && typeof sim.recommendationPosition === 'number'
        ? sim.recommendationPosition
        : null
      const competitorPosition = typeof competitorMention.position === 'number'
        ? competitorMention.position
        : null

      if (competitorPosition !== null && (companyPosition === null || competitorPosition < companyPosition)) {
        outrankedDates.add(sim.createdAt.toISOString().split('T')[0])
      }

      const responseMetadata = (sim.responseMetadata as any) || {}
      const citations = Array.isArray(responseMetadata.citations) && responseMetadata.citations.length > 0
        ? responseMetadata.citations
        : extractCitations(sim.responseText || '')
      citations.forEach((citation: string) => {
        if (citation) citationSet.add(citation)
      })
    })

    const platformRows = Array.from(platformStats.values()).map(entry => {
      const shareOfVoice = entry.totalSimulations > 0
        ? (entry.mentions / entry.totalSimulations) * 100
        : 0
      const avgPosition = entry.positionCount > 0
        ? entry.positionSum / entry.positionCount
        : null
      return {
        platform: entry.platform,
        mentions: entry.mentions,
        shareOfVoice: Number(shareOfVoice.toFixed(1)),
        totalSimulations: entry.totalSimulations,
        firstPositions: entry.firstPositions,
        avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
      }
    }).sort((a, b) => b.shareOfVoice - a.shareOfVoice)

    const topicRows = Array.from(topicStats.values()).map(entry => {
      const shareOfVoice = entry.totalSimulations > 0
        ? (entry.mentions / entry.totalSimulations) * 100
        : 0
      return {
        topic: entry.topic,
        mentions: entry.mentions,
        totalSimulations: entry.totalSimulations,
        shareOfVoice: Number(shareOfVoice.toFixed(1)),
      }
    }).sort((a, b) => b.mentions - a.mentions)

    const totalSimulations = discoverySimulations.length
    const overallShare = totalSimulations > 0
      ? (totalMentions / totalSimulations) * 100
      : 0

    res.json({
      competitor: {
        id: competitor.id,
        name: competitor.name,
      },
      periodDays,
      totalSimulations,
      mentions: totalMentions,
      shareOfVoice: Number(overallShare.toFixed(1)),
      firstPositions,
      outrankedDays: outrankedDates.size,
      platforms: platformRows,
      topics: topicRows,
      citations: Array.from(citationSet).slice(0, 12),
    })
  } catch (error) {
    next(error)
  }
})

// Brand-relevant prompts feed
router.get('/company/:companyId/relevant-prompts', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30, limit = 20 } = req.query
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - Number(days))

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: req.params.companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: { select: { promptText: true, topic: true, category: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit) || 20, 100),
    })

    const items = simulations
      .map(sim => {
        const competitorMentions = Array.isArray(sim.mentionsCompetitors)
          ? (sim.mentionsCompetitors as any[])
            .filter((entry: any) => entry?.mentioned && typeof entry?.name === 'string')
            .map((entry: any) => entry.name)
          : []

        if (!sim.mentionsCompany && competitorMentions.length === 0) {
          return null
        }

        return {
          id: sim.id,
          createdAt: sim.createdAt,
          platform: getPlatformLabel(sim.aiModel, sim.aiProvider),
          promptText: sim.prompt?.promptText || '',
          topic: sim.prompt?.topic || sim.prompt?.category || null,
          mentionsCompany: sim.mentionsCompany,
          competitorMentions,
          recommendationPosition: sim.recommendationPosition,
        }
      })
      .filter(Boolean)

    res.json({ prompts: items })
  } catch (error) {
    next(error)
  }
})

// Engine comparison snapshots
router.get('/company/:companyId/engine-snapshots', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30, compareDays } = req.query
    const periodDays = Number(days)
    const comparisonDays = Number(compareDays) || periodDays

    const endDate = new Date()
    const startDate = new Date()
    startDate.setDate(endDate.getDate() - periodDays)

    const previousEnd = new Date(startDate)
    const previousStart = new Date(startDate)
    previousStart.setDate(previousEnd.getDate() - comparisonDays)

    const [currentSims, previousSims] = await Promise.all([
      prisma.simulation.findMany({
        where: { companyId: req.params.companyId, createdAt: { gte: startDate } },
        include: {
          prompt: { select: { category: true } },
        },
      }),
      prisma.simulation.findMany({
        where: { companyId: req.params.companyId, createdAt: { gte: previousStart, lt: previousEnd } },
        include: {
          prompt: { select: { category: true } },
        },
      }),
    ])

    type EngineSnapshotEntry = {
      platform: string
      totalSimulations: number
      mentions: number
      firstPositions: number
      positionSum: number
      positionCount: number
      sentimentCounts: { positive: number; neutral: number; negative: number }
      citationsCount: number
      citationDomains: Map<string, number>
    }

    const summarize = (sims: typeof currentSims) => {
      const map = new Map<string, EngineSnapshotEntry>()

      sims.forEach(sim => {
        const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
        const category = sim.prompt?.category
        if (!map.has(platform)) {
          map.set(platform, {
            platform,
            totalSimulations: 0,
            mentions: 0,
            firstPositions: 0,
            positionSum: 0,
            positionCount: 0,
            sentimentCounts: { positive: 0, neutral: 0, negative: 0 },
            citationsCount: 0,
            citationDomains: new Map<string, number>(),
          })
        }
        const entry = map.get(platform)!
        if (isDiscoveryCategory(category)) {
          entry.totalSimulations += 1

          if (sim.mentionsCompany) {
            entry.mentions += 1
            if (sim.recommendationPosition) {
              entry.positionSum += sim.recommendationPosition
              entry.positionCount += 1
              if (sim.recommendationPosition === 1) {
                entry.firstPositions += 1
              }
            }
          }

          const metadata = (sim.responseMetadata as any) || {}
          const citations = extractCitationUrls(metadata, sim.responseText || '')
          if (citations.length > 0) {
            entry.citationsCount += 1
          }
          citations.forEach(citation => {
            const domain = toDomain(citation)
            if (!domain) return
            entry.citationDomains.set(domain, (entry.citationDomains.get(domain) || 0) + 1)
          })
        }

        if (isSentimentCategory(category)) {
          const sentimentKey = sim.sentiment === 'positive' || sim.sentiment === 'neutral' || sim.sentiment === 'negative'
            ? sim.sentiment
            : null
          if (sentimentKey) {
            entry.sentimentCounts[sentimentKey] += 1
          }
        }
      })

      return map
    }

    const currentMap = summarize(currentSims)
    const previousMap = summarize(previousSims)
    const platforms = Array.from(new Set([...currentMap.keys(), ...previousMap.keys()]))

    const snapshots = platforms.map(platform => {
      const current = currentMap.get(platform)
      const previous = previousMap.get(platform)

      const currentShare = current?.totalSimulations
        ? (current.mentions / current.totalSimulations) * 100
        : 0
      const previousShare = previous?.totalSimulations
        ? (previous.mentions / previous.totalSimulations) * 100
        : 0
      const currentAvgPos = current?.positionCount
        ? current.positionSum / current.positionCount
        : null
      const previousAvgPos = previous?.positionCount
        ? previous.positionSum / previous.positionCount
        : null

      const currentSentimentTotal = current
        ? Object.values(current.sentimentCounts).reduce((sum: number, value: unknown) => sum + Number(value || 0), 0)
        : 0
      const previousSentimentTotal = previous
        ? Object.values(previous.sentimentCounts).reduce((sum: number, value: unknown) => sum + Number(value || 0), 0)
        : 0

      const currentSentiment = current && currentSentimentTotal > 0
        ? (current.sentimentCounts.positive / currentSentimentTotal) * 100
        : 0
      const previousSentiment = previous && previousSentimentTotal > 0
        ? (previous.sentimentCounts.positive / previousSentimentTotal) * 100
        : 0

      const currentCitationShare = current?.totalSimulations
        ? (current.citationsCount / current.totalSimulations) * 100
        : 0
      const previousCitationShare = previous?.totalSimulations
        ? (previous.citationsCount / previous.totalSimulations) * 100
        : 0

      const topDomains = current?.citationDomains
        ? (Array.from(current.citationDomains.entries()) as Array<[string, number]>)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([domain, count]) => ({ domain, count }))
        : []

      return {
        platform,
        shareOfVoice: Number(currentShare.toFixed(1)),
        avgPosition: currentAvgPos !== null ? Number(currentAvgPos.toFixed(1)) : null,
        firstPositionRate: current?.totalSimulations
          ? Number(((current.firstPositions / current.totalSimulations) * 100).toFixed(1))
          : 0,
        sentimentScore: Number(currentSentiment.toFixed(1)),
        citationShare: Number(currentCitationShare.toFixed(1)),
        topDomains,
        delta: {
          shareOfVoice: Number((currentShare - previousShare).toFixed(1)),
          sentimentScore: Number((currentSentiment - previousSentiment).toFixed(1)),
          avgPosition: currentAvgPos !== null && previousAvgPos !== null
            ? Number((currentAvgPos - previousAvgPos).toFixed(1))
            : null,
          citationShare: Number((currentCitationShare - previousCitationShare).toFixed(1)),
        },
      }
    })

    res.json({
      periodDays,
      comparePeriodDays: comparisonDays,
      snapshots,
    })
  } catch (error) {
    next(error)
  }
})

// Citation overlap + drift by platform
router.get('/company/:companyId/citation-overlap', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30, compareDays } = req.query
    const periodDays = Number(days)
    const comparisonDays = Number(compareDays) || periodDays

    const endDate = new Date()
    const startDate = new Date()
    startDate.setDate(endDate.getDate() - periodDays)

    const previousEnd = new Date(startDate)
    const previousStart = new Date(startDate)
    previousStart.setDate(previousEnd.getDate() - comparisonDays)

    const [currentSims, previousSims] = await Promise.all([
      prisma.simulation.findMany({
        where: { companyId: req.params.companyId, createdAt: { gte: startDate } },
        include: { prompt: { select: { category: true } } },
      }),
      prisma.simulation.findMany({
        where: { companyId: req.params.companyId, createdAt: { gte: previousStart, lt: previousEnd } },
        include: { prompt: { select: { category: true } } },
      }),
    ])

    const discoveryCurrent = currentSims.filter(isDiscoverySimulation)
    const discoveryPrevious = previousSims.filter(isDiscoverySimulation)

    const currentMap = buildCitationSetsByPlatform(currentSims)
    const previousMap = buildCitationSetsByPlatform(previousSims)
    const platforms = Array.from(new Set([...currentMap.keys(), ...previousMap.keys()]))

    const platformDrift = platforms.map(platform => {
      const currentSet = currentMap.get(platform) || new Set<string>()
      const previousSet = previousMap.get(platform) || new Set<string>()
      const metrics = compareCitationSets(currentSet, previousSet)
      return {
        platform,
        ...metrics,
      }
    })

    const overlapMatrix: Array<{
      platformA: string
      platformB: string
      overlapPercent: number
      sharedCount: number
      totalUnique: number
    }> = []

    for (let i = 0; i < platforms.length; i += 1) {
      for (let j = i + 1; j < platforms.length; j += 1) {
        const platformA = platforms[i]
        const platformB = platforms[j]
        const setA = currentMap.get(platformA) || new Set<string>()
        const setB = currentMap.get(platformB) || new Set<string>()
        if (!setA.size && !setB.size) continue
        const intersection = new Set<string>()
        setA.forEach(item => {
          if (setB.has(item)) intersection.add(item)
        })
        const union = new Set<string>([...Array.from(setA), ...Array.from(setB)])
        const overlapPercent = union.size > 0 ? (intersection.size / union.size) * 100 : 0
        overlapMatrix.push({
          platformA,
          platformB,
          overlapPercent: Number(overlapPercent.toFixed(1)),
          sharedCount: intersection.size,
          totalUnique: union.size,
        })
      }
    }

    overlapMatrix.sort((a, b) => b.overlapPercent - a.overlapPercent)

    res.json({
      periodDays,
      comparePeriodDays: comparisonDays,
      platforms,
      platformDrift,
      overlapMatrix,
    })
  } catch (error) {
    next(error)
  }
})

// Alerts based on current metrics
router.get('/company/:companyId/alerts', async (req: AuthRequest, res, next) => {
  try {
    const { days = 7, compareDays } = req.query
    const periodDays = Number(days)
    const comparisonDays = Number(compareDays) || periodDays

    const endDate = new Date()
    const startDate = new Date()
    startDate.setDate(endDate.getDate() - periodDays)

    const previousEnd = new Date(startDate)
    const previousStart = new Date(startDate)
    previousStart.setDate(previousEnd.getDate() - comparisonDays)

    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const [currentSims, previousSims] = await Promise.all([
      prisma.simulation.findMany({
        where: { companyId: req.params.companyId, createdAt: { gte: startDate } },
        include: { prompt: { select: { category: true } } },
      }),
      prisma.simulation.findMany({
        where: { companyId: req.params.companyId, createdAt: { gte: previousStart, lt: previousEnd } },
        include: { prompt: { select: { category: true } } },
      }),
    ])

    const discoveryCurrent = currentSims.filter(isDiscoverySimulation)
    const discoveryPrevious = previousSims.filter(isDiscoverySimulation)

    const computeSov = (sims: typeof currentSims) => {
      const totalSimulations = sims.length
      const mentions = sims.filter(sim => sim.mentionsCompany).length
      const shareOfVoice = totalSimulations > 0 ? (mentions / totalSimulations) * 100 : 0
      return {
        totalSimulations,
        mentions,
        shareOfVoice: Number(shareOfVoice.toFixed(1)),
      }
    }

    const currentSov = computeSov(discoveryCurrent)
    const previousSov = computeSov(discoveryPrevious)
    const sovDelta = Number((currentSov.shareOfVoice - previousSov.shareOfVoice).toFixed(1))

    const competitorNames = company.competitors.map(comp => comp.name).filter(Boolean)
    const currentCompetitors = toCompetitorComparison(buildCompetitorStats(discoveryCurrent, competitorNames).stats)
    const previousCompetitors = toCompetitorComparison(buildCompetitorStats(discoveryPrevious, competitorNames).stats)

    const buildRank = (competitors: any[], sov: { shareOfVoice: number }) => {
      const rows = [
        ...competitors.map(comp => ({ name: comp.name, shareOfVoice: comp.shareOfVoice })),
        { name: company.name, shareOfVoice: sov.shareOfVoice },
      ]
      rows.sort((a, b) => b.shareOfVoice - a.shareOfVoice)
      return rows.findIndex(row => row.name === company.name) + 1
    }

    const currentRank = buildRank(currentCompetitors, currentSov)
    const previousRank = buildRank(previousCompetitors, previousSov)
    const rankDelta = previousRank - currentRank

    const currentCitationSets = buildCitationSetsByPlatform(discoveryCurrent)
    const previousCitationSets = buildCitationSetsByPlatform(discoveryPrevious)
    const currentDomains = new Set<string>()
    const previousDomains = new Set<string>()
    currentCitationSets.forEach(set => set.forEach(domain => currentDomains.add(domain)))
    previousCitationSets.forEach(set => set.forEach(domain => previousDomains.add(domain)))
    const citationMetrics = compareCitationSets(currentDomains, previousDomains)
    const citationDelta = citationMetrics.currentCount - citationMetrics.previousCount

    const alerts: Array<any> = []

    if (sovDelta <= -2) {
      alerts.push({
        type: 'share_of_voice_drop',
        severity: 'high',
        message: `Share of voice dropped ${Math.abs(sovDelta)} pts over the last ${periodDays} days.`,
        delta: sovDelta,
      })
    } else if (sovDelta >= 2) {
      alerts.push({
        type: 'share_of_voice_spike',
        severity: 'low',
        message: `Share of voice increased ${sovDelta} pts over the last ${periodDays} days.`,
        delta: sovDelta,
      })
    }

    if (rankDelta < 0) {
      alerts.push({
        type: 'rank_drop',
        severity: 'medium',
        message: `You dropped to rank #${currentRank} (down ${Math.abs(rankDelta)}).`,
        delta: rankDelta,
      })
    }

    if (citationMetrics.previousCount > 0 && citationMetrics.driftPercent >= 10 && citationDelta < 0) {
      alerts.push({
        type: 'citation_loss',
        severity: 'medium',
        message: `Citation sources down ${Math.abs(citationDelta)} domains vs last period.`,
        delta: citationDelta,
      })
    }

    res.json({
      periodDays,
      comparePeriodDays: comparisonDays,
      alerts,
    })
  } catch (error) {
    next(error)
  }
})

// Market view heatmap (company + competitors by platform)
router.get('/company/:companyId/market-view', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query
    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const endDate = new Date()
    const startDate = new Date()
    startDate.setDate(endDate.getDate() - Number(days))
    const prevEndDate = new Date(startDate)
    const prevStartDate = new Date(startDate)
    prevStartDate.setDate(startDate.getDate() - Number(days))

    const [currentSims, previousSims] = await Promise.all([
      prisma.simulation.findMany({
        where: {
          companyId: req.params.companyId,
          createdAt: { gte: startDate },
        },
        include: {
          prompt: { select: { category: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.simulation.findMany({
        where: {
          companyId: req.params.companyId,
          createdAt: { gte: prevStartDate, lt: prevEndDate },
        },
        include: {
          prompt: { select: { category: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ])

    const competitorNames = company.competitors.map(comp => comp.name).filter(Boolean)
    const current = buildMarketView(currentSims.filter(isDiscoverySimulation), company.name, competitorNames)
    const previous = buildMarketView(previousSims.filter(isDiscoverySimulation), company.name, competitorNames)

    const previousMap = new Map<string, MarketCell>()
    previous.cells.forEach(cell => {
      previousMap.set(`${cell.platform}::${cell.company}`, cell)
    })

    const cells = current.cells.map(cell => {
      const prev = previousMap.get(`${cell.platform}::${cell.company}`)
      return {
        ...cell,
        delta: {
          visibilityScore: prev ? Number((cell.visibilityScore - prev.visibilityScore).toFixed(1)) : null,
          shareOfVoice: prev ? Number((cell.shareOfVoice - prev.shareOfVoice).toFixed(1)) : null,
          averagePosition: prev && cell.averagePosition !== null && prev.averagePosition !== null
            ? Number((cell.averagePosition - prev.averagePosition).toFixed(1))
            : null,
        },
      }
    })

    res.json({
      platforms: current.platforms,
      companies: current.companies,
      cells,
      periodDays: Number(days),
      window: {
        start: startDate.toISOString(),
        end: endDate.toISOString(),
      },
    })
  } catch (error) {
    next(error)
  }
})

// Platform trends for company visibility
router.get('/company/:companyId/platform-trends', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - Number(days))

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: req.params.companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: { select: { category: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    const platformSet = new Set<string>()
    const seriesMap = new Map<string, any>()

    simulations.forEach(sim => {
      const date = sim.createdAt.toISOString().split('T')[0]
      const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
      platformSet.add(platform)
      const key = `${date}::${platform}`
      const category = sim.prompt?.category

      if (!seriesMap.has(key)) {
        seriesMap.set(key, {
          date,
          platform,
          totalSimulations: 0,
          mentions: 0,
          positionSum: 0,
          positionCount: 0,
          sentimentCounts: { positive: 0, neutral: 0, negative: 0 },
          citationsCount: 0,
        })
      }

      const bucket = seriesMap.get(key)!
      if (isDiscoveryCategory(category)) {
        bucket.totalSimulations += 1
        if (sim.mentionsCompany) {
          bucket.mentions += 1
          if (sim.recommendationPosition) {
            bucket.positionSum += sim.recommendationPosition
            bucket.positionCount += 1
          }
        }

        const metadata = (sim.responseMetadata as any) || {}
        const citationsPresent = Boolean(
          metadata.citationsPresent ||
          (Array.isArray(metadata.citations) && metadata.citations.length > 0)
        )
        if (citationsPresent) {
          bucket.citationsCount += 1
        }
      }

      if (isSentimentCategory(category) && sim.sentiment && bucket.sentimentCounts[sim.sentiment] !== undefined) {
        bucket.sentimentCounts[sim.sentiment] += 1
      }
    })

    const series = Array.from(seriesMap.values()).map(bucket => {
      const shareOfVoice = bucket.totalSimulations > 0
        ? (bucket.mentions / bucket.totalSimulations) * 100
        : 0
      const avgPosition = bucket.positionCount > 0
        ? bucket.positionSum / bucket.positionCount
        : null
      const sentimentTotal = Object.values(bucket.sentimentCounts).reduce(
        (sum: number, value: unknown) => sum + Number(value || 0),
        0
      )
      const sentimentScore = sentimentTotal > 0
        ? (bucket.sentimentCounts.positive / sentimentTotal) * 100
        : 0
      const citationShare = bucket.totalSimulations > 0
        ? (bucket.citationsCount / bucket.totalSimulations) * 100
        : 0

      return {
        date: bucket.date,
        platform: bucket.platform,
        visibilityScore: Number(shareOfVoice.toFixed(1)),
        shareOfVoice: Number(shareOfVoice.toFixed(1)),
        averagePosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
        sentimentScore: Number(sentimentScore.toFixed(1)),
        citationShare: Number(citationShare.toFixed(1)),
      }
    }).sort((a, b) => (a.date === b.date ? a.platform.localeCompare(b.platform) : a.date.localeCompare(b.date)))

    res.json({ platforms: Array.from(platformSet), series, periodDays: Number(days) })
  } catch (error) {
    next(error)
  }
})

// Get prompt-level metrics
router.get('/company/:companyId/prompts', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query
    const currentStart = new Date()
    currentStart.setDate(currentStart.getDate() - Number(days))
    const previousStart = new Date(currentStart)
    previousStart.setDate(currentStart.getDate() - Number(days))

    const prompts = await prisma.prompt.findMany({
      where: { companyId: req.params.companyId, isActive: true },
      include: {
        simulations: {
          where: { createdAt: { gte: previousStart } },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const buildVisibilityStats = (simulations: any[]) => {
      const totalSimulations = simulations.length
      const mentions = simulations.filter(sim => sim.mentionsCompany).length
      const positions = simulations
        .filter(sim => sim.mentionsCompany && sim.recommendationPosition)
        .map(sim => sim.recommendationPosition as number)
      const avgPosition = positions.length > 0
        ? positions.reduce((sum, value) => sum + value, 0) / positions.length
        : null
      const platforms = Array.from(new Set(
        simulations.map(sim => getPlatformLabel(sim.aiModel, sim.aiProvider))
      ))

      // Per-prompt presence probability for stability
      const presenceProb = totalSimulations > 0 ? mentions / totalSimulations : 0

      // Per-prompt weighted visibility (using presence quality)
      const presenceScoreSum = simulations.reduce((sum, sim) => {
        return sum + getPresenceQualityScore(sim.presenceQuality)
      }, 0)
      const avgPresenceQuality = totalSimulations > 0 ? presenceScoreSum / totalSimulations : 0

      return {
        totalSimulations,
        mentions,
        mentionRate: totalSimulations > 0 ? (mentions / totalSimulations) * 100 : 0,
        visibility: totalSimulations > 0 ? (mentions / totalSimulations) * 100 : 0,
        avgPosition: avgPosition ? Number(avgPosition.toFixed(1)) : null,
        lastRunAt: simulations[0]?.createdAt || null,
        presenceProb,
        avgPresenceQuality,
      }
    }

    const buildSentimentStats = (simulations: any[], category: string | null) => {
      const counts = { positive: 0, neutral: 0, negative: 0, total: simulations.length }
      simulations.forEach(sim => {
        if (isComparisonCategory(category)) {
          const pos = sim.recommendationPosition
          const quality = (sim as any).presenceQuality
          if (pos === 1 || (!pos && quality === 'PRIMARY')) counts.positive += 1
          else if ((pos && pos > 1 && sim.mentionsCompany) || (!pos && sim.mentionsCompany && (quality === 'SECONDARY' || quality === 'MENTION'))) counts.neutral += 1
          else counts.negative += 1
        } else if (isTrustCategory(category)) {
          if (sim.sentiment === 'positive') counts.positive += 1
          else if (sim.sentiment === 'negative') counts.negative += 1
          else counts.neutral += 1
        }
      })

      const total = counts.total || 0
      return {
        ...counts,
        positiveRate: total > 0 ? Number(((counts.positive / total) * 100).toFixed(1)) : 0,
        neutralRate: total > 0 ? Number(((counts.neutral / total) * 100).toFixed(1)) : 0,
        negativeRate: total > 0 ? Number(((counts.negative / total) * 100).toFixed(1)) : 0,
      }
    }

    const metrics = prompts.map(prompt => {
      const currentSimulations = prompt.simulations.filter(sim => sim.createdAt >= currentStart)
      const previousSimulations = prompt.simulations.filter(sim => sim.createdAt < currentStart)
      const isDiscovery = isDiscoveryCategory(prompt.category)
      const isComparison = isComparisonCategory(prompt.category)
      const showVisibility = isDiscovery || isComparison
      const currentStats = buildVisibilityStats(showVisibility ? currentSimulations : [])
      const previousStats = buildVisibilityStats(showVisibility ? previousSimulations : [])
      const hasPrevious = showVisibility && previousStats.totalSimulations > 0
      const promptTags = Array.isArray(prompt.tags) ? prompt.tags : []
      const sentimentStats = isDiscovery
        ? null
        : buildSentimentStats(currentSimulations, prompt.category)
      const platforms = Array.from(new Set(
        currentSimulations.map(sim => getPlatformLabel(sim.aiModel, sim.aiProvider))
      ))

      return {
        promptId: prompt.id,
        topic: prompt.topic,
        category: prompt.category,
        bucket: prompt.category || 'discovery', // Spec bucket name
        brandAwareness: promptTags.find(t => t.startsWith('brand_awareness:'))?.split(':')[1] || 'unknown',
        intent: prompt.intent,
        targetPersona: prompt.targetPersona,
        tags: promptTags,
        // Per-prompt stability
        stabilityScore: Number(currentStats.presenceProb.toFixed(2)),
        stabilityLabel: getStabilityLabel(currentStats.presenceProb),
        avgPresenceQuality: Number(currentStats.avgPresenceQuality.toFixed(2)),
        totalSimulations: currentStats.totalSimulations,
        mentions: currentStats.mentions,
        mentionRate: showVisibility ? Number(currentStats.mentionRate.toFixed(1)) : null,
        visibility: showVisibility ? Number(currentStats.visibility.toFixed(1)) : null,
        avgPosition: showVisibility ? currentStats.avgPosition : null,
        platforms,
        lastRunAt: currentStats.lastRunAt,
        sentiment: sentimentStats,
        visibilityRank: null as number | null,
        avgPositionRank: null as number | null,
        previous: {
          totalSimulations: previousStats.totalSimulations,
          mentions: previousStats.mentions,
          mentionRate: showVisibility ? Number(previousStats.mentionRate.toFixed(1)) : null,
          visibility: showVisibility ? Number(previousStats.visibility.toFixed(1)) : null,
          avgPosition: showVisibility ? previousStats.avgPosition : null,
        },
        delta: {
          visibility: hasPrevious
            ? Number((currentStats.visibility - previousStats.visibility).toFixed(1))
            : null,
          mentionRate: hasPrevious
            ? Number((currentStats.mentionRate - previousStats.mentionRate).toFixed(1))
            : null,
          avgPosition: hasPrevious && currentStats.avgPosition !== null && previousStats.avgPosition !== null
            ? Number((currentStats.avgPosition - previousStats.avgPosition).toFixed(1))
            : null,
        },
      }
    })

    const discoveryMetrics = metrics.filter(metric => isDiscoveryCategory(metric.category))
    const visibilitySorted = [...discoveryMetrics].sort((a, b) => (b.visibility ?? 0) - (a.visibility ?? 0))
    visibilitySorted.forEach((metric, index) => {
      metric.visibilityRank = index + 1
    })
    const positionSorted = [...discoveryMetrics].sort((a, b) => {
      const aValue = a.avgPosition ?? Number.POSITIVE_INFINITY
      const bValue = b.avgPosition ?? Number.POSITIVE_INFINITY
      return aValue - bValue
    })
    positionSorted.forEach((metric, index) => {
      metric.avgPositionRank = index + 1
    })

    res.json({ metrics })
  } catch (error) {
    next(error)
  }
})

// Coverage matrix by prompt and platform
router.get('/company/:companyId/coverage-matrix', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - Number(days))

    const prompts = await prisma.prompt.findMany({
      where: { companyId: req.params.companyId, isActive: true, category: 'discovery' },
      include: {
        simulations: {
          where: { createdAt: { gte: startDate } },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const platformSet = new Set<string>()
    const promptRows = prompts.map(prompt => {
      const platformStats = new Map<string, { mentions: number; total: number; positionSum: number; positionCount: number }>()

      prompt.simulations.forEach(sim => {
        const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
        platformSet.add(platform)
        if (!platformStats.has(platform)) {
          platformStats.set(platform, { mentions: 0, total: 0, positionSum: 0, positionCount: 0 })
        }

        const stats = platformStats.get(platform)!
        stats.total += 1
        if (sim.mentionsCompany) {
          stats.mentions += 1
          if (sim.recommendationPosition) {
            stats.positionSum += sim.recommendationPosition
            stats.positionCount += 1
          }
        }
      })

      const values: Record<string, any> = {}
      platformStats.forEach((stats, platform) => {
        const visibility = stats.total > 0 ? (stats.mentions / stats.total) * 100 : 0
        const avgPosition = stats.positionCount > 0 ? stats.positionSum / stats.positionCount : null
        values[platform] = {
          visibility: Number(visibility.toFixed(1)),
          mentionRate: Number(visibility.toFixed(1)),
          avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
          mentions: stats.mentions,
          totalSimulations: stats.total,
        }
      })

      return {
        promptId: prompt.id,
        promptText: prompt.promptText,
        topic: prompt.topic,
        category: prompt.category,
        intent: prompt.intent,
        targetPersona: prompt.targetPersona,
        tags: Array.isArray(prompt.tags) ? prompt.tags : [],
        values,
      }
    })

    const platforms = Array.from(platformSet)
    promptRows.forEach(row => {
      platforms.forEach(platform => {
        if (!row.values[platform]) {
          row.values[platform] = {
            visibility: 0,
            mentionRate: 0,
            avgPosition: null,
            mentions: 0,
            totalSimulations: 0,
          }
        }
      })
    })

    res.json({ platforms, prompts: promptRows, periodDays: Number(days) })
  } catch (error) {
    next(error)
  }
})

// Get topic-level metrics based on topic keywords
router.get('/company/:companyId/topics', async (req: AuthRequest, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
      select: { analyzedData: true, keywords: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const analyzedData = (company.analyzedData as any) || {}
    const brandHub = analyzedData.brandHub || {}

    let topics: string[] = []
    if (Array.isArray(brandHub.keywords) && brandHub.keywords.length > 0) {
      topics = brandHub.keywords
    } else if (Array.isArray(brandHub.topics) && brandHub.topics.length > 0) {
      topics = brandHub.topics.map((topic: any) => topic?.name).filter(Boolean)
    } else if (Array.isArray(analyzedData.topics) && analyzedData.topics.length > 0) {
      topics = analyzedData.topics
    } else {
      topics = company.keywords || []
    }

    const prompts = await prisma.prompt.findMany({
      where: { companyId: req.params.companyId, isActive: true },
      include: { simulations: true },
    })

    const discoveryPrompts = prompts.filter(prompt => isDiscoveryCategory(prompt.category))

    if (topics.length === 0) {
      const fallbackTopics = Array.from(new Set(
        discoveryPrompts.map(prompt => prompt.topic).filter(Boolean)
      )) as string[]
      topics = fallbackTopics
    }

    if (topics.length === 0) {
      return res.json({ topics: [] })
    }

    const normalizedTopics = topics.map(topic => topic.toLowerCase())

    const results = normalizedTopics.map((topic, index) => {
      const matchingPrompts = discoveryPrompts.filter(prompt => {
        const promptTopic = (prompt.topic || '').toLowerCase()
        if (promptTopic) {
          return promptTopic === topic
        }
        const promptText = prompt.promptText.toLowerCase()
        const category = (prompt.category || '').toLowerCase()
        return promptText.includes(topic) || category === topic
      })

      const simulations = matchingPrompts.flatMap(prompt => prompt.simulations)
      const totalSimulations = simulations.length
      const mentions = simulations.filter(sim => sim.mentionsCompany).length
      const positions = simulations
        .filter(sim => sim.mentionsCompany && sim.recommendationPosition)
        .map(sim => sim.recommendationPosition as number)
      const avgPosition = positions.length > 0
        ? positions.reduce((sum, value) => sum + value, 0) / positions.length
        : null
      const platforms = Array.from(new Set(
        simulations.map(sim => getPlatformLabel(sim.aiModel, sim.aiProvider))
      ))

      return {
        topic: topics[index],
        totalPrompts: matchingPrompts.length,
        totalSimulations,
        mentions,
        mentionRate: totalSimulations > 0 ? (mentions / totalSimulations) * 100 : 0,
        visibility: totalSimulations > 0 ? (mentions / totalSimulations) * 100 : 0,
        avgPosition: avgPosition ? Number(avgPosition.toFixed(1)) : null,
        platforms,
      }
    })

    res.json({ topics: results })
  } catch (error) {
    next(error)
  }
})

// Get platform performance breakdown
router.get('/company/:companyId/platforms', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - Number(days))

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId: req.params.companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: { select: { category: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const platformStats = new Map<string, any>()

    simulations.forEach(sim => {
      const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
      const category = sim.prompt?.category

      if (!platformStats.has(platform)) {
        platformStats.set(platform, {
          name: platform,
          totalSimulations: 0,
          mentions: 0,
          firstPositions: 0,
          positionSum: 0,
          positionCount: 0,
          sentimentCounts: { positive: 0, neutral: 0, negative: 0 },
        })
      }

      const stats = platformStats.get(platform)!
      if (isDiscoveryCategory(category)) {
        stats.totalSimulations++

        if (sim.mentionsCompany) {
          stats.mentions++
          if (sim.recommendationPosition) {
            stats.positionSum += sim.recommendationPosition
            stats.positionCount++
            if (sim.recommendationPosition === 1) {
              stats.firstPositions++
            }
          }
        }
      }

      if (isSentimentCategory(category) && sim.sentiment && stats.sentimentCounts[sim.sentiment] !== undefined) {
        stats.sentimentCounts[sim.sentiment]++
      }
    })

    const platforms = Array.from(platformStats.values()).map(platform => {
      const shareOfVoice = platform.totalSimulations > 0
        ? (platform.mentions / platform.totalSimulations) * 100
        : 0
      const avgPosition = platform.positionCount > 0
        ? platform.positionSum / platform.positionCount
        : null
      const sentimentCounts = platform.sentimentCounts as Record<string, number>
      const sentimentTotal = Object.values(sentimentCounts).reduce((sum, value) => sum + value, 0)
      const sentimentScore = sentimentTotal > 0
        ? (sentimentCounts.positive / sentimentTotal) * 100
        : 0

      return {
        name: platform.name,
        totalSimulations: platform.totalSimulations,
        mentions: platform.mentions,
        shareOfVoice: Number(shareOfVoice.toFixed(1)),
        visibilityScore: Number(shareOfVoice.toFixed(1)),
        avgPosition: avgPosition ? Number(avgPosition.toFixed(1)) : null,
        firstPositionRate: platform.totalSimulations > 0
          ? Number(((platform.firstPositions / platform.totalSimulations) * 100).toFixed(1))
          : 0,
        sentimentScore: Number(sentimentScore.toFixed(1)),
      }
    }).sort((a, b) => b.shareOfVoice - a.shareOfVoice)

    res.json({ platforms })
  } catch (error) {
    next(error)
  }
})

// Get citations extracted from simulations
router.get('/company/:companyId/citations', async (req: AuthRequest, res, next) => {
  try {
    const { limit = 100 } = req.query
    const take = Math.min(Number(limit) || 100, 200)

    const simulations = await prisma.simulation.findMany({
      where: { companyId: req.params.companyId },
      include: { prompt: true },
      orderBy: { createdAt: 'desc' },
      take,
    })

    const answers = simulations.map(sim => {
      const responseMetadata = (sim.responseMetadata as any) || {}
      const citations = Array.isArray(responseMetadata.citations) && responseMetadata.citations.length > 0
        ? responseMetadata.citations
        : extractCitations(sim.responseText || '')
      const citationsPresent = responseMetadata.citationsPresent ?? citations.length > 0
      const citationsCount = responseMetadata.citationsCount ?? citations.length

      return {
        id: sim.id,
        createdAt: sim.createdAt,
        aiModel: sim.aiModel,
        aiProvider: sim.aiProvider,
        promptText: sim.prompt?.promptText || '',
        responseText: sim.responseText || '',
        citations,
        citationsPresent,
        citationsCount,
        retrievalMode: responseMetadata.retrievalMode || 'unknown',
        retrievalProvider: responseMetadata.retrievalProvider || 'unknown',
        mentionsCompany: sim.mentionsCompany,
        recommendationPosition: sim.recommendationPosition,
        sentiment: sim.sentiment,
      }
    })

    res.json({ answers })
  } catch (error) {
    next(error)
  }
})

// =====================
// GEO RANKING ENDPOINTS
// =====================

// Get all geo rankings for a company
router.get('/company/:companyId/geo-rankings', async (req: AuthRequest, res, next) => {
  try {
    const rankings = await geoRankingService.getGeoRankings(req.params.companyId)
    res.json({ rankings })
  } catch (error) {
    next(error)
  }
})

// Get geo ranking for a specific location
router.get('/company/:companyId/geo-rankings/:geo', async (req: AuthRequest, res, next) => {
  try {
    const ranking = await geoRankingService.getGeoRanking(
      req.params.companyId,
      req.params.geo
    )

    if (!ranking) {
      return res.status(404).json({ error: 'Geo ranking not found' })
    }

    res.json({ ranking })
  } catch (error) {
    next(error)
  }
})

// Analyze/refresh geo ranking for a specific location
router.post('/company/:companyId/geo-rankings/:geo/analyze', async (req: AuthRequest, res, next) => {
  try {
    const ranking = await geoRankingService.analyzeGeoRanking(
      req.params.companyId,
      req.params.geo
    )
    res.json({ ranking })
  } catch (error) {
    next(error)
  }
})

// Analyze multiple geos at once (batch analysis)
router.post('/company/:companyId/geo-rankings/analyze', async (req: AuthRequest, res, next) => {
  try {
    const { geos = ['global', 'AE', 'AE-Dubai'] } = req.body
    const summary = await geoRankingService.analyzeMultipleGeos(
      req.params.companyId,
      geos
    )
    res.json(summary)
  } catch (error) {
    next(error)
  }
})

// Get geo summary with all rankings
router.get('/company/:companyId/geo-summary', async (req: AuthRequest, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.companyId },
    })

    if (!company) {
      return res.status(404).json({ error: 'Company not found' })
    }

    const analyzedData = company.analyzedData as any
    const rankings = await geoRankingService.getGeoRankings(req.params.companyId)

    if (rankings.length === 0) {
      return res.json({
        company: company.name,
        industry: analyzedData?.industry || company.industry || 'General',
        geoRankings: [],
        topMarkets: [],
        overallRecommendations: ['Run geo analysis to see your rankings'],
        hasData: false,
      })
    }

    // Sort by rank to find top markets
    const topMarkets = [...rankings]
      .sort((a, b) => a.industryRank - b.industryRank)
      .slice(0, 3)
      .map(r => r.geoDisplayName)

    res.json({
      company: company.name,
      industry: analyzedData?.industry || company.industry || 'General',
      geoRankings: rankings,
      topMarkets,
      overallRecommendations: generateOverallRecommendations(rankings),
      hasData: true,
    })
  } catch (error) {
    next(error)
  }
})

// Helper function for generating recommendations
function generateOverallRecommendations(rankings: any[]): string[] {
  const recommendations: string[] = []

  if (rankings.length === 0) return ['Run geo analysis to see your rankings']

  const sorted = [...rankings].sort((a, b) => a.industryRank - b.industryRank)
  const best = sorted[0]
  const worst = sorted[sorted.length - 1]

  if (best && worst && best.geoDisplayName !== worst.geoDisplayName) {
    recommendations.push(
      `Focus on ${best.geoDisplayName} - your strongest market (#${best.industryRank})`
    )
    recommendations.push(
      `Improve presence in ${worst.geoDisplayName} (#${worst.industryRank}) to expand reach`
    )
  }

  const lowLocalRelevance = rankings.filter(
    r => r.visibilityBreakdown?.localRelevance < 50 && r.geoType !== 'GLOBAL'
  )
  if (lowLocalRelevance.length > 0) {
    recommendations.push(
      `Create location-specific pages for: ${lowLocalRelevance.map(r => r.geoDisplayName).join(', ')}`
    )
  }

  if (recommendations.length < 3) {
    recommendations.push('Publish geo-tagged content for each target market')
  }

  return recommendations.slice(0, 4)
}

function extractCitations(text: string): string[] {
  if (!text) return []
  const matches = text.match(/https?:\/\/[^\s)]+/g) || []
  const cleaned = matches.map(match => match.replace(/[.,;:!?)\]]+$/, ''))
  return Array.from(new Set(cleaned))
}

// =============================================================================
// MVP Summary Dashboard Endpoint
// =============================================================================
router.get('/company/:companyId/summary', async (req: AuthRequest, res, next) => {
  try {
    const { days = 30 } = req.query
    const companyId = req.params.companyId
    const periodDays = Number(days)

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - periodDays)

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const simulations = await prisma.simulation.findMany({
      where: {
        companyId,
        createdAt: { gte: startDate },
      },
      include: {
        prompt: {
          select: { id: true, promptText: true, topic: true, category: true, intent: true, tags: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const discoverySimulations = simulations.filter(isDiscoverySimulation)
    const sentimentSimulations = simulations.filter(isSentimentSimulation)

    // =========================================================================
    // Discovery Visibility Score (Spec-Compliant)
    // Brand-agnostic prompts ONLY — bucket-weighted
    // per_prompt_score = BUCKET_WEIGHTS[bucket] * avg_presence_quality
    // overall = 100 * sum(per_prompt_score) / sum(max_bucket_weight)
    // =========================================================================

    // Filter to brand-agnostic simulations only (brandAwareness = 'unknown')
    const brandAgnosticSims = simulations.filter(sim =>
      sim.prompt && isBrandAgnostic((sim.prompt as any).tags)
    )

    // Group brand-agnostic sims by prompt
    const visibilityPromptGroups = new Map<string, {
      bucket: string
      presenceScores: number[]
      presentCount: number
      totalCount: number
    }>()

    brandAgnosticSims.forEach(sim => {
      if (!sim.prompt) return
      const pid = sim.prompt.id
      if (!visibilityPromptGroups.has(pid)) {
        visibilityPromptGroups.set(pid, {
          bucket: sim.prompt.category || 'discovery',
          presenceScores: [],
          presentCount: 0,
          totalCount: 0,
        })
      }
      const group = visibilityPromptGroups.get(pid)!
      const quality = getPresenceQualityScore((sim as any).presenceQuality)
      group.presenceScores.push(quality)
      group.totalCount += 1
      if (sim.mentionsCompany) group.presentCount += 1
    })

    let weightedScoreSum = 0
    let maxWeightSum = 0
    let stabilityProbabilities: number[] = []

    visibilityPromptGroups.forEach((group) => {
      const avgQuality = group.presenceScores.length > 0
        ? group.presenceScores.reduce((a, b) => a + b, 0) / group.presenceScores.length
        : 0
      const weight = getBucketWeight(group.bucket)
      weightedScoreSum += weight * avgQuality
      maxWeightSum += weight

      // Stability: presence probability per prompt
      const presenceProb = group.totalCount > 0 ? group.presentCount / group.totalCount : 0
      stabilityProbabilities.push(presenceProb)
    })

    const discoveryVisibilityScore = maxWeightSum > 0
      ? Math.round((weightedScoreSum / maxWeightSum) * 100)
      : 0

    // Stability indicator
    const avgStability = stabilityProbabilities.length > 0
      ? stabilityProbabilities.reduce((a, b) => a + b, 0) / stabilityProbabilities.length
      : 0
    const stabilityLabel = getStabilityLabel(avgStability)
    const stabilityScore = Number(avgStability.toFixed(2))

    // Discovery-only sims for legacy metrics
    const discoverySims = discoverySimulations
    const totalSimulations = discoverySims.length

    // Legacy weighted visibility (discovery prompts only, for backwards compat)
    const weightedSum = discoverySims.reduce((sum, sim) => {
      return sum + ((sim as any).presenceWeight ?? (sim.mentionsCompany ? 40 : 0))
    }, 0)
    const maxPossibleScore = totalSimulations * 100
    const weightedVisibilityScore = maxPossibleScore > 0
      ? Math.round((weightedSum / maxPossibleScore) * 100)
      : 0

    // Presence quality breakdown
    const presenceBreakdown = {
      primary: discoverySims.filter(s => (s as any).presenceQuality === 'PRIMARY').length,
      secondary: discoverySims.filter(s => (s as any).presenceQuality === 'SECONDARY').length,
      mention: discoverySims.filter(s => (s as any).presenceQuality === 'MENTION').length,
      absent: discoverySims.filter(s => !(s as any).presenceQuality || (s as any).presenceQuality === 'ABSENT').length,
    }

    // Legacy metrics (discovery only for visibility/mentions)
    const companyMentions = discoverySims.filter(s => s.mentionsCompany).length
    const legacyShareOfVoice = totalSimulations > 0 ? (companyMentions / totalSimulations) * 100 : 0

    // First Choice Rate: number of prompts where company was #1 / total discovery+comparison prompts
    const discoveryAndComparisonSims = simulations.filter(sim =>
      isDiscoveryCategory(sim.prompt?.category) || isComparisonCategory(sim.prompt?.category)
    )
    const firstPositions = discoveryAndComparisonSims.filter(s => s.recommendationPosition === 1).length
    // Group by prompt and check if company got position 1 in at least one sim
    const dcPromptFirstChoice = new Map<string, boolean>()
    discoveryAndComparisonSims.forEach(sim => {
      if (!sim.prompt) return
      const pid = sim.prompt.id
      if (!dcPromptFirstChoice.has(pid)) dcPromptFirstChoice.set(pid, false)
      if (sim.recommendationPosition === 1) dcPromptFirstChoice.set(pid, true)
    })
    const dcTotalPrompts = dcPromptFirstChoice.size
    const dcFirstChoicePrompts = Array.from(dcPromptFirstChoice.values()).filter(Boolean).length

    // =========================================================================
    // Trust & Comparison Insights (Spec Sections 2-3)
    // =========================================================================
    // Trust sentiment distribution (trust_validation only — not comparison)
    const trustOnlySims = simulations.filter(sim => isTrustCategory(sim.prompt?.category))
    const trustFraming = {
      positive: trustOnlySims.filter(s => s.sentiment === 'positive').length,
      neutral: trustOnlySims.filter(s => s.sentiment === 'neutral' || !s.sentiment).length,
      negative: trustOnlySims.filter(s => s.sentiment === 'negative').length,
      total: trustOnlySims.length,
    }

    // Comparison outcomes (from comparison bucket prompts)
    const comparisonSims = simulations.filter(sim =>
      isComparisonCategory(sim.prompt?.category)
    )
    const comparisonOutcomes = { wins: 0, losses: 0, ties: 0, total: comparisonSims.length }
    comparisonSims.forEach(sim => {
      const pos = sim.recommendationPosition
      const quality = (sim as any).presenceQuality
      if (pos === 1 || (!pos && quality === 'PRIMARY')) comparisonOutcomes.wins += 1
      else if ((pos && pos > 1 && sim.mentionsCompany) || (!pos && sim.mentionsCompany && (quality === 'SECONDARY' || quality === 'MENTION'))) comparisonOutcomes.ties += 1
      else comparisonOutcomes.losses += 1
    })

    // Top competitors summary
    const competitorStats = new Map<string, { mentions: number; firstPositions: number; presenceScore: number }>()
    company.competitors.forEach(comp => {
      competitorStats.set(comp.name.toLowerCase(), { mentions: 0, firstPositions: 0, presenceScore: 0 })
    })

    discoverySims.forEach(sim => {
      const competitors = Array.isArray(sim.mentionsCompetitors) ? sim.mentionsCompetitors : []
      competitors.forEach((comp: any) => {
        if (!comp?.name || !comp?.mentioned) return
        const key = comp.name.toLowerCase()
        const stats = competitorStats.get(key)
        if (stats) {
          stats.mentions += 1
          if (comp.position === 1) stats.firstPositions += 1
          if (comp.position === 1) stats.presenceScore += 100
          else if (comp.position && comp.position <= 3) stats.presenceScore += 70
          else if (comp.mentioned) stats.presenceScore += 40
        }
      })
    })

    const topCompetitors = Array.from(competitorStats.entries())
      .map(([name, stats]) => ({
        name: company.competitors.find(c => c.name.toLowerCase() === name)?.name || name,
        mentions: stats.mentions,
        firstPositions: stats.firstPositions,
        shareOfVoice: totalSimulations > 0 ? (stats.mentions / totalSimulations) * 100 : 0,
        presenceScore: totalSimulations > 0 ? Math.round(stats.presenceScore / totalSimulations) : 0,
      }))
      .sort((a, b) => b.shareOfVoice - a.shareOfVoice)
      .slice(0, 5)

    // Prompt-level results overview
    const promptStats = new Map<string, {
      promptId: string
      promptText: string
      topic: string | null
      category: string | null
      intent: string | null
      totalRuns: number
      mentions: number
      primaryCount: number
      secondaryCount: number
      mentionCount: number
      absentCount: number
      positionSum: number
      positionCount: number
    }>()

    discoverySims.forEach(sim => {
      if (!sim.prompt) return
      const promptId = sim.prompt.id
      if (!promptStats.has(promptId)) {
        promptStats.set(promptId, {
          promptId,
          promptText: sim.prompt.promptText,
          topic: sim.prompt.topic,
          category: sim.prompt.category,
          intent: sim.prompt.intent,
          totalRuns: 0,
          mentions: 0,
          primaryCount: 0,
          secondaryCount: 0,
          mentionCount: 0,
          absentCount: 0,
          positionSum: 0,
          positionCount: 0,
        })
      }

      const stats = promptStats.get(promptId)!
      stats.totalRuns += 1

      if (sim.mentionsCompany) {
        stats.mentions += 1
        if (sim.recommendationPosition) {
          stats.positionSum += sim.recommendationPosition
          stats.positionCount += 1
        }
      }

      switch ((sim as any).presenceQuality) {
        case 'PRIMARY': stats.primaryCount += 1; break
        case 'SECONDARY': stats.secondaryCount += 1; break
        case 'MENTION': stats.mentionCount += 1; break
        default: stats.absentCount += 1
      }
    })

    const promptResults = Array.from(promptStats.values())
      .map(stats => ({
        ...stats,
        avgPosition: stats.positionCount > 0
          ? Number((stats.positionSum / stats.positionCount).toFixed(1))
          : null,
        visibilityScore: stats.totalRuns > 0
          ? Math.round((
              (stats.primaryCount * 100 + stats.secondaryCount * 70 + stats.mentionCount * 40) /
              (stats.totalRuns * 100)
            ) * 100)
          : 0,
        mentionRate: stats.totalRuns > 0
          ? Number(((stats.mentions / stats.totalRuns) * 100).toFixed(1))
          : 0,
      }))
      .sort((a, b) => b.visibilityScore - a.visibilityScore)

    res.json({
      company: { id: company.id, name: company.name },
      periodDays,
      totalSimulations,

      // Primary metric: Discovery Visibility Score (brand-agnostic only, spec-compliant)
      discoveryVisibilityScore,
      stabilityLabel,
      stabilityScore,

      // Legacy metrics (all prompts)
      weightedVisibilityScore,
      presenceBreakdown,
      legacyShareOfVoice: Number(legacyShareOfVoice.toFixed(1)),
      companyMentions,
      firstPositions,
      firstPositionRate: dcTotalPrompts > 0
        ? Number(((dcFirstChoicePrompts / dcTotalPrompts) * 100).toFixed(1))
        : 0,

      // Trust & Comparison insights
      trustFraming,
      comparisonOutcomes,

      // Competitors (capped at 5 per spec)
      topCompetitors: topCompetitors.slice(0, 5),
      totalCompetitors: company.competitors.length,

      promptResults: promptResults.slice(0, 10),
      totalPrompts: promptResults.length,
    })
  } catch (error) {
    next(error)
  }
})

// =============================================================================
// Prompt Detail Endpoint for Slide-Out Panel
// =============================================================================
router.get('/company/:companyId/prompts/:promptId/detail', async (req: AuthRequest, res, next) => {
  try {
    const { companyId, promptId } = req.params
    const { days = 30 } = req.query
    const periodDays = Number(days)

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - periodDays)

    const prompt = await prisma.prompt.findFirst({
      where: { id: promptId, companyId },
    })

    if (!prompt) {
      return res.status(404).json({ message: 'Prompt not found' })
    }

    const simulations = await prisma.simulation.findMany({
      where: {
        promptId,
        companyId,
        createdAt: { gte: startDate },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    })

    const totalRuns = simulations.length
    const presenceBreakdown = {
      primary: simulations.filter(s => (s as any).presenceQuality === 'PRIMARY').length,
      secondary: simulations.filter(s => (s as any).presenceQuality === 'SECONDARY').length,
      mention: simulations.filter(s => (s as any).presenceQuality === 'MENTION').length,
      absent: simulations.filter(s => !(s as any).presenceQuality || (s as any).presenceQuality === 'ABSENT').length,
    }

    const weightedSum = simulations.reduce((sum, sim) => {
      return sum + ((sim as any).presenceWeight ?? (sim.mentionsCompany ? 40 : 0))
    }, 0)
    const weightedVisibilityScore = totalRuns > 0
      ? Math.round((weightedSum / (totalRuns * 100)) * 100)
      : 0

    // Platform breakdown
    const platformStats = new Map<string, { runs: number; mentions: number; presenceScore: number }>()
    simulations.forEach(sim => {
      const platform = getPlatformLabel(sim.aiModel, sim.aiProvider)
      if (!platformStats.has(platform)) {
        platformStats.set(platform, { runs: 0, mentions: 0, presenceScore: 0 })
      }
      const stats = platformStats.get(platform)!
      stats.runs += 1
      if (sim.mentionsCompany) stats.mentions += 1
      stats.presenceScore += (sim as any).presenceWeight ?? (sim.mentionsCompany ? 40 : 0)
    })

    const platformBreakdown = Array.from(platformStats.entries())
      .map(([platform, stats]) => ({
        platform,
        runs: stats.runs,
        mentions: stats.mentions,
        mentionRate: stats.runs > 0 ? Number(((stats.mentions / stats.runs) * 100).toFixed(1)) : 0,
        presenceScore: stats.runs > 0 ? Math.round(stats.presenceScore / stats.runs) : 0,
      }))
      .sort((a, b) => b.presenceScore - a.presenceScore)

    // Top competitor mentions
    const competitorMentions = new Map<string, number>()
    simulations.forEach(sim => {
      const competitors = Array.isArray(sim.mentionsCompetitors) ? sim.mentionsCompetitors : []
      competitors.forEach((comp: any) => {
        if (!comp?.name || !comp?.mentioned) return
        competitorMentions.set(comp.name, (competitorMentions.get(comp.name) || 0) + 1)
      })
    })

    const topCompetitorMentions = Array.from(competitorMentions.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    // Recent simulations
    const recentSimulations = simulations.slice(0, 10).map(sim => ({
      id: sim.id,
      createdAt: sim.createdAt,
      aiModel: sim.aiModel,
      aiProvider: sim.aiProvider,
      platform: getPlatformLabel(sim.aiModel, sim.aiProvider),
      mentionsCompany: sim.mentionsCompany,
      recommendationPosition: sim.recommendationPosition,
      presenceQuality: (sim as any).presenceQuality,
      presenceWeight: (sim as any).presenceWeight,
      sentiment: sim.sentiment,
      responseText: sim.responseText,
      citations: (sim.responseMetadata as any)?.citations || [],
    }))

    res.json({
      prompt: {
        id: prompt.id,
        promptText: prompt.promptText,
        topic: prompt.topic,
        category: prompt.category,
        intent: prompt.intent,
        targetPersona: prompt.targetPersona,
        tags: prompt.tags,
      },
      periodDays,
      totalRuns,
      weightedVisibilityScore,
      presenceBreakdown,
      platformBreakdown,
      topCompetitorMentions,
      recentSimulations,
    })
  } catch (error) {
    next(error)
  }
})

export default router
