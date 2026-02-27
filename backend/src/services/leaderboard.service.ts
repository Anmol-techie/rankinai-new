import prisma from '../lib/db'

const isDiscoveryCategory = (category?: string | null) => (category || '').toLowerCase() === 'discovery'

interface CompetitorRanking {
  competitorId: string | null
  competitorName: string
  logoUrl: string | null
  rank: number
  visibilityRate: number        // mentions / totalDiscoverySims * 100
  firstChoiceRate: number       // firstPositions / totalDiscoverySims * 100
  avgPosition: number | null    // avg recommendationPosition when mentioned
  mentions: number              // raw count
  firstPositions: number        // raw count
  platformMentions: Record<string, number>  // e.g. { openai: 5, google: 3 }
  trend: 'up' | 'down' | 'stable'
  rankChange: number
  isYou: boolean
}

interface LeaderboardData {
  rankings: CompetitorRanking[]
  yourPosition: CompetitorRanking | null
  weeklyChange: {
    rankChange: number
    visibilityRateChange: number
    firstChoiceRateChange: number
  }
  topMover: { name: string; rankChange: number; direction: 'up' | 'down' } | null
  biggestThreat: { name: string; reason: string } | null
  achievements: Array<{ type: string; title: string; icon: string; description: string }>
  streaks: {
    firstPlaceStreak: number
    topThreeStreak: number
    improvementStreak: number
  }
  historicalData: Array<{
    week: number
    year: number
    date: string
    yourRank: number
    yourSov: number
    yourScore: number
    competitorCount: number
  }>
  weeklySnapshots: Array<{
    week: number
    year: number
    rankings: CompetitorRanking[]
  }>
}

interface DiscoveredCompetitorData {
  id: string
  name: string
  mentionCount: number
  firstSeenAt: Date
  lastSeenAt: Date
  isTracked: boolean
  isIgnored: boolean
  confidenceScore: number
  sampleContexts: string[]
}

export class LeaderboardService {
  /**
   * Get full leaderboard data for a company
   */
  async getLeaderboard(companyId: string): Promise<LeaderboardData> {
    // Get current simulation data
    const [simulations, competitors, company, previousSnapshot, allSnapshots, achievements] = await Promise.all([
      prisma.simulation.findMany({
        where: { companyId },
        include: { prompt: { select: { category: true } } },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
      prisma.competitor.findMany({
        where: { companyId },
      }),
      prisma.company.findUnique({
        where: { id: companyId },
      }),
      this.getPreviousWeekSnapshot(companyId),
      prisma.leaderboardSnapshot.findMany({
        where: { companyId },
        orderBy: [{ snapshotYear: 'desc' }, { snapshotWeek: 'desc' }],
        take: 12,
      }),
      prisma.achievement.findMany({
        where: { companyId },
        orderBy: { earnedAt: 'desc' },
        take: 10,
      }),
    ])

    if (!company) {
      throw new Error('Company not found')
    }

    // Calculate current rankings — strictly from discovery sims only
    const discoverySimulations = simulations.filter(sim => isDiscoveryCategory(sim.prompt?.category))
    const rankings = this.calculateRankings(discoverySimulations, competitors, company.name)

    // Find your position
    const yourPosition = rankings.find(r => r.isYou) || null

    // Calculate weekly changes
    const weeklyChange = this.calculateWeeklyChange(yourPosition, previousSnapshot)

    // Find top mover
    const topMover = this.findTopMover(rankings, previousSnapshot)

    // Find biggest threat
    const biggestThreat = this.findBiggestThreat(rankings, yourPosition)

    // Calculate streaks
    const streaks = this.calculateStreaks(allSnapshots, yourPosition)

    // Format historical data
    const historicalData = allSnapshots.map(s => ({
      week: s.snapshotWeek,
      year: s.snapshotYear,
      date: s.snapshotDate.toISOString(),
      yourRank: s.yourRank,
      yourSov: s.yourShareOfVoice,
      yourScore: s.yourScore,
      competitorCount: s.totalCompetitors,
    })).reverse()

    // Format weekly snapshots for charts
    const weeklySnapshots = allSnapshots.map(s => ({
      week: s.snapshotWeek,
      year: s.snapshotYear,
      rankings: s.rankings as unknown as CompetitorRanking[],
    })).reverse()

    return {
      rankings,
      yourPosition,
      weeklyChange,
      topMover,
      biggestThreat,
      achievements: achievements.map(a => ({
        type: a.type,
        title: a.title,
        icon: a.icon,
        description: a.description,
      })),
      streaks,
      historicalData,
      weeklySnapshots,
    }
  }

  /**
   * Calculate rankings from simulation data.
   * Uses same formulae as /analytics/company/:id/sov (dashboard):
   *   visibilityRate  = mentions / totalDiscoverySims * 100
   *   firstChoiceRate = firstPositions / totalDiscoverySims * 100
   *   avgPosition     = avg(recommendationPosition) where mentioned
   */
  private calculateRankings(
    simulations: any[],
    competitors: any[],
    companyName: string
  ): CompetitorRanking[] {
    const totalSims = simulations.length

    const stats: Map<string, { mentions: number; firstPositions: number; positions: number[]; platformMentions: Map<string, number> }> = new Map()

    const newStat = () => ({ mentions: 0, firstPositions: 0, positions: [], platformMentions: new Map<string, number>() })

    // Initialize with company
    stats.set(companyName.toLowerCase(), newStat())

    // Initialize tracked competitors
    competitors.forEach(c => {
      stats.set(c.name.toLowerCase(), newStat())
    })

    // Discover competitors mentioned in discovery simulations only
    const originalNames = new Map<string, string>() // lowercase → original casing
    simulations.forEach(sim => {
      const mc = sim.mentionsCompetitors as any[] || []
      mc.forEach((mention: any) => {
        if (mention?.name && mention.mentioned) {
          const key = mention.name.toLowerCase()
          if (!originalNames.has(key)) originalNames.set(key, mention.name)
          if (!stats.has(key)) {
            stats.set(key, newStat())
          }
        }
      })
    })

    // Pass 1: Discovery sims — company visibility metrics
    simulations.forEach(sim => {
      const platform = (sim as any).aiProvider || 'unknown'
      if (sim.mentionsCompany) {
        const s = stats.get(companyName.toLowerCase())!
        s.mentions++
        s.platformMentions.set(platform, (s.platformMentions.get(platform) || 0) + 1)
        if (sim.recommendationPosition === 1) {
          s.firstPositions++
        }
        if (sim.recommendationPosition != null) {
          s.positions.push(sim.recommendationPosition)
        }
      }

      // Also count competitor mentions from discovery sims
      const mentionsCompetitors = sim.mentionsCompetitors as any[] || []
      const foundInJson = new Set<string>()
      mentionsCompetitors.forEach((mention: any) => {
        if (mention?.name) {
          const key = mention.name.toLowerCase()
          foundInJson.add(key)
          if (mention.mentioned && stats.has(key)) {
            const s = stats.get(key)!
            s.mentions++
            s.platformMentions.set(platform, (s.platformMentions.get(platform) || 0) + 1)
            if (mention.position === 1) {
              s.firstPositions++
            }
            if (mention.position != null) {
              s.positions.push(mention.position)
            }
          }
        }
      })

      // Text search fallback for competitors not in JSON
      const responseLower = (sim.responseText as string || '').toLowerCase()
      if (responseLower) {
        competitors.forEach(c => {
          if (!c.name || foundInJson.has(c.name.toLowerCase())) return
          if (responseLower.includes(c.name.toLowerCase())) {
            const s = stats.get(c.name.toLowerCase())
            if (s) {
              s.mentions++
              s.platformMentions.set(platform, (s.platformMentions.get(platform) || 0) + 1)
            }
          }
        })
      }
    })

    // Leaderboard is strictly discovery-only — no Pass 2 for other buckets

    const rankings: CompetitorRanking[] = []

    // Helper to build a ranking entry
    const buildEntry = (
      name: string,
      id: string | null,
      logoUrl: string | null,
      isYou: boolean
    ): CompetitorRanking => {
      const s = stats.get(name.toLowerCase()) || newStat()
      const visibilityRate = totalSims > 0 ? (s.mentions / totalSims) * 100 : 0
      const firstChoiceRate = totalSims > 0 ? (s.firstPositions / totalSims) * 100 : 0
      const avgPosition = s.positions.length > 0
        ? s.positions.reduce((sum, p) => sum + p, 0) / s.positions.length
        : null
      return {
        competitorId: id,
        competitorName: name,
        logoUrl,
        rank: 0,
        visibilityRate: Number(visibilityRate.toFixed(1)),
        firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
        avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
        mentions: s.mentions,
        firstPositions: s.firstPositions,
        platformMentions: Object.fromEntries(s.platformMentions),
        trend: 'stable',
        rankChange: 0,
        isYou,
      }
    }

    // Add company
    rankings.push(buildEntry(companyName, null, null, true))

    // Add tracked competitors
    const addedNames = new Set<string>([companyName.toLowerCase()])
    competitors.forEach(c => {
      addedNames.add(c.name.toLowerCase())
      rankings.push(buildEntry(c.name, c.id, c.logoUrl || null, false))
    })

    // Add untracked competitors discovered from AI responses (have mentions > 0)
    stats.forEach((s, key) => {
      if (!addedNames.has(key) && s.mentions > 0) {
        const properName = originalNames.get(key) || key
        rankings.push(buildEntry(properName, null, null, false))
      }
    })

    // Sort by visibilityRate descending (same metric as dashboard)
    rankings.sort((a, b) => b.visibilityRate - a.visibilityRate)
    rankings.forEach((r, i) => {
      r.rank = i + 1
    })

    return rankings
  }

  /**
   * Get previous week's snapshot
   */
  private async getPreviousWeekSnapshot(companyId: string) {
    const now = new Date()
    const currentWeek = this.getISOWeek(now)
    const currentYear = now.getFullYear()

    // Get last week's snapshot
    const prevWeek = currentWeek === 1 ? 52 : currentWeek - 1
    const prevYear = currentWeek === 1 ? currentYear - 1 : currentYear

    return prisma.leaderboardSnapshot.findFirst({
      where: {
        companyId,
        OR: [
          { snapshotWeek: prevWeek, snapshotYear: prevYear },
          { snapshotWeek: { lt: currentWeek }, snapshotYear: currentYear },
        ],
      },
      orderBy: [{ snapshotYear: 'desc' }, { snapshotWeek: 'desc' }],
    })
  }

  /**
   * Calculate weekly changes
   */
  private calculateWeeklyChange(
    yourPosition: CompetitorRanking | null,
    previousSnapshot: any
  ): LeaderboardData['weeklyChange'] {
    if (!yourPosition || !previousSnapshot) {
      return { rankChange: 0, visibilityRateChange: 0, firstChoiceRateChange: 0 }
    }

    return {
      rankChange: previousSnapshot.yourRank - yourPosition.rank, // Positive = improved
      visibilityRateChange: Number((yourPosition.visibilityRate - (previousSnapshot.yourShareOfVoice || 0)).toFixed(1)),
      firstChoiceRateChange: Number((yourPosition.firstChoiceRate - (previousSnapshot.yourFirstChoiceRate || 0)).toFixed(1)),
    }
  }

  /**
   * Find top mover (biggest rank change)
   */
  private findTopMover(
    rankings: CompetitorRanking[],
    previousSnapshot: any
  ): LeaderboardData['topMover'] {
    if (!previousSnapshot?.rankings) return null

    const prevRankings = previousSnapshot.rankings as CompetitorRanking[]
    let topMover: LeaderboardData['topMover'] = null
    let maxChange = 0

    rankings.forEach(current => {
      const prev = prevRankings.find(p => p.competitorName === current.competitorName)
      if (prev) {
        const change = Math.abs(prev.rank - current.rank)
        if (change > maxChange) {
          maxChange = change
          topMover = {
            name: current.competitorName,
            rankChange: change,
            direction: prev.rank > current.rank ? 'up' : 'down',
          }
        }
      }
    })

    return topMover
  }

  /**
   * Find biggest threat
   */
  private findBiggestThreat(
    rankings: CompetitorRanking[],
    yourPosition: CompetitorRanking | null
  ): LeaderboardData['biggestThreat'] {
    if (!yourPosition) return null

    const competitors = rankings.filter(r => !r.isYou)
    if (competitors.length === 0) return null

    // Threat is the competitor closest above you or with highest visibility below
    const aboveYou = competitors.filter(c => c.rank < yourPosition.rank)
    const belowYou = competitors.filter(c => c.rank > yourPosition.rank && c.visibilityRate > yourPosition.visibilityRate * 0.8)

    if (aboveYou.length > 0) {
      const closest = aboveYou.reduce((a, b) => a.rank > b.rank ? a : b)
      return {
        name: closest.competitorName,
        reason: `Ranked #${closest.rank} with ${closest.visibilityRate.toFixed(1)}% visibility`,
      }
    }

    if (belowYou.length > 0) {
      const rising = belowYou.reduce((a, b) => a.visibilityRate > b.visibilityRate ? a : b)
      return {
        name: rising.competitorName,
        reason: `Rising fast with ${rising.visibilityRate.toFixed(1)}% visibility`,
      }
    }

    return null
  }

  /**
   * Calculate achievement streaks
   */
  private calculateStreaks(
    snapshots: any[],
    yourPosition: CompetitorRanking | null
  ): LeaderboardData['streaks'] {
    let firstPlaceStreak = 0
    let topThreeStreak = 0
    let improvementStreak = 0
    let prevRank = yourPosition?.rank || 999

    // Sorted from newest to oldest
    for (const snapshot of snapshots) {
      if (snapshot.yourRank === 1) firstPlaceStreak++
      else break
    }

    for (const snapshot of snapshots) {
      if (snapshot.yourRank <= 3) topThreeStreak++
      else break
    }

    for (const snapshot of snapshots) {
      if (snapshot.yourRank < prevRank) {
        improvementStreak++
        prevRank = snapshot.yourRank
      } else {
        break
      }
    }

    return { firstPlaceStreak, topThreeStreak, improvementStreak }
  }

  /**
   * Create a weekly snapshot
   */
  async createWeeklySnapshot(companyId: string): Promise<void> {
    const leaderboard = await this.getLeaderboard(companyId)
    const now = new Date()
    const week = this.getISOWeek(now)
    const year = now.getFullYear()

    await prisma.leaderboardSnapshot.upsert({
      where: {
        companyId_snapshotWeek_snapshotYear: {
          companyId,
          snapshotWeek: week,
          snapshotYear: year,
        },
      },
      update: {
        rankings: leaderboard.rankings as any,
        yourRank: leaderboard.yourPosition?.rank || 0,
        yourShareOfVoice: leaderboard.yourPosition?.visibilityRate || 0,
        yourMentions: leaderboard.yourPosition?.mentions || 0,
        yourFirstPositions: leaderboard.yourPosition?.firstPositions || 0,
        yourScore: Math.round(leaderboard.yourPosition?.visibilityRate || 0),
        totalCompetitors: leaderboard.rankings.length - 1,
        topMover: leaderboard.topMover as any,
        biggestThreat: leaderboard.biggestThreat as any,
        snapshotDate: now,
      },
      create: {
        companyId,
        snapshotWeek: week,
        snapshotYear: year,
        snapshotDate: now,
        rankings: leaderboard.rankings as any,
        yourRank: leaderboard.yourPosition?.rank || 0,
        yourShareOfVoice: leaderboard.yourPosition?.visibilityRate || 0,
        yourMentions: leaderboard.yourPosition?.mentions || 0,
        yourFirstPositions: leaderboard.yourPosition?.firstPositions || 0,
        yourScore: Math.round(leaderboard.yourPosition?.visibilityRate || 0),
        totalCompetitors: leaderboard.rankings.length - 1,
        topMover: leaderboard.topMover as any,
        biggestThreat: leaderboard.biggestThreat as any,
      },
    })

    // Check and award achievements
    await this.checkAndAwardAchievements(companyId, leaderboard)
  }

  /**
   * Check and award achievements
   */
  private async checkAndAwardAchievements(companyId: string, leaderboard: LeaderboardData): Promise<void> {
    const achievements: Array<{ type: string; title: string; icon: string; description: string }> = []

    // First place achievement
    if (leaderboard.yourPosition?.rank === 1) {
      achievements.push({
        type: 'FIRST_PLACE',
        title: 'Top Dog',
        icon: '🏆',
        description: 'Ranked #1 in your industry!',
      })
    }

    // First place streak achievements
    if (leaderboard.streaks.firstPlaceStreak >= 3) {
      achievements.push({
        type: 'FIRST_PLACE_STREAK_3',
        title: 'Hat Trick',
        icon: '🎩',
        description: '3 consecutive weeks at #1!',
      })
    }

    if (leaderboard.streaks.firstPlaceStreak >= 5) {
      achievements.push({
        type: 'FIRST_PLACE_STREAK_5',
        title: 'Dominant Force',
        icon: '👑',
        description: '5 consecutive weeks at #1!',
      })
    }

    // Visibility milestone achievements
    if (leaderboard.yourPosition && leaderboard.yourPosition.visibilityRate >= 25) {
      achievements.push({
        type: 'VIS_25',
        title: 'Quarter Master',
        icon: '📊',
        description: 'Achieved 25% Visibility Rate!',
      })
    }

    if (leaderboard.yourPosition && leaderboard.yourPosition.visibilityRate >= 50) {
      achievements.push({
        type: 'VIS_50',
        title: 'Market Leader',
        icon: '🌟',
        description: 'Achieved 50% Visibility Rate!',
      })
    }

    // First position wins achievements
    if (leaderboard.yourPosition && leaderboard.yourPosition.firstPositions >= 10) {
      achievements.push({
        type: 'FIRST_POS_10',
        title: 'Serial Winner',
        icon: '🥇',
        description: '10 first-position recommendations!',
      })
    }

    // Big rank improvement
    if (leaderboard.weeklyChange.rankChange >= 3) {
      achievements.push({
        type: 'RANK_UP_3',
        title: 'Rocket Rise',
        icon: '🚀',
        description: 'Jumped 3+ positions in one week!',
      })
    }

    // Save achievements (only new ones)
    for (const ach of achievements) {
      const existing = await prisma.achievement.findFirst({
        where: { companyId, type: ach.type },
      })
      if (!existing) {
        await prisma.achievement.create({
          data: {
            companyId,
            type: ach.type,
            title: ach.title,
            icon: ach.icon,
            description: ach.description,
          },
        })
      }
    }
  }

  /**
   * Get discovered competitors from simulations
   */
  async getDiscoveredCompetitors(companyId: string): Promise<DiscoveredCompetitorData[]> {
    const discovered = await prisma.discoveredCompetitor.findMany({
      where: { companyId, isIgnored: false },
      orderBy: [{ mentionCount: 'desc' }, { lastSeenAt: 'desc' }],
    })

    return discovered.map(d => ({
      id: d.id,
      name: d.name,
      mentionCount: d.mentionCount,
      firstSeenAt: d.firstSeenAt,
      lastSeenAt: d.lastSeenAt,
      isTracked: d.isTracked,
      isIgnored: d.isIgnored,
      confidenceScore: d.confidenceScore,
      sampleContexts: (d.sampleContexts as string[]) || [],
    }))
  }

  /**
   * Process and save discovered competitors from simulation analysis
   */
  async processDiscoveredCompetitor(
    companyId: string,
    name: string,
    context: string,
    simulationId: string
  ): Promise<void> {
    const normalizedName = name.toLowerCase().replace(/[^a-z0-9]/g, '')

    // Check if already tracked as main competitor
    const existingCompetitor = await prisma.competitor.findFirst({
      where: {
        companyId,
        name: { equals: name, mode: 'insensitive' },
      },
    })

    if (existingCompetitor) return

    // Upsert discovered competitor
    const existing = await prisma.discoveredCompetitor.findUnique({
      where: {
        companyId_normalizedName: { companyId, normalizedName },
      },
    })

    if (existing) {
      // Update existing
      const contexts = (existing.sampleContexts as string[]) || []
      if (!contexts.includes(context) && contexts.length < 5) {
        contexts.push(context)
      }
      const simIds = existing.simulationIds || []
      if (!simIds.includes(simulationId)) {
        simIds.push(simulationId)
      }

      await prisma.discoveredCompetitor.update({
        where: { id: existing.id },
        data: {
          mentionCount: existing.mentionCount + 1,
          lastSeenAt: new Date(),
          sampleContexts: contexts,
          simulationIds: simIds,
          confidenceScore: Math.min(1, existing.confidenceScore + 0.05),
        },
      })
    } else {
      // Create new
      await prisma.discoveredCompetitor.create({
        data: {
          companyId,
          name,
          normalizedName,
          mentionCount: 1,
          sampleContexts: [context],
          simulationIds: [simulationId],
          confidenceScore: 0.5,
        },
      })
    }
  }

  /**
   * Add discovered competitor to tracking
   */
  async trackDiscoveredCompetitor(discoveredId: string): Promise<void> {
    const discovered = await prisma.discoveredCompetitor.findUnique({
      where: { id: discoveredId },
    })

    if (!discovered) throw new Error('Discovered competitor not found')

    // Add to main competitors (skip if name already exists)
    const existing = await prisma.competitor.findFirst({
      where: { companyId: discovered.companyId, name: { equals: discovered.name, mode: 'insensitive' } },
    })
    if (!existing) {
      await prisma.competitor.create({
        data: {
          companyId: discovered.companyId,
          name: discovered.name,
          overview: (discovered.sampleContexts as string[])?.[0] || 'Discovered from AI responses',
          source: 'SIMULATION_DISCOVERED',
          confidenceScore: discovered.confidenceScore,
        },
      })
    }

    // Mark as tracked
    await prisma.discoveredCompetitor.update({
      where: { id: discoveredId },
      data: { isTracked: true },
    })
  }

  /**
   * Ignore discovered competitor
   */
  async ignoreDiscoveredCompetitor(discoveredId: string): Promise<void> {
    await prisma.discoveredCompetitor.update({
      where: { id: discoveredId },
      data: { isIgnored: true },
    })
  }

  /**
   * Auto-track top N discovered competitors by mention count
   * This keeps the tracked list dynamic based on AI mentions
   */
  async autoTrackTopCompetitors(companyId: string, limit: number = 15): Promise<number> {
    // Get top discovered competitors by mention count that aren't already tracked or ignored
    const topDiscovered = await prisma.discoveredCompetitor.findMany({
      where: {
        companyId,
        isTracked: false,
        isIgnored: false,
      },
      orderBy: [{ mentionCount: 'desc' }, { confidenceScore: 'desc' }],
      take: limit,
    })

    let trackedCount = 0

    for (const discovered of topDiscovered) {
      // Check if already exists as a competitor (by name)
      const existingCompetitor = await prisma.competitor.findFirst({
        where: {
          companyId,
          name: { equals: discovered.name, mode: 'insensitive' },
        },
      })

      if (!existingCompetitor) {
        // Add to main competitors
        await prisma.competitor.create({
          data: {
            companyId: discovered.companyId,
            name: discovered.name,
            overview: (discovered.sampleContexts as string[])?.[0] || 'Auto-tracked from AI responses',
            source: 'SIMULATION_DISCOVERED',
            confidenceScore: discovered.confidenceScore,
          },
        })
        trackedCount++
      }

      // Mark as tracked
      await prisma.discoveredCompetitor.update({
        where: { id: discovered.id },
        data: { isTracked: true },
      })
    }

    return trackedCount
  }

  /**
   * Get rank history for charts
   */
  async getRankHistory(companyId: string, weeks: number = 12): Promise<Array<{
    week: number
    year: number
    date: string
    rankings: Array<{ name: string; rank: number; sov: number; isYou: boolean }>
  }>> {
    const snapshots = await prisma.leaderboardSnapshot.findMany({
      where: { companyId },
      orderBy: [{ snapshotYear: 'desc' }, { snapshotWeek: 'desc' }],
      take: weeks,
    })

    return snapshots.map(s => ({
      week: s.snapshotWeek,
      year: s.snapshotYear,
      date: s.snapshotDate.toISOString(),
      rankings: (s.rankings as any[]).map(r => ({
        name: r.competitorName,
        rank: r.rank,
        sov: r.visibilityRate,
        isYou: r.isYou,
      })),
    })).reverse()
  }

  /**
   * Get first position wins breakdown
   */
  async getFirstPositionStats(companyId: string): Promise<{
    total: number
    byTopic: Array<{ topic: string; wins: number; total: number }>
    byPlatform: Array<{ platform: string; wins: number; total: number }>
    weeklyTrend: Array<{ week: number; wins: number }>
  }> {
    const simulations = await prisma.simulation.findMany({
      where: { companyId },
      include: { prompt: { select: { topic: true, category: true } } },
      orderBy: { createdAt: 'desc' },
    })

    const discoverySimulations = simulations.filter(s => isDiscoveryCategory(s.prompt?.category))

    const total = discoverySimulations.filter(s => s.recommendationPosition === 1).length

    // By topic
    const topicMap = new Map<string, { wins: number; total: number }>()
    discoverySimulations.forEach(s => {
      const topic = s.prompt.topic || 'General'
      if (!topicMap.has(topic)) {
        topicMap.set(topic, { wins: 0, total: 0 })
      }
      const t = topicMap.get(topic)!
      t.total++
      if (s.recommendationPosition === 1) t.wins++
    })
    const byTopic = Array.from(topicMap.entries()).map(([topic, stats]) => ({
      topic,
      ...stats,
    })).sort((a, b) => b.wins - a.wins)

    // By platform/provider
    const platformMap = new Map<string, { wins: number; total: number }>()
    discoverySimulations.forEach(s => {
      const platform = s.aiProvider
      if (!platformMap.has(platform)) {
        platformMap.set(platform, { wins: 0, total: 0 })
      }
      const p = platformMap.get(platform)!
      p.total++
      if (s.recommendationPosition === 1) p.wins++
    })
    const byPlatform = Array.from(platformMap.entries()).map(([platform, stats]) => ({
      platform,
      ...stats,
    })).sort((a, b) => b.wins - a.wins)

    // Weekly trend
    const weeklyMap = new Map<number, number>()
    discoverySimulations.forEach(s => {
      const week = this.getISOWeek(s.createdAt)
      if (!weeklyMap.has(week)) {
        weeklyMap.set(week, 0)
      }
      if (s.recommendationPosition === 1) {
        weeklyMap.set(week, weeklyMap.get(week)! + 1)
      }
    })
    const weeklyTrend = Array.from(weeklyMap.entries())
      .map(([week, wins]) => ({ week, wins }))
      .sort((a, b) => a.week - b.week)
      .slice(-12)

    return { total, byTopic, byPlatform, weeklyTrend }
  }

  /**
   * Get competitor head-to-head comparison
   */
  async getHeadToHead(companyId: string, competitorName?: string): Promise<Array<{
    competitorName: string
    yourWins: number
    theirWins: number
    ties: number
    total: number
    winRate: number
  }>> {
    const simulations = await prisma.simulation.findMany({
      where: { companyId },
      include: { prompt: { select: { category: true } } },
    })

    const comparisonSimulations = simulations.filter(sim => (sim.prompt?.category || '').toLowerCase() === 'comparison')

    const competitors = await prisma.competitor.findMany({
      where: { companyId },
    })

    const h2h = new Map<string, { yourWins: number; theirWins: number; ties: number; total: number }>()

    competitors.forEach(c => {
      if (competitorName && c.name.toLowerCase() !== competitorName.toLowerCase()) return
      h2h.set(c.name, { yourWins: 0, theirWins: 0, ties: 0, total: 0 })
    })

    comparisonSimulations.forEach(sim => {
      const mentionsCompetitors = sim.mentionsCompetitors as any[] || []
      const yourPosition = sim.recommendationPosition

      mentionsCompetitors.forEach((mention: any) => {
        if (!mention?.name || !h2h.has(mention.name)) return

        const stats = h2h.get(mention.name)!
        stats.total++

        const theirPosition = mention.position

        if (yourPosition && theirPosition) {
          if (yourPosition < theirPosition) stats.yourWins++
          else if (theirPosition < yourPosition) stats.theirWins++
          else stats.ties++
        } else if (yourPosition && !theirPosition) {
          stats.yourWins++
        } else if (!yourPosition && theirPosition) {
          stats.theirWins++
        } else {
          stats.ties++
        }
      })
    })

    return Array.from(h2h.entries()).map(([name, stats]) => ({
      competitorName: name,
      ...stats,
      winRate: stats.total > 0 ? (stats.yourWins / stats.total) * 100 : 0,
    })).sort((a, b) => b.winRate - a.winRate)
  }

  /**
   * Get ISO week number
   */
  private getISOWeek(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
    const dayNum = d.getUTCDay() || 7
    d.setUTCDate(d.getUTCDate() + 4 - dayNum)
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
    return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
  }
}

export default new LeaderboardService()
