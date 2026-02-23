'use client'

import { useState, useMemo } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  Trophy,
  TrendingUp,
  TrendingDown,
  Minus,
  ChevronDown,
  ChevronUp,
  Swords,
  ShieldAlert,
  ArrowRight,
  Users,
  Target,
  Activity,
  Eye,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { SummaryStrip } from '@/components/beacon/summary-strip'
import { ToggleChips } from '@/components/beacon/toggle-chips'
import { StandardTable, ColumnDef } from '@/components/beacon/standard-table'
import { MatrixGrid } from '@/components/beacon/matrix-grid'
import { ThreatCard } from '@/components/beacon/threat-card'
import { RightDrawer } from '@/components/beacon/right-drawer'
import { DrawerSection } from '@/components/beacon/drawer-section'
import { StatusBadge } from '@/components/beacon/status-badge'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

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
  topMover: { name: string; rankChange: number; direction: 'up' | 'down' } | null
  biggestThreat: { name: string; reason: string } | null
}

interface HeadToHeadEntry {
  competitorName: string
  yourWins: number
  theirWins: number
  ties: number
  total: number
  winRate: number
}

interface DiscoveredCompetitor {
  id: string
  name: string
  mentionCount: number
  firstSeenAt: string
  lastSeenAt: string
  isTracked: boolean
  isIgnored: boolean
  confidenceScore: number
  sampleContexts: string[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TrendIcon = ({ trend }: { trend: 'up' | 'down' | 'stable' }) => {
  if (trend === 'up') return <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
  if (trend === 'down') return <TrendingDown className="w-3.5 h-3.5 text-red-500" />
  return <Minus className="w-3.5 h-3.5 text-slate-400" />
}

const trendColor = (trend: 'up' | 'down' | 'stable') =>
  trend === 'up' ? 'text-emerald-600' : trend === 'down' ? 'text-red-600' : 'text-slate-500'

function timeSince(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000)
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  const days = Math.floor(seconds / 86400)
  if (days < 7) return `${days}d ago`
  return `${Math.floor(days / 7)}w ago`
}

type ChipFilter = 'All' | 'Tracked' | 'Auto' | 'New This Week'
const CHIP_OPTIONS: ChipFilter[] = ['All', 'Tracked', 'Auto', 'New This Week']

// ---------------------------------------------------------------------------
// Page Component
// ---------------------------------------------------------------------------

export default function BeaconCompetitorsPage() {
  const { id: companyId } = useParams<{ id: string }>()

  const { timeRange, model } = useBeaconFilters()

  // Build query params from shared filters
  const filterParams = new URLSearchParams()
  if (timeRange !== '7d') filterParams.set('timeRange', timeRange)
  if (model !== 'All Models') filterParams.set('model', model)
  const qs = filterParams.toString() ? `?${filterParams}` : ''

  const [chipFilter, setChipFilter] = useState<string[]>(['All'])
  const [expanded, setExpanded] = useState(false)
  const [selectedCompetitor, setSelectedCompetitor] = useState<CompetitorRanking | null>(null)

  // ---- Data fetching ----

  const { data: leaderboard, isLoading: lbLoading } = useQuery({
    queryKey: ['leaderboard', companyId, timeRange, model],
    queryFn: () => api.get(`/leaderboard/company/${companyId}${qs}`).then(r => r.data as LeaderboardData),
    enabled: !!companyId,
  })

  const { data: headToHead, isLoading: h2hLoading } = useQuery({
    queryKey: ['headToHead', companyId, timeRange, model],
    queryFn: () => api.get(`/leaderboard/company/${companyId}/head-to-head${qs}`).then(r => r.data as HeadToHeadEntry[]),
    enabled: !!companyId,
  })

  const { data: discovered, isLoading: discLoading } = useQuery({
    queryKey: ['discovered', companyId, timeRange, model],
    queryFn: () => api.get(`/leaderboard/company/${companyId}/discovered${qs}`).then(r => r.data as DiscoveredCompetitor[]),
    enabled: !!companyId,
  })

  const { data: comparison } = useQuery({
    queryKey: ['comparison', companyId, timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/comparison${qs}`).then(r => r.data),
    enabled: !!companyId,
  })

  // ---- Derived data ----

  const rankings = leaderboard?.rankings ?? []
  const yourPosition = leaderboard?.yourPosition

  const closestGap = useMemo(() => {
    if (!yourPosition || rankings.length < 2) return null
    const yourRank = yourPosition.rank
    const above = rankings.find(r => r.rank === yourRank - 1)
    const below = rankings.find(r => r.rank === yourRank + 1)
    if (above) return { name: above.competitorName, gap: (above.visibilityRate - yourPosition.visibilityRate).toFixed(1) }
    if (below) return { name: below.competitorName, gap: (yourPosition.visibilityRate - below.visibilityRate).toFixed(1) }
    return null
  }, [yourPosition, rankings])

  const newThisWeek = useMemo(() => {
    if (!discovered) return []
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    return discovered.filter(d => new Date(d.firstSeenAt).getTime() > weekAgo)
  }, [discovered])

  const volatility = useMemo(() => {
    if (!rankings.length) return '0'
    const changes = rankings.filter(r => !r.isYou).map(r => Math.abs(r.rankChange))
    return changes.length > 0 ? (changes.reduce((a, b) => a + b, 0) / changes.length).toFixed(1) : '0'
  }, [rankings])

  const filteredRankings = useMemo(() => {
    const filter = chipFilter[0] as ChipFilter
    if (filter === 'Tracked') return rankings.filter(r => r.competitorId !== null || r.isYou)
    if (filter === 'Auto') return rankings.filter(r => !r.isYou)
    if (filter === 'New This Week') {
      const newNames = new Set(newThisWeek.map(n => n.name))
      return rankings.filter(r => newNames.has(r.competitorName) || r.isYou)
    }
    return rankings
  }, [rankings, chipFilter, newThisWeek])

  const displayedRankings = expanded ? filteredRankings : filteredRankings.slice(0, 10)

  const topCompetitors = useMemo(() => {
    return rankings.filter(r => !r.isYou).slice(0, 3)
  }, [rankings])

  const h2hMap = useMemo(() => {
    const map = new Map<string, HeadToHeadEntry>()
    if (headToHead) {
      for (const entry of headToHead) map.set(entry.competitorName, entry)
    }
    return map
  }, [headToHead])

  // Matrix cells
  const matrixRowHeaders = ['Discovery Win Rate', 'First Choice Rate', 'Trust Score Delta', 'Comparison Win Rate']
  const matrixColHeaders = topCompetitors.map(c => c.competitorName)

  const matrixCells = useMemo(() => {
    if (!yourPosition) return []
    return topCompetitors.flatMap(comp => {
      const h2h = h2hMap.get(comp.competitorName)
      const discoveryWin = h2h ? `${h2h.winRate.toFixed(0)}%` : '—'
      const fcDelta = (yourPosition.firstChoiceRate - comp.firstChoiceRate).toFixed(1)
      const fcValue = Number(fcDelta) >= 0 ? `+${fcDelta}%` : `${fcDelta}%`
      const compWin = h2h ? `${h2h.yourWins}/${h2h.total}` : '—'

      return [
        {
          rowKey: 'Discovery Win Rate',
          colKey: comp.competitorName,
          value: discoveryWin,
          className: h2h && h2h.winRate >= 50 ? 'text-emerald-600 font-semibold' : 'text-red-600 font-semibold',
        },
        {
          rowKey: 'First Choice Rate',
          colKey: comp.competitorName,
          value: fcValue,
          className: Number(fcDelta) >= 0 ? 'text-emerald-600 font-semibold' : 'text-red-600 font-semibold',
        },
        {
          rowKey: 'Trust Score Delta',
          colKey: comp.competitorName,
          value: '—',
          className: 'text-slate-500',
        },
        {
          rowKey: 'Comparison Win Rate',
          colKey: comp.competitorName,
          value: compWin,
          className: h2h && h2h.winRate >= 50 ? 'text-emerald-600 font-semibold' : 'text-red-600 font-semibold',
        },
      ]
    })
  }, [topCompetitors, h2hMap, yourPosition])

  // Win/Loss reasons
  const winLossReasons = useMemo(() => {
    return topCompetitors.map(comp => {
      const h2h = h2hMap.get(comp.competitorName)
      if (!h2h) return { name: comp.competitorName, reasons: [] }

      const reasons: string[] = []
      if (h2h.winRate >= 60) {
        reasons.push(`You outperform ${comp.competitorName} in ${h2h.winRate.toFixed(0)}% of head-to-head comparisons.`)
      } else if (h2h.winRate < 40) {
        reasons.push(`${comp.competitorName} wins ${(100 - h2h.winRate).toFixed(0)}% of direct comparisons against you.`)
      } else {
        reasons.push(`You and ${comp.competitorName} are evenly matched across comparisons.`)
      }

      if (yourPosition && comp.firstChoiceRate > yourPosition.firstChoiceRate) {
        reasons.push(`They are recommended first ${(comp.firstChoiceRate - yourPosition.firstChoiceRate).toFixed(1)}% more often than you.`)
      } else if (yourPosition) {
        reasons.push(`You are recommended first ${(yourPosition.firstChoiceRate - comp.firstChoiceRate).toFixed(1)}% more often.`)
      }

      if (comp.trend === 'up') {
        reasons.push(`Their visibility is trending upward — they climbed ${Math.abs(comp.rankChange)} position${Math.abs(comp.rankChange) !== 1 ? 's' : ''} this week.`)
      } else if (comp.trend === 'down') {
        reasons.push(`Their visibility is declining — they dropped ${Math.abs(comp.rankChange)} position${Math.abs(comp.rankChange) !== 1 ? 's' : ''} this week.`)
      }

      return { name: comp.competitorName, reasons }
    })
  }, [topCompetitors, h2hMap, yourPosition])

  // Emerging threats
  const emergingThreats = useMemo(() => {
    if (!discovered) return []
    return discovered
      .filter(d => !d.isIgnored && !d.isTracked)
      .sort((a, b) => b.mentionCount - a.mentionCount)
      .slice(0, 6)
  }, [discovered])

  // ---- Table columns ----

  const columns: ColumnDef<CompetitorRanking>[] = [
    {
      key: 'rank',
      header: '#',
      headerClassName: 'w-12',
      render: (row) => (
        <span className={cn('text-xs font-bold', row.isYou ? 'text-blue-600' : 'text-slate-400')}>
          {row.rank}
        </span>
      ),
    },
    {
      key: 'brand',
      header: 'Brand',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className={cn('text-sm font-semibold', row.isYou ? 'text-blue-600' : 'text-slate-900')}>
            {row.competitorName}
          </span>
          {row.isYou && (
            <StatusBadge label="You" variant="info" dot={false} className="text-[9px] px-1.5 py-0" />
          )}
        </div>
      ),
    },
    {
      key: 'sov',
      header: 'SOV',
      render: (row) => (
        <span className="text-sm font-medium text-slate-700">{row.visibilityRate}%</span>
      ),
    },
    {
      key: 'firstChoice',
      header: 'First Choice',
      render: (row) => (
        <span className="text-sm text-slate-600">{row.firstChoiceRate}%</span>
      ),
    },
    {
      key: 'avgRank',
      header: 'Avg Rank',
      render: (row) => (
        <span className="text-sm text-slate-600">
          {row.avgPosition != null ? `#${row.avgPosition}` : '—'}
        </span>
      ),
    },
    {
      key: 'trend',
      header: 'Trend',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <TrendIcon trend={row.trend} />
          {row.rankChange !== 0 && (
            <span className={cn('text-xs font-semibold', trendColor(row.trend))}>
              {row.rankChange > 0 ? '+' : ''}{row.rankChange}
            </span>
          )}
        </div>
      ),
    },
  ]

  // ---- Loading state ----

  if (lbLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Competitors</h2>
          <p className="text-sm text-slate-500 mt-1">
            Compare your AI brand presence against competitors across models.
          </p>
        </div>
        <LoadingSkeleton variant="kpi" count={4} />
        <LoadingSkeleton variant="row" count={6} />
      </div>
    )
  }

  // ---- Render ----

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Competitors</h2>
        <p className="text-sm text-slate-500 mt-1">
          Compare your AI brand presence against competitors across models.
        </p>
      </div>

      {/* 1. Summary Strip */}
      <SummaryStrip
        items={[
          {
            label: 'Your Current Rank',
            value: yourPosition ? `#${yourPosition.rank}` : '—',
            icon: <Trophy className="w-4 h-4" />,
          },
          {
            label: 'Closest Competitor Gap',
            value: closestGap ? `${closestGap.gap}% vs ${closestGap.name}` : '—',
            icon: <Target className="w-4 h-4" />,
          },
          {
            label: 'Competitor Volatility',
            value: `${volatility} avg rank shift`,
            icon: <Activity className="w-4 h-4" />,
            tooltip: 'How much competitor rankings and visibility are changing over time. High volatility means the landscape is shifting quickly.',
          },
          {
            label: 'New Competitors Detected',
            value: newThisWeek.length,
            icon: <Eye className="w-4 h-4" />,
          },
        ]}
      />

      {/* 2. Leaderboard */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">Leaderboard</h3>
          <ToggleChips
            options={CHIP_OPTIONS}
            selected={chipFilter}
            onChange={setChipFilter}
          />
        </div>

        {filteredRankings.length === 0 ? (
          <BeaconEmptyState
            icon={<Users className="w-6 h-6" />}
            title="No new competitors detected in this period"
            description="We will show newly detected competitors as more runs complete."
          />
        ) : (
          <>
            <StandardTable
              columns={columns}
              data={displayedRankings}
              keyExtractor={(row) => row.competitorName}
              onRowClick={(row) => {
                if (!row.isYou) setSelectedCompetitor(row)
              }}
            />
            {filteredRankings.length > 10 && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="flex items-center gap-1.5 mx-auto text-xs font-semibold text-slate-500 hover:text-slate-700 transition-colors"
              >
                {expanded ? (
                  <>Show Top 10 <ChevronUp className="w-3.5 h-3.5" /></>
                ) : (
                  <>Show All ({filteredRankings.length}) <ChevronDown className="w-3.5 h-3.5" /></>
                )}
              </button>
            )}
          </>
        )}
      </section>

      {/* 3. Head-to-Head Matrix */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Head-to-Head Matrix</h3>
          <p className="text-xs text-slate-500 mt-0.5">Your performance against your top 3 closest competitors.</p>
        </div>

        {h2hLoading ? (
          <LoadingSkeleton variant="card" count={1} />
        ) : topCompetitors.length === 0 ? (
          <BeaconEmptyState
            icon={<Swords className="w-6 h-6" />}
            title="No competitor data yet"
            description="Head-to-head comparisons will appear once competitor data is available."
          />
        ) : (
          <MatrixGrid
            rowHeaders={matrixRowHeaders}
            colHeaders={matrixColHeaders}
            cells={matrixCells}
          />
        )}
      </section>

      {/* 4. Win/Loss Reasons */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-slate-900">Win/Loss Reasons</h3>

        {winLossReasons.length === 0 ? (
          <p className="text-sm text-slate-400">No comparison data available yet.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {winLossReasons.map(({ name, reasons }) => (
              <div
                key={name}
                className="rounded-xl border border-slate-200/60 bg-white/60 backdrop-blur-xl p-4 space-y-2"
              >
                <p className="text-sm font-bold text-slate-900">{name}</p>
                <ul className="space-y-1.5">
                  {reasons.map((reason, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                      <span className="mt-1 w-1 h-1 rounded-full bg-slate-400 shrink-0" />
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Emerging Threats */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-slate-900">Emerging Threats</h3>

        {discLoading ? (
          <LoadingSkeleton variant="card" count={3} />
        ) : emergingThreats.length === 0 ? (
          <BeaconEmptyState
            icon={<ShieldAlert className="w-6 h-6" />}
            title="No new competitors detected in this period"
            description="We will show newly detected competitors as more runs complete."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {emergingThreats.map((threat) => {
              const severity: 'high' | 'medium' | 'low' =
                threat.confidenceScore >= 0.7 ? 'high' : threat.confidenceScore >= 0.4 ? 'medium' : 'low'
              const daysSinceSeen = Math.floor((Date.now() - new Date(threat.firstSeenAt).getTime()) / 86400000)

              return (
                <ThreatCard
                  key={threat.id}
                  title={threat.name}
                  severity={severity}
                  description={
                    threat.sampleContexts[0]
                      ? threat.sampleContexts[0].slice(0, 120) + (threat.sampleContexts[0].length > 120 ? '…' : '')
                      : `Detected ${threat.mentionCount} times across AI responses.`
                  }
                  source={`${threat.mentionCount} mentions`}
                  detectedAt={`First seen ${timeSince(threat.firstSeenAt)}`}
                  action={
                    <StatusBadge
                      label={daysSinceSeen <= 7 ? 'New' : 'Emerging'}
                      variant={daysSinceSeen <= 7 ? 'warning' : 'neutral'}
                    />
                  }
                />
              )
            })}
          </div>
        )}
      </section>

      {/* Competitor Drawer */}
      <RightDrawer
        open={!!selectedCompetitor}
        onClose={() => setSelectedCompetitor(null)}
        title={selectedCompetitor?.competitorName}
        subtitle="Competitor snapshot"
      >
        {selectedCompetitor && (
          <div className="space-y-0">
            <DrawerSection title="Snapshot">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-500 font-medium">SOV</p>
                  <p className="text-lg font-bold text-slate-900">{selectedCompetitor.visibilityRate}%</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-500 font-medium">First Choice</p>
                  <p className="text-lg font-bold text-slate-900">{selectedCompetitor.firstChoiceRate}%</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-500 font-medium">Rank</p>
                  <p className="text-lg font-bold text-slate-900">#{selectedCompetitor.rank}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-500 font-medium">Avg Position</p>
                  <p className="text-lg font-bold text-slate-900">
                    {selectedCompetitor.avgPosition != null ? `#${selectedCompetitor.avgPosition}` : '—'}
                  </p>
                </div>
              </div>
            </DrawerSection>

            <DrawerSection title="Head-to-Head vs You">
              {(() => {
                const h2h = h2hMap.get(selectedCompetitor.competitorName)
                if (!h2h) return <p className="text-xs text-slate-400">No comparison data available.</p>
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Your wins</span>
                      <span className="font-semibold text-emerald-600">{h2h.yourWins}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Their wins</span>
                      <span className="font-semibold text-red-600">{h2h.theirWins}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Ties</span>
                      <span className="font-semibold text-slate-500">{h2h.ties}</span>
                    </div>
                    <div className="mt-2">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex">
                        <div
                          className="bg-emerald-500 rounded-l-full"
                          style={{ width: `${h2h.winRate}%` }}
                        />
                        <div
                          className="bg-red-400 rounded-r-full"
                          style={{ width: `${100 - h2h.winRate}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 text-center">
                        You win {h2h.winRate.toFixed(0)}% of direct comparisons
                      </p>
                    </div>
                  </div>
                )
              })()}
            </DrawerSection>

            <DrawerSection title="Where They Outrank You">
              {selectedCompetitor.firstChoiceRate > (yourPosition?.firstChoiceRate ?? 0) ? (
                <div className="space-y-1.5">
                  <p className="text-xs text-slate-600">
                    {selectedCompetitor.competitorName} is recommended first{' '}
                    <span className="font-semibold text-red-600">
                      {(selectedCompetitor.firstChoiceRate - (yourPosition?.firstChoiceRate ?? 0)).toFixed(1)}%
                    </span>{' '}
                    more often than you in discovery prompts.
                  </p>
                  {selectedCompetitor.trend === 'up' && (
                    <p className="text-xs text-amber-600">
                      Their visibility is trending upward — monitor closely.
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-emerald-600">
                  You currently outperform {selectedCompetitor.competitorName} in first-choice recommendations.
                </p>
              )}
            </DrawerSection>

            <DrawerSection title="Source Advantage">
              <p className="text-xs text-slate-600">
                {selectedCompetitor.competitorName} has{' '}
                <span className="font-semibold">{selectedCompetitor.mentions}</span> total mentions
                across AI responses. Their average recommendation position is{' '}
                <span className="font-semibold">
                  {selectedCompetitor.avgPosition != null ? `#${selectedCompetitor.avgPosition}` : 'unknown'}
                </span>.
              </p>
            </DrawerSection>

            <DrawerSection title="Suggested Action">
              <div className="rounded-lg bg-blue-50 border border-blue-100 p-3 space-y-2">
                <p className="text-xs text-blue-800 font-medium">
                  {selectedCompetitor.trend === 'up'
                    ? `${selectedCompetitor.competitorName} is gaining ground. Review sources where they appear and you don't.`
                    : selectedCompetitor.firstChoiceRate > (yourPosition?.firstChoiceRate ?? 0)
                      ? `Focus on improving your first-choice rate in topics where ${selectedCompetitor.competitorName} leads.`
                      : `Maintain your lead by strengthening citations in sources that mention both brands.`}
                </p>
                <a
                  href={`/companies/${companyId}/sources`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors"
                >
                  View Sources <ArrowRight className="w-3 h-3" />
                </a>
              </div>
            </DrawerSection>
          </div>
        )}
      </RightDrawer>
    </div>
  )
}
