'use client'

import { useEffect, useState, useMemo } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import api from '@/lib/api'
import { formatPercentage } from '@/lib/utils'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
} from 'recharts'

interface CompetitorRanking {
  competitorId: string | null
  competitorName: string
  logoUrl: string | null
  rank: number
  shareOfVoice: number
  mentions: number
  firstPositions: number
  score: number
  trend: 'up' | 'down' | 'stable'
  rankChange: number
  isYou: boolean
}

interface LeaderboardData {
  rankings: CompetitorRanking[]
  yourPosition: CompetitorRanking | null
  weeklyChange: {
    rankChange: number
    sovChange: number
    mentionsChange: number
    firstPositionsChange: number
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

interface DiscoveredCompetitor {
  id: string
  name: string
  mentionCount: number
  firstSeenAt: string
  lastSeenAt: string
  isTracked: boolean
  confidenceScore: number
  sampleContexts: string[]
}

interface FirstPositionStats {
  total: number
  byTopic: Array<{ topic: string; wins: number; total: number }>
  byPlatform: Array<{ platform: string; wins: number; total: number }>
  weeklyTrend: Array<{ week: number; wins: number }>
}

interface HeadToHead {
  competitorName: string
  yourWins: number
  theirWins: number
  ties: number
  total: number
  winRate: number
}

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

export default function LeaderboardPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const companyId = params.id as string

  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null)
  const [discovered, setDiscovered] = useState<DiscoveredCompetitor[]>([])
  const [firstPosStats, setFirstPosStats] = useState<FirstPositionStats | null>(null)
  const [headToHead, setHeadToHead] = useState<HeadToHead[]>([])
  const [rankHistory, setRankHistory] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [company, setCompany] = useState<any>(null)

  const tabParam = searchParams.get('tab')
  const initialTab = (tabParam === 'discovered' || tabParam === 'trends' || tabParam === 'battles') ? tabParam : 'leaderboard'
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'trends' | 'battles' | 'discovered'>(initialTab)
  const [showAllCompetitors, setShowAllCompetitors] = useState(false)

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      const [
        companyRes,
        leaderboardRes,
        discoveredRes,
        firstPosRes,
        h2hRes,
        historyRes,
      ] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/leaderboard/company/${companyId}`),
        api.get(`/leaderboard/company/${companyId}/discovered`).catch(() => ({ data: [] })),
        api.get(`/leaderboard/company/${companyId}/first-positions`).catch(() => ({ data: null })),
        api.get(`/leaderboard/company/${companyId}/head-to-head`).catch(() => ({ data: [] })),
        api.get(`/leaderboard/company/${companyId}/history?weeks=12`).catch(() => ({ data: [] })),
      ])

      setCompany(companyRes.data.company)
      setLeaderboard(leaderboardRes.data)
      setDiscovered(discoveredRes.data || [])
      setFirstPosStats(firstPosRes.data)
      setHeadToHead(h2hRes.data || [])
      setRankHistory(historyRes.data || [])
    } catch (err) {
      console.error('Failed to load leaderboard:', err)
    } finally {
      setLoading(false)
    }
  }

  const trackCompetitor = async (id: string) => {
    try {
      await api.post(`/leaderboard/discovered/${id}/track`)
      await loadData()
    } catch (err) {
      console.error('Failed to track competitor:', err)
    }
  }

  const ignoreCompetitor = async (id: string) => {
    try {
      await api.post(`/leaderboard/discovered/${id}/ignore`)
      setDiscovered(prev => prev.filter(d => d.id !== id))
    } catch (err) {
      console.error('Failed to ignore competitor:', err)
    }
  }

  const createSnapshot = async () => {
    try {
      await api.post(`/leaderboard/company/${companyId}/snapshot`)
      await loadData()
    } catch (err) {
      console.error('Failed to create snapshot:', err)
    }
  }

  const rankTrendData = useMemo(() => {
    if (!rankHistory.length) return []
    return rankHistory.map((h: any) => {
      const yourRanking = h.rankings?.find((r: any) => r.isYou)
      return {
        week: `W${h.week}`,
        yourRank: yourRanking?.rank || 0,
        yourSov: yourRanking?.sov || 0,
      }
    })
  }, [rankHistory])

  const sovComparisonData = useMemo(() => {
    if (!leaderboard) return []
    return leaderboard.rankings.slice(0, 8).map((r, i) => ({
      name: r.competitorName.length > 12 ? r.competitorName.slice(0, 12) + '...' : r.competitorName,
      sov: r.shareOfVoice,
      mentions: r.mentions,
      firstWins: r.firstPositions,
      score: r.score,
      fill: r.isYou ? '#10b981' : COLORS[i % COLORS.length],
    }))
  }, [leaderboard])

  const h2hChartData = useMemo(() => {
    return headToHead.slice(0, 6).map(h => ({
      name: h.competitorName.length > 10 ? h.competitorName.slice(0, 10) + '...' : h.competitorName,
      yourWins: h.yourWins,
      theirWins: h.theirWins,
      ties: h.ties,
      winRate: h.winRate,
    }))
  }, [headToHead])

  const firstPosChartData = useMemo(() => {
    if (!firstPosStats) return []
    return firstPosStats.byPlatform.map((p, i) => ({
      name: p.platform,
      wins: p.wins,
      total: p.total,
      rate: p.total > 0 ? (p.wins / p.total) * 100 : 0,
      fill: COLORS[i % COLORS.length],
    }))
  }, [firstPosStats])

  const getRankTier = (rank: number) => {
    if (rank === 1) return { tier: 'LEGENDARY', color: 'from-yellow-400 via-amber-500 to-orange-500', glow: 'shadow-amber-500/50', icon: '👑', bg: 'bg-gradient-to-br from-amber-50 to-yellow-100' }
    if (rank === 2) return { tier: 'ELITE', color: 'from-slate-300 via-slate-400 to-slate-500', glow: 'shadow-slate-400/50', icon: '🥈', bg: 'bg-gradient-to-br from-slate-50 to-slate-100' }
    if (rank === 3) return { tier: 'CHAMPION', color: 'from-orange-400 via-amber-600 to-orange-700', glow: 'shadow-orange-500/50', icon: '🥉', bg: 'bg-gradient-to-br from-orange-50 to-amber-100' }
    if (rank <= 5) return { tier: 'MASTER', color: 'from-purple-400 via-violet-500 to-purple-600', glow: 'shadow-purple-500/30', icon: '💎', bg: 'bg-gradient-to-br from-purple-50 to-violet-100' }
    if (rank <= 10) return { tier: 'EXPERT', color: 'from-blue-400 via-sky-500 to-blue-600', glow: 'shadow-blue-500/30', icon: '⭐', bg: 'bg-gradient-to-br from-blue-50 to-sky-100' }
    if (rank <= 20) return { tier: 'RISING', color: 'from-emerald-400 via-teal-500 to-emerald-600', glow: 'shadow-emerald-500/30', icon: '🌟', bg: 'bg-gradient-to-br from-emerald-50 to-teal-100' }
    return { tier: 'CHALLENGER', color: 'from-slate-400 via-slate-500 to-slate-600', glow: 'shadow-slate-400/20', icon: '🎯', bg: 'bg-gradient-to-br from-slate-50 to-slate-100' }
  }

  const getChangeIndicator = (change: number) => {
    if (change > 0) return { text: `+${change}`, color: 'text-emerald-500', bg: 'bg-emerald-500/10', icon: '↑', gradient: 'from-emerald-500 to-teal-500' }
    if (change < 0) return { text: `${change}`, color: 'text-rose-500', bg: 'bg-rose-500/10', icon: '↓', gradient: 'from-rose-500 to-red-500' }
    return { text: '—', color: 'text-slate-400', bg: 'bg-slate-100', icon: '→', gradient: 'from-slate-400 to-slate-500' }
  }

  if (loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading leaderboard..." />
      </AppShell>
    )
  }

  const yourRank = leaderboard?.yourPosition?.rank || 0
  const tier = getRankTier(yourRank)

  return (
    <AppShell companyId={companyId} companyName={company?.name} companyLogoUrl={company?.logoUrl}>
      <PageHeader
        badge="Leaderboard"
        title={`${company?.name || 'Your Brand'} leaderboard`}
        subtitle="Discovery rankings plus comparison battles. Track rank momentum, head-to-head results, and newly discovered competitors."
        logoUrl={company?.logoUrl}
        actions={
          <Button
            onClick={createSnapshot}
            className="bg-slate-900 text-white hover:bg-slate-800"
          >
            Snapshot
          </Button>
        }
      />

      <div className="space-y-8">
        {/* Your Position - Hero Card */}
        {leaderboard?.yourPosition && (
          <div className={`relative overflow-hidden rounded-3xl ${tier.bg} border border-slate-200/70 shadow-xl ${tier.glow}`}>
            {/* Decorative elements */}
            <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-white/60 to-transparent rounded-full -translate-y-1/2 translate-x-1/2" />
            <div className="absolute bottom-0 left-0 w-48 h-48 bg-gradient-to-tr from-slate-200/60 to-transparent rounded-full translate-y-1/2 -translate-x-1/2" />

            <div className="relative p-8">
              <div className="flex flex-col lg:flex-row items-center gap-8">
                {/* Rank Badge */}
                <div className="relative">
                  <div className={`w-32 h-32 rounded-2xl bg-gradient-to-br ${tier.color} flex items-center justify-center shadow-2xl ${tier.glow} transform hover:scale-105 transition-transform`}>
                    <div className="text-center">
                      <div className="text-5xl font-black text-white drop-shadow-lg">#{yourRank}</div>
                    </div>
                  </div>
                  <div className="absolute -top-3 -right-3 text-4xl animate-bounce">{tier.icon}</div>
                  <div className={`absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-gradient-to-r ${tier.color} text-[10px] font-black text-white tracking-wider shadow-lg`}>
                    {tier.tier}
                  </div>
                </div>

                {/* Company Info */}
                <div className="flex-1 text-center lg:text-left">
                  <h2 className="text-3xl font-bold text-slate-900">{company?.name || 'Your Brand'}</h2>
                  <div className="flex items-center justify-center lg:justify-start gap-3 mt-2">
                    <div className={`inline-flex items-center gap-1 px-3 py-1 rounded-full ${getChangeIndicator(leaderboard.weeklyChange.rankChange).bg}`}>
                      <span className={`font-bold ${getChangeIndicator(leaderboard.weeklyChange.rankChange).color}`}>
                        {getChangeIndicator(leaderboard.weeklyChange.rankChange).icon} {Math.abs(leaderboard.weeklyChange.rankChange)} positions
                      </span>
                    </div>
                    <span className="text-slate-500 text-sm">vs last week</span>
                  </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard
                    icon="⚡"
                    label="DISCOVERY SCORE"
                    value={leaderboard.yourPosition.score.toString()}
                    change={null}
                    gradient="from-amber-400 to-orange-500"
                  />
                  <StatCard
                    icon="📊"
                    label="VISIBILITY RATE"
                    value={formatPercentage(leaderboard.yourPosition.shareOfVoice)}
                    change={leaderboard.weeklyChange.sovChange}
                    gradient="from-blue-400 to-indigo-500"
                  />
                  <StatCard
                    icon="💬"
                    label="DISCOVERY MENTIONS"
                    value={leaderboard.yourPosition.mentions.toString()}
                    change={leaderboard.weeklyChange.mentionsChange}
                    gradient="from-emerald-400 to-teal-500"
                  />
                  <StatCard
                    icon="🥇"
                    label="FIRST WINS (DISCOVERY)"
                    value={leaderboard.yourPosition.firstPositions.toString()}
                    change={leaderboard.weeklyChange.firstPositionsChange}
                    gradient="from-purple-400 to-pink-500"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Streaks & Achievements Row */}
        {leaderboard && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Streaks */}
            <Card hover noPadding className="border-white/40 bg-white/80">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-red-500 flex items-center justify-center">
                    <span className="text-xl">🔥</span>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900">Active Streaks</h3>
                    <p className="text-xs text-slate-500">Keep the momentum going.</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <StreakBadge
                    icon="👑"
                    count={leaderboard.streaks.firstPlaceStreak}
                    label="First Place"
                    description="weeks at #1"
                    color="from-yellow-500 to-amber-600"
                  />
                  <StreakBadge
                    icon="🏅"
                    count={leaderboard.streaks.topThreeStreak}
                    label="Top 3"
                    description="weeks in podium"
                    color="from-slate-400 to-slate-600"
                  />
                  <StreakBadge
                    icon="📈"
                    count={leaderboard.streaks.improvementStreak}
                    label="Rising"
                    description="weeks climbing"
                    color="from-emerald-500 to-teal-600"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Achievements */}
            <Card hover noPadding className="border-white/40 bg-white/80">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                    <span className="text-xl">🏆</span>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900">Achievements</h3>
                    <p className="text-xs text-slate-500">Badges of honor</p>
                  </div>
                </div>
                {leaderboard.achievements.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                    <span className="text-4xl mb-2">🎮</span>
                    <p className="text-sm">Keep climbing to unlock achievements.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {leaderboard.achievements.slice(0, 4).map((ach, i) => (
                      <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-white hover:bg-slate-50 transition-colors border border-slate-200/60">
                        <span className="text-2xl">{ach.icon}</span>
                        <div>
                          <div className="font-semibold text-slate-900 text-sm">{ach.title}</div>
                          <div className="text-xs text-slate-500">{ach.description}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Alert Cards */}
        {leaderboard && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {leaderboard.topMover && (
              <div className={`rounded-2xl p-5 ${leaderboard.topMover.direction === 'up' ? 'bg-emerald-50 border border-emerald-200' : 'bg-rose-50 border border-rose-200'}`}>
                <div className="flex items-center gap-4">
                  <span className="text-4xl">{leaderboard.topMover.direction === 'up' ? '🚀' : '📉'}</span>
                  <div>
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Top Mover This Week</div>
                    <div className="text-lg font-bold text-slate-900 mt-1">
                      <span className={leaderboard.topMover.direction === 'up' ? 'text-emerald-600' : 'text-rose-600'}>
                        {leaderboard.topMover.name}
                      </span>{' '}
                      moved {leaderboard.topMover.rankChange} positions {leaderboard.topMover.direction}.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {leaderboard.biggestThreat && (
              <div className="rounded-2xl p-5 bg-amber-50 border border-amber-200">
                <div className="flex items-center gap-4">
                  <span className="text-4xl">⚠️</span>
                  <div>
                    <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Biggest Threat</div>
                    <div className="text-lg font-bold text-slate-900 mt-1">
                      <span className="text-amber-600">{leaderboard.biggestThreat.name}</span> — {leaderboard.biggestThreat.reason}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 p-1 rounded-2xl bg-white/70 border border-slate-200/70 shadow-sm overflow-x-auto">
          {[
            { key: 'leaderboard', label: 'Leaderboard', icon: '🏆' },
            { key: 'trends', label: 'Trends & Charts', icon: '📈' },
            { key: 'battles', label: 'Head-to-Head', icon: '⚔️' },
            { key: 'discovered', label: 'Discovered', icon: '🔍', badge: discovered.length },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === tab.key
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-white'
              }`}
            >
              <span className="text-lg">{tab.icon}</span>
              {tab.label}
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === tab.key ? 'bg-white/20 text-white' : 'bg-rose-500 text-white'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'leaderboard' && leaderboard && (
          <div className="space-y-6">
            {/* Rankings Table */}
            <div className="rounded-2xl bg-white/80 border border-slate-200/70 overflow-hidden">
              <div className="p-6 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Current Rankings</h3>
                  <p className="text-sm text-slate-500">Discovery prompts only. Rank changes and first-position wins vs last week.</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="text-xs font-semibold text-emerald-600">LIVE</span>
                  </div>
                  {leaderboard.rankings.length > 5 && (
                    <button
                      onClick={() => setShowAllCompetitors(!showAllCompetitors)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors text-sm font-medium text-slate-700"
                    >
                      <span>{leaderboard.rankings.length} competitors</span>
                      <svg
                        className={`w-4 h-4 transition-transform ${showAllCompetitors ? 'rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Rank</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Competitor</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Score</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Vis Rate</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Disc mentions</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">First Wins</th>
                      <th className="px-6 py-4 text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(showAllCompetitors ? leaderboard.rankings : leaderboard.rankings.slice(0, 5)).map((ranking) => {
                      const rankTier = getRankTier(ranking.rank)
                      const change = getChangeIndicator(ranking.rankChange)
                      return (
                        <tr
                          key={ranking.competitorId || 'you'}
                          className={`${ranking.isYou ? 'bg-emerald-50' : 'hover:bg-slate-50'} transition-colors`}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${rankTier.color} flex items-center justify-center shadow-lg ${rankTier.glow}`}>
                                {ranking.rank <= 3 ? (
                                  <span className="text-2xl">{rankTier.icon}</span>
                                ) : (
                                  <span className="text-lg font-bold text-white">#{ranking.rank}</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-slate-900 flex items-center justify-center overflow-hidden">
                                <img
                                  src={ranking.logoUrl || `https://logo.clearbit.com/${ranking.competitorName.toLowerCase().replace(/\s+/g, '')}.com`}
                                  alt={ranking.competitorName}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    const img = e.target as HTMLImageElement
                                    if (!img.dataset.fallback) {
                                      img.dataset.fallback = 'true'
                                      img.src = `https://www.google.com/s2/favicons?domain=${ranking.competitorName.toLowerCase().replace(/\s+/g, '')}.com&sz=64`
                                    } else {
                                      img.style.display = 'none'
                                      ;(img.nextElementSibling as HTMLElement)?.classList.remove('hidden')
                                    }
                                  }}
                                />
                                <span className="text-sm font-bold text-white hidden">{ranking.competitorName[0]}</span>
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className={`font-semibold ${ranking.isYou ? 'text-emerald-600' : 'text-slate-900'}`}>
                                    {ranking.competitorName}
                                  </span>
                                  {ranking.isYou && (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">YOU</span>
                                  )}
                                </div>
                                <a
                                  href={`https://${ranking.competitorName.toLowerCase().replace(/\s+/g, '')}.com`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs text-slate-400 hover:text-slate-600"
                                >
                                  {ranking.competitorName.toLowerCase().replace(/\s+/g, '')}.com
                                </a>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="font-mono font-bold text-slate-900 text-lg">{ranking.score}</span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="text-slate-600">{formatPercentage(ranking.shareOfVoice)}</span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="text-slate-600">{ranking.mentions}</span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <span className="text-slate-600">{ranking.firstPositions}</span>
                          </td>
                          <td className="px-6 py-4 text-center">
                            <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${change.bg} ${change.color}`}>
                              {change.icon} {Math.abs(ranking.rankChange) || '—'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {leaderboard.rankings.length <= 1 && (
                <div className="p-8 text-center text-slate-400">
                  <span className="text-4xl mb-4 block">🎯</span>
                  Analyze more competitors to populate the leaderboard...
                </div>
              )}

              {!showAllCompetitors && leaderboard.rankings.length > 5 && (
                <div className="p-4 border-t border-slate-200">
                  <button
                    onClick={() => setShowAllCompetitors(true)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-medium text-slate-700"
                  >
                    <span>Show all {leaderboard.rankings.length} competitors</span>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </div>
              )}

              {showAllCompetitors && leaderboard.rankings.length > 5 && (
                <div className="p-4 border-t border-slate-200">
                  <button
                    onClick={() => setShowAllCompetitors(false)}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-medium text-slate-700"
                  >
                    <span>Show less</span>
                    <svg className="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Discovery SOV Chart */}
            {sovComparisonData.length > 1 && (
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-6">
                <h3 className="text-lg font-bold text-slate-900 mb-6">Visibility Rate Battle</h3>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={sovComparisonData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" domain={[0, 'auto']} tickFormatter={(v) => `${v.toFixed(0)}%`} stroke="#94a3b8" />
                      <YAxis type="category" dataKey="name" width={100} stroke="#94a3b8" />
                      <Tooltip
                        formatter={(value: number) => [`${value.toFixed(1)}%`, 'Vis Rate']}
                        contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px' }}
                        labelStyle={{ color: '#0f172a' }}
                      />
                      <Bar dataKey="sov" radius={[0, 8, 8, 0]}>
                        {sovComparisonData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'trends' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-6">
              <h3 className="text-lg font-bold text-slate-900 mb-2">Discovery Rank Over Time</h3>
              <p className="text-sm text-slate-500 mb-6">Track your discovery position week by week</p>
              {rankTrendData.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                  <span className="text-5xl mb-4 block">📊</span>
                  Not enough historical data yet. Save snapshots to track trends!
                </div>
              ) : (
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={rankTrendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="week" stroke="#94a3b8" />
                      <YAxis reversed domain={[1, 'auto']} stroke="#94a3b8" />
                      <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px' }} />
                      <Line
                        type="monotone"
                        dataKey="yourRank"
                        name="Your Rank"
                        stroke="#10b981"
                        strokeWidth={3}
                        dot={{ fill: '#10b981', r: 6, strokeWidth: 2, stroke: '#ffffff' }}
                        activeDot={{ r: 8, stroke: '#10b981', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {firstPosStats && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-6">
                  <h3 className="text-lg font-bold text-slate-900 mb-6">Discovery First Position Wins</h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={firstPosChartData}
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={80}
                          paddingAngle={2}
                          dataKey="wins"
                          label={({ name, wins }) => `${name}: ${wins}`}
                        >
                          {firstPosChartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.fill} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="text-center mt-4">
                    <div className="text-4xl font-black bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">{firstPosStats.total}</div>
                    <div className="text-sm text-slate-500">Total discovery first-position wins</div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-6">
                  <h3 className="text-lg font-bold text-slate-900 mb-6">Discovery win rate by topic</h3>
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-2">
                    {firstPosStats.byTopic.slice(0, 8).map((topic) => {
                      const rate = topic.total > 0 ? (topic.wins / topic.total) * 100 : 0
                      return (
                        <div key={topic.topic} className="space-y-1">
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-600">{topic.topic}</span>
                            <span className="font-medium text-slate-900">{topic.wins}/{topic.total} ({rate.toFixed(0)}%)</span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'battles' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-6">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-3xl">⚔️</span>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Head-to-Head Battles</h3>
                  <p className="text-sm text-slate-500">Comparison prompts only. Direct comparison against each competitor.</p>
                </div>
              </div>

              {headToHead.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                  <span className="text-5xl mb-4 block">🎮</span>
                  No head-to-head data available yet. Run more simulations!
                </div>
              ) : (
                <>
                  <div className="h-80 mb-8">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={h2hChartData} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" stroke="#94a3b8" />
                        <YAxis type="category" dataKey="name" width={100} stroke="#94a3b8" />
                        <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px' }} />
                        <Legend />
                        <Bar dataKey="yourWins" name="Your Wins" fill="#10b981" stackId="a" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="theirWins" name="Their Wins" fill="#ef4444" stackId="a" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="ties" name="Ties" fill="#64748b" stackId="a" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {headToHead.map(h2h => {
                      const isWinning = h2h.yourWins > h2h.theirWins
                      const isTied = h2h.yourWins === h2h.theirWins
                      return (
                        <div
                          key={h2h.competitorName}
                          className={`rounded-xl p-5 border ${
                            isWinning
                              ? 'bg-emerald-50 border-emerald-200'
                              : isTied
                              ? 'bg-white border-slate-200'
                              : 'bg-rose-50 border-rose-200'
                          }`}
                        >
                          <div className="flex justify-between items-start mb-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-slate-900/90 flex items-center justify-center overflow-hidden">
                                <img
                                  src={`https://logo.clearbit.com/${h2h.competitorName.toLowerCase().replace(/\s+/g, '')}.com`}
                                  alt={h2h.competitorName}
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    const img = e.target as HTMLImageElement
                                    if (!img.dataset.fallback) {
                                      img.dataset.fallback = 'true'
                                      img.src = `https://www.google.com/s2/favicons?domain=${h2h.competitorName.toLowerCase().replace(/\s+/g, '')}.com&sz=64`
                                    } else {
                                      img.style.display = 'none'
                                    }
                                  }}
                                />
                              </div>
                              <div>
                                <div className="font-semibold text-slate-900">{h2h.competitorName}</div>
                                <div className="text-xs text-slate-500">{h2h.total} battles</div>
                              </div>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-xs font-bold ${
                              isWinning ? 'bg-emerald-100 text-emerald-700' : isTied ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-700'
                            }`}>
                              {isWinning ? 'WINNING' : isTied ? 'TIED' : 'LOSING'}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-center mb-4">
                            <div>
                              <div className="text-2xl font-bold text-emerald-600">{h2h.yourWins}</div>
                              <div className="text-[10px] text-slate-500 uppercase">Your Wins</div>
                            </div>
                            <div>
                              <div className="text-2xl font-bold text-slate-400">{h2h.ties}</div>
                              <div className="text-[10px] text-slate-500 uppercase">Ties</div>
                            </div>
                            <div>
                              <div className="text-2xl font-bold text-rose-600">{h2h.theirWins}</div>
                              <div className="text-[10px] text-slate-500 uppercase">Their Wins</div>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-500">Win Rate</span>
                              <span className="font-semibold text-slate-900">{h2h.winRate.toFixed(0)}%</span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${isWinning ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-gradient-to-r from-rose-500 to-red-500'}`}
                                style={{ width: `${h2h.winRate}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'discovered' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-6">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-3xl">🔍</span>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Discovered Competitors</h3>
                  <p className="text-sm text-slate-500">AI found these competitors in your simulation responses</p>
                </div>
              </div>

              {discovered.length === 0 ? (
                <div className="text-center py-16">
                  <span className="text-5xl mb-4 block">🎯</span>
                  <div className="text-slate-600 mb-2">No new competitors discovered yet.</div>
                  <div className="text-sm text-slate-500">Run more simulations to discover competitors mentioned by AI</div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {discovered.map(comp => (
                    <div key={comp.id} className="rounded-xl bg-white border border-slate-200 p-5 hover:border-slate-300 transition-all">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl bg-slate-900 flex items-center justify-center overflow-hidden">
                            <img
                              src={`https://logo.clearbit.com/${comp.name.toLowerCase().replace(/\s+/g, '')}.com`}
                              alt={comp.name}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                const img = e.target as HTMLImageElement
                                if (!img.dataset.fallback) {
                                  img.dataset.fallback = 'true'
                                  img.src = `https://www.google.com/s2/favicons?domain=${comp.name.toLowerCase().replace(/\s+/g, '')}.com&sz=64`
                                } else {
                                  img.style.display = 'none'
                                }
                              }}
                            />
                            <span className="text-lg font-bold text-white hidden">{comp.name[0]}</span>
                          </div>
                          <div>
                            <h4 className="font-semibold text-slate-900">{comp.name}</h4>
                            <a
                              href={`https://${comp.name.toLowerCase().replace(/\s+/g, '')}.com`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-emerald-600 hover:text-emerald-700"
                            >
                              {comp.name.toLowerCase().replace(/\s+/g, '')}.com
                            </a>
                          </div>
                        </div>
                        <div className="px-3 py-1 rounded-full bg-amber-100 border border-amber-200 text-amber-700 text-xs font-bold">
                          {comp.mentionCount} mentions
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-slate-500 mb-4">
                        <span>Confidence: {Math.round(comp.confidenceScore * 100)}%</span>
                        <span>First seen: {new Date(comp.firstSeenAt).toLocaleDateString()}</span>
                      </div>

                      {comp.sampleContexts.length > 0 && (
                        <div className="text-xs text-slate-500 italic bg-slate-50 p-3 rounded-lg mb-4 line-clamp-2">
                          "{comp.sampleContexts[0].slice(0, 120)}..."
                        </div>
                      )}

                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white border-0"
                          onClick={() => trackCompetitor(comp.id)}
                        >
                          Track
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-slate-200 text-slate-600 hover:text-slate-800 hover:bg-slate-50"
                          onClick={() => ignoreCompetitor(comp.id)}
                        >
                          Ignore
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}

function StatCard({
  icon,
  label,
  value,
  change,
  gradient,
}: {
  icon: string
  label: string
  value: string
  change: number | null
  gradient: string
}) {
  const changeColor = change === null ? '' : change >= 0 ? 'text-emerald-600' : 'text-rose-500'
  const changeText = change === null ? '' : change >= 0 ? `+${change.toFixed(1)}` : change.toFixed(1)

  return (
    <div className="bg-white/80 rounded-xl p-4 border border-slate-200/70 shadow-sm">
      <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${gradient} flex items-center justify-center mb-2 shadow-lg`}>
        <span className="text-base">{icon}</span>
      </div>
      <div className="text-2xl font-bold text-slate-900">{value}</div>
      <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{label}</div>
      {change !== null && (
        <div className={`text-xs font-semibold ${changeColor} mt-1`}>{changeText}</div>
      )}
    </div>
  )
}

function StreakBadge({
  icon,
  count,
  label,
  description,
  color,
}: {
  icon: string
  count: number
  label: string
  description: string
  color: string
}) {
  const isActive = count > 0
  return (
    <div className={`relative text-center p-4 rounded-xl border transition-all ${
      isActive
        ? `bg-gradient-to-br ${color} border-transparent shadow-lg`
        : 'bg-slate-50 border-slate-200'
    }`}>
      <div className="text-3xl mb-2">{icon}</div>
      <div className={`text-3xl font-black ${isActive ? 'text-white' : 'text-slate-400'}`}>{count}</div>
      <div className={`text-xs font-semibold ${isActive ? 'text-white/90' : 'text-slate-500'}`}>{label}</div>
      <div className={`text-[10px] ${isActive ? 'text-white/70' : 'text-slate-400'}`}>{description}</div>
      {isActive && (
        <div className="absolute -top-1 -right-1 w-3 h-3 bg-white rounded-full animate-ping" />
      )}
    </div>
  )
}
