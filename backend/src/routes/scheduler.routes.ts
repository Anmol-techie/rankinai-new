import { Router, Request, Response } from 'express'
import schedulerService from '../services/scheduler.service'

const router = Router()

/**
 * GET /api/scheduler/company/:companyId
 * Get schedule settings for a company
 */
router.get('/company/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const schedule = await schedulerService.getSchedule(companyId)

    if (!schedule) {
      return res.status(404).json({ error: 'Company not found' })
    }

    res.json(schedule)
  } catch (error) {
    console.error('Error getting schedule:', error)
    res.status(500).json({ error: 'Failed to get schedule settings' })
  }
})

/**
 * PUT /api/scheduler/company/:companyId
 * Update schedule settings for a company
 */
router.put('/company/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const { enabled, frequency, timezone, models, runsPerPrompt } = req.body

    const schedule = await schedulerService.updateSchedule(companyId, {
      enabled,
      frequency,
      timezone,
      models,
      runsPerPrompt,
    })

    res.json(schedule)
  } catch (error) {
    console.error('Error updating schedule:', error)
    res.status(500).json({ error: 'Failed to update schedule settings' })
  }
})

/**
 * POST /api/scheduler/company/:companyId/trigger
 * Manually trigger a scheduled run
 */
router.post('/company/:companyId/trigger', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const result = await schedulerService.triggerManualRun(companyId)
    res.json(result)
  } catch (error) {
    console.error('Error triggering manual run:', error)
    res.status(500).json({ error: 'Failed to trigger manual run' })
  }
})

/**
 * GET /api/scheduler/company/:companyId/history
 * Get scheduled run history for a company
 */
router.get('/company/:companyId/history', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const limit = parseInt(req.query.limit as string) || 20
    const history = await schedulerService.getScheduleHistory(companyId, limit)
    res.json(history)
  } catch (error) {
    console.error('Error getting schedule history:', error)
    res.status(500).json({ error: 'Failed to get schedule history' })
  }
})

export default router
