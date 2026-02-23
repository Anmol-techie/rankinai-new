import { Worker, Job } from 'bullmq'
import redis from '../lib/redis'
import {
  SIMULATION_QUEUE,
  analyticsQueue,
  type SimulationJobData,
} from '../lib/queue'
import prisma from '../lib/db'
import simulationService from '../services/simulation.service'

async function processSimulationJob(job: Job<SimulationJobData>): Promise<void> {
  const { companyId, models, runId, promptId } = job.data

  console.log(`[SimulationWorker] Starting job ${job.id} for company ${companyId} (run: ${runId})`)

  await job.updateProgress(0)

  // Mark the run as RUNNING
  await prisma.simulationRun.update({
    where: { id: runId },
    data: { status: 'RUNNING', startedAt: new Date() },
  })

  if (promptId) {
    // Single-prompt mode
    await simulationService.runPromptSimulationSet(promptId, models, runId)
    await job.updateProgress(100)
  } else {
    // Batch mode — run all active prompts
    const prompts = await prisma.prompt.findMany({
      where: { companyId, isActive: true },
      select: { id: true },
    })

    const totalPrompts = prompts.length
    let completed = 0

    for (const prompt of prompts) {
      if (job.id) {
        // Check if the job has been cancelled/removed
        const fresh = await Job.fromId(simulationWorker, job.id)
        if (!fresh) break
      }

      await simulationService.runPromptSimulationSet(prompt.id, models, runId)

      completed++
      const pct = Math.round((completed / totalPrompts) * 100)
      await job.updateProgress(pct)
    }
  }

  // Enqueue analytics recomputation
  await analyticsQueue.add('recompute', { companyId, runId }, {
    jobId: `analytics-${runId}`,
  })

  console.log(`[SimulationWorker] Completed job ${job.id} for company ${companyId}`)
}

// ---------------------------------------------------------------------------
// Worker instance
// ---------------------------------------------------------------------------

export const simulationWorker = new Worker<SimulationJobData>(
  SIMULATION_QUEUE,
  processSimulationJob,
  {
    connection: redis,
    concurrency: Number(process.env.SIMULATION_WORKER_CONCURRENCY || 2),
  },
)

simulationWorker.on('completed', (job) => {
  console.log(`[SimulationWorker] Job ${job.id} completed`)
})

simulationWorker.on('failed', (job, err) => {
  console.error(`[SimulationWorker] Job ${job?.id} failed:`, err.message)
})

simulationWorker.on('error', (err) => {
  console.error('[SimulationWorker] Error:', err.message)
})
