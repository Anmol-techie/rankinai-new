import { Queue } from 'bullmq'
import redis from './redis'

// ---------------------------------------------------------------------------
// Job data interfaces
// ---------------------------------------------------------------------------

export interface SimulationJobData {
  companyId: string
  models: string[]
  runId: string
  /** If set, run only this prompt instead of all active prompts */
  promptId?: string
}

export interface AnalyticsJobData {
  companyId: string
  runId: string
}

// ---------------------------------------------------------------------------
// Queue names (single source of truth)
// ---------------------------------------------------------------------------

export const SIMULATION_QUEUE = 'simulation'
export const ANALYTICS_QUEUE = 'analytics'

// ---------------------------------------------------------------------------
// Queue instances
// ---------------------------------------------------------------------------

export const simulationQueue = new Queue<SimulationJobData>(SIMULATION_QUEUE, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 7 * 24 * 3600 },   // keep 7 days
    removeOnFail: { age: 14 * 24 * 3600 },       // keep 14 days
  },
})

export const analyticsQueue = new Queue<AnalyticsJobData>(ANALYTICS_QUEUE, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 3000 },
    removeOnComplete: { age: 3 * 24 * 3600 },
    removeOnFail: { age: 7 * 24 * 3600 },
  },
})
