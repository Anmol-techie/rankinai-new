import { Router, Response } from 'express'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import { generatePDF, generateCSV } from '../services/export.service'

const router = Router()
router.use(authenticate)

// GET /api/export/:companyId/pdf?timeRange=30
router.get('/:companyId/pdf', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const timeRange = Math.min(Math.max(Number(req.query.timeRange) || 30, 1), 365)

    const buffer = await generatePDF(companyId, timeRange)

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="beacon-report-${companyId.slice(0, 8)}-${timeRange}d.pdf"`,
      'Content-Length': String(buffer.length),
    })
    res.send(buffer)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/export/:companyId/csv/:dataType?timeRange=30
router.get('/:companyId/csv/:dataType', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId, dataType } = req.params
    const validTypes = ['prompts', 'sources', 'competitors', 'actions', 'performance']
    if (!validTypes.includes(dataType)) {
      return res.status(400).json({ error: `Invalid dataType. Must be one of: ${validTypes.join(', ')}` })
    }

    const timeRange = Math.min(Math.max(Number(req.query.timeRange) || 30, 1), 365)
    const csv = await generateCSV(companyId, dataType as any, timeRange)

    res.set({
      'Content-Type': 'text/csv',
      'Content-Disposition': `attachment; filename="beacon-${dataType}-${companyId.slice(0, 8)}-${timeRange}d.csv"`,
    })
    res.send(csv)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router
