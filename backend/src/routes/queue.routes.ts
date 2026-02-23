import { Router, Request, Response } from 'express'
import { simulationQueue, analyticsQueue } from '../lib/queue'

const router = Router()

/**
 * GET /api/queue/status
 * Returns aggregate counts for all queues
 */
router.get('/status', async (_req: Request, res: Response) => {
  try {
    const [simCounts, analyticsCounts] = await Promise.all([
      simulationQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      analyticsQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
    ])

    res.json({
      simulation: simCounts,
      analytics: analyticsCounts,
    })
  } catch (error) {
    console.error('Error fetching queue status:', error)
    res.status(500).json({ error: 'Failed to fetch queue status' })
  }
})

/**
 * GET /api/queue/jobs/:jobId
 * Returns progress and status for a specific simulation job
 */
router.get('/jobs/:jobId', async (req: Request, res: Response) => {
  try {
    const job = await simulationQueue.getJob(req.params.jobId)

    if (!job) {
      return res.status(404).json({ error: 'Job not found' })
    }

    const state = await job.getState()

    res.json({
      id: job.id,
      name: job.name,
      data: job.data,
      progress: job.progress,
      state,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason || null,
      timestamp: job.timestamp,
      finishedOn: job.finishedOn || null,
      processedOn: job.processedOn || null,
    })
  } catch (error) {
    console.error('Error fetching job:', error)
    res.status(500).json({ error: 'Failed to fetch job' })
  }
})

export default router
