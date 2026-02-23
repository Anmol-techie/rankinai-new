import { Router, Request, Response } from 'express'
import { v4 as uuidv4 } from 'uuid'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'

const router = Router()

// POST /api/share/:companyId — generate a share link (auth required)
router.post('/:companyId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params

    const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })
    if (!company) return res.status(404).json({ error: 'Company not found' })

    const token = uuidv4()
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days

    const shareLink = await prisma.shareLink.create({
      data: { companyId, token, expiresAt },
    })

    res.status(201).json({
      token: shareLink.token,
      expiresAt: shareLink.expiresAt,
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/share/:token — public read-only dashboard data (no auth)
router.get('/:token', async (req: Request, res: Response) => {
  try {
    const { token } = req.params

    const shareLink = await prisma.shareLink.findUnique({ where: { token } })
    if (!shareLink) {
      return res.status(404).json({ error: 'Share link not found' })
    }
    if (shareLink.expiresAt < new Date()) {
      return res.status(410).json({ error: 'This share link has expired' })
    }

    const companyId = shareLink.companyId
    const sinceDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)

    const [company, sims, competitors, sources] = await Promise.all([
      prisma.company.findUnique({
        where: { id: companyId },
        select: { name: true, websiteUrl: true, industry: true, logoUrl: true },
      }),
      prisma.simulation.findMany({
        where: { companyId, createdAt: { gte: sinceDate } },
        include: { prompt: { select: { category: true } } },
      }),
      prisma.competitor.findMany({ where: { companyId }, select: { name: true } }),
      prisma.citationSource.count({ where: { companyId } }),
    ])

    if (!company) return res.status(404).json({ error: 'Company not found' })

    const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
    const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
    const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

    const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
    const totalDisc = discovery.length
    const mentioned = discovery.filter(s => s.mentionsCompany).length
    const visibilityRate = totalDisc > 0 ? (mentioned / totalDisc) * 100 : 0
    const firstPositions = discovery.filter(s => s.recommendationPosition === 1).length
    const firstChoiceRate = totalDisc > 0 ? (firstPositions / totalDisc) * 100 : 0

    const withPos = discovery.filter(s => s.mentionsCompany && s.recommendationPosition != null)
    const avgPosition = withPos.length > 0
      ? withPos.reduce((sum, s) => sum + (s.recommendationPosition ?? 0), 0) / withPos.length
      : null

    const sentimentSims = sims.filter(s => isComparison(s.prompt?.category) || isTrust(s.prompt?.category))
    const sentTotal = sentimentSims.length
    const positive = sentimentSims.filter(s => s.sentiment === 'positive').length
    const negative = sentimentSims.filter(s => s.sentiment === 'negative').length
    const sentimentScore = sentTotal > 0 ? ((positive - negative) / sentTotal) * 100 : 0

    // Competitor leaderboard (top 5)
    const compStats = new Map<string, { mentions: number; first: number }>()
    compStats.set(company.name, { mentions: 0, first: 0 })
    competitors.forEach(c => compStats.set(c.name, { mentions: 0, first: 0 }))

    for (const sim of discovery) {
      if (sim.mentionsCompany) {
        const s = compStats.get(company.name)!
        s.mentions++
        if (sim.recommendationPosition === 1) s.first++
      }
      const mc = sim.mentionsCompetitors as any[] | null
      if (Array.isArray(mc)) {
        for (const m of mc) {
          if (m?.mentioned && m?.name && compStats.has(m.name)) {
            const s = compStats.get(m.name)!
            s.mentions++
            if (m.position === 1) s.first++
          }
        }
      }
    }

    const rankings = Array.from(compStats.entries())
      .map(([name, s]) => ({
        name,
        isYou: name === company.name,
        visibilityRate: totalDisc > 0 ? Number(((s.mentions / totalDisc) * 100).toFixed(1)) : 0,
        firstChoiceRate: totalDisc > 0 ? Number(((s.first / totalDisc) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.visibilityRate - a.visibilityRate)
      .slice(0, 5)

    // Model snapshot
    const byModel = new Map<string, { total: number; mentioned: number }>()
    for (const sim of discovery) {
      const label = `${sim.aiProvider}/${sim.aiModel}`
      if (!byModel.has(label)) byModel.set(label, { total: 0, mentioned: 0 })
      const m = byModel.get(label)!
      m.total++
      if (sim.mentionsCompany) m.mentioned++
    }

    const models = Array.from(byModel.entries()).map(([label, s]) => ({
      label,
      visibilityRate: s.total > 0 ? Number(((s.mentioned / s.total) * 100).toFixed(1)) : 0,
      totalSimulations: s.total,
    })).sort((a, b) => b.visibilityRate - a.visibilityRate)

    res.json({
      company: {
        name: company.name,
        websiteUrl: company.websiteUrl,
        industry: company.industry,
        logoUrl: company.logoUrl,
      },
      kpis: {
        visibilityRate: Number(visibilityRate.toFixed(1)),
        firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
        avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
        sentimentScore: Number(sentimentScore.toFixed(1)),
        citationCount: sources,
        totalSimulations: totalDisc,
      },
      rankings,
      models,
      expiresAt: shareLink.expiresAt,
    })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router
