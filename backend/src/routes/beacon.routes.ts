import { Router, Response } from 'express'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import { getPlatformLabel } from '../lib/platforms'

const router = Router()
router.use(authenticate)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/** Parse shared query params: timeRange (days, default 30), model filter */
function parseFilters(query: any): { sinceDate: Date; modelFilter?: string } {
  const days = Math.min(Math.max(Number(query.timeRange) || 30, 1), 365)
  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  const modelFilter = typeof query.model === 'string' && query.model ? query.model : undefined
  return { sinceDate, modelFilter }
}

function buildSimWhere(companyId: string, sinceDate: Date, modelFilter?: string) {
  return {
    companyId,
    createdAt: { gte: sinceDate },
    ...(modelFilter ? { aiModel: modelFilter } : {}),
  }
}

const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

const PRESENCE_SCORE: Record<string, number> = {
  PRIMARY: 1.0,
  SECONDARY: 0.7,
  MENTION: 0.3,
  ABSENT: 0.0,
}

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/overview-kpis
// ---------------------------------------------------------------------------
router.get('/company/:companyId/overview-kpis', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)
    const where = buildSimWhere(companyId, sinceDate, modelFilter)

    const sims = await prisma.simulation.findMany({
      where,
      include: { prompt: { select: { category: true } } },
    })

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
    const totalDiscovery = discovery.length
    const mentioned = discovery.filter(s => s.mentionsCompany).length
    const visibilityRate = totalDiscovery > 0 ? (mentioned / totalDiscovery) * 100 : 0

    const firstPositions = discovery.filter(s => s.recommendationPosition === 1).length
    const firstChoiceRate = totalDiscovery > 0 ? (firstPositions / totalDiscovery) * 100 : 0

    // Average position (when mentioned)
    const withPos = discovery.filter(s => s.mentionsCompany && s.recommendationPosition != null)
    const avgPosition = withPos.length > 0
      ? withPos.reduce((sum, s) => sum + (s.recommendationPosition ?? 0), 0) / withPos.length
      : null

    // Sentiment from comparison + trust
    const sentimentSims = sims.filter(s => isComparison(s.prompt?.category) || isTrust(s.prompt?.category))
    const sentTotal = sentimentSims.length
    const positive = sentimentSims.filter(s => s.sentiment === 'positive').length
    const negative = sentimentSims.filter(s => s.sentiment === 'negative').length
    const sentimentScore = sentTotal > 0 ? ((positive - negative) / sentTotal) * 100 : 0

    // Citation count
    const citationCount = await prisma.citationSource.count({ where: { companyId } })

    res.json({
      visibilityRate: Number(visibilityRate.toFixed(1)),
      firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
      avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
      sentimentScore: Number(sentimentScore.toFixed(1)),
      citationCount,
      totalSimulations: totalDiscovery,
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/what-changed
// ---------------------------------------------------------------------------
router.get('/company/:companyId/what-changed', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)

    // Current period
    const currentWhere = buildSimWhere(companyId, sinceDate, modelFilter)
    const currentSims = await prisma.simulation.findMany({
      where: currentWhere,
      include: { prompt: { select: { category: true } } },
    })

    // Previous period (same duration, shifted back)
    const days = Math.max(Number(req.query.timeRange) || 30, 1)
    const prevEnd = sinceDate
    const prevStart = new Date(prevEnd.getTime() - days * 24 * 60 * 60 * 1000)
    const prevSims = await prisma.simulation.findMany({
      where: {
        companyId,
        createdAt: { gte: prevStart, lt: prevEnd },
        ...(modelFilter ? { aiModel: modelFilter } : {}),
      },
      include: { prompt: { select: { category: true } } },
    })

    const calcMetrics = (sims: typeof currentSims) => {
      const disc = sims.filter(s => isDiscovery(s.prompt?.category))
      const total = disc.length
      const mentioned = disc.filter(s => s.mentionsCompany).length
      const first = disc.filter(s => s.recommendationPosition === 1).length
      return {
        visibilityRate: total > 0 ? (mentioned / total) * 100 : 0,
        firstChoiceRate: total > 0 ? (first / total) * 100 : 0,
        total,
      }
    }

    const current = calcMetrics(currentSims)
    const previous = calcMetrics(prevSims)

    res.json({
      current: {
        visibilityRate: Number(current.visibilityRate.toFixed(1)),
        firstChoiceRate: Number(current.firstChoiceRate.toFixed(1)),
        totalSimulations: current.total,
      },
      previous: {
        visibilityRate: Number(previous.visibilityRate.toFixed(1)),
        firstChoiceRate: Number(previous.firstChoiceRate.toFixed(1)),
        totalSimulations: previous.total,
      },
      delta: {
        visibilityRate: Number((current.visibilityRate - previous.visibilityRate).toFixed(1)),
        firstChoiceRate: Number((current.firstChoiceRate - previous.firstChoiceRate).toFixed(1)),
      },
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/priority-alerts
// ---------------------------------------------------------------------------
router.get('/company/:companyId/priority-alerts', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params

    const alerts = await prisma.alert.findMany({
      where: { companyId, isDismissed: false },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    })

    res.json({ alerts })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/starred-prompts
// ---------------------------------------------------------------------------
router.get('/company/:companyId/starred-prompts', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)

    const prompts = await prisma.prompt.findMany({
      where: { companyId, starred: true, isActive: true },
      orderBy: { updatedAt: 'desc' },
    })

    // For each starred prompt, get latest simulation stats
    const results = await Promise.all(
      prompts.map(async (p) => {
        const sims = await prisma.simulation.findMany({
          where: {
            promptId: p.id,
            createdAt: { gte: sinceDate },
            ...(modelFilter ? { aiModel: modelFilter } : {}),
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        })
        const mentioned = sims.filter(s => s.mentionsCompany).length
        const visibilityRate = sims.length > 0 ? (mentioned / sims.length) * 100 : 0
        return {
          id: p.id,
          promptText: p.promptText,
          category: p.category,
          topic: p.topic,
          visibilityRate: Number(visibilityRate.toFixed(1)),
          totalRuns: sims.length,
          lastRun: sims[0]?.createdAt ?? null,
        }
      })
    )

    res.json({ starredPrompts: results })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/model-snapshot
// ---------------------------------------------------------------------------
router.get('/company/:companyId/model-snapshot', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)
    const where = buildSimWhere(companyId, sinceDate, modelFilter)

    const sims = await prisma.simulation.findMany({
      where,
      include: { prompt: { select: { category: true } } },
    })

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))

    // Group by model
    const byModel = new Map<string, { total: number; mentioned: number; first: number; model: string; provider: string }>()
    for (const sim of discovery) {
      const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
      if (!byModel.has(label)) {
        byModel.set(label, { total: 0, mentioned: 0, first: 0, model: sim.aiModel, provider: sim.aiProvider })
      }
      const m = byModel.get(label)!
      m.total++
      if (sim.mentionsCompany) m.mentioned++
      if (sim.recommendationPosition === 1) m.first++
    }

    const models = Array.from(byModel.entries()).map(([label, stats]) => ({
      label,
      model: stats.model,
      provider: stats.provider,
      visibilityRate: stats.total > 0 ? Number(((stats.mentioned / stats.total) * 100).toFixed(1)) : 0,
      firstChoiceRate: stats.total > 0 ? Number(((stats.first / stats.total) * 100).toFixed(1)) : 0,
      totalSimulations: stats.total,
    }))

    models.sort((a, b) => b.visibilityRate - a.visibilityRate)

    res.json({ models })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/top-action
// ---------------------------------------------------------------------------
router.get('/company/:companyId/top-action', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params

    const action = await prisma.action.findFirst({
      where: { companyId, status: 'open' },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    })

    res.json({ topAction: action })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/discovery
// ---------------------------------------------------------------------------
router.get('/company/:companyId/discovery', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)

    const sims = await prisma.simulation.findMany({
      where: {
        ...buildSimWhere(companyId, sinceDate, modelFilter),
      },
      include: { prompt: { select: { category: true, topic: true } } },
    })

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))

    // By topic
    const topicMap = new Map<string, { total: number; mentioned: number; first: number }>()
    for (const sim of discovery) {
      const topic = sim.prompt?.topic || 'General'
      if (!topicMap.has(topic)) topicMap.set(topic, { total: 0, mentioned: 0, first: 0 })
      const t = topicMap.get(topic)!
      t.total++
      if (sim.mentionsCompany) t.mentioned++
      if (sim.recommendationPosition === 1) t.first++
    }

    const topics = Array.from(topicMap.entries()).map(([topic, stats]) => ({
      topic,
      visibilityRate: stats.total > 0 ? Number(((stats.mentioned / stats.total) * 100).toFixed(1)) : 0,
      firstChoiceRate: stats.total > 0 ? Number(((stats.first / stats.total) * 100).toFixed(1)) : 0,
      totalSimulations: stats.total,
    })).sort((a, b) => b.visibilityRate - a.visibilityRate)

    // Presence quality breakdown
    const qualityBreakdown = { PRIMARY: 0, SECONDARY: 0, MENTION: 0, ABSENT: 0 }
    for (const sim of discovery) {
      const q = sim.presenceQuality || 'ABSENT'
      if (q in qualityBreakdown) (qualityBreakdown as any)[q]++
    }

    res.json({
      topics,
      qualityBreakdown,
      totalSimulations: discovery.length,
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/comparison
// ---------------------------------------------------------------------------
router.get('/company/:companyId/comparison', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)

    const [company, competitors, sims] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
      prisma.competitor.findMany({ where: { companyId }, select: { name: true, id: true } }),
      prisma.simulation.findMany({
        where: buildSimWhere(companyId, sinceDate, modelFilter),
        include: { prompt: { select: { category: true } } },
      }),
    ])

    if (!company) return res.status(404).json({ error: 'Company not found' })

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
    const totalSims = discovery.length

    // Build competitor stats
    const stats = new Map<string, { mentions: number; first: number; posSum: number; posCount: number }>()
    stats.set(company.name, { mentions: 0, first: 0, posSum: 0, posCount: 0 })
    competitors.forEach(c => stats.set(c.name, { mentions: 0, first: 0, posSum: 0, posCount: 0 }))

    for (const sim of discovery) {
      if (sim.mentionsCompany) {
        const s = stats.get(company.name)!
        s.mentions++
        if (sim.recommendationPosition === 1) s.first++
        if (sim.recommendationPosition != null) { s.posSum += sim.recommendationPosition; s.posCount++ }
      }
      const mc = sim.mentionsCompetitors as any[] | null
      if (Array.isArray(mc)) {
        for (const m of mc) {
          if (m?.mentioned && m?.name && stats.has(m.name)) {
            const s = stats.get(m.name)!
            s.mentions++
            if (m.position === 1) s.first++
            if (typeof m.position === 'number') { s.posSum += m.position; s.posCount++ }
          }
        }
      }
    }

    const rankings = Array.from(stats.entries()).map(([name, s]) => ({
      name,
      isYou: name === company.name,
      visibilityRate: totalSims > 0 ? Number(((s.mentions / totalSims) * 100).toFixed(1)) : 0,
      firstChoiceRate: totalSims > 0 ? Number(((s.first / totalSims) * 100).toFixed(1)) : 0,
      avgPosition: s.posCount > 0 ? Number((s.posSum / s.posCount).toFixed(1)) : null,
      mentions: s.mentions,
    })).sort((a, b) => b.visibilityRate - a.visibilityRate)

    rankings.forEach((r, i) => (r as any).rank = i + 1)

    res.json({ rankings, totalSimulations: totalSims })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/trust
// ---------------------------------------------------------------------------
router.get('/company/:companyId/trust', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { sinceDate, modelFilter } = parseFilters(req.query)

    const sims = await prisma.simulation.findMany({
      where: buildSimWhere(companyId, sinceDate, modelFilter),
      include: { prompt: { select: { category: true } } },
    })

    const trustSims = sims.filter(s => isTrust(s.prompt?.category))
    const compSims = sims.filter(s => isComparison(s.prompt?.category))
    const sentimentSims = [...trustSims, ...compSims]

    const total = sentimentSims.length
    const positive = sentimentSims.filter(s => s.sentiment === 'positive').length
    const negative = sentimentSims.filter(s => s.sentiment === 'negative').length
    const neutral = total - positive - negative

    // Presence quality for trust sims
    const qualityBreakdown = { PRIMARY: 0, SECONDARY: 0, MENTION: 0, ABSENT: 0 }
    for (const sim of trustSims) {
      const q = sim.presenceQuality || 'ABSENT'
      if (q in qualityBreakdown) (qualityBreakdown as any)[q]++
    }

    res.json({
      sentiment: {
        positive: total > 0 ? Number(((positive / total) * 100).toFixed(1)) : 0,
        neutral: total > 0 ? Number(((neutral / total) * 100).toFixed(1)) : 0,
        negative: total > 0 ? Number(((negative / total) * 100).toFixed(1)) : 0,
        total,
      },
      trustQuality: qualityBreakdown,
      trustSimulations: trustSims.length,
      comparisonSimulations: compSims.length,
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/summary
// ---------------------------------------------------------------------------
router.get('/company/:companyId/sources/summary', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params

    const sources = await prisma.citationSource.findMany({ where: { companyId } })

    const totalSources = sources.length
    const totalCitations = sources.reduce((sum, s) => sum + s.citationCount, 0)
    const byMediaType = { earned: 0, social: 0, owned: 0, paid: 0 }
    const byTrustTier = { TIER_1: 0, TIER_2: 0, TIER_3: 0 }
    const byMention = { mentioned: 0, undetected: 0, unchecked: 0 }

    for (const s of sources) {
      const mt = s.mediaType.toLowerCase() as keyof typeof byMediaType
      if (mt in byMediaType) byMediaType[mt]++
      if (s.trustTier in byTrustTier) (byTrustTier as any)[s.trustTier]++
      const ms = s.mentionStatus.toLowerCase() as string
      if (ms === 'mentioned') byMention.mentioned++
      else if (ms === 'undetected') byMention.undetected++
      else byMention.unchecked++
    }

    res.json({ totalSources, totalCitations, byMediaType, byTrustTier, byMention })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/gaps
// ---------------------------------------------------------------------------
router.get('/company/:companyId/sources/gaps', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params

    // Find sources cited by AI but where company is not mentioned
    const gaps = await prisma.citationSource.findMany({
      where: {
        companyId,
        mentionStatus: 'UNDETECTED',
        citationCount: { gte: 2 },
      },
      orderBy: { citationCount: 'desc' },
      take: 20,
    })

    res.json({
      gaps: gaps.map(g => ({
        id: g.id,
        url: g.url,
        domain: g.domain,
        pageTitle: g.pageTitle,
        mediaType: g.mediaType,
        trustTier: g.trustTier,
        citationCount: g.citationCount,
      })),
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/table
// ---------------------------------------------------------------------------
router.get('/company/:companyId/sources/table', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const limit = Math.min(Number(req.query.limit) || 50, 200)
    const offset = Math.max(Number(req.query.offset) || 0, 0)
    const mediaType = req.query.mediaType as string | undefined
    const trustTier = req.query.trustTier as string | undefined
    const sortBy = (req.query.sortBy as string) || 'citationCount'

    const where: any = { companyId }
    if (mediaType) where.mediaType = mediaType.toUpperCase()
    if (trustTier) where.trustTier = trustTier.toUpperCase()

    const orderBy: any = sortBy === 'share' ? { shareOfVoice: 'desc' } : { citationCount: 'desc' }

    const [sources, total] = await Promise.all([
      prisma.citationSource.findMany({ where, orderBy, skip: offset, take: limit }),
      prisma.citationSource.count({ where }),
    ])

    res.json({
      sources: sources.map((s, i) => ({
        rank: offset + i + 1,
        id: s.id,
        url: s.url,
        domain: s.domain,
        pageTitle: s.pageTitle,
        mediaType: s.mediaType,
        trustTier: s.trustTier,
        mentionStatus: s.mentionStatus,
        citationCount: s.citationCount,
        shareOfVoice: Number(s.shareOfVoice.toFixed(2)),
        weightedShare: Number(s.weightedShare.toFixed(2)),
        lastCitedAt: s.lastCitedAt,
      })),
      total,
      limit,
      offset,
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/actions
// ---------------------------------------------------------------------------
router.get('/company/:companyId/actions', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const status = (req.query.status as string) || 'open'

    const actions = await prisma.action.findMany({
      where: { companyId, ...(status !== 'all' ? { status } : {}) },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    })

    res.json({ actions })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// POST /beacon/company/:companyId/actions
// ---------------------------------------------------------------------------
router.post('/company/:companyId/actions', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { priority, title, reason, impactArea, evidenceType } = req.body

    if (!title || !reason) {
      return res.status(400).json({ error: 'title and reason are required' })
    }

    const action = await prisma.action.create({
      data: {
        companyId,
        priority: priority || 'MEDIUM',
        title,
        reason,
        impactArea: impactArea || 'general',
        evidenceType: evidenceType || 'manual',
      },
    })

    res.status(201).json({ action })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// PATCH /beacon/company/:companyId/actions/:actionId
// ---------------------------------------------------------------------------
router.patch('/company/:companyId/actions/:actionId', async (req: AuthRequest, res: Response) => {
  try {
    const { actionId } = req.params
    const { status, title, reason, priority } = req.body

    const data: any = {}
    if (status) {
      data.status = status
      if (status === 'completed') data.completedAt = new Date()
    }
    if (title) data.title = title
    if (reason) data.reason = reason
    if (priority) data.priority = priority

    const action = await prisma.action.update({
      where: { id: actionId },
      data,
    })

    res.json({ action })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// ---------------------------------------------------------------------------
// PATCH /beacon/prompts/:promptId/star
// ---------------------------------------------------------------------------
router.patch('/prompts/:promptId/star', async (req: AuthRequest, res: Response) => {
  try {
    const { promptId } = req.params
    const { starred } = req.body

    const prompt = await prisma.prompt.update({
      where: { id: promptId },
      data: { starred: typeof starred === 'boolean' ? starred : true },
    })

    res.json({ prompt: { id: prompt.id, starred: prompt.starred } })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router
