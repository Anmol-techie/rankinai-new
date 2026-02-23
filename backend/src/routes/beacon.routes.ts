import { Router, Response } from 'express'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import { validate } from '../middleware/validation.middleware'
import {
  CompanyIdParams,
  ActionIdParams,
  PromptIdParams,
  TimeRangeQuery,
  SourcesTableQuery,
  ActionsQuery,
  CreateActionBody,
  UpdateActionBody,
  StarPromptBody,
} from '../validators/beacon.validators'
import { getPlatformLabel } from '../lib/platforms'
import { cacheKey, cacheGet, cacheSet } from '../lib/cache'

const router = Router()
router.use(authenticate)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/** Parse validated query params into a since-date and optional model filter */
function parseFilters(query: { timeRange: string; model: string }): { sinceDate: Date; modelFilter?: string; days: number } {
  const days = query.timeRange === 'latest' ? 7 : Number(query.timeRange)
  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000)
  const modelFilter = query.model !== 'all' ? query.model : undefined
  return { sinceDate, modelFilter, days }
}

function buildSimWhere(companyId: string, sinceDate: Date, modelFilter?: string) {
  return {
    companyId,
    createdAt: { gte: sinceDate },
    ...(modelFilter ? { aiModel: modelFilter } : {}),
  }
}

/** Verify company exists; returns 404 if not found, null otherwise */
async function requireCompany(companyId: string, res: Response): Promise<boolean> {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })
  if (!company) {
    res.status(404).json({ error: 'Company not found', code: 'COMPANY_NOT_FOUND' })
    return false
  }
  return true
}

const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

/** Build a filter string for cache key partitioning */
function filterCacheKey(query: any): string {
  const range = query.timeRange || '30'
  const model = query.model || 'all'
  return `${range}:${model}`
}

/** Set cache-control header for cached responses */
function setCacheHeaders(res: Response, maxAgeSec: number) {
  res.set('Cache-Control', `private, max-age=${maxAgeSec}`)
}

const PRESENCE_SCORE: Record<string, number> = {
  PRIMARY: 1.0,
  SECONDARY: 0.7,
  MENTION: 0.3,
  ABSENT: 0.0,
}

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/overview-kpis
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/overview-kpis',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const ck = cacheKey('overview-kpis', companyId, filterCacheKey(req.query))
    const cached = await cacheGet(ck)
    if (cached) { setCacheHeaders(res, 300); return res.json(cached) }

    const { sinceDate, modelFilter } = parseFilters(req.query as any)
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

    const data = {
      visibilityRate: Number(visibilityRate.toFixed(1)),
      firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
      avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
      sentimentScore: Number(sentimentScore.toFixed(1)),
      citationCount,
      totalSimulations: totalDiscovery,
    }

    await cacheSet(ck, data, 300) // 5 minutes
    setCacheHeaders(res, 300)
    res.json(data)
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/what-changed
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/what-changed',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sinceDate, modelFilter, days } = parseFilters(req.query as any)

    // Current period
    const currentWhere = buildSimWhere(companyId, sinceDate, modelFilter)
    const currentSims = await prisma.simulation.findMany({
      where: currentWhere,
      include: { prompt: { select: { category: true } } },
    })

    // Previous period (same duration, shifted back)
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
      const mentionedCount = disc.filter(s => s.mentionsCompany).length
      const first = disc.filter(s => s.recommendationPosition === 1).length
      return {
        visibilityRate: total > 0 ? (mentionedCount / total) * 100 : 0,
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
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/priority-alerts
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/priority-alerts',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const alerts = await prisma.alert.findMany({
      where: { companyId, isDismissed: false },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    })

    res.json({ alerts })
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/starred-prompts
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/starred-prompts',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sinceDate, modelFilter } = parseFilters(req.query as any)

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
        const mentionedCount = sims.filter(s => s.mentionsCompany).length
        const visibilityRate = sims.length > 0 ? (mentionedCount / sims.length) * 100 : 0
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
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/model-snapshot
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/model-snapshot',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const ck = cacheKey('model-snapshot', companyId, filterCacheKey(req.query))
    const cached = await cacheGet(ck)
    if (cached) { setCacheHeaders(res, 300); return res.json(cached) }

    const { sinceDate, modelFilter } = parseFilters(req.query as any)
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

    const data = { models }
    await cacheSet(ck, data, 300) // 5 minutes
    setCacheHeaders(res, 300)
    res.json(data)
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/top-action
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/top-action',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const action = await prisma.action.findFirst({
      where: { companyId, status: 'open' },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    })

    res.json({ topAction: action })
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/discovery
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/discovery',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sinceDate, modelFilter } = parseFilters(req.query as any)

    const sims = await prisma.simulation.findMany({
      where: buildSimWhere(companyId, sinceDate, modelFilter),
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
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/comparison
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/comparison',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sinceDate, modelFilter } = parseFilters(req.query as any)

    const [company, competitors, sims] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
      prisma.competitor.findMany({ where: { companyId }, select: { name: true, id: true } }),
      prisma.simulation.findMany({
        where: buildSimWhere(companyId, sinceDate, modelFilter),
        include: { prompt: { select: { category: true } } },
      }),
    ])

    // company existence already checked by requireCompany above
    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
    const totalSims = discovery.length

    // Build competitor stats
    const stats = new Map<string, { mentions: number; first: number; posSum: number; posCount: number }>()
    stats.set(company!.name, { mentions: 0, first: 0, posSum: 0, posCount: 0 })
    competitors.forEach(c => stats.set(c.name, { mentions: 0, first: 0, posSum: 0, posCount: 0 }))

    for (const sim of discovery) {
      if (sim.mentionsCompany) {
        const s = stats.get(company!.name)!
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
      isYou: name === company!.name,
      visibilityRate: totalSims > 0 ? Number(((s.mentions / totalSims) * 100).toFixed(1)) : 0,
      firstChoiceRate: totalSims > 0 ? Number(((s.first / totalSims) * 100).toFixed(1)) : 0,
      avgPosition: s.posCount > 0 ? Number((s.posSum / s.posCount).toFixed(1)) : null,
      mentions: s.mentions,
    })).sort((a, b) => b.visibilityRate - a.visibilityRate)

    rankings.forEach((r, i) => (r as any).rank = i + 1)

    res.json({ rankings, totalSimulations: totalSims })
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/trust
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/trust',
  validate({ params: CompanyIdParams, query: TimeRangeQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sinceDate, modelFilter } = parseFilters(req.query as any)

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
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/summary
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/summary',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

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
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/gaps
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/gaps',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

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
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/table
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/table',
  validate({ params: CompanyIdParams, query: SourcesTableQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { limit, offset, mediaType, trustTier, sortBy } = req.query as any

    const ck = cacheKey('sources-table', companyId, `${limit}:${offset}:${mediaType || ''}:${trustTier || ''}:${sortBy}`)
    const cached = await cacheGet(ck)
    if (cached) { setCacheHeaders(res, 600); return res.json(cached) }

    const where: any = { companyId }
    if (mediaType) where.mediaType = mediaType.toUpperCase()
    if (trustTier) where.trustTier = trustTier.toUpperCase()

    const orderBy: any = sortBy === 'share' ? { shareOfVoice: 'desc' } : { citationCount: 'desc' }

    const [sources, total] = await Promise.all([
      prisma.citationSource.findMany({ where, orderBy, skip: offset, take: limit }),
      prisma.citationSource.count({ where }),
    ])

    const data = {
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
    }

    await cacheSet(ck, data, 600) // 10 minutes
    setCacheHeaders(res, 600)
    res.json(data)
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/actions
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/actions',
  validate({ params: CompanyIdParams, query: ActionsQuery }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { status } = req.query as any

    const actions = await prisma.action.findMany({
      where: { companyId, ...(status !== 'all' ? { status } : {}) },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    })

    res.json({ actions })
  },
)

// ---------------------------------------------------------------------------
// POST /beacon/company/:companyId/actions
// ---------------------------------------------------------------------------
router.post(
  '/company/:companyId/actions',
  validate({ params: CompanyIdParams, body: CreateActionBody }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { priority, title, reason, impactArea, evidenceType } = req.body

    const action = await prisma.action.create({
      data: {
        companyId,
        priority,
        title,
        reason,
        impactArea,
        evidenceType,
      },
    })

    res.status(201).json({ action })
  },
)

// ---------------------------------------------------------------------------
// PATCH /beacon/company/:companyId/actions/:actionId
// ---------------------------------------------------------------------------
router.patch(
  '/company/:companyId/actions/:actionId',
  validate({ params: ActionIdParams, body: UpdateActionBody }),
  async (req: AuthRequest, res: Response) => {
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
  },
)

// ---------------------------------------------------------------------------
// PATCH /beacon/prompts/:promptId/star
// ---------------------------------------------------------------------------
router.patch(
  '/prompts/:promptId/star',
  validate({ params: PromptIdParams, body: StarPromptBody }),
  async (req: AuthRequest, res: Response) => {
    const { promptId } = req.params
    const { starred } = req.body

    const prompt = await prisma.prompt.update({
      where: { id: promptId },
      data: { starred },
    })

    res.json({ prompt: { id: prompt.id, starred: prompt.starred } })
  },
)

export default router
