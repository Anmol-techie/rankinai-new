import prisma from '../lib/db'

type AlertType = 'NEW_STRONG_COMPETITOR' | 'VISIBILITY_DROP' | 'RANK_CHANGE' | 'SOV_MILESTONE' | 'COMPETITOR_SURGE' | 'CITATION_SPIKE'
type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

interface AlertData {
  type: AlertType
  severity?: AlertSeverity
  title: string
  message: string
  data?: any
}

class AlertService {
  /**
   * Create a new alert
   */
  async createAlert(companyId: string, alert: AlertData): Promise<any> {
    return prisma.alert.create({
      data: {
        companyId,
        type: alert.type,
        severity: alert.severity || 'MEDIUM',
        title: alert.title,
        message: alert.message,
        data: alert.data,
      },
    })
  }

  /**
   * Get unread alerts for a company
   */
  async getUnreadAlerts(companyId: string, limit: number = 20): Promise<any[]> {
    return prisma.alert.findMany({
      where: {
        companyId,
        isRead: false,
        isDismissed: false,
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })
  }

  /**
   * Get all alerts for a company with pagination
   */
  async getAlerts(
    companyId: string,
    options: {
      limit?: number
      offset?: number
      type?: AlertType
      includeRead?: boolean
      includeDismissed?: boolean
    } = {}
  ): Promise<{ alerts: any[]; total: number }> {
    const { limit = 50, offset = 0, type, includeRead = true, includeDismissed = false } = options

    const where: any = { companyId }
    if (type) where.type = type
    if (!includeRead) where.isRead = false
    if (!includeDismissed) where.isDismissed = false

    const [alerts, total] = await Promise.all([
      prisma.alert.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.alert.count({ where }),
    ])

    return { alerts, total }
  }

  /**
   * Mark an alert as read
   */
  async markAsRead(alertId: string): Promise<any> {
    return prisma.alert.update({
      where: { id: alertId },
      data: { isRead: true },
    })
  }

  /**
   * Mark all alerts as read for a company
   */
  async markAllAsRead(companyId: string): Promise<number> {
    const result = await prisma.alert.updateMany({
      where: { companyId, isRead: false },
      data: { isRead: true },
    })
    return result.count
  }

  /**
   * Dismiss an alert
   */
  async dismissAlert(alertId: string): Promise<any> {
    return prisma.alert.update({
      where: { id: alertId },
      data: { isDismissed: true },
    })
  }

  /**
   * Check for new strong competitors and create alerts
   * Called after simulations complete
   */
  async checkForNewStrongCompetitors(companyId: string): Promise<void> {
    try {
      // Get recently discovered competitors with high mention counts
      const recentCompetitors = await prisma.discoveredCompetitor.findMany({
        where: {
          companyId,
          isIgnored: false,
          createdAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
          },
        },
        orderBy: { mentionCount: 'desc' },
        take: 10,
      })

      // Get total simulation count for context
      const totalSimulations = await prisma.simulation.count({
        where: {
          companyId,
          createdAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          },
        },
      })

      if (totalSimulations === 0) return

      for (const competitor of recentCompetitors) {
        const mentionRate = (competitor.mentionCount / totalSimulations) * 100

        // Alert if mention rate is above 15% (strong competitor)
        if (mentionRate >= 15 && competitor.mentionCount >= 3) {
          // Check if we already have an alert for this competitor
          const existingAlert = await prisma.alert.findFirst({
            where: {
              companyId,
              type: 'NEW_STRONG_COMPETITOR',
              data: {
                path: ['competitorName'],
                equals: competitor.name,
              },
              createdAt: {
                gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Don't duplicate within 7 days
              },
            },
          })

          if (!existingAlert) {
            const severity = mentionRate >= 30 ? 'HIGH' : mentionRate >= 20 ? 'MEDIUM' : 'LOW'

            await this.createAlert(companyId, {
              type: 'NEW_STRONG_COMPETITOR',
              severity: severity as AlertSeverity,
              title: `New competitor detected: ${competitor.name}`,
              message: `${competitor.name} has been mentioned in ${competitor.mentionCount} AI responses (${mentionRate.toFixed(1)}% of queries). This competitor is showing strong presence in your market.`,
              data: {
                competitorName: competitor.name,
                competitorId: competitor.id,
                mentionCount: competitor.mentionCount,
                mentionRate: mentionRate,
                confidenceScore: competitor.confidenceScore,
                firstSeenAt: competitor.firstSeenAt,
              },
            })

            console.log(`[Alert] Created NEW_STRONG_COMPETITOR alert for ${competitor.name} (${mentionRate.toFixed(1)}%)`)
          }
        }
      }
    } catch (error) {
      console.error('[Alert] Error checking for new strong competitors:', error)
    }
  }

  /**
   * Check for competitor surges (existing competitors with rapid growth)
   */
  async checkForCompetitorSurges(companyId: string): Promise<void> {
    try {
      // Get latest leaderboard snapshot
      const latestSnapshot = await prisma.leaderboardSnapshot.findFirst({
        where: { companyId },
        orderBy: { snapshotDate: 'desc' },
      })

      if (!latestSnapshot) return

      // Get previous snapshot (at least 7 days ago)
      const previousSnapshot = await prisma.leaderboardSnapshot.findFirst({
        where: {
          companyId,
          snapshotDate: {
            lt: new Date(latestSnapshot.snapshotDate.getTime() - 6 * 24 * 60 * 60 * 1000),
          },
        },
        orderBy: { snapshotDate: 'desc' },
      })

      if (!previousSnapshot) return

      const currentRankings = (latestSnapshot.rankings as any[]) || []
      const previousRankings = (previousSnapshot.rankings as any[]) || []

      // Create lookup for previous rankings
      const previousMap = new Map(previousRankings.map(r => [r.competitorName?.toLowerCase(), r]))

      for (const current of currentRankings) {
        if (!current.competitorName) continue

        const previous = previousMap.get(current.competitorName.toLowerCase())
        if (!previous) continue

        const sovChange = (current.shareOfVoice || 0) - (previous.shareOfVoice || 0)
        const rankChange = (previous.rank || 999) - (current.rank || 999) // Positive = improved

        // Alert if SOV increased by more than 10% or rank improved by 3+
        if (sovChange >= 10 || rankChange >= 3) {
          const existingAlert = await prisma.alert.findFirst({
            where: {
              companyId,
              type: 'COMPETITOR_SURGE',
              data: {
                path: ['competitorName'],
                equals: current.competitorName,
              },
              createdAt: {
                gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
              },
            },
          })

          if (!existingAlert) {
            const severity = sovChange >= 20 ? 'HIGH' : sovChange >= 15 ? 'MEDIUM' : 'LOW'

            await this.createAlert(companyId, {
              type: 'COMPETITOR_SURGE',
              severity: severity as AlertSeverity,
              title: `${current.competitorName} is surging`,
              message: `${current.competitorName} has increased their share of voice by ${sovChange.toFixed(1)}% (${rankChange > 0 ? `moved up ${rankChange} ranks` : 'rank unchanged'}). They now have ${(current.shareOfVoice || 0).toFixed(1)}% SOV.`,
              data: {
                competitorName: current.competitorName,
                currentSov: current.shareOfVoice,
                previousSov: previous.shareOfVoice,
                sovChange,
                currentRank: current.rank,
                previousRank: previous.rank,
                rankChange,
              },
            })

            console.log(`[Alert] Created COMPETITOR_SURGE alert for ${current.competitorName} (+${sovChange.toFixed(1)}% SOV)`)
          }
        }
      }
    } catch (error) {
      console.error('[Alert] Error checking for competitor surges:', error)
    }
  }

  /**
   * Check for visibility drops
   */
  async checkForVisibilityDrop(companyId: string): Promise<void> {
    try {
      // Get latest SOV records
      const sovRecords = await prisma.shareOfVoice.findMany({
        where: { companyId },
        orderBy: { periodStart: 'desc' },
        take: 2,
      })

      if (sovRecords.length < 2) return

      const [current, previous] = sovRecords
      const sovDrop = previous.shareOfVoicePercentage - current.shareOfVoicePercentage

      // Alert if SOV dropped by more than 10%
      if (sovDrop >= 10) {
        const existingAlert = await prisma.alert.findFirst({
          where: {
            companyId,
            type: 'VISIBILITY_DROP',
            createdAt: {
              gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Don't duplicate within 24 hours
            },
          },
        })

        if (!existingAlert) {
          const severity = sovDrop >= 25 ? 'CRITICAL' : sovDrop >= 15 ? 'HIGH' : 'MEDIUM'

          await this.createAlert(companyId, {
            type: 'VISIBILITY_DROP',
            severity: severity as AlertSeverity,
            title: 'Significant visibility drop detected',
            message: `Your share of voice has dropped by ${sovDrop.toFixed(1)}% (from ${previous.shareOfVoicePercentage.toFixed(1)}% to ${current.shareOfVoicePercentage.toFixed(1)}%). Review your recent AI presence and competitor activity.`,
            data: {
              currentSov: current.shareOfVoicePercentage,
              previousSov: previous.shareOfVoicePercentage,
              sovDrop,
              periodStart: current.periodStart,
              periodEnd: current.periodEnd,
            },
          })

          console.log(`[Alert] Created VISIBILITY_DROP alert (-${sovDrop.toFixed(1)}% SOV)`)
        }
      }
    } catch (error) {
      console.error('[Alert] Error checking for visibility drop:', error)
    }
  }

  /**
   * Run all alert checks after simulations
   */
  async runAllChecks(companyId: string): Promise<void> {
    await Promise.all([
      this.checkForNewStrongCompetitors(companyId),
      this.checkForCompetitorSurges(companyId),
      this.checkForVisibilityDrop(companyId),
    ])
  }
}

export default new AlertService()
