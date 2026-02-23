import { Router, Response } from 'express'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import leaderboardService from '../services/leaderboard.service'
import { cacheKey, cacheGet, cacheSet } from '../lib/cache'

const router = Router()
router.use(authenticate)

/**
 * GET /leaderboard/company/:companyId
 * Get full leaderboard data with rankings, changes, achievements
 */
router.get('/company/:companyId', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const ck = cacheKey('leaderboard', companyId)
    const cached = await cacheGet(ck)
    if (cached) { res.set('Cache-Control', 'private, max-age=300'); return res.json(cached) }

    const leaderboard = await leaderboardService.getLeaderboard(companyId)
    await cacheSet(ck, leaderboard, 300) // 5 minutes
    res.set('Cache-Control', 'private, max-age=300')
    res.json(leaderboard)
  } catch (error) {
    console.error('Failed to get leaderboard:', error)
    res.status(500).json({ error: 'Failed to get leaderboard data' })
  }
})

/**
 * POST /leaderboard/company/:companyId/snapshot
 * Create a weekly snapshot (typically called by cron or after simulation runs)
 */
router.post('/company/:companyId/snapshot', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    await leaderboardService.createWeeklySnapshot(companyId)
    res.json({ success: true, message: 'Snapshot created' })
  } catch (error) {
    console.error('Failed to create snapshot:', error)
    res.status(500).json({ error: 'Failed to create snapshot' })
  }
})

/**
 * GET /leaderboard/company/:companyId/history
 * Get rank history for trend charts
 */
router.get('/company/:companyId/history', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const weeks = parseInt(req.query.weeks as string) || 12
    const history = await leaderboardService.getRankHistory(companyId, weeks)
    res.json(history)
  } catch (error) {
    console.error('Failed to get rank history:', error)
    res.status(500).json({ error: 'Failed to get rank history' })
  }
})

/**
 * GET /leaderboard/company/:companyId/first-positions
 * Get first position wins breakdown by topic and platform
 */
router.get('/company/:companyId/first-positions', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const stats = await leaderboardService.getFirstPositionStats(companyId)
    res.json(stats)
  } catch (error) {
    console.error('Failed to get first position stats:', error)
    res.status(500).json({ error: 'Failed to get first position stats' })
  }
})

/**
 * GET /leaderboard/company/:companyId/head-to-head
 * Get head-to-head comparison with competitors
 */
router.get('/company/:companyId/head-to-head', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const competitor = req.query.competitor as string | undefined
    const h2h = await leaderboardService.getHeadToHead(companyId, competitor)
    res.json(h2h)
  } catch (error) {
    console.error('Failed to get head-to-head:', error)
    res.status(500).json({ error: 'Failed to get head-to-head comparison' })
  }
})

/**
 * GET /leaderboard/company/:companyId/discovered
 * Get competitors discovered from AI simulations
 * Also auto-tracks top 15 competitors to keep leaderboard populated
 */
router.get('/company/:companyId/discovered', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params

    // Auto-track top 15 discovered competitors to populate leaderboard
    await leaderboardService.autoTrackTopCompetitors(companyId, 15)

    const discovered = await leaderboardService.getDiscoveredCompetitors(companyId)
    res.json(discovered)
  } catch (error) {
    console.error('Failed to get discovered competitors:', error)
    res.status(500).json({ error: 'Failed to get discovered competitors' })
  }
})

/**
 * POST /leaderboard/company/:companyId/auto-track
 * Manually trigger auto-tracking of top competitors
 */
router.post('/company/:companyId/auto-track', async (req: AuthRequest, res: Response) => {
  try {
    const { companyId } = req.params
    const limit = parseInt(req.query.limit as string) || 15
    const trackedCount = await leaderboardService.autoTrackTopCompetitors(companyId, limit)
    res.json({ success: true, trackedCount, message: `Auto-tracked ${trackedCount} competitors` })
  } catch (error) {
    console.error('Failed to auto-track competitors:', error)
    res.status(500).json({ error: 'Failed to auto-track competitors' })
  }
})

/**
 * POST /leaderboard/discovered/:id/track
 * Add a discovered competitor to the tracking list
 */
router.post('/discovered/:id/track', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params
    await leaderboardService.trackDiscoveredCompetitor(id)
    res.json({ success: true, message: 'Competitor added to tracking' })
  } catch (error) {
    console.error('Failed to track competitor:', error)
    res.status(500).json({ error: 'Failed to track competitor' })
  }
})

/**
 * POST /leaderboard/discovered/:id/ignore
 * Ignore a discovered competitor
 */
router.post('/discovered/:id/ignore', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params
    await leaderboardService.ignoreDiscoveredCompetitor(id)
    res.json({ success: true, message: 'Competitor ignored' })
  } catch (error) {
    console.error('Failed to ignore competitor:', error)
    res.status(500).json({ error: 'Failed to ignore competitor' })
  }
})

export default router
