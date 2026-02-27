import { Router, Response } from 'express'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'

const router = Router()
router.use(authenticate)

// Admin guard — only allow specific emails
const ADMIN_EMAILS = ['con@gmail.com', 'conn@gmail.com']

async function requireAdmin(req: AuthRequest, res: Response): Promise<boolean> {
  if (!req.user?.email || !ADMIN_EMAILS.includes(req.user.email)) {
    res.status(403).json({ message: 'Admin access required' })
    return false
  }
  return true
}

// ---------------------------------------------------------------------------
// GET /admin/token-usage/summary
// Aggregated token usage by provider, model, region
// ---------------------------------------------------------------------------
router.get('/token-usage/summary', async (req: AuthRequest, res: Response) => {
  if (!(await requireAdmin(req, res))) return

  const { companyId, userId, days } = req.query as any
  const since = new Date(Date.now() - (Number(days) || 30) * 86400000)

  const where: any = { createdAt: { gte: since } }
  if (companyId) where.companyId = companyId
  if (userId) where.userId = userId

  // By provider
  const byProvider = await prisma.tokenUsage.groupBy({
    by: ['aiProvider'],
    where,
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true },
    _count: true,
  })

  // By model
  const byModel = await prisma.tokenUsage.groupBy({
    by: ['aiModel'],
    where,
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true },
    _count: true,
  })

  // By region
  const byRegion = await prisma.tokenUsage.groupBy({
    by: ['region'],
    where,
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true },
    _count: true,
  })

  // By callType
  const byCallType = await prisma.tokenUsage.groupBy({
    by: ['callType'],
    where,
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true, searchQueries: true },
    _count: true,
  })

  // By provider + callType (the 3-bucket breakdown per model)
  const byProviderCallType = await prisma.tokenUsage.groupBy({
    by: ['aiProvider', 'callType'],
    where,
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true, searchQueries: true },
    _count: true,
  })

  // Totals
  const totals = await prisma.tokenUsage.aggregate({
    where,
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true },
    _count: true,
  })

  res.json({ totals, byProvider, byModel, byRegion, byCallType, byProviderCallType })
})

// ---------------------------------------------------------------------------
// GET /admin/token-usage/by-prompt
// Token usage broken down per prompt
// ---------------------------------------------------------------------------
router.get('/token-usage/by-prompt', async (req: AuthRequest, res: Response) => {
  if (!(await requireAdmin(req, res))) return

  const { companyId, days } = req.query as any
  const since = new Date(Date.now() - (Number(days) || 30) * 86400000)

  const where: any = { createdAt: { gte: since } }
  if (companyId) where.companyId = companyId

  const byPrompt = await prisma.tokenUsage.groupBy({
    by: ['promptId', 'aiProvider'],
    where: { ...where, promptId: { not: null } },
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true },
    _count: true,
  })

  // Get prompt texts
  const promptIds = [...new Set(byPrompt.map(r => r.promptId).filter(Boolean))] as string[]
  const prompts = promptIds.length > 0
    ? await prisma.prompt.findMany({
        where: { id: { in: promptIds } },
        select: { id: true, promptText: true, category: true, region: true },
      })
    : []

  const promptMap = new Map(prompts.map(p => [p.id, p]))

  const rows = byPrompt.map(r => ({
    promptId: r.promptId,
    promptText: promptMap.get(r.promptId!)?.promptText || 'Unknown',
    category: promptMap.get(r.promptId!)?.category || '',
    region: promptMap.get(r.promptId!)?.region || 'GLOBAL',
    aiProvider: r.aiProvider,
    calls: r._count,
    inputTokens: r._sum.inputTokens || 0,
    outputTokens: r._sum.outputTokens || 0,
    totalTokens: r._sum.totalTokens || 0,
    costUsd: r._sum.costUsd || 0,
  }))

  res.json({ rows })
})

// ---------------------------------------------------------------------------
// GET /admin/token-usage/daily
// Daily token usage for charts
// ---------------------------------------------------------------------------
router.get('/token-usage/daily', async (req: AuthRequest, res: Response) => {
  if (!(await requireAdmin(req, res))) return

  const { companyId, days } = req.query as any
  const numDays = Number(days) || 30
  const since = new Date(Date.now() - numDays * 86400000)

  const where: any = { createdAt: { gte: since } }
  if (companyId) where.companyId = companyId

  const usages = await prisma.tokenUsage.findMany({
    where,
    select: { createdAt: true, inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true, aiProvider: true },
    orderBy: { createdAt: 'asc' },
  })

  // Group by date
  const dailyMap = new Map<string, { date: string; inputTokens: number; outputTokens: number; totalTokens: number; costUsd: number; calls: number }>()
  for (const u of usages) {
    const day = u.createdAt.toISOString().slice(0, 10)
    if (!dailyMap.has(day)) dailyMap.set(day, { date: day, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0, calls: 0 })
    const d = dailyMap.get(day)!
    d.inputTokens += u.inputTokens
    d.outputTokens += u.outputTokens
    d.totalTokens += u.totalTokens
    d.costUsd += u.costUsd
    d.calls++
  }

  res.json({ daily: Array.from(dailyMap.values()) })
})

// ---------------------------------------------------------------------------
// GET /admin/token-usage/users
// Usage per user
// ---------------------------------------------------------------------------
router.get('/token-usage/users', async (req: AuthRequest, res: Response) => {
  if (!(await requireAdmin(req, res))) return

  const { days } = req.query as any
  const since = new Date(Date.now() - (Number(days) || 30) * 86400000)

  const byUser = await prisma.tokenUsage.groupBy({
    by: ['userId'],
    where: { createdAt: { gte: since } },
    _sum: { inputTokens: true, outputTokens: true, totalTokens: true, costUsd: true },
    _count: true,
  })

  // Get user emails
  const userIds = byUser.map(r => r.userId)
  const users = userIds.length > 0
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true, name: true } })
    : []
  const userMap = new Map(users.map(u => [u.id, u]))

  const rows = byUser.map(r => ({
    userId: r.userId,
    email: userMap.get(r.userId)?.email || 'Unknown',
    name: userMap.get(r.userId)?.name || '',
    calls: r._count,
    inputTokens: r._sum.inputTokens || 0,
    outputTokens: r._sum.outputTokens || 0,
    totalTokens: r._sum.totalTokens || 0,
    costUsd: r._sum.costUsd || 0,
  }))

  res.json({ rows })
})

export default router
