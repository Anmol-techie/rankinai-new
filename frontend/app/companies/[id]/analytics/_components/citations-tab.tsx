'use client'

import { useMemo } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2 } from 'lucide-react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { computeCitationOverlapSummary } from '@/lib/analytics-utils'
import type { CitationOverlapResponse } from '@/lib/analytics-types'

interface CitationsTabProps {
  companyId: string
  citationOverlap: CitationOverlapResponse | null
  loaded: boolean
}

export function CitationsTab({ companyId, citationOverlap, loaded }: CitationsTabProps) {
  const summary = useMemo(() => computeCitationOverlapSummary(citationOverlap), [citationOverlap])

  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <section className="space-y-6">
      {/* Citation Overlap */}
      <Card className="border-slate-200/60 bg-white shadow-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Source & Influence Map</h2>
              <p className="text-sm text-slate-500 mt-1">AI doesn&apos;t trust websites. AI trusts the internet talking about you.</p>
            </div>
            <Link href={`/companies/${companyId}/citations`}>
              <Button variant="outline" size="sm" className="border-slate-200 text-slate-600 hover:bg-slate-50">
                Full Citation Analysis
              </Button>
            </Link>
          </div>
          {summary ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Top source overlaps</h3>
                {summary.topPairs.length > 0 ? (
                  <div className="space-y-2">
                    {summary.topPairs.map((pair: any, i: number) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-sm text-slate-700">{pair.platformA} & {pair.platformB}</span>
                        <span className="text-sm font-semibold text-indigo-600">{pair.overlapPercent}% shared</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">No overlap data yet.</p>
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3">Platform citation drift</h3>
                {summary.drift.length > 0 ? (
                  <div className="space-y-2">
                    {summary.drift.map((item: any, i: number) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                        <span className="text-sm text-slate-700">{item.platform}</span>
                        <span className="text-sm font-semibold text-slate-900">{item.driftPercent}% drift</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-slate-400">No drift data yet.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-sm text-slate-400">Run simulations to discover which sources AI relies on.</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Detailed overlap matrix */}
      {citationOverlap && Array.isArray(citationOverlap.overlapMatrix) && citationOverlap.overlapMatrix.length > 0 && (
        <Card className="border-slate-200/80 bg-white/95">
          <CardContent className="p-6">
            <h2 className="text-lg font-semibold mb-4">Citation overlap matrix</h2>
            <div className="overflow-x-auto">
              <div className="space-y-2">
                {citationOverlap.overlapMatrix.map((pair, i) => (
                  <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-sm text-slate-700">{pair.platformA} + {pair.platformB}</span>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-slate-500">{pair.sharedCount} shared / {pair.totalUnique} unique</span>
                      <span className="text-sm font-semibold text-slate-900">{pair.overlapPercent}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Platform drift details */}
      {citationOverlap && Array.isArray(citationOverlap.platformDrift) && citationOverlap.platformDrift.length > 0 && (
        <Card className="border-slate-200/80 bg-white/95">
          <CardContent className="p-6">
            <h2 className="text-lg font-semibold mb-4">Source drift by platform</h2>
            <p className="text-sm text-slate-500 mb-4">
              How much each platform&apos;s citation sources changed between periods.
            </p>
            <div className="space-y-3">
              {citationOverlap.platformDrift.map((item, i) => (
                <div key={i} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-semibold text-slate-700">{item.platform}</span>
                    <span className={`text-sm font-semibold ${
                      item.driftPercent > 30 ? 'text-rose-600' : item.driftPercent > 10 ? 'text-amber-600' : 'text-emerald-600'
                    }`}>
                      {item.driftPercent}% drift
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        item.driftPercent > 30 ? 'bg-rose-500' : item.driftPercent > 10 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, item.overlapPercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between mt-2 text-xs text-slate-500">
                    <span>{item.overlapPercent}% overlap</span>
                    <span>{item.currentCount} current / {item.previousCount} previous sources</span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  )
}
