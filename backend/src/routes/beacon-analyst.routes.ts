import { Router, Response } from 'express'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import { validate } from '../middleware/validation.middleware'
import { CompanyIdParams, AskAnalystBody } from '../validators/beacon.validators'
import {
  gatherContext,
  askAnalyst,
  askAnalystStream,
  generateInsights,
  generateReport,
} from '../services/analyst.service'

const router = Router()
router.use(authenticate)

// ---------------------------------------------------------------------------
// POST /beacon-analyst/:companyId/ask — LLM-powered with data grounding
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
      const ctx = await gatherContext(companyId, days, context?.model)
      const result = await askAnalyst(companyId, question, ctx)

      res.json(result)
    } catch (err: any) {
      console.error('Beacon Analyst error:', err)
      res.status(500).json({ error: err.message })
    }
  },
)

// ---------------------------------------------------------------------------
// GET /beacon-analyst/:companyId/ask-stream — SSE streaming endpoint
// ---------------------------------------------------------------------------
router.get(
  '/:companyId/ask-stream',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    try {
      const { companyId } = req.params
      const question = req.query.question as string
      const timeRange = Number(req.query.timeRange) || 30
      const model = req.query.model as string | undefined

      if (!question) {
        return res.status(400).json({ error: 'question query param is required' })
      }

      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })
      if (!company) {
        return res.status(404).json({ error: 'Company not found' })
      }

      // Set up SSE headers
      res.setHeader('Content-Type', 'text/event-stream')
      res.setHeader('Cache-Control', 'no-cache')
      res.setHeader('Connection', 'keep-alive')
      res.setHeader('X-Accel-Buffering', 'no')
      res.flushHeaders()

      res.write(`data: ${JSON.stringify({ type: 'progress', message: 'Gathering your Beacon data...' })}\n\n`)

      const days = Math.min(Math.max(timeRange, 1), 365)
      const ctx = await gatherContext(companyId, days, model)

      res.write(`data: ${JSON.stringify({ type: 'progress', message: 'Analyzing with AI...' })}\n\n`)

      await askAnalystStream(
        companyId,
        question,
        ctx,
        (chunk) => {
          res.write(`data: ${JSON.stringify({ type: 'chunk', content: chunk })}\n\n`)
        },
        (full) => {
          const evidence = {
            sources: ctx.sourceGaps.slice(0, 3).map((g, i) => ({
              id: `gap-${i}`,
              domain: g.domain,
              url: g.url,
              citationCount: g.citationCount,
            })),
          }
          const suggestedLinks = [
            { label: 'Open Overview', path: 'overview' },
            { label: 'View Actions', path: 'actions' },
          ]
          res.write(`data: ${JSON.stringify({ type: 'done', evidence, suggestedLinks })}\n\n`)
          res.end()
        },
        (err) => {
          res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`)
          res.end()
        },
      )

      req.on('close', () => {
        res.end()
      })
    } catch (err: any) {
      console.error('Beacon Analyst stream error:', err)
      if (!res.headersSent) {
        res.status(500).json({ error: err.message })
      } else {
        res.write(`data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`)
        res.end()
      }
    }
  },
)

// ---------------------------------------------------------------------------
// POST /beacon-analyst/:companyId/insights — auto-generate top 3 insights
// ---------------------------------------------------------------------------
router.post(
  '/:companyId/insights',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    try {
      const { companyId } = req.params
      const { timeRange, model } = req.body as { timeRange?: number; model?: string }

      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })
      if (!company) {
        return res.status(404).json({ error: 'Company not found' })
      }

      const days = Math.min(Math.max(timeRange || 30, 1), 365)
      const ctx = await gatherContext(companyId, days, model)
      const result = await generateInsights(companyId, ctx)

      res.json(result)
    } catch (err: any) {
      console.error('Beacon Analyst insights error:', err)
      res.status(500).json({ error: err.message })
    }
  },
)

// ---------------------------------------------------------------------------
// POST /beacon-analyst/:companyId/report — generate weekly summary report
// ---------------------------------------------------------------------------
router.post(
  '/:companyId/report',
  validate({ params: CompanyIdParams }),
  async (req: AuthRequest, res: Response) => {
    try {
      const { companyId } = req.params
      const { timeRange, model } = req.body as { timeRange?: number; model?: string }

      const company = await prisma.company.findUnique({ where: { id: companyId }, select: { id: true } })
      if (!company) {
        return res.status(404).json({ error: 'Company not found' })
      }

      const days = Math.min(Math.max(timeRange || 7, 1), 365)
      const ctx = await gatherContext(companyId, days, model)
      const result = await generateReport(companyId, ctx)

      res.json(result)
    } catch (err: any) {
      console.error('Beacon Analyst report error:', err)
      res.status(500).json({ error: err.message })
    }
  },
)

export default router
