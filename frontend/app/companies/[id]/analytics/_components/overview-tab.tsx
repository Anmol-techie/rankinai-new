'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { BarChart3, MessageCircle, Trophy, Target, CheckCircle, ArrowUp, ArrowDown } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Sparkline } from '@/components/analytics/sparkline'
import { MetricTile } from '@/components/analytics/metric-tile'
import { CompetitorBar } from '@/components/analytics/competitor-bar'
import { SentimentBar } from '@/components/analytics/sentiment-bar'
import { TrendIndicator } from '@/components/analytics/trend-indicator'
import { RecommendationsPanel } from '@/components/recommendations-panel'
import {
  computeTrendValues,
  computeTrendDelta,
  getTrendDirection,
  computeSentimentTotals,
} from '@/lib/analytics-utils'
import type { SummaryResponse, SovHistoryDay, Alert } from '@/lib/analytics-types'

interface OverviewTabProps {
  companyId: string
  summaryData: SummaryResponse | null
  sovHistory: SovHistoryDay[]
  alerts: Alert[]
  onSelectPrompt: (promptId: string) => void
}

export function OverviewTab({ companyId, summaryData, sovHistory, alerts, onSelectPrompt }: OverviewTabProps) {
  const trendValues = useMemo(() => computeTrendValues(sovHistory), [sovHistory])
  const trendDelta = useMemo(() => computeTrendDelta(trendValues), [trendValues])
  const trendDirection = getTrendDirection(trendDelta)

  if (!summaryData) {
    return (
      <Card className="border-slate-200 bg-white">
        <CardContent className="p-12 text-center">
          <p className="text-slate-500">No summary data available yet. Run simulations to see weighted visibility scores.</p>
        </CardContent>
      </Card>
    )
  }

  const sentiment = computeSentimentTotals(summaryData.trustFraming, summaryData.comparisonOutcomes)

  return (
    <section className="space-y-8">
      {/* ── Zone 1: Hero Score ── */}
      <Card className="border-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white shadow-xl overflow-hidden relative">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/10 via-transparent to-transparent" />
        <CardContent className="p-8 relative">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">AI Visibility Score</span>
                <span className="text-xs text-slate-400">Discovery prompts only</span>
              </div>
              <div className="flex items-baseline gap-4">
                <span className="text-7xl font-bold tracking-tight">
                  {summaryData.discoveryVisibilityScore ?? summaryData.weightedVisibilityScore}
                </span>
                <span className="text-2xl text-slate-400 font-light">/100</span>
              </div>
              <div className="flex items-center gap-3">
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  summaryData.stabilityLabel === 'High'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : summaryData.stabilityLabel === 'Medium'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}>
                  {summaryData.stabilityLabel || 'Low'} stability
                </span>
                <TrendIndicator
                  delta={trendDelta}
                  direction={trendDirection}
                  label={trendDirection === 'up' ? 'improving' : trendDirection === 'down' ? 'declining' : ''}
                />
              </div>
              <p className="text-sm text-slate-400">
                {summaryData.totalSimulations} discovery simulations, {summaryData.periodDays} days
              </p>
            </div>

            {/* Presence breakdown grid */}
            <div className="grid grid-cols-4 gap-3">
              {[
                { count: summaryData.presenceBreakdown.primary, label: 'Primary', color: 'text-emerald-400' },
                { count: summaryData.presenceBreakdown.secondary, label: 'Secondary', color: 'text-sky-400' },
                { count: summaryData.presenceBreakdown.mention, label: 'Mention', color: 'text-amber-400' },
                { count: summaryData.presenceBreakdown.absent, label: 'Absent', color: 'text-slate-500' },
              ].map(item => (
                <div key={item.label} className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-4 text-center min-w-[80px]">
                  <p className={`text-3xl font-bold ${item.color}`}>{item.count}</p>
                  <p className="text-xs text-slate-400 mt-1">{item.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 30-day sparkline */}
          {trendValues.length > 1 && (
            <div className="mt-6 h-20 rounded-xl bg-white/5 border border-white/10 p-3">
              <Sparkline values={trendValues} height={56} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Zone 2: Key Metrics + Alerts ── */}
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="grid gap-4 grid-cols-2">
            <MetricTile
              label="Share of Voice"
              value={`${summaryData.legacyShareOfVoice}%`}
              icon={<BarChart3 className="w-5 h-5" />}
            />
            <MetricTile
              label="Discovery Mentions"
              value={summaryData.companyMentions}
              icon={<MessageCircle className="w-5 h-5" />}
            />
            <MetricTile
              label="First Position Rate"
              value={`${summaryData.firstPositionRate}%`}
              icon={<Trophy className="w-5 h-5" />}
            />
            <MetricTile
              label="First Positions"
              value={summaryData.firstPositions}
              icon={<Target className="w-5 h-5" />}
            />
          </div>
        </div>
        <div className="lg:col-span-2">
          <Card className="border-slate-200/60 bg-white shadow-sm h-full">
            <CardContent className="p-5">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">Alerts</h3>
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-6 text-slate-400">
                  <CheckCircle className="w-8 h-8 mb-2" />
                  <p className="text-sm font-medium">All clear</p>
                  <p className="text-xs">No major shifts detected this week.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {alerts.slice(0, 3).map((alert, idx) => (
                    <div
                      key={`${alert.type}-${idx}`}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{alert.message}</div>
                        <div className="text-xs text-slate-500 mt-1">
                          {alert.type.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs whitespace-nowrap ${
                        alert.severity === 'high'
                          ? 'bg-rose-100 text-rose-700'
                          : alert.severity === 'medium'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}>
                        {alert.severity}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Zone 3: Competitors + Sentiment ── */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Competitors */}
        <Card className="border-slate-200/60 bg-white shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Top Competitors</h3>
              <Link href={`/companies/${companyId}/competitors`}>
                <Button variant="outline" size="sm" className="border-slate-200 text-slate-600 hover:bg-slate-50 text-xs">
                  See all
                </Button>
              </Link>
            </div>
            {summaryData.topCompetitors.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">No competitor data yet. Run simulations to discover who AI recommends.</p>
            ) : (
              <div className="space-y-3">
                {summaryData.topCompetitors.slice(0, 3).map((comp, idx) => (
                  <CompetitorBar
                    key={comp.name}
                    name={comp.name}
                    shareOfVoice={comp.shareOfVoice}
                    maxSOV={summaryData.topCompetitors[0]?.shareOfVoice || 1}
                    rank={idx + 1}
                    mentions={comp.mentions}
                    firstPositions={comp.firstPositions}
                    presenceScore={comp.presenceScore}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Sentiment */}
        <Card className="border-slate-200/60 bg-white shadow-sm">
          <CardContent className="p-6">
            <h3 className="text-lg font-bold text-slate-900">Sentiment</h3>
            <p className="text-sm text-slate-500 mt-1 mb-6">Combined comparison + trust prompts.</p>
            <SentimentBar
              positive={sentiment.positive}
              neutral={sentiment.neutral}
              negative={sentiment.negative}
              total={sentiment.total}
            />
            <p className="text-xs text-slate-400 mt-3">
              Based on {sentiment.positive + sentiment.neutral + sentiment.negative} comparison + trust simulations.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ── Zone 4: Prompts + Recommendations ── */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Prompt performance */}
        <Card className="border-slate-200/60 bg-white shadow-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900">Top Prompts</h3>
              <Link href={`/companies/${companyId}/prompts`}>
                <Button variant="outline" size="sm" className="border-slate-200 text-xs">
                  View All
                </Button>
              </Link>
            </div>
            {summaryData.promptResults.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">No prompt data yet.</p>
            ) : (
              <div className="space-y-2">
                {summaryData.promptResults.slice(0, 3).map(prompt => (
                  <div
                    key={prompt.promptId}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 cursor-pointer transition-colors"
                    onClick={() => onSelectPrompt(prompt.promptId)}
                  >
                    <div className="flex-1 min-w-0 mr-3">
                      <p className="text-sm font-medium text-slate-700 line-clamp-1">{prompt.promptText}</p>
                      {prompt.topic && <span className="text-xs text-slate-400">{prompt.topic}</span>}
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-sm font-bold text-slate-900">{prompt.visibilityScore}</div>
                      <div className="text-xs text-slate-400">score</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recommendations digest */}
        <RecommendationsPanel companyId={companyId} />
      </div>
    </section>
  )
}
