'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import api from '@/lib/api'

interface VisibilityBreakdown {
  brandAuthority: number
  contentCoverage: number
  localRelevance: number
  reviewsReputation: number
  technicalTrust: number
  differentiation: number
}

interface CompetitorShare {
  name: string
  shareOfVoice: number
  rank: number
  geoScore: number
}

interface GeoRanking {
  geo: string
  geoType: 'GLOBAL' | 'COUNTRY' | 'CITY'
  geoDisplayName: string
  industry: string
  geoScore: number
  industryRank: number
  shareOfVoice: number
  totalCompetitors: number
  visibilityBreakdown: VisibilityBreakdown
  competitorShares: CompetitorShare[]
  recommendedActions: string[]
}

interface GeoSummary {
  company: string
  industry: string
  geoRankings: GeoRanking[]
  topMarkets: string[]
  overallRecommendations: string[]
  hasData: boolean
}

interface GeoRankingsProps {
  companyId: string
}

const GEO_OPTIONS = [
  { value: 'global', label: 'Global', icon: '🌍' },
  { value: 'AE', label: 'UAE', icon: '🇦🇪' },
  { value: 'AE-Dubai', label: 'Dubai', icon: '🏙️' },
  { value: 'AE-AbuDhabi', label: 'Abu Dhabi', icon: '🕌' },
  { value: 'SA', label: 'Saudi Arabia', icon: '🇸🇦' },
  { value: 'US', label: 'United States', icon: '🇺🇸' },
  { value: 'UK', label: 'United Kingdom', icon: '🇬🇧' },
]

export function GeoRankings({ companyId }: GeoRankingsProps) {
  const [summary, setSummary] = useState<GeoSummary | null>(null)
  const [selectedGeo, setSelectedGeo] = useState<string>('global')
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [selectedGeos, setSelectedGeos] = useState<string[]>(['global', 'AE', 'AE-Dubai'])

  useEffect(() => {
    loadGeoSummary()
  }, [companyId])

  const loadGeoSummary = async () => {
    try {
      const res = await api.get(`/analytics/company/${companyId}/geo-summary`)
      setSummary(res.data)
      if (res.data.geoRankings?.length > 0) {
        setSelectedGeo(res.data.geoRankings[0].geo)
      }
    } catch (err) {
      console.error('Failed to load geo summary:', err)
    } finally {
      setLoading(false)
    }
  }

  const analyzeGeos = async () => {
    setAnalyzing(true)
    try {
      const res = await api.post(`/analytics/company/${companyId}/geo-rankings/analyze`, {
        geos: selectedGeos,
      })
      setSummary({
        ...res.data,
        hasData: true,
      })
      if (res.data.geoRankings?.length > 0) {
        setSelectedGeo(res.data.geoRankings[0].geo)
      }
    } catch (err) {
      console.error('Failed to analyze geos:', err)
    } finally {
      setAnalyzing(false)
    }
  }

  const toggleGeoSelection = (geo: string) => {
    setSelectedGeos(prev =>
      prev.includes(geo) ? prev.filter(g => g !== geo) : [...prev, geo]
    )
  }

  const currentRanking = summary?.geoRankings?.find(r => r.geo === selectedGeo)

  if (loading) {
    return (
      <Card className="border-slate-200/80 bg-white/90">
        <CardContent className="pt-6">
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
          </div>
        </CardContent>
      </Card>
    )
  }

  // No data state - show analyze button
  if (!summary?.hasData) {
    return (
      <Card className="border-dashed border-2 border-slate-200/70 bg-gradient-to-br from-emerald-50/80 via-white to-slate-50/80">
        <CardHeader className="text-center">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-emerald-100 via-emerald-50 to-white flex items-center justify-center mx-auto mb-4">
            <svg className="w-10 h-10 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <CardTitle className="text-2xl text-slate-900">Geographic Rankings</CardTitle>
          <CardDescription className="text-base mt-2 text-slate-500">
            Discover how you rank in different markets worldwide
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <p className="text-sm text-slate-500 mb-3">Select markets to analyze:</p>
            <div className="flex flex-wrap gap-2">
              {GEO_OPTIONS.map(geo => (
                <button
                  key={geo.value}
                  onClick={() => toggleGeoSelection(geo.value)}
                  className={cn(
                    'px-4 py-2 rounded-full border text-sm font-medium transition-all',
                    selectedGeos.includes(geo.value)
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  )}
                >
                  <span className="mr-2">{geo.icon}</span>
                  {geo.label}
                </button>
              ))}
            </div>
          </div>

          <Button
            onClick={analyzeGeos}
            disabled={analyzing || selectedGeos.length === 0}
            className="w-full h-12 text-lg font-semibold bg-slate-900 text-white hover:bg-slate-800"
          >
            {analyzing ? (
              <>
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2" />
                Analyzing Markets...
              </>
            ) : (
              <>
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                Analyze Geographic Rankings
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with Rankings Overview */}
      <Card className="overflow-hidden border-slate-200/80 bg-white/95">
        <div className="bg-gradient-to-r from-emerald-50 via-white to-slate-50 p-6 border-b border-slate-200/70">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold flex items-center gap-3">
                <svg className="w-7 h-7 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Geographic Rankings
              </h2>
              <p className="text-slate-500 mt-1">{summary.industry}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={analyzeGeos}
              disabled={analyzing}
              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              {analyzing ? 'Refreshing...' : 'Refresh'}
            </Button>
          </div>
        </div>

        {/* Market Selector Tabs */}
        <div className="p-4 border-b border-slate-200/70 bg-slate-50/70">
          <div className="flex gap-2 overflow-x-auto pb-2">
            {summary.geoRankings.map(ranking => {
              const isSelected = selectedGeo === ranking.geo
              const rankTone = ranking.industryRank === 1
                ? isSelected ? 'text-amber-300' : 'text-amber-500'
                : ranking.industryRank <= 3
                  ? isSelected ? 'text-emerald-300' : 'text-emerald-600'
                  : isSelected ? 'text-slate-200' : 'text-slate-700'

              return (
                <button
                  key={ranking.geo}
                  onClick={() => setSelectedGeo(ranking.geo)}
                  className={cn(
                    'flex items-center gap-3 px-4 py-3 rounded-2xl border transition-all min-w-fit',
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                  )}
                >
                  <div className="text-left">
                    <div className={cn('font-semibold text-sm', isSelected ? 'text-white' : 'text-slate-700')}>
                      {ranking.geoDisplayName}
                    </div>
                    <div className={cn('text-xs', isSelected ? 'text-slate-300' : 'text-slate-500')}>
                      {ranking.geoType === 'GLOBAL' ? 'Worldwide' : ranking.geoType === 'COUNTRY' ? 'Country' : 'City'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={cn('text-2xl font-bold', rankTone)}>
                      #{ranking.industryRank}
                    </div>
                    <div className={cn('text-xs', isSelected ? 'text-slate-300' : 'text-slate-500')}>
                      {ranking.shareOfVoice.toFixed(0)}% SOV
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Current Ranking Details */}
        {currentRanking && (
          <CardContent className="pt-6">
            <div className="grid md:grid-cols-3 gap-6">
              {/* Main Score */}
              <div className="md:col-span-1">
                <GeoScoreRing
                  score={currentRanking.geoScore}
                  rank={currentRanking.industryRank}
                  totalCompetitors={currentRanking.totalCompetitors}
                  geoName={currentRanking.geoDisplayName}
                />
              </div>

              {/* Visibility Breakdown */}
              <div className="md:col-span-2">
                <h3 className="font-semibold mb-4 text-lg">Visibility Breakdown</h3>
                <VisibilityBreakdownChart breakdown={currentRanking.visibilityBreakdown} />
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Competitor Market Share */}
      {currentRanking && currentRanking.competitorShares?.length > 0 && (
        <CompetitorShareCard
          competitors={currentRanking.competitorShares}
          geoName={currentRanking.geoDisplayName}
          companyName={summary.company}
        />
      )}

      {/* Ranking Comparison Across Markets */}
      {summary.geoRankings.length > 1 && (
        <RankingComparisonCard rankings={summary.geoRankings} companyName={summary.company} />
      )}

      {/* Recommendations */}
      {currentRanking && currentRanking.recommendedActions?.length > 0 && (
        <RecommendationsCard
          actions={currentRanking.recommendedActions}
          geoName={currentRanking.geoDisplayName}
        />
      )}
    </div>
  )
}

function GeoScoreRing({
  score,
  rank,
  totalCompetitors,
  geoName,
}: {
  score: number
  rank: number
  totalCompetitors: number
  geoName: string
}) {
  const circumference = 2 * Math.PI * 58
  const strokeDashoffset = circumference - (score / 100) * circumference

  const getRankColor = () => {
    if (rank === 1) return 'text-amber-500'
    if (rank <= 3) return 'text-emerald-600'
    if (rank <= 5) return 'text-sky-500'
    return 'text-slate-500'
  }

  const getRankBadge = () => {
    if (rank === 1) return { text: 'Market Leader', color: 'bg-amber-100 text-amber-700 border-amber-200' }
    if (rank <= 3) return { text: 'Top 3', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' }
    if (rank <= 5) return { text: 'Top 5', color: 'bg-sky-100 text-sky-700 border-sky-200' }
    return { text: 'Challenger', color: 'bg-slate-100 text-slate-600 border-slate-200' }
  }

  const badge = getRankBadge()

  return (
    <div className="flex flex-col items-center text-slate-900">
      <div className="relative">
        <svg className="w-36 h-36 transform -rotate-90">
          <circle
            cx="72"
            cy="72"
            r="58"
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            className="text-slate-200/70"
          />
          <circle
            cx="72"
            cy="72"
            r="58"
            stroke="currentColor"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
            className="text-emerald-500 transition-all duration-1000 ease-out"
            style={{
              strokeDasharray: circumference,
              strokeDashoffset,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn('text-4xl font-bold', getRankColor())}>#{rank}</span>
          <span className="text-sm text-slate-500">of {totalCompetitors}</span>
        </div>
      </div>

      <div className="mt-4 text-center space-y-2">
        <span className={cn('inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold', badge.color)}>
          {badge.text}
        </span>
        <div className="text-sm text-slate-500">
          GEO Score: <span className="font-semibold text-slate-900">{score.toFixed(0)}</span>/100
        </div>
      </div>
    </div>
  )
}

function VisibilityBreakdownChart({ breakdown }: { breakdown: VisibilityBreakdown }) {
  const metrics = [
    { key: 'brandAuthority', label: 'Brand Authority', icon: '👑' },
    { key: 'contentCoverage', label: 'Content Coverage', icon: '📝' },
    { key: 'localRelevance', label: 'Local Relevance', icon: '📍' },
    { key: 'reviewsReputation', label: 'Reviews & Reputation', icon: '⭐' },
    { key: 'technicalTrust', label: 'Technical Trust', icon: '🔒' },
    { key: 'differentiation', label: 'Differentiation', icon: '💎' },
  ]

  return (
    <div className="space-y-3">
      {metrics.map(metric => {
        const value = breakdown[metric.key as keyof VisibilityBreakdown]
        const getBarColor = () => {
          if (value >= 70) return 'bg-emerald-500'
          if (value >= 50) return 'bg-sky-500'
          if (value >= 30) return 'bg-amber-500'
          return 'bg-red-500'
        }

        return (
          <div key={metric.key} className="group">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <span className="text-sm">{metric.icon}</span>
                <span className="text-sm font-medium text-slate-700">{metric.label}</span>
              </div>
              <span className={cn(
                'text-sm font-bold',
                value >= 70 ? 'text-emerald-600' :
                value >= 50 ? 'text-sky-600' :
                value >= 30 ? 'text-amber-600' : 'text-red-500'
              )}>
                {value.toFixed(0)}
              </span>
            </div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-700 ease-out', getBarColor())}
                style={{ width: `${value}%` }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function CompetitorShareCard({
  competitors,
  geoName,
  companyName,
}: {
  competitors: CompetitorShare[]
  geoName: string
  companyName: string
}) {
  const sortedCompetitors = [...competitors].sort((a, b) => a.rank - b.rank)
  const totalSOV = sortedCompetitors.reduce((sum, c) => sum + c.shareOfVoice, 0)

  // Colors for pie segments
  const colors = [
    'bg-emerald-500',
    'bg-sky-500',
    'bg-cyan-500',
    'bg-teal-500',
    'bg-amber-500',
    'bg-orange-500',
    'bg-lime-500',
    'bg-red-500',
  ]

  return (
    <Card className="border-slate-200/80 bg-white/95">
      <CardHeader className="border-b border-slate-200/70">
        <CardTitle className="flex items-center gap-2 text-slate-900">
          <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
          </svg>
          Market Share in {geoName}
        </CardTitle>
        <CardDescription className="text-slate-500">Share of Voice distribution among competitors</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid md:grid-cols-2 gap-8">
          {/* Visual Pie-like representation */}
          <div className="flex items-center justify-center">
            <div className="relative w-48 h-48">
              {/* Donut chart using conic-gradient */}
              <div
                className="w-full h-full rounded-full"
                style={{
                  background: `conic-gradient(${sortedCompetitors
                    .map((c, i) => {
                      const startPercent = sortedCompetitors
                        .slice(0, i)
                        .reduce((sum, prev) => sum + (prev.shareOfVoice / totalSOV) * 100, 0)
                      const endPercent = startPercent + (c.shareOfVoice / totalSOV) * 100
                      const colorMap: Record<string, string> = {
                        'bg-emerald-500': '#10b981',
                        'bg-sky-500': '#0ea5e9',
                        'bg-cyan-500': '#06b6d4',
                        'bg-teal-500': '#14b8a6',
                        'bg-amber-500': '#f59e0b',
                        'bg-orange-500': '#f97316',
                        'bg-lime-500': '#84cc16',
                        'bg-red-500': '#ef4444',
                      }
                      return `${colorMap[colors[i % colors.length]]} ${startPercent}% ${endPercent}%`
                    })
                    .join(', ')})`,
                }}
              />
              <div className="absolute inset-4 bg-white border border-slate-100/80 shadow-sm rounded-full flex items-center justify-center">
                <div className="text-center">
                  <div className="text-2xl font-bold text-emerald-600">
                    {sortedCompetitors.find(c => c.name === companyName)?.shareOfVoice.toFixed(0) || sortedCompetitors[0]?.shareOfVoice.toFixed(0)}%
                  </div>
                  <div className="text-xs text-slate-500">Your SOV</div>
                </div>
              </div>
            </div>
          </div>

          {/* Legend and list */}
          <div className="space-y-3">
            {sortedCompetitors.slice(0, 8).map((competitor, i) => {
              const isYou = competitor.name === companyName ||
                competitor.name.toLowerCase().includes(companyName.toLowerCase())

              return (
                <div
                  key={competitor.name}
                  className={cn(
                    'flex items-center gap-3 p-2 rounded-lg transition-colors',
                    isYou ? 'bg-emerald-50 border border-emerald-200/60' : 'hover:bg-slate-50'
                  )}
                >
                  <div
                    className={cn('w-3 h-3 rounded-full', colors[i % colors.length])}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        'font-medium truncate',
                        isYou && 'text-emerald-700'
                      )}>
                        {competitor.name}
                        {isYou && <span className="ml-1 text-xs">(You)</span>}
                      </span>
                      {competitor.rank === 1 && (
                        <span className="text-amber-500 text-sm">👑</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-slate-500">#{competitor.rank}</span>
                    <span className="font-bold w-12 text-right text-slate-700">{competitor.shareOfVoice.toFixed(1)}%</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function RankingComparisonCard({
  rankings,
  companyName,
}: {
  rankings: GeoRanking[]
  companyName: string
}) {
  const sortedByRank = [...rankings].sort((a, b) => a.industryRank - b.industryRank)
  const bestMarket = sortedByRank[0]
  const worstMarket = sortedByRank[sortedByRank.length - 1]

  return (
    <Card className="border-slate-200/80 bg-white/95">
      <CardHeader className="border-b border-slate-200/70">
        <CardTitle className="flex items-center gap-2 text-slate-900">
          <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          Ranking Across Markets
        </CardTitle>
        <CardDescription className="text-slate-500">How you compare across different geographic markets</CardDescription>
      </CardHeader>
      <CardContent>
        {/* Quick summary */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200/70">
            <div className="text-sm text-slate-500 mb-1">Strongest Market</div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-emerald-700">#{bestMarket.industryRank}</span>
              <span className="text-lg font-semibold text-slate-900">{bestMarket.geoDisplayName}</span>
            </div>
            <div className="text-sm text-slate-500">{bestMarket.shareOfVoice.toFixed(0)}% Share of Voice</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-sm text-slate-500 mb-1">Growth Opportunity</div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-slate-900">#{worstMarket.industryRank}</span>
              <span className="text-lg font-semibold text-slate-900">{worstMarket.geoDisplayName}</span>
            </div>
            <div className="text-sm text-slate-500">{worstMarket.shareOfVoice.toFixed(0)}% Share of Voice</div>
          </div>
        </div>

        {/* Bar chart comparison */}
        <div className="space-y-4">
          {rankings.map(ranking => (
            <div key={ranking.geo} className="group">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className={cn(
                    'text-lg font-bold w-10',
                    ranking.industryRank === 1 ? 'text-amber-500' :
                    ranking.industryRank <= 3 ? 'text-emerald-600' : 'text-slate-500'
                  )}>
                    #{ranking.industryRank}
                  </span>
                  <span className="font-medium text-slate-900">{ranking.geoDisplayName}</span>
                  <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500 border border-slate-200 rounded-full px-2 py-0.5">
                    {ranking.geoType}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-bold text-emerald-600">{ranking.shareOfVoice.toFixed(1)}%</span>
                  <span className="text-slate-500 ml-1">SOV</span>
                </div>
              </div>
              <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-700',
                    ranking.industryRank === 1 ? 'bg-gradient-to-r from-amber-500 to-amber-400' :
                    ranking.industryRank <= 3 ? 'bg-gradient-to-r from-emerald-500 to-emerald-300' :
                    'bg-gradient-to-r from-sky-500 to-sky-400'
                  )}
                  style={{ width: `${ranking.shareOfVoice}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function RecommendationsCard({
  actions,
  geoName,
}: {
  actions: string[]
  geoName: string
}) {
  return (
    <Card className="border-slate-200/80 bg-white/95">
      <CardHeader className="border-b border-slate-200/70">
        <CardTitle className="flex items-center gap-2 text-slate-900">
          <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          Boost Actions for {geoName}
        </CardTitle>
        <CardDescription className="text-slate-500">Recommended steps to improve your ranking</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {actions.map((action, i) => (
            <div
              key={i}
              className="flex items-start gap-3 p-3 rounded-lg bg-slate-50/80 border border-slate-200/70 hover:border-emerald-200 transition-colors"
            >
              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm font-bold flex-shrink-0">
                {i + 1}
              </div>
              <p className="text-sm text-slate-700">{action}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export default GeoRankings
