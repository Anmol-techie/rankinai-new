import prisma from '../lib/db'
import simulationService from './simulation.service'

type ScheduleFrequency = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'

interface ScheduleConfig {
  enabled: boolean
  frequency: ScheduleFrequency
  timezone: string
  models: string[]
  runsPerPrompt: number
}

class SchedulerService {
  private isRunning = false
  private intervalId: NodeJS.Timeout | null = null

  /**
   * Start the scheduler polling loop
   */
  start(intervalMs: number = 60000): void {
    if (this.intervalId) {
      console.log('[Scheduler] Already running')
      return
    }

    console.log(`[Scheduler] Starting with ${intervalMs}ms polling interval`)
    this.intervalId = setInterval(() => this.checkAndRunDueSchedules(), intervalMs)

    // Run immediately on start
    this.checkAndRunDueSchedules()
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
      console.log('[Scheduler] Stopped')
    }
  }

  /**
   * Check for companies with due schedules and run them
   */
  async checkAndRunDueSchedules(): Promise<void> {
    if (this.isRunning) {
      console.log('[Scheduler] Previous check still running, skipping')
      return
    }

    this.isRunning = true
    try {
      const now = new Date()

      // Find companies with enabled schedules that are due
      const dueCompanies = await prisma.company.findMany({
        where: {
          scheduleEnabled: true,
          scheduleNextRunAt: {
            lte: now,
          },
        },
        select: {
          id: true,
          name: true,
          scheduleFrequency: true,
          scheduleTimezone: true,
          scheduleModels: true,
          scheduleRunsPerPrompt: true,
          scheduleNextRunAt: true,
        },
      })

      if (dueCompanies.length === 0) {
        return
      }

      console.log(`[Scheduler] Found ${dueCompanies.length} companies with due schedules`)

      for (const company of dueCompanies) {
        await this.runScheduledSimulation(company)
      }
    } catch (error) {
      console.error('[Scheduler] Error checking schedules:', error)
    } finally {
      this.isRunning = false
    }
  }

  /**
   * Run scheduled simulation for a company
   */
  private async runScheduledSimulation(company: {
    id: string
    name: string
    scheduleFrequency: string
    scheduleTimezone: string
    scheduleModels: string[]
    scheduleRunsPerPrompt: number
    scheduleNextRunAt: Date | null
  }): Promise<void> {
    const now = new Date()

    // Create scheduled run log
    const log = await prisma.scheduledRunLog.create({
      data: {
        companyId: company.id,
        scheduledAt: company.scheduleNextRunAt || now,
        startedAt: now,
        status: 'RUNNING',
        triggeredBy: 'SCHEDULER',
      },
    })

    try {
      // Get prompt count
      const promptCount = await prisma.prompt.count({
        where: { companyId: company.id, isActive: true },
      })

      if (promptCount === 0) {
        await prisma.scheduledRunLog.update({
          where: { id: log.id },
          data: {
            status: 'SKIPPED',
            completedAt: new Date(),
            errorMessage: 'No active prompts found',
          },
        })
        console.log(`[Scheduler] Skipped ${company.name}: No active prompts`)
        return
      }

      // Create simulation run
      const models = company.scheduleModels.length > 0
        ? company.scheduleModels
        : ['gpt-4.1-2025-04-14']

      const run = await prisma.simulationRun.create({
        data: {
          companyId: company.id,
          status: 'PENDING',
          models,
          totalPrompts: promptCount,
          totalTasks: promptCount * models.length * company.scheduleRunsPerPrompt,
        },
      })

      // Update log with run ID
      await prisma.scheduledRunLog.update({
        where: { id: log.id },
        data: {
          runId: run.id,
          totalPrompts: promptCount,
        },
      })

      // Update company's next run time
      const nextRunAt = this.calculateNextRunAt(
        company.scheduleFrequency as ScheduleFrequency,
        company.scheduleTimezone
      )

      await prisma.company.update({
        where: { id: company.id },
        data: {
          scheduleLastRunAt: now,
          scheduleNextRunAt: nextRunAt,
        },
      })

      console.log(`[Scheduler] Starting simulation for ${company.name} (run: ${run.id})`)

      // Run simulation (this may take a while)
      await simulationService.runBatchSimulation(
        company.id,
        models,
        run.id,
        company.scheduleRunsPerPrompt
      )

      // Get final run status
      const finalRun = await prisma.simulationRun.findUnique({
        where: { id: run.id },
      })

      // Update log with completion
      await prisma.scheduledRunLog.update({
        where: { id: log.id },
        data: {
          status: finalRun?.status === 'COMPLETED' ? 'COMPLETED' :
                  finalRun?.status === 'COMPLETED_WITH_ERRORS' ? 'COMPLETED' : 'FAILED',
          completedAt: new Date(),
          completedPrompts: finalRun?.completedTasks || 0,
          failedPrompts: finalRun?.failedTasks || 0,
        },
      })

      console.log(`[Scheduler] Completed simulation for ${company.name}`)
    } catch (error) {
      console.error(`[Scheduler] Error running simulation for ${company.name}:`, error)

      await prisma.scheduledRunLog.update({
        where: { id: log.id },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errorMessage: error instanceof Error ? error.message : String(error),
        },
      })
    }
  }

  /**
   * Calculate the next run time based on frequency
   */
  calculateNextRunAt(frequency: ScheduleFrequency, timezone: string = 'UTC'): Date {
    const now = new Date()
    const next = new Date(now)

    // Default to 9 AM in the specified timezone
    // For simplicity, we'll use UTC and offset by common timezone offsets
    next.setUTCHours(9, 0, 0, 0)

    switch (frequency) {
      case 'DAILY':
        next.setUTCDate(next.getUTCDate() + 1)
        break
      case 'WEEKLY':
        next.setUTCDate(next.getUTCDate() + 7)
        break
      case 'BIWEEKLY':
        next.setUTCDate(next.getUTCDate() + 14)
        break
      case 'MONTHLY':
        next.setUTCMonth(next.getUTCMonth() + 1)
        break
    }

    // If the calculated time is in the past (same day), add appropriate days
    if (next <= now) {
      switch (frequency) {
        case 'DAILY':
          next.setUTCDate(next.getUTCDate() + 1)
          break
        case 'WEEKLY':
          next.setUTCDate(next.getUTCDate() + 7)
          break
        case 'BIWEEKLY':
          next.setUTCDate(next.getUTCDate() + 14)
          break
        case 'MONTHLY':
          next.setUTCMonth(next.getUTCMonth() + 1)
          break
      }
    }

    return next
  }

  /**
   * Update schedule settings for a company
   */
  async updateSchedule(companyId: string, config: Partial<ScheduleConfig>): Promise<any> {
    const updateData: any = {}

    if (config.enabled !== undefined) {
      updateData.scheduleEnabled = config.enabled
    }
    if (config.frequency) {
      updateData.scheduleFrequency = config.frequency
    }
    if (config.timezone) {
      updateData.scheduleTimezone = config.timezone
    }
    if (config.models) {
      updateData.scheduleModels = config.models
    }
    if (config.runsPerPrompt !== undefined) {
      updateData.scheduleRunsPerPrompt = config.runsPerPrompt
    }

    // Calculate next run time if enabling
    if (config.enabled === true) {
      const frequency = config.frequency || 'WEEKLY'
      const timezone = config.timezone || 'UTC'
      updateData.scheduleNextRunAt = this.calculateNextRunAt(frequency as ScheduleFrequency, timezone)
    }

    // Clear next run if disabling
    if (config.enabled === false) {
      updateData.scheduleNextRunAt = null
    }

    const company = await prisma.company.update({
      where: { id: companyId },
      data: updateData,
      select: {
        id: true,
        name: true,
        scheduleEnabled: true,
        scheduleFrequency: true,
        scheduleTimezone: true,
        scheduleNextRunAt: true,
        scheduleLastRunAt: true,
        scheduleModels: true,
        scheduleRunsPerPrompt: true,
      },
    })

    return company
  }

  /**
   * Get schedule settings for a company
   */
  async getSchedule(companyId: string): Promise<any> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        scheduleEnabled: true,
        scheduleFrequency: true,
        scheduleTimezone: true,
        scheduleNextRunAt: true,
        scheduleLastRunAt: true,
        scheduleModels: true,
        scheduleRunsPerPrompt: true,
      },
    })

    return company
  }

  /**
   * Get scheduled run history for a company
   */
  async getScheduleHistory(companyId: string, limit: number = 20): Promise<any[]> {
    const logs = await prisma.scheduledRunLog.findMany({
      where: { companyId },
      orderBy: { scheduledAt: 'desc' },
      take: limit,
    })

    return logs
  }

  /**
   * Manually trigger a scheduled run
   */
  async triggerManualRun(companyId: string): Promise<any> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        scheduleFrequency: true,
        scheduleTimezone: true,
        scheduleModels: true,
        scheduleRunsPerPrompt: true,
        scheduleNextRunAt: true,
      },
    })

    if (!company) {
      throw new Error('Company not found')
    }

    // Create log for manual trigger
    const log = await prisma.scheduledRunLog.create({
      data: {
        companyId,
        scheduledAt: new Date(),
        startedAt: new Date(),
        status: 'RUNNING',
        triggeredBy: 'MANUAL',
      },
    })

    // Run in background
    this.runScheduledSimulation({
      ...company,
      scheduleNextRunAt: new Date(),
    }).catch(err => {
      console.error('[Scheduler] Manual run error:', err)
    })

    return { logId: log.id, message: 'Scheduled run triggered manually' }
  }
}

export default new SchedulerService()
