'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  Eye,
  Megaphone,
  Trophy,
  ShieldCheck,
  Hash,
  TrendingUp,
  TrendingDown,
  Minus,
  Star,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Bot,
} from 'lucide-react'
import api from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { KpiCard } from '@/components/beacon/kpi-card'
import { InsightFeedItem } from '@/components/beacon/insight-feed-item'
import { AlertCard } from '@/components/beacon/alert-card'
import { CompactTable } from '@/components/beacon/compact-table'
import { RecommendationTeaser } from '@/components/beacon/recommendation-teaser'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'

// ─── Types ──────────────────────────────────────────────────────────────
interface OverviewKpis {
  visibilityRate: number
  firstChoiceRate: number
  avgPosition: number | null
  sentimentScore: number
  citationCount: number
  totalSimulations: number
}

interface WhatChanged {
  current: { visibilityRate: number; firstChoiceRate: number; totalSimulations: number }
  previous: { visibilityRate: number; firstChoiceRate: number; totalSimulations: number }
  delta: { visibilityRate: number; firstChoiceRate: number }
}

interface Alert {
  id: string
  severity: string
  title: string
  reason: string
  createdAt: string
}

interface StarredPrompt {
  id: string
  promptText: string
  category: string | null
  topic: string | null
  visibilityRate: number
  totalRuns: number
  lastRun: string | null
}

interface ModelSnapshot {
  label: string
  model: string
  provider: string
  visibilityRate: number
  firstChoiceRate: number
  totalSimulations: number
}

interface TopAction {
  id: string
  title: string
  reason: string
  impactArea: string
  priority: string
}

// ─── Helpers ────────────────────────────────────────────────────────────
function trendFromDelta(delta: number): 'up' | 'down' | 'flat' {
  if (delta > 0) return 'up'
  if (delta < 0) return 'down'
  return 'flat'
}

const severityMap: Record<string, 'critical' | 'warning' | 'info'> = {
  HIGH: 'critical',
  MEDIUM: 'warning',
  LOW: 'info',
}

// ─── Page ───────────────────────────────────────────────────────────────
// Map alert severity to the page it should deep-link to
function alertDeepLink(companyId: string, severity: string): string {
  if (severity === 'HIGH') return `/companies/${companyId}/performance`
  if (severity === 'MEDIUM') return `/companies/${companyId}/sources`
  return `/companies/${companyId}/actions`
}

export default function BeaconOverviewPage() {
  const params = useParams<{ id: string }>()
  const companyId = params.id
  const router = useRouter()
  const { timeRange, model } = useBeaconFilters()

  // Build query params from shared filters
  const filterParams = new URLSearchParams()
  if (timeRange !== '7d') filterParams.set('timeRange', timeRange)
  if (model !== 'All Models') filterParams.set('model', model)
  const qs = filterParams.toString() ? `?${filterParams}` : ''

  const kpis = useQuery<OverviewKpis>({
    queryKey: ['beacon', companyId, 'overview-kpis', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/overview-kpis${qs}`).then(r => r.data),
  })

  const changed = useQuery<WhatChanged>({
    queryKey: ['beacon', companyId, 'what-changed', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/what-changed${qs}`).then(r => r.data),
  })

  const alerts = useQuery<{ alerts: Alert[] }>({
    queryKey: ['beacon', companyId, 'priority-alerts', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/priority-alerts${qs}`).then(r => r.data),
  })

  const starred = useQuery<{ starredPrompts: StarredPrompt[] }>({
    queryKey: ['beacon', companyId, 'starred-prompts', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/starred-prompts${qs}`).then(r => r.data),
  })

  const models = useQuery<{ models: ModelSnapshot[] }>({
    queryKey: ['beacon', companyId, 'model-snapshot', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/model-snapshot${qs}`).then(r => r.data),
  })

  const action = useQuery<{ topAction: TopAction | null }>({
    queryKey: ['beacon', companyId, 'top-action', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/top-action${qs}`).then(r => r.data),
  })

  // ── Build change items for the insight feed ───────────────────────────
  function buildChangeItems() {
    if (!changed.data) return []
    const { delta, current, previous } = changed.data
    const items: { title: string; description: string; trend: 'up' | 'down' | 'flat'; link?: string }[] = []

    if (delta.visibilityRate !== 0) {
      items.push({
        title: `Visibility ${delta.visibilityRate > 0 ? 'rose' : 'dropped'} ${Math.abs(delta.visibilityRate)}pp`,
        description: `Now at ${current.visibilityRate}% (was ${previous.visibilityRate}%)`,
        trend: trendFromDelta(delta.visibilityRate),
        link: `/companies/${companyId}/performance`,
      })
    }

    if (delta.firstChoiceRate !== 0) {
      items.push({
        title: `First-choice rate ${delta.firstChoiceRate > 0 ? 'increased' : 'decreased'} ${Math.abs(delta.firstChoiceRate)}pp`,
        description: `Now at ${current.firstChoiceRate}% (was ${previous.firstChoiceRate}%)`,
        trend: trendFromDelta(delta.firstChoiceRate),
        link: `/companies/${companyId}/performance`,
      })
    }

    if (current.totalSimulations !== previous.totalSimulations) {
      const diff = current.totalSimulations - previous.totalSimulations
      items.push({
        title: `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} simulations this period`,
        description: `${current.totalSimulations} total vs ${previous.totalSimulations} previously`,
        trend: trendFromDelta(diff),
      })
    }

    return items.slice(0, 5)
  }

  return (
    <div className="space-y-8">
      {/* Page heading */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Overview</h2>
        <p className="text-sm text-slate-500 mt-1">
          High-level snapshot of your AI brand visibility and performance.
        </p>
      </div>

      {/* ── 1. KPI Strip ────────────────────────────────────────────── */}
      {kpis.isLoading ? (
        <LoadingSkeleton variant="kpi" count={5} className="grid-cols-5" />
      ) : kpis.data ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <KpiCard
            label="Visibility Score"
            value={`${kpis.data.visibilityRate}%`}
            icon={<Eye className="w-4 h-4" />}
            trend={kpis.data.visibilityRate > 50 ? 'up' : kpis.data.visibilityRate < 30 ? 'down' : 'flat'}
            trendLabel={`${kpis.data.totalSimulations} simulations`}
            tooltip="A weighted score showing how often and how prominently your brand appears in discovery prompts across selected AI models."
          />
          <KpiCard
            label="Share of Voice"
            value={kpis.data.citationCount}
            icon={<Megaphone className="w-4 h-4" />}
            trendLabel="Total citations"
            tooltip="Your share of total brand mentions across tracked prompts, compared with competitors, within the selected time range."
          />
          <KpiCard
            label="First Choice Rate"
            value={`${kpis.data.firstChoiceRate}%`}
            icon={<Trophy className="w-4 h-4" />}
            trend={kpis.data.firstChoiceRate > 30 ? 'up' : kpis.data.firstChoiceRate < 10 ? 'down' : 'flat'}
            trendLabel="Recommended #1"
            tooltip="The percentage of discovery prompts where your brand is ranked or recommended in the first position."
          />
          <KpiCard
            label="Trust Score"
            value={`${kpis.data.sentimentScore}%`}
            icon={<ShieldCheck className="w-4 h-4" />}
            trend={kpis.data.sentimentScore > 0 ? 'up' : kpis.data.sentimentScore < 0 ? 'down' : 'flat'}
            trendLabel="Sentiment index"
            tooltip="A summary of trust sentiment across trust/validation prompts, based on how AI models describe your brand (positive, neutral, or negative)."
          />
          <KpiCard
            label="Competitive Rank"
            value={kpis.data.avgPosition !== null ? `#${kpis.data.avgPosition}` : '—'}
            icon={<Hash className="w-4 h-4" />}
            trend={
              kpis.data.avgPosition !== null
                ? kpis.data.avgPosition <= 2 ? 'up' : kpis.data.avgPosition >= 5 ? 'down' : 'flat'
                : 'flat'
            }
            trendLabel="Avg position"
            tooltip="Your current position in the competitor leaderboard based on AI visibility performance in the selected market."
          />
        </div>
      ) : (
        <BeaconEmptyState title="No KPI data yet" description="Run your first simulation to see metrics." />
      )}

      {/* ── 2 + 3. What Changed + Priority Alerts (side-by-side) ──── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* What Changed Since Last Run */}
        <section>
          <h3 className="text-sm font-semibold text-slate-700 mb-3">What Changed Since Last Run</h3>
          {changed.isLoading ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : buildChangeItems().length > 0 ? (
            <div className="space-y-2">
              {buildChangeItems().map((item, i) => (
                <InsightFeedItem
                  key={i}
                  icon={
                    item.trend === 'up' ? <TrendingUp className="w-4 h-4" />
                    : item.trend === 'down' ? <TrendingDown className="w-4 h-4" />
                    : <Minus className="w-4 h-4" />
                  }
                  title={item.title}
                  description={item.description}
                  onClick={item.link ? () => router.push(item.link!) : undefined}
                />
              ))}
            </div>
          ) : (
            <BeaconEmptyState
              title="No major changes since the last run"
              description="Your visibility is stable."
              className="py-10"
            />
          )}
        </section>

        {/* Priority Alerts */}
        <section>
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Priority Alerts</h3>
          {alerts.isLoading ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : alerts.data?.alerts && alerts.data.alerts.length > 0 ? (
            <div className="space-y-2">
              {alerts.data.alerts.slice(0, 3).map((alert) => (
                <AlertCard
                  key={alert.id}
                  severity={severityMap[alert.severity] ?? 'info'}
                  title={alert.title}
                  description={alert.reason}
                  timestamp={new Date(alert.createdAt).toLocaleDateString()}
                  action={
                    <button
                      onClick={() => router.push(alertDeepLink(companyId, alert.severity))}
                      className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      Investigate <ArrowRight className="w-3 h-3" />
                    </button>
                  }
                />
              ))}
            </div>
          ) : (
            <BeaconEmptyState
              icon={<AlertTriangle className="w-5 h-5" />}
              title="No priority alerts right now"
              description="All clear — no issues require your attention right now."
              className="py-10"
            />
          )}
        </section>
      </div>

      {/* ── 4. Starred Prompts Widget ───────────────────────────────── */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            Starred Prompts
          </h3>
          <button
            onClick={() => router.push(`/companies/${companyId}/prompts`)}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            View all <ArrowRight className="w-3 h-3" />
          </button>
        </div>
        {starred.isLoading ? (
          <LoadingSkeleton variant="row" count={5} />
        ) : starred.data?.starredPrompts && starred.data.starredPrompts.length > 0 ? (
          <CompactTable
            rows={starred.data.starredPrompts.slice(0, 5).map((p) => ({
              label: (
                <span className="truncate max-w-[240px] block" title={p.promptText}>
                  {p.promptText.length > 50 ? p.promptText.slice(0, 50) + '…' : p.promptText}
                </span>
              ),
              value: (
                <span className="flex items-center gap-3 text-xs">
                  <span className="text-slate-500">Vis: <span className="font-semibold text-slate-900">{p.visibilityRate}%</span></span>
                  <span className="text-slate-500">Runs: <span className="font-semibold text-slate-900">{p.totalRuns}</span></span>
                  {p.category && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-600">
                      {p.category}
                    </span>
                  )}
                </span>
              ),
            }))}
            title="Prompt / Visibility / Runs"
          />
        ) : (
          <BeaconEmptyState
            icon={<Star className="w-5 h-5" />}
            title="No starred prompts"
            description="Star important prompts to track them here every day."
            className="py-10"
          />
        )}
      </section>

      {/* ── 5. Mini Model Snapshot ──────────────────────────────────── */}
      <section>
        <h3 className="text-sm font-semibold text-slate-700 mb-3">Model Snapshot</h3>
        {models.isLoading ? (
          <LoadingSkeleton variant="kpi" count={3} className="grid-cols-3" />
        ) : models.data?.models && models.data.models.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {models.data.models.slice(0, 3).map((m) => (
              <KpiCard
                key={m.label}
                label={m.label}
                value={`${m.visibilityRate}%`}
                icon={<Bot className="w-4 h-4" />}
                trend={m.visibilityRate > 50 ? 'up' : m.visibilityRate < 30 ? 'down' : 'flat'}
                trendLabel={`#1 rate: ${m.firstChoiceRate}% · ${m.totalSimulations} sims`}
              />
            ))}
          </div>
        ) : (
          <BeaconEmptyState
            icon={<Bot className="w-5 h-5" />}
            title="No model data"
            description="Run simulations across multiple models to compare."
            className="py-10"
          />
        )}
      </section>

      {/* ── 6. Top Recommended Action ───────────────────────────────── */}
      <section>
        <h3 className="text-sm font-semibold text-slate-700 mb-3">Top Recommended Action</h3>
        {action.isLoading ? (
          <LoadingSkeleton variant="card" count={1} className="grid-cols-1" />
        ) : action.data?.topAction ? (
          <RecommendationTeaser
            title={action.data.topAction.title}
            description={action.data.topAction.reason}
            category={action.data.topAction.impactArea}
            icon={<Sparkles className="w-4 h-4" />}
            onViewMore={() => router.push(`/companies/${companyId}/actions`)}
          />
        ) : (
          <BeaconEmptyState
            icon={<Sparkles className="w-5 h-5" />}
            title="No actions pending"
            description="You're all caught up — no recommended actions right now."
            className="py-10"
          />
        )}
      </section>
    </div>
  )
}
