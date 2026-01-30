import { Router, Request, Response } from 'express'
import alertService from '../services/alert.service'

const router = Router()

/**
 * GET /api/alerts/company/:companyId
 * Get alerts for a company
 */
router.get('/company/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const {
      limit = '50',
      offset = '0',
      type,
      includeRead = 'true',
      includeDismissed = 'false',
    } = req.query

    const result = await alertService.getAlerts(companyId, {
      limit: parseInt(limit as string),
      offset: parseInt(offset as string),
      type: type as any,
      includeRead: includeRead === 'true',
      includeDismissed: includeDismissed === 'true',
    })

    res.json(result)
  } catch (error) {
    console.error('Error getting alerts:', error)
    res.status(500).json({ error: 'Failed to get alerts' })
  }
})

/**
 * GET /api/alerts/company/:companyId/unread
 * Get unread alerts count and recent alerts
 */
router.get('/company/:companyId/unread', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const alerts = await alertService.getUnreadAlerts(companyId, 10)
    res.json({ count: alerts.length, alerts })
  } catch (error) {
    console.error('Error getting unread alerts:', error)
    res.status(500).json({ error: 'Failed to get unread alerts' })
  }
})

/**
 * POST /api/alerts/:alertId/read
 * Mark an alert as read
 */
router.post('/:alertId/read', async (req: Request, res: Response) => {
  try {
    const { alertId } = req.params
    const alert = await alertService.markAsRead(alertId)
    res.json(alert)
  } catch (error) {
    console.error('Error marking alert as read:', error)
    res.status(500).json({ error: 'Failed to mark alert as read' })
  }
})

/**
 * POST /api/alerts/company/:companyId/read-all
 * Mark all alerts as read for a company
 */
router.post('/company/:companyId/read-all', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const count = await alertService.markAllAsRead(companyId)
    res.json({ message: `Marked ${count} alerts as read` })
  } catch (error) {
    console.error('Error marking all alerts as read:', error)
    res.status(500).json({ error: 'Failed to mark all alerts as read' })
  }
})

/**
 * POST /api/alerts/:alertId/dismiss
 * Dismiss an alert
 */
router.post('/:alertId/dismiss', async (req: Request, res: Response) => {
  try {
    const { alertId } = req.params
    const alert = await alertService.dismissAlert(alertId)
    res.json(alert)
  } catch (error) {
    console.error('Error dismissing alert:', error)
    res.status(500).json({ error: 'Failed to dismiss alert' })
  }
})

/**
 * POST /api/alerts/company/:companyId/check
 * Manually trigger alert checks (for testing)
 */
router.post('/company/:companyId/check', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    await alertService.runAllChecks(companyId)
    res.json({ message: 'Alert checks completed' })
  } catch (error) {
    console.error('Error running alert checks:', error)
    res.status(500).json({ error: 'Failed to run alert checks' })
  }
})

export default router
