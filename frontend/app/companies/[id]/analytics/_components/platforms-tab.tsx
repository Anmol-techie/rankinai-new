'use client'

import { useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2 } from 'lucide-react'
import { PlatformIcon } from '@/components/platform-icon'
import {
  computeMarketPlatforms,
  computeMarketCellMap,
  computePlatformRows,
  computePlatformHighlights,
  computeEngineSnapshotAverage,
} from '@/lib/analytics-utils'
import type { EngineSnapshot, PlatformTrendsResponse, MarketViewResponse } from '@/lib/analytics-types'

interface PlatformsTabProps {
  companyName?: string
  engineSnapshots: EngineSnapshot[]
  platformTrends: PlatformTrendsResponse
  marketView: MarketViewResponse | null
  loaded: boolean
}

export function PlatformsTab({
  companyName,
  engineSnapshots,
  platformTrends,
  marketView,
  loaded,
}: PlatformsTabProps) {
  const marketPlatforms = useMemo(() => computeMarketPlatforms(marketView), [marketView])
  const marketCellMap = useMemo(() => computeMarketCellMap(marketView), [marketView])
  const platformRows = useMemo(() => computePlatformRows(companyName, marketPlatforms, marketCellMap), [companyName, marketPlatforms, marketCellMap])
  const platformHighlights = useMemo(() => computePlatformHighlights(platformRows), [platformRows])
  const snapshotAvg = useMemo(() => computeEngineSnapshotAverage(engineSnapshots), [engineSnapshots])

  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <section className="space-y-6">
      {/* Engine Comparison Snapshots */}
      <Card className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold">Engine comparison snapshots</h2>
            <p className="text-sm text-slate-500">Strengths, weaknesses, and source preferences by platform.</p>
          </div>
          {engineSnapshots.length === 0 ? (
            <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
              Run simulations to populate engine snapshots.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {engineSnapshots.map(snapshot => {
                const deltaShare = typeof snapshot.delta?.shareOfVoice === 'number' ? snapshot.delta.shareOfVoice : null
                const deltaSentiment = typeof snapshot.delta?.sentimentScore === 'number' ? snapshot.delta.sentimentScore : null
                const deltaCitation = typeof snapshot.delta?.citationShare === 'number' ? snapshot.delta.citationShare : null
                const deltaAvg = typeof snapshot.delta?.avgPosition === 'number' ? snapshot.delta.avgPosition : null
                const performance = snapshot.shareOfVoice >= snapshotAvg + 5
                  ? 'Overperform'
                  : snapshot.shareOfVoice <= snapshotAvg - 5
                    ? 'Underperform'
                    : 'On par'
                return (
                  <div key={snapshot.platform} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PlatformIcon platform={snapshot.platform} />
                        <span className="text-sm font-semibold text-slate-700">{snapshot.platform}</span>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs ${
                        performance === 'Overperform' ? 'bg-emerald-100 text-emerald-700'
                          : performance === 'Underperform' ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {performance}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <SnapshotMetric label="Vis Rate" value={`${snapshot.shareOfVoice.toFixed(1)}%`} delta={deltaShare} />
                      <SnapshotMetric label="Sentiment" value={`${snapshot.sentimentScore.toFixed(1)}%`} delta={deltaSentiment} />
                      <SnapshotMetric label="Citations" value={`${snapshot.citationShare.toFixed(1)}%`} delta={deltaCitation} />
                      <SnapshotMetric label="Avg pos" value={snapshot.avgPosition ?? '\u2014'} delta={deltaAvg} invertPositive />
                    </div>
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400 mb-2">Top sources</div>
                      {snapshot.topDomains?.length ? (
                        <div className="flex flex-wrap gap-2">
                          {snapshot.topDomains.slice(0, 2).map(d => (
                            <span key={d.domain} className="px-2 py-1 rounded-full bg-slate-100 text-xs text-slate-600">{d.domain}</span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-400">No citations yet</div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Platform Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-slate-200/80 bg-white/95">
          <CardContent className="p-6 space-y-4">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-lg font-semibold">Platform performance</h3>
                <p className="text-sm text-slate-500">Rank and momentum by answer engine.</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                {platformHighlights.best && (
                  <span className="px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">
                    Overperform: {platformHighlights.best.platform}
                  </span>
                )}
                {platformHighlights.worst && (
                  <span className="px-2 py-1 rounded-full bg-rose-100 text-rose-700">
                    Underperform: {platformHighlights.worst.platform}
                  </span>
                )}
              </div>
            </div>

            {platformRows.length === 0 ? (
              <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
                Run simulations to populate platform comparisons.
              </div>
            ) : (
              <div className="space-y-3">
                {platformRows.map((row: any) => (
                  <div key={row.platform} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <PlatformIcon platform={row.platform} />
                      <div>
                        <div className="text-sm font-medium text-slate-700">{row.platform}</div>
                        <div className="text-xs text-slate-500">Rank {row.rank ? `#${row.rank}` : '\u2014'}</div>
                      </div>
                      <span className={`ml-2 px-2 py-1 rounded-full text-xs ${
                        row.performance === 'Overperform' ? 'bg-emerald-100 text-emerald-700'
                          : row.performance === 'Underperform' ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        {row.performance}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-slate-900">{row.visibility.toFixed(1)}%</div>
                      <div className={`text-xs ${
                        typeof row.delta === 'number'
                          ? row.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'
                          : 'text-slate-400'
                      }`}>
                        {typeof row.delta === 'number' ? `${row.delta > 0 ? '+' : ''}${row.delta.toFixed(1)}%` : '\u2014'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </section>
  )
}

function SnapshotMetric({
  label,
  value,
  delta,
  invertPositive,
}: {
  label: string
  value: string | number
  delta: number | null
  invertPositive?: boolean
}) {
  const isPositive = invertPositive
    ? delta !== null && delta <= 0
    : delta !== null && delta >= 0

  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="text-sm font-semibold text-slate-800">{value}</div>
      <div className={`text-[10px] ${
        delta === null ? 'text-slate-400' : isPositive ? 'text-emerald-600' : 'text-rose-500'
      }`}>
        {delta === null ? '\u2014' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)}${typeof value === 'string' && value.includes('%') ? '%' : ''}`}
      </div>
    </div>
  )
}
