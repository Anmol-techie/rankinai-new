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
    ...(modelFilter ? { aiProvider: modelFilter } : {}),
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

/** Sort model labels: ChatGPT first, Gemini second, Perplexity third */
function modelSortOrder(name: string): number {
  const n = name.toLowerCase()
  if (n.includes('gpt') || n.includes('chatgpt') || n.includes('openai')) return 0
  if (n.includes('gemini') || n.includes('google')) return 1
  if (n.includes('perplexity') || n.includes('sonar')) return 2
  return 3
}

const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

/** Extract inline citations from markdown response text (e.g. [domain](url) patterns) */
function extractCitationsFromText(text: string, model?: string): { source: string; url: string; quote: string; model?: string }[] {
  if (!text) return []
  const citations: { source: string; url: string; quote: string; model?: string }[] = []
  const seen = new Set<string>()
  // Match markdown links: [text](url)
  const linkRegex = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g
  let match
  while ((match = linkRegex.exec(text)) !== null) {
    const [, linkText, url] = match
    try {
      const domain = new URL(url).hostname.replace('www.', '')
      const key = domain + url
      if (seen.has(key)) continue
      seen.add(key)
      // Get surrounding context as quote (50 chars before, 100 after)
      const start = Math.max(0, match.index - 50)
      const end = Math.min(text.length, match.index + match[0].length + 100)
      const quote = text.slice(start, end).replace(/\n/g, ' ').trim()
      citations.push({ source: domain, url, quote, model })
    } catch { /* ignore bad URLs */ }
  }
  // Also match bare parenthetical citations like (domain.com)
  const parenRegex = /\(([a-z0-9][-a-z0-9]*\.[a-z]{2,}(?:\.[a-z]{2,})?)\)/gi
  while ((match = parenRegex.exec(text)) !== null) {
    const domain = match[1]
    if (seen.has(domain)) continue
    seen.add(domain)
    const start = Math.max(0, match.index - 80)
    const end = Math.min(text.length, match.index + match[0].length + 20)
    const quote = text.slice(start, end).replace(/\n/g, ' ').trim()
    citations.push({ source: domain, url: `https://${domain}`, quote, model })
  }
  return citations
}

/** Extract all competitors mentioned in a set of simulations */
function extractAllCompetitors(sims: any[], knownCompetitors: string[]): { name: string; mentionCount: number; positions: number[] }[] {
  const stats = new Map<string, { count: number; positions: number[] }>()
  for (const sim of sims) {
    const mc = sim.mentionsCompetitors as any[] | null
    if (!Array.isArray(mc)) continue
    for (const m of mc) {
      if (!m?.name) continue
      if (!stats.has(m.name)) stats.set(m.name, { count: 0, positions: [] })
      const s = stats.get(m.name)!
      if (m.mentioned) s.count++
      if (typeof m.position === 'number') s.positions.push(m.position)
    }
  }
  // Also check response text for known competitors not in mentionsCompetitors
  for (const sim of sims) {
    const text = (sim.responseText || '').toLowerCase()
    if (!text) continue
    for (const name of knownCompetitors) {
      if (stats.has(name)) continue
      if (text.includes(name.toLowerCase())) {
        stats.set(name, { count: 1, positions: [] })
      }
    }
  }
  return Array.from(stats.entries())
    .map(([name, s]) => ({ name, mentionCount: s.count, positions: s.positions }))
    .sort((a, b) => b.mentionCount - a.mentionCount)
}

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

    // Sentiment from comparison + trust (only count sims that HAVE sentiment data)
    const sentimentSims = sims.filter(s => (isComparison(s.prompt?.category) || isTrust(s.prompt?.category)) && s.sentiment != null)
    const sentTotal = sentimentSims.length
    const positive = sentimentSims.filter(s => s.sentiment === 'positive').length
    const negative = sentimentSims.filter(s => s.sentiment === 'negative').length
    const sentimentScore = sentTotal > 0 ? ((positive - negative) / sentTotal) * 100 : 0

    // Share of Voice (weighted presence across discovery sims)
    const totalPresenceWeight = discovery.reduce((sum, s) => sum + (Number(s.presenceWeight) || 0), 0)
    const maxPossibleWeight = totalDiscovery * 100 // 100 = max presenceWeight (PRIMARY)
    const shareOfVoice = maxPossibleWeight > 0 ? (totalPresenceWeight / maxPossibleWeight) * 100 : 0

    // Citation count (kept for backward compat)
    const citationCount = await prisma.citationSource.count({ where: { companyId } })

    const data = {
      visibilityRate: Number(visibilityRate.toFixed(1)),
      firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
      avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
      sentimentScore: Number(sentimentScore.toFixed(1)),
      shareOfVoice: Number(shareOfVoice.toFixed(1)),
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
        ...(modelFilter ? { aiProvider: modelFilter } : {}),
      },
      include: { prompt: { select: { category: true } } },
    })

    const calcMetrics = (sims: typeof currentSims) => {
      const disc = sims.filter(s => isDiscovery(s.prompt?.category))
      const total = disc.length
      const mentionedCount = disc.filter(s => s.mentionsCompany).length
      const first = disc.filter(s => s.recommendationPosition === 1).length

      // Share of Voice (weighted presence)
      const totalPresenceWeight = disc.reduce((sum, s) => sum + (Number(s.presenceWeight) || 0), 0)
      const maxPossibleWeight = total * 100
      const shareOfVoice = maxPossibleWeight > 0 ? (totalPresenceWeight / maxPossibleWeight) * 100 : 0

      // Trust/Sentiment score
      const sentSims = sims.filter(s => (isComparison(s.prompt?.category) || isTrust(s.prompt?.category)) && s.sentiment != null)
      const sentTotal = sentSims.length
      const pos = sentSims.filter(s => s.sentiment === 'positive').length
      const neg = sentSims.filter(s => s.sentiment === 'negative').length
      const sentimentScore = sentTotal > 0 ? ((pos - neg) / sentTotal) * 100 : 0

      return {
        visibilityRate: total > 0 ? (mentionedCount / total) * 100 : 0,
        firstChoiceRate: total > 0 ? (first / total) * 100 : 0,
        shareOfVoice,
        sentimentScore,
        total,
      }
    }

    const current = calcMetrics(currentSims)
    const previous = calcMetrics(prevSims)

    res.json({
      current: {
        visibilityRate: Number(current.visibilityRate.toFixed(1)),
        firstChoiceRate: Number(current.firstChoiceRate.toFixed(1)),
        shareOfVoice: Number(current.shareOfVoice.toFixed(1)),
        sentimentScore: Number(current.sentimentScore.toFixed(1)),
        totalSimulations: current.total,
      },
      previous: {
        visibilityRate: Number(previous.visibilityRate.toFixed(1)),
        firstChoiceRate: Number(previous.firstChoiceRate.toFixed(1)),
        shareOfVoice: Number(previous.shareOfVoice.toFixed(1)),
        sentimentScore: Number(previous.sentimentScore.toFixed(1)),
        totalSimulations: previous.total,
      },
      delta: {
        visibilityRate: Number((current.visibilityRate - previous.visibilityRate).toFixed(1)),
        firstChoiceRate: Number((current.firstChoiceRate - previous.firstChoiceRate).toFixed(1)),
        shareOfVoice: Number((current.shareOfVoice - previous.shareOfVoice).toFixed(1)),
        sentimentScore: Number((current.sentimentScore - previous.sentimentScore).toFixed(1)),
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

    // Pull from Alert table
    const alerts = await prisma.alert.findMany({
      where: { companyId, isDismissed: false },
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    })

    // Also pull HIGH priority open actions as alerts
    const highActions = await prisma.action.findMany({
      where: { companyId, status: 'open', priority: 'HIGH' },
      orderBy: { createdAt: 'desc' },
      take: 5,
    })

    // Convert actions to alert-like format
    const actionAlerts = highActions.map(a => ({
      id: a.id,
      companyId: a.companyId,
      type: 'action',
      severity: 'HIGH',
      title: a.title,
      reason: a.reason,
      isDismissed: false,
      createdAt: a.createdAt,
      impactArea: a.impactArea,
      priority: a.priority,
    }))

    res.json({ alerts: [...alerts, ...actionAlerts] })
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
            ...(modelFilter ? { aiProvider: modelFilter } : {}),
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
      include: {
        prompt: { select: { id: true, promptText: true, category: true, topic: true, starred: true } },
      },
    })

    // Also fetch citations for these simulations
    const simIds = sims.map(s => s.id)
    const citations = simIds.length > 0 ? await prisma.citation.findMany({
      where: { simulationId: { in: simIds } },
      include: { citationSource: { select: { url: true, domain: true, pageTitle: true } } },
    }) : []
    const citationsBySimId = new Map<string, typeof citations>()
    for (const c of citations) {
      if (!citationsBySimId.has(c.simulationId)) citationsBySimId.set(c.simulationId, [])
      citationsBySimId.get(c.simulationId)!.push(c)
    }

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))

    // By topic (kept for summary)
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

    // Per-prompt rows with full details
    const promptMap = new Map<string, {
      promptId: string; promptText: string; topic: string; starred: boolean;
      sims: typeof discovery
    }>()
    for (const sim of discovery) {
      const pid = sim.prompt?.id || sim.promptId
      if (!promptMap.has(pid)) {
        promptMap.set(pid, {
          promptId: pid,
          promptText: sim.prompt?.promptText || '',
          topic: sim.prompt?.topic || 'General',
          starred: sim.prompt?.starred ?? false,
          sims: [],
        })
      }
      promptMap.get(pid)!.sims.push(sim)
    }

    const prompts = Array.from(promptMap.values()).map(p => {
      const total = p.sims.length
      const mentioned = p.sims.filter(s => s.mentionsCompany).length
      const first = p.sims.filter(s => s.recommendationPosition === 1).length
      const withPos = p.sims.filter(s => s.mentionsCompany && s.recommendationPosition != null)
      const avgPosition = withPos.length > 0
        ? Number((withPos.reduce((sum, s) => sum + s.recommendationPosition!, 0) / withPos.length).toFixed(1))
        : null

      // Model-by-model results — merge best metadata across sims per model
      const modelMap = new Map<string, { model: string; mentioned: boolean; rank: number | null; snippet: string; competitors: { name: string; position: number | null }[] }>()
      for (const sim of p.sims) {
        const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
        const existing = modelMap.get(label)

        // Extract competitors mentioned in this specific sim
        const mc = sim.mentionsCompetitors as any[] | null
        const simCompetitors = Array.isArray(mc)
          ? mc.filter((m: any) => m?.mentioned && m?.name).map((m: any) => ({
              name: m.name,
              position: typeof m.position === 'number' ? m.position : null,
            })).sort((a: any, b: any) => (a.position ?? 99) - (b.position ?? 99))
          : []

        if (!existing) {
          modelMap.set(label, {
            model: label,
            mentioned: sim.mentionsCompany,
            rank: sim.recommendationPosition,
            snippet: sim.responseText || '',
            competitors: simCompetitors,
          })
        } else {
          // Merge: keep the best values from both
          const bestMentioned = existing.mentioned || sim.mentionsCompany
          const bestRank = sim.mentionsCompany && sim.recommendationPosition != null
            ? (existing.rank != null ? Math.min(existing.rank, sim.recommendationPosition) : sim.recommendationPosition)
            : existing.rank
          const bestSnippet = (sim.responseText || '').length > existing.snippet.length
            ? sim.responseText || ''
            : existing.snippet
          const bestCompetitors = simCompetitors.length > existing.competitors.length
            ? simCompetitors
            : existing.competitors

          modelMap.set(label, {
            model: label,
            mentioned: bestMentioned,
            rank: bestRank,
            snippet: bestSnippet,
            competitors: bestCompetitors,
          })
        }
      }

      // Response snippets — full text per model for detailed view
      const responseSnippets = p.sims
        .filter(s => s.responseText)
        .map(s => {
          const mc = s.mentionsCompetitors as any[] | null
          const competitorNames = Array.isArray(mc) ? mc.filter((m: any) => m?.mentioned).map((m: any) => m.name) : []
          return {
            model: getPlatformLabel(s.aiModel, s.aiProvider),
            text: s.responseText || '',
            competitorNames,
            yourPosition: s.recommendationPosition,
            mentioned: s.mentionsCompany,
          }
        })

      // Competitor context from mentionsCompetitors
      const competitorStats = new Map<string, { mentioned: number; rank: number | null }>()
      for (const sim of p.sims) {
        const mc = sim.mentionsCompetitors as any[] | null
        if (!Array.isArray(mc)) continue
        for (const m of mc) {
          if (!m?.name) continue
          if (!competitorStats.has(m.name)) competitorStats.set(m.name, { mentioned: 0, rank: null })
          const cs = competitorStats.get(m.name)!
          if (m.mentioned) cs.mentioned++
          if (typeof m.position === 'number' && (cs.rank === null || m.position < cs.rank)) cs.rank = m.position
        }
      }
      const competitorContext = Array.from(competitorStats.entries())
        .map(([name, stats]) => ({ competitor: name, rank: stats.rank, mentioned: stats.mentioned > 0 }))
        .sort((a, b) => {
          // Mentioned first, then by rank ascending
          if (b.mentioned !== a.mentioned) return (b.mentioned ? 1 : 0) - (a.mentioned ? 1 : 0)
          if (a.rank !== null && b.rank !== null) return a.rank - b.rank
          return a.rank !== null ? -1 : 1
        })

      // Citations — from DB first, then fallback to text extraction
      const promptCitations: Array<{ source: string; url?: string; quote: string; model?: string }> = []
      for (const sim of p.sims) {
        const simCitations = citationsBySimId.get(sim.id) || []
        if (simCitations.length > 0) {
          for (const c of simCitations) {
            promptCitations.push({
              source: c.citationSource?.domain || c.citationSource?.pageTitle || 'Unknown',
              url: c.citationSource?.url || c.url || undefined,
              quote: c.title || '',
              model: getPlatformLabel(sim.aiModel, sim.aiProvider),
            })
          }
        } else {
          // Fallback: extract from response text
          const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
          promptCitations.push(...extractCitationsFromText(sim.responseText || '', label))
        }
      }

      return {
        promptId: p.promptId,
        promptText: p.promptText,
        topic: p.topic,
        starred: (p as any).starred ?? false,
        visibilityRate: total > 0 ? Number(((mentioned / total) * 100).toFixed(1)) : 0,
        firstChoiceRate: total > 0 ? Number(((first / total) * 100).toFixed(1)) : 0,
        avgPosition,
        totalRuns: total,
        modelResults: Array.from(modelMap.values()).sort((a, b) => modelSortOrder(a.model) - modelSortOrder(b.model)),
        responseSnippets: responseSnippets.sort((a: any, b: any) => modelSortOrder(a.model) - modelSortOrder(b.model)),
        competitorContext,
        citations: promptCitations,
      }
    }).sort((a, b) => b.visibilityRate - a.visibilityRate)

    res.json({
      topics,
      prompts,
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
        include: { prompt: { select: { id: true, promptText: true, category: true, starred: true } } },
      }),
    ])

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
    const totalSims = discovery.length

    // Build competitor stats (rankings summary)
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

    // Per-prompt comparison rows
    const compSims = sims.filter(s => isComparison(s.prompt?.category))
    const compPromptMap = new Map<string, { promptId: string; promptText: string; starred: boolean; sims: typeof compSims }>()
    for (const sim of compSims) {
      const pid = sim.prompt?.id || sim.promptId
      if (!compPromptMap.has(pid)) {
        compPromptMap.set(pid, { promptId: pid, promptText: sim.prompt?.promptText || '', starred: sim.prompt?.starred ?? false, sims: [] })
      }
      compPromptMap.get(pid)!.sims.push(sim)
    }

    const prompts = Array.from(compPromptMap.values()).map(p => {
      const total = p.sims.length
      const yourMentioned = p.sims.filter(s => s.mentionsCompany).length

      // Per-model outcomes
      const modelComparisons = p.sims.map(sim => {
        const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
        const mc = sim.mentionsCompetitors as any[] | null
        const topComp = Array.isArray(mc) ? mc.filter((m: any) => m?.mentioned).sort((a: any, b: any) => (a.position ?? 99) - (b.position ?? 99))[0] : null
        let outcome: 'win' | 'loss' | 'tie' = 'tie'
        if (sim.mentionsCompany && sim.recommendationPosition != null) {
          if (!topComp || !topComp.position || sim.recommendationPosition < topComp.position) outcome = 'win'
          else if (topComp.position < sim.recommendationPosition) outcome = 'loss'
        } else if (!sim.mentionsCompany && topComp?.mentioned) {
          outcome = 'loss'
        }
        // Build outcome reason
        const ad = (sim.analysisData as any) || {}
        let outcomeReason = ad.outcomeReason || null
        if (!outcomeReason) {
          // Generate reason from data
          if (outcome === 'win') {
            outcomeReason = sim.recommendationPosition === 1
              ? `Ranked #1${topComp?.name ? ` ahead of ${topComp.name} at #${topComp.position}` : ''}`
              : `Positioned above all competitors`
          } else if (outcome === 'loss' && !sim.mentionsCompany) {
            outcomeReason = `Not mentioned${topComp?.name ? ` while ${topComp.name} was recommended` : ''}`
          } else if (outcome === 'loss') {
            outcomeReason = `Ranked #${sim.recommendationPosition || '?'}${topComp?.name ? ` while ${topComp.name} ranked #${topComp.position}` : ''}`
          } else {
            outcomeReason = `Evenly matched${topComp?.name ? ` with ${topComp.name}` : ''}`
          }
        }

        return {
          model: label,
          outcome,
          outcomeReason,
          featureBreakdown: Array.isArray(ad.featureBreakdown) ? ad.featureBreakdown : [],
          comparisonTone: ad.comparisonTone || null,
          snippet: sim.responseText || '',
          yourPosition: sim.recommendationPosition,
          topCompetitor: topComp?.name || null,
          topCompetitorPosition: topComp?.position || null,
        }
      })

      const wins = modelComparisons.filter(m => m.outcome === 'win').length
      const losses = modelComparisons.filter(m => m.outcome === 'loss').length
      const ties = total - wins - losses
      const overallOutcome = wins > losses ? 'win' : losses > wins ? 'loss' : 'tie'

      // Top competitor in this prompt
      const compMentions = new Map<string, number>()
      for (const sim of p.sims) {
        const mc = sim.mentionsCompetitors as any[] | null
        if (!Array.isArray(mc)) continue
        for (const m of mc) {
          if (m?.mentioned && m?.name) compMentions.set(m.name, (compMentions.get(m.name) || 0) + 1)
        }
      }
      const topCompetitor = Array.from(compMentions.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'

      // Extract citations from all model responses
      const citations: any[] = []
      for (const sim of p.sims) {
        const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
        citations.push(...extractCitationsFromText(sim.responseText || '', label))
      }

      // Extract all competitors mentioned
      const allCompetitors = extractAllCompetitors(p.sims, competitors.map(c => c.name))

      // Generate suggested action
      let suggestedAction: string | null = null
      if (overallOutcome === 'loss') {
        suggestedAction = `Strengthen your positioning against ${topCompetitor}. Ensure your unique differentiators (pricing, certifications, community) are prominently featured in your content and PR.`
      } else if (overallOutcome === 'tie') {
        suggestedAction = `Create more differentiated content highlighting what makes your brand unique compared to ${topCompetitor}. Focus on specific strengths like instructor quality, class variety, or community.`
      }

      return {
        promptId: p.promptId,
        promptText: p.promptText,
        starred: (p as any).starred ?? false,
        topCompetitor,
        outcome: overallOutcome,
        wins, losses, ties, total,
        winRate: total > 0 ? Number(((wins / total) * 100).toFixed(0)) : 0,
        outcomeReason: modelComparisons.find(m => m.outcome === overallOutcome)?.outcomeReason
          || (overallOutcome === 'win' ? `Won ${wins} of ${total} model comparisons`
            : overallOutcome === 'loss' ? `Lost ${losses} of ${total} model comparisons`
            : `Tied across ${total} model comparisons`),
        modelComparisons: modelComparisons
          .sort((a, b) => modelSortOrder(a.model) - modelSortOrder(b.model))
          .map(m => ({ model: m.model, outcome: m.outcome, outcomeReason: m.outcomeReason, featureBreakdown: m.featureBreakdown, comparisonTone: m.comparisonTone, snippet: m.snippet })),
        citations,
        competitors: allCompetitors,
        suggestedAction,
      }
    })

    res.json({ rankings, prompts, totalSimulations: totalSims })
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
      include: { prompt: { select: { id: true, promptText: true, category: true, starred: true } } },
    })

    const trustSims = sims.filter(s => isTrust(s.prompt?.category))
    const compSims = sims.filter(s => isComparison(s.prompt?.category))
        const allSentimentSims = [...trustSims, ...compSims]
    const sentimentSims = allSentimentSims.filter(s => s.sentiment != null)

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

    // Per-prompt trust rows
    const promptMap = new Map<string, { promptId: string; promptText: string; starred: boolean; sims: typeof trustSims }>()
    for (const sim of trustSims) {
      const pid = sim.prompt?.id || sim.promptId
      if (!promptMap.has(pid)) {
        promptMap.set(pid, { promptId: pid, promptText: sim.prompt?.promptText || '', starred: sim.prompt?.starred ?? false, sims: [] })
      }
      promptMap.get(pid)!.sims.push(sim)
    }

    const prompts = Array.from(promptMap.values()).map(p => {
      const pos = p.sims.filter(s => s.sentiment === 'positive').length
      const neg = p.sims.filter(s => s.sentiment === 'negative').length
      const neu = p.sims.length - pos - neg
      // Determine overall sentiment:
      // - If any negative exists and neg >= pos → negative
      // - If positive exists and pos >= neg → positive (positive wins ties with neutral when no negatives)
      // - Otherwise → neutral
      const sentiment = neg > 0 && neg >= pos ? 'negative'
        : pos > 0 && pos >= neg ? 'positive'
        : 'neutral'
      const riskLevel = neg > 0 ? 'high' : neu > pos ? 'medium' : 'low'

      const modelTrustOutputs = p.sims.map(sim => ({
        model: getPlatformLabel(sim.aiModel, sim.aiProvider),
        sentiment: (sim.sentiment || 'neutral') as string,
        snippet: sim.responseText || '',
      }))

      // Extract sentiment highlights per category
      const extractHighlights = (sentimentFilter: string) => p.sims
        .filter(s => s.sentiment === sentimentFilter)
        .flatMap(s => {
          const ad = (s.analysisData as any) || {}
          const evidence = Array.isArray(ad.sentimentEvidence) ? ad.sentimentEvidence : []
          if (evidence.length > 0) return evidence.filter((e: any) => typeof e === 'string' && e.trim())
          const eq = ad.evidenceQuotes
          if (eq?.company && Array.isArray(eq.company) && eq.company.length > 0) return eq.company
          return []
        })
        .filter((v: string, i: number, arr: string[]) => arr.indexOf(v) === i)

      const negativeHighlights = extractHighlights('negative')
      const positiveHighlights = extractHighlights('positive')
      const neutralHighlights = extractHighlights('neutral')

      // Explain why neutral was assigned
      let neutralReason: string | null = null
      if (sentiment === 'neutral') {
        if (pos > 0 && neg > 0) {
          neutralReason = `Mixed signals: ${pos} model(s) positive, ${neg} negative — no clear dominant sentiment.`
        } else if (pos === 0 && neg === 0) {
          neutralReason = `No explicit trust or reputation language detected — factual/descriptive tone only.`
        } else {
          neutralReason = `Balanced portrayal without strong trust endorsement or warning.`
        }
      }

      // Extract citations from all model responses
      const citations: any[] = []
      for (const sim of p.sims) {
        const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
        citations.push(...extractCitationsFromText(sim.responseText || '', label))
      }

      // Generate suggested fix
      let suggestedFix: string | null = null
      if (neg > 0) {
        suggestedFix = `Address negative sentiment by improving the areas highlighted above. Consider publishing positive testimonials, case studies, and press coverage to counteract negative perceptions.`
      } else if (neu > pos) {
        suggestedFix = `Boost brand advocacy by encouraging customer reviews and creating more distinctive content that highlights your unique value proposition.`
      }

      // Competitor context from mentionsCompetitors
      const competitorStats = new Map<string, { mentioned: number; rank: number | null }>()
      for (const sim of p.sims) {
        const mc = sim.mentionsCompetitors as any[] | null
        if (!Array.isArray(mc)) continue
        for (const m of mc) {
          if (!m?.name) continue
          if (!competitorStats.has(m.name)) competitorStats.set(m.name, { mentioned: 0, rank: null })
          const cs = competitorStats.get(m.name)!
          if (m.mentioned) cs.mentioned++
          if (typeof m.position === 'number' && (cs.rank === null || m.position < cs.rank)) cs.rank = m.position
        }
      }
      const competitorContext = Array.from(competitorStats.entries())
        .map(([name, stats]) => ({ competitor: name, rank: stats.rank, mentioned: stats.mentioned > 0 }))
        .filter(c => c.mentioned)
        .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))

      return {
        promptId: p.promptId,
        promptText: p.promptText,
        starred: p.starred ?? false,
        sentiment,
        riskLevel,
        positive: pos, negative: neg, neutral: neu, total: p.sims.length,
        competitorContext,
        modelsAffected: neg > 0 ? modelTrustOutputs.filter(m => m.sentiment === 'negative').map(m => m.model) : [],
        modelTrustOutputs: modelTrustOutputs.sort((a, b) => {
          // ChatGPT/GPT first, then Gemini, then others
          const order = (name: string) => {
            const n = name.toLowerCase()
            if (n.includes('gpt') || n.includes('chatgpt') || n.includes('openai')) return 0
            if (n.includes('gemini') || n.includes('google')) return 1
            if (n.includes('perplexity') || n.includes('sonar')) return 2
            return 3
          }
          return order(a.model) - order(b.model)
        }),
        negativeHighlights,
        positiveHighlights,
        neutralHighlights,
        neutralReason,
        primaryIssueTag: neg > 0 ? 'Reputation Risk' : neu > pos ? 'Low Differentiation' : 'Brand Advocacy',
        citations,
        suggestedFix,
      }
    })

    res.json({
      sentiment: {
        positive: total > 0 ? Number(((positive / total) * 100).toFixed(1)) : 0,
        neutral: total > 0 ? Number(((neutral / total) * 100).toFixed(1)) : 0,
        negative: total > 0 ? Number(((negative / total) * 100).toFixed(1)) : 0,
        total,
      },
      prompts,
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
// GET /beacon/company/:companyId/competitor-prompts?name=...
// Returns prompts where a specific competitor is mentioned
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/competitor-prompts',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    const competitorName = (req.query.name as string || '').trim()
    if (!competitorName) return res.status(400).json({ error: 'name query param required' })

    const sims = await prisma.simulation.findMany({
      where: { companyId },
      include: { prompt: { select: { id: true, promptText: true, category: true } } },
    })

    // Find prompts where this competitor is mentioned in mentionsCompetitors JSON
    const nameLower = competitorName.toLowerCase()
    const promptMap = new Map<string, { promptId: string; promptText: string; category: string; models: Set<string> }>()

    for (const sim of sims) {
      const mc = sim.mentionsCompetitors as any[] || []
      const found = mc.some((m: any) => m?.name?.toLowerCase() === nameLower && m.mentioned)
      // Also fallback to text search
      const inText = !found && (sim.responseText || '').toLowerCase().includes(nameLower)
      if (found || inText) {
        const pid = sim.prompt?.id || sim.promptId
        if (!promptMap.has(pid)) {
          promptMap.set(pid, {
            promptId: pid,
            promptText: sim.prompt?.promptText || '',
            category: sim.prompt?.category || 'discovery',
            models: new Set(),
          })
        }
        promptMap.get(pid)!.models.add(sim.aiProvider)
      }
    }

    const prompts = Array.from(promptMap.values()).map(p => ({
      promptId: p.promptId,
      promptText: p.promptText,
      category: p.category,
      models: Array.from(p.models),
    }))

    res.json({ competitorName, prompts, total: prompts.length })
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
// POST /beacon/company/:companyId/actions/generate
// Analyze simulation data and create prioritized action items
// ---------------------------------------------------------------------------
router.post(
  '/company/:companyId/actions/generate',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params

    // Gather simulation data
    const simulations = await prisma.simulation.findMany({
      where: { companyId },
      include: { prompt: { select: { promptText: true, category: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    if (simulations.length === 0) {
      return res.json({ actions: [], message: 'No simulation data to analyze.' })
    }

    // Delete old open actions before regenerating
    await prisma.action.deleteMany({
      where: { companyId, status: 'open' },
    })

    const actions: Array<{ priority: string; title: string; reason: string; impactArea: string; evidenceType: string; metadata?: any }> = []

    // 1. Discovery: find prompts where brand is NOT mentioned
    const discoveryMisses = simulations.filter(
      s => s.prompt.category === 'discovery' && !s.mentionsCompany
    )
    const discoveryTotal = simulations.filter(s => s.prompt.category === 'discovery').length
    const discoveryMissRate = discoveryTotal > 0 ? discoveryMisses.length / discoveryTotal : 0

    if (discoveryMissRate > 0.5) {
      actions.push({
        priority: 'HIGH',
        title: 'Low discovery visibility — brand missing from most AI responses',
        reason: `Your brand is absent from ${Math.round(discoveryMissRate * 100)}% of discovery prompts. AI models don't mention you when users ask generic questions in your category. Focus on building authoritative content, getting listed on review sites, and strengthening your web presence with structured data.`,
        impactArea: 'visibility',
        evidenceType: 'simulation',
      })
    } else if (discoveryMissRate > 0.3) {
      actions.push({
        priority: 'MEDIUM',
        title: 'Improve discovery coverage — brand missing from some AI responses',
        reason: `Your brand is absent from ${Math.round(discoveryMissRate * 100)}% of discovery prompts. Consider improving content depth and third-party mentions to increase AI visibility.`,
        impactArea: 'visibility',
        evidenceType: 'simulation',
      })
    }

    // 2. Identify specific prompts where brand is never mentioned
    const promptGroups = new Map<string, { text: string; mentioned: number; total: number }>()
    simulations.filter(s => s.prompt.category === 'discovery').forEach(s => {
      const key = s.promptId
      if (!promptGroups.has(key)) promptGroups.set(key, { text: s.prompt.promptText, mentioned: 0, total: 0 })
      const g = promptGroups.get(key)!
      g.total++
      if (s.mentionsCompany) g.mentioned++
    })
    const neverMentionedEntries = Array.from(promptGroups.entries()).filter(([, g]) => g.mentioned === 0)
    if (neverMentionedEntries.length > 0) {
      const examples = neverMentionedEntries.slice(0, 3).map(([, g]) => `"${g.text.slice(0, 60)}..."`).join(', ')
      actions.push({
        priority: 'HIGH',
        title: `${neverMentionedEntries.length} discovery prompt(s) with zero brand mentions`,
        reason: `These prompts never surface your brand: ${examples}. Create targeted content that directly addresses these queries. Ensure your website and third-party profiles cover these topics.`,
        impactArea: 'visibility',
        evidenceType: 'simulation',
        metadata: {
          affectedPrompts: neverMentionedEntries.map(([id, g]) => ({ id, text: g.text, detail: 'Not mentioned by any model' })),
        },
      })
    }

    // 3. Comparison: find prompts where we lose on ANY model (not just overall)
    const comparisonSims = simulations.filter(s => s.prompt.category === 'comparison')
    // Group sims by promptId, check per-model outcomes
    const compPromptMap = new Map<string, typeof comparisonSims>()
    comparisonSims.forEach(s => {
      if (!compPromptMap.has(s.promptId)) compPromptMap.set(s.promptId, [])
      compPromptMap.get(s.promptId)!.push(s)
    })
    // For each prompt, find which competitors beat us on which models
    const promptLossDetails: Array<{ promptId: string; promptText: string; lostModels: string[]; lostToCompetitors: string[] }> = []
    compPromptMap.forEach((sims, promptId) => {
      const lostModels: string[] = []
      const lostTo = new Set<string>()
      sims.forEach(s => {
        const outcome = (s.analysisData as any)?.comparisonOutcome
        if (outcome === 'loss') {
          lostModels.push(s.aiProvider)
          const comps = Array.isArray(s.mentionsCompetitors) ? s.mentionsCompetitors as any[] : []
          comps.filter((c: any) => c.mentioned).forEach((c: any) => lostTo.add(c.name))
        }
      })
      if (lostModels.length > 0) {
        promptLossDetails.push({ promptId, promptText: sims[0].prompt.promptText, lostModels, lostToCompetitors: Array.from(lostTo) })
      }
    })
    const totalLossSims = comparisonSims.filter(s => (s.analysisData as any)?.comparisonOutcome === 'loss').length
    if (promptLossDetails.length > 0) {
      // Find the top threat competitor across all loss sims
      const lossCompetitors = new Map<string, { count: number; promptIds: string[] }>()
      promptLossDetails.forEach(p => {
        p.lostToCompetitors.forEach(comp => {
          if (!lossCompetitors.has(comp)) lossCompetitors.set(comp, { count: 0, promptIds: [] })
          const entry = lossCompetitors.get(comp)!
          entry.count++
          entry.promptIds.push(p.promptId)
        })
      })
      const topThreat = Array.from(lossCompetitors.entries()).sort((a, b) => b[1].count - a[1].count)[0]
      actions.push({
        priority: 'HIGH',
        title: `Losing head-to-head comparisons${topThreat ? ` — ${topThreat[0]} is a top threat` : ''}`,
        reason: `You lost ${totalLossSims} out of ${comparisonSims.length} comparison simulations across ${promptLossDetails.length} prompts.${topThreat ? ` ${topThreat[0]} beats you in ${topThreat[1].count} prompts.` : ''} Strengthen your unique differentiators, publish comparison content, and improve review volume.`,
        impactArea: 'visibility',
        evidenceType: 'simulation',
        metadata: {
          affectedPrompts: promptLossDetails.map(p => ({ id: p.promptId, text: p.promptText, lostModels: p.lostModels, lostTo: p.lostToCompetitors })),
          topThreat: topThreat ? { name: topThreat[0], promptCount: topThreat[1].count, promptIds: topThreat[1].promptIds } : null,
          models: Array.from(new Set(promptLossDetails.flatMap(p => p.lostModels))),
        },
      })
    }

    // 4. Trust: find negative sentiment prompts (count unique prompts, not sims)
    const trustSims = simulations.filter(s => s.prompt.category === 'trust_validation')
    const negativeSentiment = trustSims.filter(s => s.sentiment === 'negative')
    // Group by prompt to get details
    const negPromptMap = new Map<string, { text: string; models: string[] }>()
    negativeSentiment.forEach(s => {
      if (!negPromptMap.has(s.promptId)) negPromptMap.set(s.promptId, { text: s.prompt.promptText, models: [] })
      negPromptMap.get(s.promptId)!.models.push(s.aiProvider)
    })
    if (negPromptMap.size > 0) {
      actions.push({
        priority: 'HIGH',
        title: `Negative brand sentiment detected in ${negPromptMap.size} trust prompt(s)`,
        reason: `AI models are expressing concerns or negative sentiment about your brand. Review the specific responses, address any misinformation, and proactively publish positive testimonials and case studies.`,
        impactArea: 'sentiment',
        evidenceType: 'simulation',
        metadata: {
          affectedPrompts: Array.from(negPromptMap.entries()).map(([id, d]) => ({ id, text: d.text, detail: `Negative on: ${d.models.join(', ')}`, lostModels: d.models })),
          models: Array.from(new Set(negativeSentiment.map(s => s.aiProvider))),
        },
      })
    }

    // 5. Citation gaps — low citation count
    const citationCount = await prisma.citation.count({ where: { simulation: { companyId } } })
    const uniqueDomains = await prisma.citationSource.count({ where: { companyId } })
    if (uniqueDomains < 10) {
      actions.push({
        priority: 'MEDIUM',
        title: 'Expand citation sources — low domain diversity',
        reason: `Only ${uniqueDomains} unique domains cite your brand. AI models rely on diverse sources for recommendations. Get featured on industry blogs, review sites, directories, and media outlets to broaden your citation footprint.`,
        impactArea: 'citations',
        evidenceType: 'citation',
      })
    }

    // 6. Position improvement — average rank > 3
    const ranked = simulations.filter(s => s.recommendationPosition !== null && s.recommendationPosition > 0)
    const avgPos = ranked.length > 0 ? ranked.reduce((sum, s) => sum + s.recommendationPosition!, 0) / ranked.length : 0
    if (avgPos > 3 && ranked.length > 0) {
      actions.push({
        priority: 'MEDIUM',
        title: 'Improve average recommendation position',
        reason: `Your average position is #${avgPos.toFixed(1)} across ${ranked.length} ranked appearances. Aim for top 3 by strengthening your primary differentiators, improving review ratings, and creating content that directly answers common AI queries.`,
        impactArea: 'visibility',
        evidenceType: 'simulation',
      })
    }

    // 7. Model-specific gaps
    const modelPerf = new Map<string, { mentioned: number; total: number }>()
    simulations.filter(s => s.prompt.category === 'discovery').forEach(s => {
      const provider = s.aiProvider
      if (!modelPerf.has(provider)) modelPerf.set(provider, { mentioned: 0, total: 0 })
      const m = modelPerf.get(provider)!
      m.total++
      if (s.mentionsCompany) m.mentioned++
    })
    modelPerf.forEach((perf, provider) => {
      const rate = perf.total > 0 ? perf.mentioned / perf.total : 0
      if (rate < 0.2 && perf.total >= 3) {
        actions.push({
          priority: 'MEDIUM',
          title: `Low visibility on ${provider} — only ${Math.round(rate * 100)}% mention rate`,
          reason: `${provider} mentions your brand in only ${perf.mentioned} of ${perf.total} discovery prompts. Different AI models weigh different signals — check which sources ${provider} prioritizes and optimize accordingly.`,
          impactArea: 'visibility',
          evidenceType: 'simulation',
        })
      }
    })

    // Ensure at least one action
    if (actions.length === 0) {
      actions.push({
        priority: 'LOW',
        title: 'Maintain current performance — you are doing well',
        reason: 'Your brand has solid visibility, positive sentiment, and healthy citation coverage. Continue monitoring and keep publishing quality content to maintain your position.',
        impactArea: 'general',
        evidenceType: 'manual',
      })
    }

    // Bulk create
    const created = await Promise.all(
      actions.map(a =>
        prisma.action.create({
          data: { companyId, ...a },
        })
      )
    )

    res.json({ actions: created, generated: created.length })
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

    // Enforce max 3 starred prompts per company
    if (starred) {
      const existing = await prisma.prompt.findUnique({ where: { id: promptId } })
      if (!existing) return res.status(404).json({ message: 'Prompt not found' })
      const starredCount = await prisma.prompt.count({
        where: { companyId: existing.companyId, starred: true, id: { not: promptId } },
      })
      if (starredCount >= 3) {
        return res.status(400).json({ message: 'Maximum 3 starred prompts allowed. Unstar one first.' })
      }
    }

    const prompt = await prisma.prompt.update({
      where: { id: promptId },
      data: { starred },
    })

    res.json({ prompt: { id: prompt.id, starred: prompt.starred } })
  },
)

// ---------------------------------------------------------------------------
// POST /beacon/company/:companyId/regenerate-prompts
// Regenerate prompts for a specific bucket (discovery|comparison|trust_validation)
// ---------------------------------------------------------------------------
router.post(
  '/company/:companyId/regenerate-prompts',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    const { bucket } = req.body || {}

    if (!bucket || !['discovery', 'comparison', 'trust_validation'].includes(bucket)) {
      return res.status(400).json({ message: 'bucket must be one of: discovery, comparison, trust_validation' })
    }

    if (!(await requireCompany(companyId, res))) return

    try {
      const promptService = (await import('../services/prompt.service')).default
      const prompts = await promptService.regenerateBucketPrompts(companyId, bucket)

      // Auto-trigger simulations for the newly generated prompts
      let runId: string | null = null
      try {
        const simService = (await import('../services/simulation.service')).default

        // Determine models
        const models: string[] = []
        const openaiModel = process.env.OPENAI_MODEL || (process.env.OPENAI_API_KEY ? 'gpt-4.1-2025-04-14' : undefined)
        if (openaiModel) models.push(openaiModel)
        const geminiModel = process.env.GEMINI_MODEL || (process.env.GEMINI_API_KEY ? 'gemini-2.5-pro' : undefined)
        if (geminiModel) models.push(geminiModel)
        const perplexityModel = process.env.PERPLEXITY_MODEL || (process.env.PERPLEXITY_API_KEY ? 'sonar-pro' : undefined)
        if (perplexityModel) models.push(perplexityModel)

        if (models.length > 0 && prompts.length > 0) {
          // Fetch the newly created prompt IDs from DB (since createMany doesn't return IDs)
          const dbPrompts = await prisma.prompt.findMany({
            where: { companyId, category: bucket, isActive: true },
            select: { id: true },
          })
          const promptIds = dbPrompts.map(p => p.id)
          const totalTasks = promptIds.length * models.length
          const run = await prisma.simulationRun.create({
            data: {
              companyId,
              status: 'RUNNING',
              models,
              totalPrompts: promptIds.length,
              totalTasks,
              startedAt: new Date(),
            },
          })
          runId = run.id
          // Run in background — only for the new bucket prompts
          simService.runBatchSimulationForPrompts(companyId, promptIds, models, run.id).catch(console.error)
        }
      } catch (simErr: any) {
        console.error('Auto-simulation trigger error:', simErr)
      }

      res.json({
        success: true, bucket, count: prompts.length,
        prompts: prompts.map(p => ({ text: p.text, bucket: p.bucket })),
        simulationStarted: !!runId, runId,
      })
    } catch (err: any) {
      console.error('Regenerate prompts error:', err)
      res.status(500).json({ message: err.message || 'Failed to regenerate prompts' })
    }
  },
)

// ---------------------------------------------------------------------------
// POST /beacon/prompts/:promptId/reanalyze
// Re-run Stage 2 analysis on all simulations for this prompt
// ---------------------------------------------------------------------------
router.post(
  '/prompts/:promptId/reanalyze',
  validate({ params: PromptIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { promptId } = req.params

    const prompt = await prisma.prompt.findUnique({ where: { id: promptId } })
    if (!prompt) return res.status(404).json({ message: 'Prompt not found' })

    try {
      const { SimulationService } = await import('../services/simulation.service')
      const simService = new SimulationService()
      const result = await simService.reAnalyzePrompt(promptId)
      res.json({ success: true, ...result })
    } catch (err: any) {
      console.error('Re-analysis error:', err)
      res.status(500).json({ message: err.message || 'Re-analysis failed' })
    }
  },
)

// ===========================================================================
// SOURCES V2 — Redesigned for Answer Engine Optimization
// ===========================================================================

import { getTrustTierWeight, TrustTier } from '../config/domain-authority'

const TRUST_WEIGHTS: Record<string, number> = { TIER_1: 3, TIER_2: 2, TIER_3: 1 }

interface SourceV2Row {
  id: string
  url: string
  domain: string
  pageTitle: string | null
  mediaType: string
  trustTier: string
  mentionStatus: string
  citationCount: number
  citationPower: number
  aiImpact: number
  brandWinRate: number
  competitorWinRate: number
  modelReach: { provider: string; model: string; count: number }[]
  competitorsOnSource: number
  topCompetitors: string[]
  promptReach: number
  totalPrompts: number
  actionPriority: string
  lastCitedAt: Date | null
}

async function computeSourcesV2(companyId: string): Promise<{
  sources: SourceV2Row[]
  totalPrompts: number
  totalProviders: number
}> {
  // 1. Get all citation sources
  const citationSources = await prisma.citationSource.findMany({ where: { companyId } })
  if (citationSources.length === 0) return { sources: [], totalPrompts: 0, totalProviders: 0 }

  // 2. Get all citations with simulation data
  const citations = await prisma.citation.findMany({
    where: { citationSource: { companyId } },
    select: {
      citationSourceId: true,
      simulation: {
        select: {
          id: true,
          promptId: true,
          aiProvider: true,
          aiModel: true,
          mentionsCompany: true,
          mentionsCompetitors: true,
        },
      },
    },
  })

  // 3. Get total prompts and providers for the company
  const [promptCount, providerResult] = await Promise.all([
    prisma.prompt.count({ where: { companyId, isActive: true } }),
    prisma.simulation.findMany({
      where: { companyId },
      select: { aiProvider: true },
      distinct: ['aiProvider'],
    }),
  ])
  const totalPrompts = promptCount || 1
  const totalProviders = providerResult.length || 1

  // 4. Group citations by source
  const sourceData = new Map<string, {
    simulations: Map<string, {
      promptId: string
      aiProvider: string
      aiModel: string
      mentionsCompany: boolean
      mentionsCompetitors: any
    }>
    providers: Map<string, Map<string, number>> // provider -> model -> count
    prompts: Set<string>
  }>()

  for (const c of citations) {
    const sid = c.citationSourceId
    if (!sourceData.has(sid)) {
      sourceData.set(sid, { simulations: new Map(), providers: new Map(), prompts: new Set() })
    }
    const data = sourceData.get(sid)!
    const sim = c.simulation

    // Deduplicate by simulation id
    if (!data.simulations.has(sim.id)) {
      data.simulations.set(sim.id, {
        promptId: sim.promptId,
        aiProvider: sim.aiProvider,
        aiModel: sim.aiModel,
        mentionsCompany: sim.mentionsCompany,
        mentionsCompetitors: sim.mentionsCompetitors,
      })
    }

    data.prompts.add(sim.promptId)

    if (!data.providers.has(sim.aiProvider)) {
      data.providers.set(sim.aiProvider, new Map())
    }
    const modelMap = data.providers.get(sim.aiProvider)!
    modelMap.set(sim.aiModel, (modelMap.get(sim.aiModel) || 0) + 1)
  }

  // 5. Compute metrics per source
  const results: SourceV2Row[] = citationSources.map(src => {
    const data = sourceData.get(src.id)
    const sims = data ? Array.from(data.simulations.values()) : []
    const promptCount = data?.prompts.size || 0
    const providerCount = data?.providers.size || 0

    // Citation Power
    const promptReach = promptCount / totalPrompts
    const modelDiversity = providerCount / totalProviders
    const trustNorm = (TRUST_WEIGHTS[src.trustTier] || 1) / 3
    const citationPower = Math.round((promptReach * 0.4 + modelDiversity * 0.35 + trustNorm * 0.25) * 1000) / 10

    // AI Impact
    const totalSims = sims.length || 1
    const brandMentions = sims.filter(s => s.mentionsCompany).length
    const competitorMentions = sims.filter(s => {
      const mc = s.mentionsCompetitors as any[] | null
      return mc && Array.isArray(mc) && mc.some((m: any) => m?.mentioned)
    }).length
    const brandWinRate = Math.round((brandMentions / totalSims) * 1000) / 10
    const competitorWinRate = Math.round((competitorMentions / totalSims) * 1000) / 10
    const aiImpact = Math.round((brandWinRate - competitorWinRate) * 10) / 10

    // Model Reach
    const modelReach: { provider: string; model: string; count: number }[] = []
    if (data) {
      for (const [provider, models] of data.providers) {
        for (const [model, count] of models) {
          modelReach.push({ provider, model, count })
        }
      }
    }
    modelReach.sort((a, b) => b.count - a.count)

    // Competitor analysis
    const competitorCounts = new Map<string, number>()
    for (const sim of sims) {
      const mc = sim.mentionsCompetitors as any[] | null
      if (mc && Array.isArray(mc)) {
        for (const m of mc) {
          if (m?.mentioned && m?.name) {
            competitorCounts.set(m.name, (competitorCounts.get(m.name) || 0) + 1)
          }
        }
      }
    }
    const topCompetitors = Array.from(competitorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name)

    // Action Priority
    const isMissing = src.mentionStatus !== 'MENTIONED'
    let actionPriority = 'low'
    if (citationPower >= 50 && aiImpact < 0 && isMissing) actionPriority = 'critical'
    else if (citationPower >= 30 && (isMissing || aiImpact < 0)) actionPriority = 'high'
    else if (citationPower >= 15 && isMissing) actionPriority = 'medium'

    return {
      id: src.id,
      url: src.url,
      domain: src.domain,
      pageTitle: src.pageTitle,
      mediaType: src.mediaType,
      trustTier: src.trustTier,
      mentionStatus: src.mentionStatus,
      citationCount: src.citationCount,
      citationPower,
      aiImpact,
      brandWinRate,
      competitorWinRate,
      modelReach,
      competitorsOnSource: competitorCounts.size,
      topCompetitors,
      promptReach: promptCount,
      totalPrompts,
      actionPriority,
      lastCitedAt: src.lastCitedAt,
    }
  })

  return { sources: results, totalPrompts, totalProviders }
}

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/v2/summary
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/v2/summary',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sources, totalPrompts, totalProviders } = await computeSourcesV2(companyId)

    const totalSources = sources.length
    const coveredSources = sources.filter(s => s.mentionStatus === 'MENTIONED').length
    const coveragePercent = totalSources > 0
      ? Math.round((coveredSources / totalSources) * 1000) / 10
      : 0

    // Competitor gaps: sources NOT mentioned but competitors are winning
    const gapSources = sources
      .filter(s => s.mentionStatus !== 'MENTIONED' && s.competitorsOnSource > 0)
      .sort((a, b) => b.citationPower - a.citationPower)

    // Avg source authority
    const mentionedSources = sources.filter(s => s.mentionStatus === 'MENTIONED')
    const competitorSources = sources.filter(s => s.competitorsOnSource > 0)
    const avgYours = mentionedSources.length > 0
      ? Math.round(mentionedSources.reduce((sum, s) => sum + (TRUST_WEIGHTS[s.trustTier] || 1), 0) / mentionedSources.length * 10) / 10
      : 0
    const avgCompetitors = competitorSources.length > 0
      ? Math.round(competitorSources.reduce((sum, s) => sum + (TRUST_WEIGHTS[s.trustTier] || 1), 0) / competitorSources.length * 10) / 10
      : 0

    res.json({
      citationFootprint: { totalSources, totalModels: totalProviders, totalPrompts },
      brandCoverage: { coveredSources, totalCitedSources: totalSources, coveragePercent },
      competitorGap: {
        count: gapSources.length,
        topGaps: gapSources.slice(0, 5).map(s => ({
          domain: s.domain,
          citationPower: s.citationPower,
        })),
      },
      avgSourceAuthority: { yours: avgYours, competitors: avgCompetitors },
    })
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/v2/table
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/v2/table',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const limit = Math.min(Number(req.query.limit) || 100, 200)
    const offset = Number(req.query.offset) || 0
    const sortBy = (req.query.sortBy as string) || 'citationPower'
    const mediaType = req.query.mediaType as string | undefined

    const { sources, totalPrompts, totalProviders } = await computeSourcesV2(companyId)

    let filtered = sources
    if (mediaType) {
      filtered = filtered.filter(s => s.mediaType.toLowerCase() === mediaType.toLowerCase())
    }

    // Sort
    if (sortBy === 'aiImpact') {
      filtered.sort((a, b) => b.aiImpact - a.aiImpact)
    } else if (sortBy === 'citationCount') {
      filtered.sort((a, b) => b.citationCount - a.citationCount)
    } else {
      filtered.sort((a, b) => b.citationPower - a.citationPower)
    }

    const total = filtered.length
    const page = filtered.slice(offset, offset + limit)

    res.json({ sources: page, total })
  },
)

// ---------------------------------------------------------------------------
// GET /beacon/company/:companyId/sources/v2/gaps
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/v2/gaps',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    const { companyId } = req.params
    if (!(await requireCompany(companyId, res))) return

    const { sources } = await computeSourcesV2(companyId)

    const gaps = sources
      .filter(s => s.mentionStatus !== 'MENTIONED' && (s.competitorsOnSource > 0 || s.citationPower >= 10))
      .sort((a, b) => b.citationPower - a.citationPower)
      .slice(0, 30)
      .map(s => ({
        id: s.id,
        url: s.url,
        domain: s.domain,
        pageTitle: s.pageTitle,
        mediaType: s.mediaType,
        trustTier: s.trustTier,
        citationPower: s.citationPower,
        aiImpact: s.aiImpact,
        topCompetitors: s.topCompetitors,
        modelReach: s.modelReach,
        promptReach: s.promptReach,
        totalPrompts: s.totalPrompts,
        competitorsOnSource: s.competitorsOnSource,
        actionPriority: s.actionPriority,
      }))

    res.json({ gaps })
  },
)

// ---------------------------------------------------------------------------
// V2 Source → Prompts (which prompts cite this source)
// ---------------------------------------------------------------------------
router.get(
  '/company/:companyId/sources/v2/:sourceId/prompts',
  async (req, res) => {
    const { companyId, sourceId } = req.params

    const citations = await prisma.citation.findMany({
      where: {
        citationSourceId: sourceId,
        simulation: { companyId },
      },
      include: {
        simulation: {
          include: {
            prompt: {
              select: {
                id: true,
                promptText: true,
                category: true,
              },
            },
          },
        },
      },
    })

    // Group by prompt, collect models & win info
    const promptMap = new Map<string, {
      promptId: string
      promptText: string
      category: string | null
      models: string[]
      brandWon: number
      total: number
    }>()

    for (const c of citations) {
      const sim = c.simulation
      const p = sim.prompt
      if (!p) continue
      const existing = promptMap.get(p.id) || {
        promptId: p.id,
        promptText: p.promptText,
        category: p.category,
        models: [],
        brandWon: 0,
        total: 0,
      }
      if (!existing.models.includes(sim.aiProvider)) existing.models.push(sim.aiProvider)
      existing.total++
      if (sim.mentionsCompany) existing.brandWon++
      promptMap.set(p.id, existing)
    }

    const prompts = Array.from(promptMap.values()).sort((a, b) => b.total - a.total)
    res.json({ prompts, total: prompts.length })
  },
)

export default router
