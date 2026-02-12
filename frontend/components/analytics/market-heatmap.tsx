'use client'

import { useState, useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import type { MarketViewResponse } from '@/lib/analytics-types'
import {
  computeMarketPlatforms,
  computeMarketCompanies,
  computeMarketCellMap,
  computeMarketScale,
  formatMarketValue,
  getMarketIntensity,
  getMarketMetricValue,
  MARKET_METRIC_OPTIONS,
} from '@/lib/analytics-utils'

export function MarketHeatmap({
  marketView,
  companyName,
}: {
  marketView: MarketViewResponse | null
  companyName?: string
}) {
  const [marketMetric, setMarketMetric] = useState('visibilityScore')

  const platforms = useMemo(() => computeMarketPlatforms(marketView), [marketView])
  const unsortedCompanies = useMemo(() => computeMarketCompanies(marketView), [marketView])
  const cellMap = useMemo(() => computeMarketCellMap(marketView), [marketView])
  const scale = useMemo(() => computeMarketScale(marketView), [marketView])

  // Sort companies by total visibility score (decreasing)
  const companies = useMemo(() => {
    return [...unsortedCompanies].sort((a, b) => {
      const sumA = platforms.reduce((acc, p) => {
        const cell = cellMap.get(`${a}::${p}`)
        return acc + (cell?.visibilityScore ?? 0)
      }, 0)
      const sumB = platforms.reduce((acc, p) => {
        const cell = cellMap.get(`${b}::${p}`)
        return acc + (cell?.visibilityScore ?? 0)
      }, 0)
      return sumB - sumA
    })
  }, [unsortedCompanies, platforms, cellMap])

  if (platforms.length === 0 || companies.length === 0) {
    return (
      <Card className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6">
          <h2 className="text-lg font-semibold">Market view heatmap</h2>
          <p className="text-sm text-slate-500 mt-1">Competitive visibility across answer engines.</p>
          <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6 mt-4">
            Run simulations to populate the market view heatmap.
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-slate-200/80 bg-white/95">
      <CardContent className="p-6 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Market view heatmap</h2>
            <p className="text-sm text-slate-500">Competitive visibility across answer engines.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {MARKET_METRIC_OPTIONS.map(option => (
              <button
                key={option.id}
                onClick={() => setMarketMetric(option.id)}
                className={`px-3 py-1 rounded-full text-sm border ${
                  marketMetric === option.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div
            className="grid gap-2 text-sm"
            style={{ gridTemplateColumns: `minmax(180px, 2fr) repeat(${platforms.length}, minmax(150px, 1fr))` }}
          >
            <div className="text-xs uppercase tracking-wide text-slate-400">Company</div>
            {platforms.map(platform => (
              <div key={platform} className="text-xs uppercase tracking-wide text-slate-400">
                {platform}
              </div>
            ))}

            {companies.map(cn => (
              <div key={cn} className="contents">
                <div className="flex items-center gap-2 font-medium text-slate-700">
                  <span className={`h-2.5 w-2.5 rounded-full ${cn === companyName ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  <span>{cn}</span>
                </div>
                {platforms.map(platform => {
                  const cell = cellMap.get(`${cn}::${platform}`)
                  const intensity = getMarketIntensity(cell, marketMetric, scale)
                  const deltaKey = marketMetric === 'averagePosition' ? 'averagePosition' : marketMetric
                  const deltaValue = typeof cell?.delta?.[deltaKey] === 'number' ? cell.delta[deltaKey] : null
                  const deltaLabel = deltaValue === null
                    ? null
                    : `${deltaValue > 0 ? '+' : ''}${deltaValue.toFixed(1)}`
                  const deltaPositive = marketMetric === 'averagePosition'
                    ? deltaValue !== null && deltaValue < 0
                    : deltaValue !== null && deltaValue > 0

                  return (
                    <div
                      key={`${cn}-${platform}`}
                      className="rounded-lg border border-slate-200 p-3 space-y-1"
                      style={{ backgroundColor: `rgba(16, 185, 129, ${0.08 + intensity * 0.55})` }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-slate-900">
                          {formatMarketValue(cell, marketMetric)}
                        </span>
                        {cell?.visibilityRank ? (
                          <span className="text-xs text-slate-500">#{cell.visibilityRank}</span>
                        ) : (
                          <span className="text-xs text-slate-400">{'\u2014'}</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>{cell?.mentions ?? 0} mentions</span>
                        {deltaLabel ? (
                          <span className={deltaPositive ? 'text-emerald-600' : 'text-rose-500'}>
                            {deltaLabel}
                          </span>
                        ) : (
                          <span className="text-slate-400">{'\u2014'}</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
