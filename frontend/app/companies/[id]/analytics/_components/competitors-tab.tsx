'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Loader2 } from 'lucide-react'
import { MarketHeatmap } from '@/components/analytics/market-heatmap'
import { PositioningTile } from '@/components/analytics/positioning-tile'
import {
  computeCompetitorLeaderboardRows,
  computeCompetitiveHighlights,
  computeMarketPlatforms,
  computeMarketCellMap,
  computePlatformWins,
  computeTopicWins,
} from '@/lib/analytics-utils'
import type { CompetitorRow, MarketViewResponse, SovMetrics, TopicMetric } from '@/lib/analytics-types'

interface CompetitorsTabProps {
  companyId: string
  companyName?: string
  competitorComparison: CompetitorRow[]
  marketView: MarketViewResponse | null
  sovMetrics: SovMetrics | null
  topicMetrics: TopicMetric[]
  loaded: boolean
}

export function CompetitorsTab({
  companyId,
  companyName,
  competitorComparison,
  marketView,
  sovMetrics,
  topicMetrics,
  loaded,
}: CompetitorsTabProps) {
  const leaderboardRows = useMemo(() => computeCompetitorLeaderboardRows(competitorComparison), [competitorComparison])
  const highlights = useMemo(() => computeCompetitiveHighlights(competitorComparison, sovMetrics), [competitorComparison, sovMetrics])
  const marketPlatforms = useMemo(() => computeMarketPlatforms(marketView), [marketView])
  const marketCellMap = useMemo(() => computeMarketCellMap(marketView), [marketView])
  const platformWins = useMemo(() => computePlatformWins(companyName, marketPlatforms, marketCellMap), [companyName, marketPlatforms, marketCellMap])
  const topicWins = useMemo(() => computeTopicWins(topicMetrics), [topicMetrics])

  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <section className="space-y-6">
      {/* Positioning Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <PositioningTile
          label="Closest competitor"
          value={highlights.closest?.name || '\u2014'}
          description={
            highlights.closest && typeof sovMetrics?.shareOfVoice === 'number'
              ? `Within ${Math.abs((highlights.closest.shareOfVoice ?? 0) - sovMetrics.shareOfVoice).toFixed(1)} SOV`
              : 'Compare share of voice for closest peer'
          }
        />
        <PositioningTile
          label="Emerging competitor"
          value={highlights.emerging?.name || '\u2014'}
          description={
            typeof highlights.emerging?.delta?.shareOfVoice === 'number'
              ? `+${highlights.emerging.delta.shareOfVoice.toFixed(1)} SOV vs last week`
              : 'No emerging competitor detected'
          }
        />
        <PositioningTile
          label="Dead-zone competitors"
          value={`${highlights.deadZoneCount}`}
          description="0 mentions in the last 7 days"
        />
        <PositioningTile
          label="Platform wins"
          value={platformWins.length > 0 ? platformWins.map((item: any) => item.platform).join(', ') : '\u2014'}
          description="Platforms where you rank #1"
        />
      </div>

      {/* Competitor Leaderboard */}
      <Card className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold">Competitor leaderboard</h2>
              <p className="text-sm text-slate-500">Rank changes and first-position wins vs last week.</p>
            </div>
            <Link href={`/companies/${companyId}/competitors`} className="text-xs text-slate-500 hover:text-slate-700">
              Full competitor page
            </Link>
          </div>

          {leaderboardRows.length === 0 ? (
            <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
              Run simulations to populate competitor rankings.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[720px]">
                <div className="grid grid-cols-[0.6fr_2fr_1fr_1fr_1fr_1fr] text-xs uppercase tracking-wide text-slate-400 pb-2 border-b border-slate-200">
                  <span>Rank</span>
                  <span>Brand</span>
                  <span>Share of voice</span>
                  <span>Mentions</span>
                  <span>First wins</span>
                  <span>Movement</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {leaderboardRows.map(row => {
                    const deltaMentions = typeof row.deltaMentions === 'number'
                      ? `${row.deltaMentions > 0 ? '+' : ''}${row.deltaMentions}`
                      : '\u2014'
                    const rankChange = typeof row.rankChange === 'number'
                      ? `${row.rankChange > 0 ? '\u2191' : row.rankChange < 0 ? '\u2193' : '\u2192'}${Math.abs(row.rankChange)}`
                      : '\u2014'
                    return (
                      <div key={row.name} className="grid grid-cols-[0.6fr_2fr_1fr_1fr_1fr_1fr] items-center py-3 text-sm">
                        <span className="font-medium text-slate-700">#{row.rank}</span>
                        <span className="text-slate-700">{row.name}</span>
                        <div className="text-slate-700">
                          {row.shareOfVoice.toFixed(1)}%
                          <span className={`ml-2 text-xs ${
                            typeof row.deltaShareOfVoice === 'number'
                              ? row.deltaShareOfVoice >= 0 ? 'text-emerald-600' : 'text-rose-500'
                              : 'text-slate-400'
                          }`}>
                            {typeof row.deltaShareOfVoice === 'number'
                              ? `${row.deltaShareOfVoice > 0 ? '+' : ''}${row.deltaShareOfVoice.toFixed(1)}%`
                              : '\u2014'}
                          </span>
                        </div>
                        <div className="text-slate-600">
                          {row.mentions}
                          <span className={`ml-2 text-xs ${
                            typeof row.deltaMentions === 'number'
                              ? row.deltaMentions >= 0 ? 'text-emerald-600' : 'text-rose-500'
                              : 'text-slate-400'
                          }`}>
                            {deltaMentions}
                          </span>
                        </div>
                        <span className="text-slate-600">{row.firstPositions}</span>
                        <span className={`text-sm ${
                          typeof row.rankChange === 'number'
                            ? row.rankChange > 0 ? 'text-emerald-600' : row.rankChange < 0 ? 'text-rose-500' : 'text-slate-400'
                            : 'text-slate-400'
                        }`}>
                          {rankChange}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Market Heatmap */}
      <MarketHeatmap marketView={marketView} companyName={companyName} />

      {/* Topic wins summary */}
      <div className="text-sm text-slate-500 px-1">
        Topic wins: {topicWins.length > 0 ? topicWins.map(item => item.topic).join(', ') : 'No standout topics yet.'}
      </div>
    </section>
  )
}
