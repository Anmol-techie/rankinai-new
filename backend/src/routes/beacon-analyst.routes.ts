import { Router, Response } from 'express'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import { validate } from '../middleware/validation.middleware'
import { CompanyIdParams, AskAnalystBody } from '../validators/beacon.validators'
import { getPlatformLabel } from '../lib/platforms'

const router = Router()
router.use(authenticate)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

interface AnalystAnswer {
  answer: string
  evidence: {
    prompts: { id: string; text: string; category?: string | null }[]
    sources: { id: string; domain: string; url: string; citationCount: number }[]
    runs: { id: string; model: string; createdAt: Date }[]
  }
  actions: { label: string; link: string }[]
}

// ---------------------------------------------------------------------------
// Question handlers — each returns an AnalystAnswer grounded in real data
// ---------------------------------------------------------------------------

async function handleWhatChanged(companyId: string, days: number): Promise<AnalystAnswer> {
  const sinceDate = daysAgo(days)
  const prevEnd = sinceDate
  const prevStart = new Date(prevEnd.getTime() - days * 24 * 60 * 60 * 1000)

  const [currentSims, prevSims] = await Promise.all([
    prisma.simulation.findMany({
      where: { companyId, createdAt: { gte: sinceDate } },
      include: { prompt: { select: { id: true, promptText: true, category: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.simulation.findMany({
      where: { companyId, createdAt: { gte: prevStart, lt: prevEnd } },
      include: { prompt: { select: { id: true, promptText: true, category: true } } },
    }),
  ])

  const disc = (sims: typeof currentSims) => sims.filter(s => isDiscovery(s.prompt?.category))
  const curDisc = disc(currentSims)
  const prevDisc = disc(prevSims)

  const curVis = curDisc.length > 0 ? (curDisc.filter(s => s.mentionsCompany).length / curDisc.length) * 100 : 0
  const prevVis = prevDisc.length > 0 ? (prevDisc.filter(s => s.mentionsCompany).length / prevDisc.length) * 100 : 0
  const delta = curVis - prevVis

  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'unchanged'
  const answer = curDisc.length === 0
    ? `No simulation data found in the last ${days} days. Run a new simulation to start tracking changes.`
    : `Over the last ${days} days, your visibility ${direction === 'unchanged' ? 'stayed steady' : `moved ${direction}`} by ${Math.abs(delta).toFixed(1)}pp (${prevVis.toFixed(1)}% → ${curVis.toFixed(1)}%). Based on ${curDisc.length} discovery simulations${prevDisc.length > 0 ? ` compared to ${prevDisc.length} in the prior period` : ''}.`

  const uniquePrompts = new Map<string, { id: string; text: string; category?: string | null }>()
  curDisc.slice(0, 10).forEach(s => {
    if (s.prompt && !uniquePrompts.has(s.prompt.id)) {
      uniquePrompts.set(s.prompt.id, { id: s.prompt.id, text: s.prompt.promptText, category: s.prompt.category })
    }
  })

  return {
    answer,
    evidence: {
      prompts: Array.from(uniquePrompts.values()).slice(0, 5),
      sources: [],
      runs: curDisc.slice(0, 5).map(s => ({ id: s.id, model: getPlatformLabel(s.aiModel, s.aiProvider), createdAt: s.createdAt })),
    },
    actions: [
      { label: 'Open Performance', link: 'performance' },
      { label: 'View Actions', link: 'actions' },
    ],
  }
}

async function handleVisibilityDrop(companyId: string, days: number): Promise<AnalystAnswer> {
  const sinceDate = daysAgo(days)

  const sims = await prisma.simulation.findMany({
    where: { companyId, createdAt: { gte: sinceDate } },
    include: { prompt: { select: { id: true, promptText: true, category: true, topic: true } } },
  })

  const discovery = sims.filter(s => isDiscovery(s.prompt?.category))

  if (discovery.length === 0) {
    return {
      answer: 'No discovery simulations found in this time range to analyze visibility trends.',
      evidence: { prompts: [], sources: [], runs: [] },
      actions: [{ label: 'Open Performance', link: 'performance' }],
    }
  }

  // Group by topic to find weakest areas
  const topicMap = new Map<string, { total: number; mentioned: number }>()
  for (const sim of discovery) {
    const topic = sim.prompt?.topic || 'General'
    if (!topicMap.has(topic)) topicMap.set(topic, { total: 0, mentioned: 0 })
    const t = topicMap.get(topic)!
    t.total++
    if (sim.mentionsCompany) t.mentioned++
  }

  const weakTopics = Array.from(topicMap.entries())
    .map(([topic, s]) => ({ topic, rate: s.total > 0 ? (s.mentioned / s.total) * 100 : 0, total: s.total }))
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 3)

  const overallRate = (discovery.filter(s => s.mentionsCompany).length / discovery.length) * 100
  const weakSummary = weakTopics.map(t => `"${t.topic}" (${t.rate.toFixed(0)}%)`).join(', ')

  const answer = `Your overall visibility is ${overallRate.toFixed(1)}% across ${discovery.length} discovery queries. The weakest topic areas are ${weakSummary}. These represent gaps where AI models are not recommending you — consider creating targeted content or improving source coverage for these topics.`

  return {
    answer,
    evidence: {
      prompts: weakTopics.slice(0, 3).flatMap(t =>
        discovery.filter(s => s.prompt?.topic === t.topic && !s.mentionsCompany).slice(0, 2).map(s => ({
          id: s.prompt!.id, text: s.prompt!.promptText, category: s.prompt!.category,
        }))
      ).slice(0, 5),
      sources: [],
      runs: discovery.slice(0, 5).map(s => ({ id: s.id, model: getPlatformLabel(s.aiModel, s.aiProvider), createdAt: s.createdAt })),
    },
    actions: [
      { label: 'Open Performance', link: 'performance' },
      { label: 'View Sources', link: 'sources' },
      { label: 'View Actions', link: 'actions' },
    ],
  }
}

async function handleRisingCompetitors(companyId: string, days: number): Promise<AnalystAnswer> {
  const sinceDate = daysAgo(days)

  const [company, competitors, sims] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    prisma.competitor.findMany({ where: { companyId }, select: { name: true, id: true } }),
    prisma.simulation.findMany({
      where: { companyId, createdAt: { gte: sinceDate } },
      include: { prompt: { select: { category: true } } },
    }),
  ])

  const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
  const totalSims = discovery.length

  if (totalSims === 0 || !company) {
    return {
      answer: 'Not enough data to determine competitor trends. Run more simulations to build a baseline.',
      evidence: { prompts: [], sources: [], runs: [] },
      actions: [{ label: 'View Competitors', link: 'competitors' }],
    }
  }

  const stats = new Map<string, { mentions: number; first: number }>()
  competitors.forEach(c => stats.set(c.name, { mentions: 0, first: 0 }))

  for (const sim of discovery) {
    const mc = sim.mentionsCompetitors as any[] | null
    if (Array.isArray(mc)) {
      for (const m of mc) {
        if (m?.mentioned && m?.name && stats.has(m.name)) {
          const s = stats.get(m.name)!
          s.mentions++
          if (m.position === 1) s.first++
        }
      }
    }
  }

  const ranked = Array.from(stats.entries())
    .map(([name, s]) => ({
      name,
      visRate: totalSims > 0 ? (s.mentions / totalSims) * 100 : 0,
      firstRate: totalSims > 0 ? (s.first / totalSims) * 100 : 0,
    }))
    .sort((a, b) => b.visRate - a.visRate)

  const top3 = ranked.slice(0, 3)
  const listing = top3.map((c, i) => `${i + 1}. ${c.name} — ${c.visRate.toFixed(1)}% visibility, ${c.firstRate.toFixed(1)}% first-choice`).join('\n')

  const answer = `Here are your top rising competitors based on ${totalSims} discovery simulations:\n\n${listing}\n\n${top3[0] ? `${top3[0].name} is currently the strongest competitor with ${top3[0].visRate.toFixed(1)}% visibility.` : ''}`

  return {
    answer,
    evidence: {
      prompts: [],
      sources: [],
      runs: discovery.slice(0, 5).map(s => ({ id: s.id, model: getPlatformLabel(s.aiModel, s.aiProvider), createdAt: s.createdAt })),
    },
    actions: [
      { label: 'View Competitors', link: 'competitors' },
      { label: 'Open Performance', link: 'performance' },
    ],
  }
}

async function handleSourceGaps(companyId: string): Promise<AnalystAnswer> {
  const gaps = await prisma.citationSource.findMany({
    where: { companyId, mentionStatus: 'UNDETECTED', citationCount: { gte: 2 } },
    orderBy: { citationCount: 'desc' },
    take: 10,
  })

  if (gaps.length === 0) {
    return {
      answer: 'No significant source gaps detected. AI models are citing sources where your company is already mentioned, which is a good sign.',
      evidence: { prompts: [], sources: [], runs: [] },
      actions: [{ label: 'View Sources', link: 'sources' }],
    }
  }

  const topGaps = gaps.slice(0, 5)
  const listing = topGaps.map((g, i) => `${i + 1}. ${g.domain} — cited ${g.citationCount} times (${g.mediaType.toLowerCase()}, ${g.trustTier.replace('_', ' ')})`).join('\n')

  const answer = `Found ${gaps.length} source gaps — pages AI models cite but where your company is not mentioned:\n\n${listing}\n\nGetting featured on these sources could boost your visibility significantly, especially the Tier 1 and Tier 2 sources.`

  return {
    answer,
    evidence: {
      prompts: [],
      sources: topGaps.map(g => ({ id: g.id, domain: g.domain, url: g.url, citationCount: g.citationCount })),
      runs: [],
    },
    actions: [
      { label: 'View Sources', link: 'sources' },
      { label: 'View Actions', link: 'actions' },
    ],
  }
}

async function handleTopActions(companyId: string): Promise<AnalystAnswer> {
  const actions = await prisma.action.findMany({
    where: { companyId, status: 'open' },
    orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
    take: 5,
  })

  if (actions.length === 0) {
    return {
      answer: 'You have no open actions right now. Your Beacon dashboard will generate new actions as more simulation data comes in.',
      evidence: { prompts: [], sources: [], runs: [] },
      actions: [{ label: 'View Actions', link: 'actions' }],
    }
  }

  const priorityLabel = (p: string) => p === 'HIGH' ? 'High' : p === 'MEDIUM' ? 'Medium' : 'Low'
  const listing = actions.map((a, i) =>
    `${i + 1}. [${priorityLabel(a.priority)}] ${a.title}${a.reason ? ` — ${a.reason.substring(0, 80)}${a.reason.length > 80 ? '...' : ''}` : ''}`
  ).join('\n')

  const highCount = actions.filter(a => a.priority === 'HIGH').length

  const answer = `You have ${actions.length} open actions${highCount > 0 ? ` (${highCount} high-priority)` : ''}:\n\n${listing}\n\nFocus on the high-priority items first for the biggest impact on your AI visibility.`

  return {
    answer,
    evidence: { prompts: [], sources: [], runs: [] },
    actions: [{ label: 'View Actions', link: 'actions' }],
  }
}

async function handleWeeklySummary(companyId: string): Promise<AnalystAnswer> {
  const sinceDate = daysAgo(7)

  const [company, sims, actions, alerts, sources] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    prisma.simulation.findMany({
      where: { companyId, createdAt: { gte: sinceDate } },
      include: { prompt: { select: { category: true } } },
    }),
    prisma.action.findMany({ where: { companyId, status: 'open' }, orderBy: { priority: 'asc' } }),
    prisma.alert.findMany({ where: { companyId, isDismissed: false, createdAt: { gte: sinceDate } } }),
    prisma.citationSource.findMany({
      where: { companyId, mentionStatus: 'UNDETECTED', citationCount: { gte: 2 } },
      orderBy: { citationCount: 'desc' },
      take: 3,
    }),
  ])

  const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
  const visRate = discovery.length > 0
    ? (discovery.filter(s => s.mentionsCompany).length / discovery.length) * 100
    : 0
  const firstRate = discovery.length > 0
    ? (discovery.filter(s => s.recommendationPosition === 1).length / discovery.length) * 100
    : 0

  const companyName = company?.name || 'Your company'
  const highActions = actions.filter(a => a.priority === 'HIGH').length

  const lines = [
    `**Weekly AI Visibility Summary for ${companyName}**\n`,
    `**Visibility:** ${visRate.toFixed(1)}% across ${discovery.length} discovery queries`,
    `**First-choice rate:** ${firstRate.toFixed(1)}%`,
    `**Open actions:** ${actions.length}${highActions > 0 ? ` (${highActions} high-priority)` : ''}`,
    `**New alerts:** ${alerts.length}`,
    sources.length > 0 ? `**Top source gaps:** ${sources.map(s => s.domain).join(', ')}` : '',
    '',
    'Share this with your team to keep everyone aligned on AI visibility priorities.',
  ].filter(Boolean)

  return {
    answer: lines.join('\n'),
    evidence: {
      prompts: [],
      sources: sources.map(s => ({ id: s.id, domain: s.domain, url: s.url, citationCount: s.citationCount })),
      runs: discovery.slice(0, 5).map(s => ({ id: s.id, model: getPlatformLabel(s.aiModel, s.aiProvider), createdAt: s.createdAt })),
    },
    actions: [
      { label: 'Open Overview', link: 'overview' },
      { label: 'View Actions', link: 'actions' },
      { label: 'View Sources', link: 'sources' },
    ],
  }
}

async function handleGenericQuestion(companyId: string, question: string, days: number): Promise<AnalystAnswer> {
  // Attempt keyword matching against common question patterns
  const q = question.toLowerCase()

  if (q.includes('competitor') || q.includes('rising') || q.includes('who is')) {
    return handleRisingCompetitors(companyId, days)
  }
  if (q.includes('source') || q.includes('gap') || q.includes('citation')) {
    return handleSourceGaps(companyId)
  }
  if (q.includes('action') || q.includes('todo') || q.includes('priority') || q.includes('this week')) {
    return handleTopActions(companyId)
  }
  if (q.includes('visibility') || q.includes('drop') || q.includes('decline') || q.includes('decrease')) {
    return handleVisibilityDrop(companyId, days)
  }
  if (q.includes('change') || q.includes('last run') || q.includes('update') || q.includes('recent')) {
    return handleWhatChanged(companyId, days)
  }
  if (q.includes('summary') || q.includes('report') || q.includes('draft') || q.includes('overview')) {
    return handleWeeklySummary(companyId)
  }

  // Fallback: provide a quick overview
  const sinceDate = daysAgo(days)
  const sims = await prisma.simulation.findMany({
    where: { companyId, createdAt: { gte: sinceDate } },
    include: { prompt: { select: { category: true } } },
  })

  const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
  const visRate = discovery.length > 0
    ? (discovery.filter(s => s.mentionsCompany).length / discovery.length) * 100
    : 0

  return {
    answer: `I analyzed your Beacon data for the last ${days} days. Your current visibility rate is ${visRate.toFixed(1)}% across ${discovery.length} discovery simulations. Try asking me specific questions like "What changed since last run?", "Who is rising fastest?", or "Show top source gaps" for deeper insights.`,
    evidence: {
      prompts: [],
      sources: [],
      runs: discovery.slice(0, 3).map(s => ({ id: s.id, model: getPlatformLabel(s.aiModel, s.aiProvider), createdAt: s.createdAt })),
    },
    actions: [
      { label: 'Open Overview', link: 'overview' },
      { label: 'Open Performance', link: 'performance' },
    ],
  }
}

// ---------------------------------------------------------------------------
// POST /beacon-analyst/:companyId/ask
// ---------------------------------------------------------------------------
router.post(
  '/:companyId/ask',
  validate({ params: CompanyIdParams, body: AskAnalystBody }),
  async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const { question, context } = req.body as {
      question: string
      context?: { timeRange?: number; model?: string }
    }

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })
    if (!company) {
      return res.status(404).json({ error: 'Company not found', code: 'COMPANY_NOT_FOUND' })
    }

    const days = Math.min(Math.max(context?.timeRange || 30, 1), 365)
    const q = question.toLowerCase().trim()

    let result: AnalystAnswer

    // Route to specific handlers based on question intent
    if (q.includes('what changed') || q.includes('last run') || q.includes('since last')) {
      result = await handleWhatChanged(companyId, days)
    } else if (q.includes('visibility drop') || q.includes('why did visibility') || q.includes('visibility decline')) {
      result = await handleVisibilityDrop(companyId, days)
    } else if (q.includes('rising fastest') || q.includes('rising competitor') || q.includes('who is rising')) {
      result = await handleRisingCompetitors(companyId, days)
    } else if (q.includes('source gap') || q.includes('top source') || q.includes('citation gap')) {
      result = await handleSourceGaps(companyId)
    } else if (q.includes('top action') || q.includes('actions this week') || q.includes('my top action')) {
      result = await handleTopActions(companyId)
    } else if (q.includes('weekly summary') || q.includes('draft a') || q.includes('summary for my team')) {
      result = await handleWeeklySummary(companyId)
    } else {
      result = await handleGenericQuestion(companyId, question, days)
    }

    res.json(result)
  } catch (err: any) {
    console.error('Beacon Analyst error:', err)
    res.status(500).json({ error: err.message })
  }
  },
)

export default router
