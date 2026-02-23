import { Worker, Job } from 'bullmq'
import redis from '../lib/redis'
import { ANALYTICS_QUEUE, type AnalyticsJobData } from '../lib/queue'
import competitorService from '../services/competitor.service'
import leaderboardService from '../services/leaderboard.service'
import alertService from '../services/alert.service'

async function processAnalyticsJob(job: Job<AnalyticsJobData>): Promise<void> {
  const { companyId, runId } = job.data

  console.log(`[AnalyticsWorker] Recomputing analytics for company ${companyId} (run: ${runId})`)

  await job.updateProgress(0)

  // 1. Sync discovered competitors → tracked competitors
  await competitorService.syncCompetitorsFromDiscovered(companyId)
  await job.updateProgress(33)

  // 2. Auto-track top competitors on leaderboard
  await leaderboardService.autoTrackTopCompetitors(companyId, 15)
  await job.updateProgress(66)

  // 3. Run alert checks (rank drops, sentiment shifts, etc.)
  await alertService.runAllChecks(companyId)
  await job.updateProgress(100)

  console.log(`[AnalyticsWorker] Finished analytics for company ${companyId}`)
}

// ---------------------------------------------------------------------------
// Worker instance
// ---------------------------------------------------------------------------

export const analyticsWorker = new Worker<AnalyticsJobData>(
  ANALYTICS_QUEUE,
  processAnalyticsJob,
  {
    connection: redis,
    concurrency: Number(process.env.ANALYTICS_WORKER_CONCURRENCY || 3),
  },
)

analyticsWorker.on('completed', (job) => {
  console.log(`[AnalyticsWorker] Job ${job.id} completed`)
})

analyticsWorker.on('failed', (job, err) => {
  console.error(`[AnalyticsWorker] Job ${job?.id} failed:`, err.message)
})

analyticsWorker.on('error', (err) => {
  console.error('[AnalyticsWorker] Error:', err.message)
})
