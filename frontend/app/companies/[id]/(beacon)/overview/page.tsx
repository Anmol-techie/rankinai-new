'use client'

import { useParams, useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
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
  Activity,
  AlertCircle,
  Info,
} from 'lucide-react'
import api from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { Card } from '@/components/ui/card'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'

// ─── Info Tooltip for Metric Cards ──────────────────────────────────────
function MetricInfoTip({ text }: { text: string }) {
  const [show, setShow] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })

  useEffect(() => {
    if (show && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect()
      setPos({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.left + rect.width / 2 - 128, window.innerWidth - 276)),
      })
    }
  }, [show])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="p-1 rounded-full hover:bg-slate-200/60 transition-colors inline-flex"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onClick={() => setShow(!show)}
      >
        <Info className="w-3.5 h-3.5 text-slate-500 hover:text-slate-700" />
      </button>
      {show && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed w-64 p-3 rounded-xl bg-white text-slate-700 text-xs leading-relaxed shadow-lg border border-slate-200 ring-1 ring-slate-100"
          style={{ top: pos.top, left: pos.left, zIndex: 99999 }}
          onMouseEnter={() => setShow(true)}
          onMouseLeave={() => setShow(false)}
        >
          {text}
        </div>,
        document.body
      )}
    </>
  )
}

// ─── Types ──────────────────────────────────────────────────────────────
interface OverviewKpis {
  visibilityRate: number
  firstChoiceRate: number
  avgPosition: number | null
  sentimentScore: number
  shareOfVoice?: number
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

const severityConfig: Record<string, { bg: string; border: string; iconColor: string; gradient: string }> = {
  HIGH: { bg: 'bg-red-500/10', border: 'border-red-200/60', iconColor: 'text-red-500', gradient: 'from-red-500 to-rose-400' },
  MEDIUM: { bg: 'bg-amber-500/10', border: 'border-amber-200/60', iconColor: 'text-amber-500', gradient: 'from-amber-500 to-orange-400' },
  LOW: { bg: 'bg-blue-500/10', border: 'border-blue-200/60', iconColor: 'text-blue-500', gradient: 'from-blue-500 to-cyan-400' },
}

// ─── Page ───────────────────────────────────────────────────────────────
export default function BeaconOverviewPage() {
  const params = useParams<{ id: string }>()
  const companyId = params.id
  const router = useRouter()
  const queryClient = useQueryClient()
  const { timeRange, model } = useBeaconFilters()

  const filterParams = new URLSearchParams()
  filterParams.set('timeRange', timeRange)
  filterParams.set('model', model)
  const qs = filterParams.toString() ? `?${filterParams}` : ''

  const company = useQuery<{ name: string; website: string; industry: string; primaryRegion: string }>({
    queryKey: ['company', companyId],
    queryFn: () => api.get(`/companies/${companyId}`).then(r => r.data?.company || r.data),
  })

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

  // ── Metric definitions (dashboard style) ────────────────────────────
  const metricDefs = kpis.data
    ? [
        {
          label: 'Visibility Score',
          value: `${kpis.data.visibilityRate}%`,
          tooltip: 'Percentage of brand-agnostic discovery prompts where AI models mention your brand. Calculated as: (prompts mentioning you ÷ total discovery prompts) × 100.',
          icon: Eye,
          color: 'from-indigo-500 to-violet-400',
          bg: 'bg-indigo-500/10',
          text: 'text-indigo-600',
        },
        {
          label: 'Share of Voice (AI)',
          value: `${kpis.data.shareOfVoice ?? 0}%`,
          tooltip: 'Weighted presence score across discovery simulations. Based on how prominently AI models feature your brand: PRIMARY (100), SECONDARY (70), MENTION (40), ABSENT (0). Formula: average presenceWeight across all discovery sims.',
          icon: Megaphone,
          color: 'from-blue-500 to-cyan-400',
          bg: 'bg-blue-500/10',
          text: 'text-blue-600',
        },
        {
          label: 'First Choice Rate',
          value: `${kpis.data.firstChoiceRate}%`,
          tooltip: 'Percentage of discovery prompts where your brand is ranked #1 or recommended first by AI models. This is the strongest signal of AI preference.',
          icon: Trophy,
          color: 'from-purple-500 to-pink-500',
          bg: 'bg-purple-500/10',
          text: 'text-purple-600',
        },
        {
          label: 'Trust Score',
          value: `${kpis.data.sentimentScore}%`,
          tooltip: 'Percentage of trust validation prompts where AI models describe your brand positively. Based on sentiment analysis of responses that mention your brand by name.',
          icon: ShieldCheck,
          color: 'from-rose-500 to-pink-400',
          bg: 'bg-rose-500/10',
          text: 'text-rose-600',
        },
        {
          label: 'Competitive Rank',
          value: kpis.data.avgPosition !== null ? `#${kpis.data.avgPosition}` : '--',
          tooltip: 'Your average ranking position when AI models mention your brand in discovery prompts. #1 means you\'re consistently recommended first. Lower is better.',
          icon: Hash,
          color: 'from-amber-500 to-orange-400',
          bg: 'bg-amber-500/10',
          text: 'text-amber-600',
        },
      ]
    : []

  // ── Build change items ──────────────────────────────────────────────
  function buildChangeItems() {
    if (!changed.data) return []
    const { delta, current, previous } = changed.data
    const items: { title: string; description: string; trend: 'up' | 'down' | 'flat'; link?: string }[] = []

    if (delta.visibilityRate !== 0) {
      const dir = delta.visibilityRate > 0 ? 'increased' : 'decreased'
      items.push({
        title: `Visibility ${dir} by ${Math.abs(delta.visibilityRate)}%`,
        description: `AI models now mention your brand in ${current.visibilityRate}% of discovery prompts (previously ${previous.visibilityRate}%).`,
        trend: trendFromDelta(delta.visibilityRate),
        link: `/companies/${companyId}/performance`,
      })
    }

    if (delta.firstChoiceRate !== 0) {
      const dir = delta.firstChoiceRate > 0 ? 'improved' : 'declined'
      items.push({
        title: `First-choice rate ${dir} by ${Math.abs(delta.firstChoiceRate)}%`,
        description: `Your brand is now ranked #1 in ${current.firstChoiceRate}% of prompts (was ${previous.firstChoiceRate}%).`,
        trend: trendFromDelta(delta.firstChoiceRate),
        link: `/companies/${companyId}/performance`,
      })
    }

    if (delta.sentimentScore != null && delta.sentimentScore !== 0) {
      const dir = delta.sentimentScore > 0 ? 'improved' : 'declined'
      items.push({
        title: `Trust score ${dir} by ${Math.abs(delta.sentimentScore)}%`,
        description: `Brand sentiment across AI trust prompts moved from ${previous.sentimentScore ?? 0}% to ${current.sentimentScore ?? 0}%.`,
        trend: trendFromDelta(delta.sentimentScore),
        link: `/companies/${companyId}/performance`,
      })
    }

    if (delta.shareOfVoice != null && delta.shareOfVoice !== 0) {
      const dir = delta.shareOfVoice > 0 ? 'grew' : 'dropped'
      items.push({
        title: `Share of Voice ${dir} by ${Math.abs(delta.shareOfVoice)}%`,
        description: `Weighted presence score moved from ${previous.shareOfVoice ?? 0}% to ${current.shareOfVoice ?? 0}%.`,
        trend: trendFromDelta(delta.shareOfVoice),
      })
    }

    if (current.totalSimulations !== previous.totalSimulations) {
      const diff = current.totalSimulations - previous.totalSimulations
      items.push({
        title: `${Math.abs(diff)} ${diff > 0 ? 'new' : 'fewer'} simulations ran`,
        description: `Total simulations went from ${previous.totalSimulations} to ${current.totalSimulations} in this period.`,
        trend: trendFromDelta(diff),
      })
    }

    return items.slice(0, 5)
  }

  const TrendIcon = ({ trend }: { trend: 'up' | 'down' | 'flat' }) => {
    if (trend === 'up') return <TrendingUp className="w-4 h-4" />
    if (trend === 'down') return <TrendingDown className="w-4 h-4" />
    return <Minus className="w-4 h-4" />
  }

  const trendColors: Record<string, string> = {
    up: 'text-emerald-600 bg-emerald-500/10',
    down: 'text-red-600 bg-red-500/10',
    flat: 'text-slate-500 bg-slate-500/10',
  }

  return (
    <div className="space-y-10">
      {/* Page heading */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          {company.data?.name || 'Overview'}
        </h2>
        <p className="text-sm text-slate-500 mt-1 font-medium">
          {company.data?.industry
            ? `${company.data.industry} · ${company.data.primaryRegion || ''}`
            : 'High-level snapshot of your AI brand visibility and performance.'}
        </p>
      </motion.div>

      {/* ── 1. KPI Metrics Grid (Dashboard Style) ────────────────────── */}
      {kpis.isLoading ? (
        <LoadingSkeleton variant="kpi" count={5} className="grid-cols-5" />
      ) : metricDefs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
          {metricDefs.map((metric, index) => (
            <motion.div
              key={metric.label}
              initial={{ opacity: 0, y: 30, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                delay: 0.1 + index * 0.08,
                type: 'spring',
                stiffness: 200,
                damping: 20,
              }}
            >
              <Card hover className="group relative overflow-hidden h-full">
                {/* Gradient overlay on hover */}
                <div className={`absolute inset-0 bg-gradient-to-br ${metric.color} opacity-0 group-hover:opacity-5 transition-opacity duration-500`} />

                <div className="flex flex-col h-full justify-between relative z-10">
                  {/* Icon + activity indicator */}
                  <div className="flex justify-between items-start mb-5">
                    <motion.div
                      whileHover={{ scale: 1.1, rotate: 5 }}
                      transition={{ type: 'spring', stiffness: 400 }}
                      className={`p-3 rounded-2xl ${metric.bg} backdrop-blur-sm shadow-lg group-hover:shadow-xl transition-shadow`}
                    >
                      <metric.icon className={`w-5 h-5 ${metric.text}`} />
                    </motion.div>
                    <div className="flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      <div className="w-2 h-2 rounded-full bg-slate-200 group-hover:bg-emerald-400 transition-all duration-500 group-hover:shadow-lg group-hover:shadow-emerald-400/50" />
                    </div>
                  </div>

                  {/* Value and labels */}
                  <div>
                    <motion.div
                      className="text-4xl font-black tracking-tight mb-1.5"
                      whileHover={{ scale: 1.05 }}
                      transition={{ type: 'spring', stiffness: 400 }}
                    >
                      <span className={`bg-clip-text text-transparent bg-gradient-to-r ${metric.color} drop-shadow-sm`}>
                        {metric.value}
                      </span>
                    </motion.div>
                    <div className="flex items-center gap-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0 group-hover:text-slate-500 transition-colors">
                        {metric.label}
                      </div>
                      {metric.tooltip && <MetricInfoTip text={metric.tooltip} />}
                    </div>
                  </div>
                </div>

                {/* Decorative bottom border */}
                <div className={`absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r ${metric.color} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />
              </Card>
            </motion.div>
          ))}
        </div>
      ) : (
        <BeaconEmptyState title="No KPI data yet" description="Run your first simulation to see metrics." />
      )}

      {/* ── 2 + 3. What Changed + Priority Alerts (side-by-side) ──── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* What Changed Since Last Run */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-blue-500/10">
              <Activity className="w-4 h-4 text-blue-600" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">What Changed</h3>
          </div>
          {changed.isLoading ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : buildChangeItems().length > 0 ? (
            <Card noPadding className="divide-y divide-slate-100/50">
              {buildChangeItems().map((item, i) => (
                <motion.div
                  key={i}
                  whileHover={item.link ? { x: 4, backgroundColor: 'rgba(248, 250, 252, 0.5)' } : undefined}
                  onClick={item.link ? () => router.push(item.link!) : undefined}
                  className={`p-4 flex items-center gap-4 transition-colors ${item.link ? 'cursor-pointer' : ''}`}
                >
                  <div className={`shrink-0 p-2.5 rounded-xl ${trendColors[item.trend]}`}>
                    <TrendIcon trend={item.trend} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                  </div>
                  {item.link && (
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 shrink-0" />
                  )}
                </motion.div>
              ))}
            </Card>
          ) : (
            <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-blue-50/30">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-100 border-2 border-slate-200/50 mx-auto mb-4">
                <Activity className="w-7 h-7 text-slate-400" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">No major changes</h4>
              <p className="text-xs text-slate-500 font-medium">Your visibility is stable since the last run.</p>
            </Card>
          )}
        </motion.div>

        {/* Priority Alerts */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-red-500/10">
              <AlertTriangle className="w-4 h-4 text-red-600" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Priority Alerts</h3>
          </div>
          {alerts.isLoading ? (
            <LoadingSkeleton variant="row" count={3} />
          ) : alerts.data?.alerts && alerts.data.alerts.length > 0 ? (
            <Card noPadding className="divide-y divide-slate-100/50">
              {alerts.data.alerts.slice(0, 3).map((alert, i) => {
                const config = severityConfig[alert.severity] || severityConfig.LOW
                return (
                  <motion.div
                    key={alert.id}
                    whileHover={{ x: 4, backgroundColor: 'rgba(248, 250, 252, 0.5)' }}
                    onClick={() => router.push(`/companies/${companyId}/actions`)}
                    className="p-4 flex items-start gap-4 cursor-pointer transition-colors"
                  >
                    <div className={`shrink-0 p-2.5 rounded-xl ${config.bg}`}>
                      <AlertCircle className={`w-4 h-4 ${config.iconColor}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900 line-clamp-1">{alert.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{alert.reason}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border ${config.bg} ${config.iconColor} border-opacity-30`}>
                          {alert.severity}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {new Date(alert.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 shrink-0 mt-1" />
                  </motion.div>
                )
              })}
            </Card>
          ) : (
            <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-emerald-50/30">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-100 border-2 border-emerald-200/50 mx-auto mb-4">
                <AlertTriangle className="w-7 h-7 text-emerald-500" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">All clear</h4>
              <p className="text-xs text-slate-500 font-medium">No priority alerts right now.</p>
            </Card>
          )}
        </motion.div>
      </div>

      {/* ── 4. Starred Prompts Widget ───────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-amber-500/10">
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Starred Prompts</h3>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => router.push(`/companies/${companyId}/performance`)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg transition-colors"
          >
            View all
          </motion.button>
        </div>
        {starred.isLoading ? (
          <LoadingSkeleton variant="row" count={3} />
        ) : starred.data?.starredPrompts && starred.data.starredPrompts.length > 0 ? (
          <Card noPadding className="divide-y divide-slate-100/50">
            {starred.data.starredPrompts.slice(0, 5).map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.8 + i * 0.05 }}
                whileHover={{ x: 4, backgroundColor: 'rgba(248, 250, 252, 0.5)' }}
                className="p-4 flex items-center gap-4 group cursor-pointer transition-colors"
                onClick={() => {
                  const tab = p.category === 'comparison' ? 'comparison' : p.category === 'trust_validation' ? 'trust' : 'discovery'
                  router.push(`/companies/${companyId}/performance?tab=${tab}&highlight=${p.id}`)
                }}
              >
                <button
                  className="shrink-0 w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white shadow-md shadow-amber-200 hover:from-amber-300 hover:to-orange-400 transition-all"
                  title="Unstar this prompt"
                  onClick={async (e) => {
                    e.stopPropagation()
                    try {
                      await api.patch(`/beacon/prompts/${p.id}/star`, { starred: false })
                      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'starred-prompts'] })
                    } catch {}
                  }}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                    {p.promptText}
                  </p>
                  <div className="flex items-center gap-3 mt-1">
                    {p.category && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border border-opacity-50 ${
                        p.category === 'discovery' ? 'bg-indigo-50 text-indigo-600 border-indigo-200' :
                        p.category === 'comparison' ? 'bg-purple-50 text-purple-600 border-purple-200' :
                        'bg-rose-50 text-rose-600 border-rose-200'
                      }`}>
                        {p.category === 'trust_validation' ? 'trust' : p.category}
                      </span>
                    )}
                    {p.topic && (
                      <span className="text-[11px] text-slate-400">{p.topic}</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <span className={`text-sm font-black bg-clip-text text-transparent bg-gradient-to-r ${
                      p.visibilityRate >= 70 ? 'from-emerald-500 to-teal-400' :
                      p.visibilityRate >= 40 ? 'from-amber-500 to-orange-400' :
                      'from-red-500 to-rose-400'
                    }`}>
                      {p.visibilityRate}%
                    </span>
                    <p className="text-[10px] text-slate-400 font-medium">visibility</p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-slate-700">{p.totalRuns}</span>
                    <p className="text-[10px] text-slate-400 font-medium">runs</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </Card>
        ) : (
          <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-amber-50/30">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-100 border-2 border-amber-200/50 mx-auto mb-4">
              <Star className="w-7 h-7 text-amber-500" />
            </div>
            <h4 className="text-sm font-bold text-slate-900 mb-1">No starred prompts</h4>
            <p className="text-xs text-slate-500 font-medium">Star important prompts to track them here.</p>
          </Card>
        )}
      </motion.div>

      {/* ── 5. Model Snapshot + Top Action (side-by-side) ─────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Model Snapshot */}
        <motion.div
          className="lg:col-span-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-emerald-500/10">
              <Bot className="w-4 h-4 text-emerald-600" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Model Snapshot</h3>
          </div>
          {models.isLoading ? (
            <LoadingSkeleton variant="kpi" count={3} className="grid-cols-3" />
          ) : models.data?.models && models.data.models.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {models.data.models.slice(0, 3).map((m, index) => {
                const modelColors = [
                  { color: 'from-blue-500 to-cyan-400', bg: 'bg-blue-500/10', text: 'text-blue-600' },
                  { color: 'from-emerald-500 to-teal-400', bg: 'bg-emerald-500/10', text: 'text-emerald-600' },
                  { color: 'from-purple-500 to-pink-500', bg: 'bg-purple-500/10', text: 'text-purple-600' },
                ]
                const mc = modelColors[index % modelColors.length]
                return (
                  <motion.div
                    key={m.label}
                    initial={{ opacity: 0, y: 20, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ delay: 0.9 + index * 0.08, type: 'spring', stiffness: 200, damping: 20 }}
                  >
                    <Card hover className="group relative overflow-hidden h-full">
                      <div className={`absolute inset-0 bg-gradient-to-br ${mc.color} opacity-0 group-hover:opacity-5 transition-opacity duration-500`} />
                      <div className="relative z-10">
                        <div className="flex justify-between items-start mb-4">
                          <motion.div
                            whileHover={{ scale: 1.1, rotate: 5 }}
                            transition={{ type: 'spring', stiffness: 400 }}
                            className={`p-2.5 rounded-xl ${mc.bg} shadow-lg group-hover:shadow-xl transition-shadow`}
                          >
                            <Bot className={`w-5 h-5 ${mc.text}`} />
                          </motion.div>
                          <div className="w-2 h-2 rounded-full bg-slate-200 group-hover:bg-emerald-400 transition-all duration-500" />
                        </div>
                        <motion.div
                          className="text-3xl font-black tracking-tight mb-1"
                          whileHover={{ scale: 1.05 }}
                          transition={{ type: 'spring', stiffness: 400 }}
                        >
                          <span className={`bg-clip-text text-transparent bg-gradient-to-r ${mc.color}`}>
                            {m.visibilityRate}%
                          </span>
                        </motion.div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                          {m.label}
                        </div>
                        <div className="text-xs text-slate-500 font-medium">
                          #1 rate: {m.firstChoiceRate}% · {m.totalSimulations} sims
                        </div>
                      </div>
                      <div className={`absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r ${mc.color} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />
                    </Card>
                  </motion.div>
                )
              })}
            </div>
          ) : (
            <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-emerald-50/30">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-100 border-2 border-emerald-200/50 mx-auto mb-4">
                <Bot className="w-7 h-7 text-emerald-500" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">No model data</h4>
              <p className="text-xs text-slate-500 font-medium">Run simulations across multiple models to compare.</p>
            </Card>
          )}
        </motion.div>

        {/* Top Recommended Action */}
        <motion.div
          className="lg:col-span-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9 }}
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="p-1.5 rounded-lg bg-violet-500/10">
              <Sparkles className="w-4 h-4 text-violet-600" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Top Action</h3>
          </div>
          {action.isLoading ? (
            <LoadingSkeleton variant="card" count={1} className="grid-cols-1" />
          ) : action.data?.topAction ? (
            <Card hover className="group relative overflow-hidden h-full">
              <div className="absolute inset-0 bg-gradient-to-br from-violet-500 to-indigo-400 opacity-0 group-hover:opacity-5 transition-opacity duration-500" />
              <div className="relative z-10">
                <div className="flex items-start gap-3 mb-4">
                  <motion.div
                    whileHover={{ scale: 1.1, rotate: 5 }}
                    transition={{ type: 'spring', stiffness: 400 }}
                    className="p-3 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 shadow-lg shadow-violet-500/30"
                  >
                    <Sparkles className="w-5 h-5 text-white" />
                  </motion.div>
                  {action.data.topAction.priority && (
                    <span className={`mt-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border shadow-sm ${
                      action.data.topAction.priority === 'HIGH'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : action.data.topAction.priority === 'MEDIUM'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}>
                      {action.data.topAction.priority}
                    </span>
                  )}
                </div>

                {action.data.topAction.impactArea && (
                  <span className="text-[10px] font-bold uppercase tracking-widest text-violet-500 mb-1 block">
                    {action.data.topAction.impactArea}
                  </span>
                )}
                <p className="text-[15px] font-semibold text-slate-900 mb-2 leading-snug">
                  {action.data.topAction.title}
                </p>
                <p className="text-xs text-slate-500 leading-relaxed line-clamp-4">
                  {action.data.topAction.reason}
                </p>

                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => router.push(`/companies/${companyId}/actions`)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl hover:from-slate-800 hover:to-slate-700 transition-all shadow-lg shadow-slate-900/20"
                >
                  View all actions
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
              <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-violet-500 to-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            </Card>
          ) : (
            <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-violet-50/30 h-full flex flex-col items-center justify-center">
              <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-violet-100 border-2 border-violet-200/50 mx-auto mb-4">
                <Sparkles className="w-7 h-7 text-violet-500" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 mb-1">No actions pending</h4>
              <p className="text-xs text-slate-500 font-medium">You're all caught up.</p>
            </Card>
          )}
        </motion.div>
      </div>
    </div>
  )
}
