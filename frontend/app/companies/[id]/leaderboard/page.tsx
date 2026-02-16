'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Button } from '@/components/ui/button'
import api from '@/lib/api'
import { formatPercentage } from '@/lib/utils'

interface CompetitorRanking {
  competitorId: string | null
  competitorName: string
  logoUrl: string | null
  rank: number
  visibilityRate: number
  firstChoiceRate: number
  avgPosition: number | null
  mentions: number
  firstPositions: number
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
}

export default function LeaderboardPage() {
  const params = useParams()
  const companyId = params.id as string

  const [leaderboard, setLeaderboard] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [company, setCompany] = useState<any>(null)
  const [showAllCompetitors, setShowAllCompetitors] = useState(false)

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      const [companyRes, leaderboardRes] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/leaderboard/company/${companyId}`),
      ])

      setCompany(companyRes.data.company)
      setLeaderboard(leaderboardRes.data)
    } catch (err) {
      console.error('Failed to load leaderboard:', err)
    } finally {
      setLoading(false)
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
    if (change > 0) return { text: `+${change}`, color: 'text-emerald-500', bg: 'bg-emerald-500/10', icon: '↑' }
    if (change < 0) return { text: `${change}`, color: 'text-rose-500', bg: 'bg-rose-500/10', icon: '↓' }
    return { text: '—', color: 'text-slate-400', bg: 'bg-slate-100', icon: '→' }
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
        subtitle="Discovery rankings. Rank changes and first-position wins vs last week."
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
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  <StatCard
                    icon="📊"
                    label="VISIBILITY RATE"
                    value={formatPercentage(leaderboard.yourPosition.visibilityRate)}
                    change={leaderboard.weeklyChange.visibilityRateChange}
                    gradient="from-blue-400 to-indigo-500"
                  />
                  <StatCard
                    icon="🥇"
                    label="FIRST CHOICE RATE"
                    value={formatPercentage(leaderboard.yourPosition.firstChoiceRate)}
                    change={leaderboard.weeklyChange.firstChoiceRateChange}
                    gradient="from-purple-400 to-pink-500"
                  />
                  <StatCard
                    icon="🎯"
                    label="AVERAGE RANK"
                    value={leaderboard.yourPosition.avgPosition != null ? leaderboard.yourPosition.avgPosition.toFixed(1) : '—'}
                    change={null}
                    gradient="from-amber-400 to-orange-500"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Current Rankings Table */}
        {leaderboard && (
          <div className="rounded-2xl bg-white/80 border border-slate-200/70 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900">AI Visibility Rankings</h3>
                <p className="text-sm text-slate-500">Ranked by visibility rate.</p>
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
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Businesses</th>
                    <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Visibility Rate</th>
                    <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">First Choice Rate</th>
                    <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Avg Position</th>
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
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="font-mono font-bold text-slate-900 text-lg">{formatPercentage(ranking.visibilityRate)}</span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="text-slate-600">{formatPercentage(ranking.firstChoiceRate)}</span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="text-slate-600">{ranking.avgPosition != null ? ranking.avgPosition.toFixed(1) : '—'}</span>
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
  const changeText = change === null ? '' : change >= 0 ? `+${change.toFixed(1)}%` : `${change.toFixed(1)}%`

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
