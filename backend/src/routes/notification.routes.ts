import { Router, Response } from 'express'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import notificationService from '../services/notification.service'

const router = Router()
router.use(authenticate)

/**
 * GET /api/notifications
 * List notifications for the authenticated user (with unread count)
 */
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId
    const limit = Math.min(Number(req.query.limit) || 30, 100)
    const offset = Math.max(Number(req.query.offset) || 0, 0)

    const result = await notificationService.getAll(userId, limit, offset)
    res.json(result)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
router.patch('/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    const notification = await notificationService.markRead(req.params.id)
    res.json(notification)
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications as read for the authenticated user
 */
router.patch('/read-all', async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId
    const count = await notificationService.markAllRead(userId)
    res.json({ message: `Marked ${count} notifications as read` })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router
