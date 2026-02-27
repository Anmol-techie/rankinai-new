'use client'

import { useState, useMemo, useRef, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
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
  Info,
  Crown,
  Zap,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { StandardTable, ColumnDef } from '@/components/beacon/standard-table'
import { RightDrawer } from '@/components/beacon/right-drawer'
import { DrawerSection } from '@/components/beacon/drawer-section'
import { StatusBadge } from '@/components/beacon/status-badge'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { cn } from '@/lib/utils'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function competitorLogoUrl(name: string): string {
  // Map known brand names to their actual domains
  const domainMap: Record<string, string> = {
    'the giving movement': 'thegivingmovement.com',
    'fio athletics': 'fioathletics.com',
    'lara active': 'laraactive.com',
    'tribe of 6': 'tribeofsix.com',
    'yeseco': 'yeseco.ae',
    'glossy lounge': 'glossylounge.com',
    'sculp': 'sculp.ae',
    'me & my activewear': 'meandmyactivewear.com',
    'maeya': 'maeya.com',
    'nike': 'nike.com',
    'adidas': 'adidas.com',
    'patagonia': 'patagonia.com',
    'gymshark': 'gymshark.com',
    'alo yoga': 'aloyoga.com',
    'lululemon': 'lululemon.com',
    'under armour': 'underarmour.com',
    'puma': 'puma.com',
  }
  const domain = domainMap[name.toLowerCase()] || name.toLowerCase().replace(/[^a-z0-9]/g, '') + '.com'
  return `https://img.logo.dev/${domain}?token=pk_a%5DDPbSanR1GBVuEMhiYBKQ&size=64&format=png`
}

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
  platformMentions?: Record<string, number>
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
// Portal Tooltip (same as overview page)
// ---------------------------------------------------------------------------
function MetricInfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const iconRef = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })

  useEffect(() => {
    if (open && iconRef.current) {
      const r = iconRef.current.getBoundingClientRect()
      setPos({ top: r.bottom + 6, left: r.left + r.width / 2 })
    }
  }, [open])

  return (
    <>
      <button
        ref={iconRef}
        onClick={e => { e.stopPropagation(); setOpen(!open) }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="text-slate-400 hover:text-slate-600 transition-colors ml-1"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed z-[9999] max-w-[260px] rounded-xl bg-white border border-slate-200 shadow-lg shadow-slate-200/50 px-3 py-2.5"
          style={{ top: pos.top, left: pos.left, transform: 'translateX(-50%)' }}
          onClick={e => e.stopPropagation()}
        >
          <p className="text-[11px] text-slate-600 leading-relaxed">{text}</p>
        </div>,
        document.body
      )}
    </>
  )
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

// ---------------------------------------------------------------------------
// Metric Card Component (Sarvam-inspired)
// ---------------------------------------------------------------------------
function MetricCard({ icon, label, value, subtitle, tooltip, accent = 'indigo' }: {
  icon: React.ReactNode
  label: string
  value: string | number
  subtitle?: string
  tooltip?: string
  accent?: 'indigo' | 'emerald' | 'amber' | 'violet' | 'rose'
}) {
  const accentMap = {
    indigo: { bg: 'bg-indigo-50', iconBg: 'bg-indigo-100', text: 'text-indigo-600', ring: 'ring-indigo-100' },
    emerald: { bg: 'bg-emerald-50', iconBg: 'bg-emerald-100', text: 'text-emerald-600', ring: 'ring-emerald-100' },
    amber: { bg: 'bg-amber-50', iconBg: 'bg-amber-100', text: 'text-amber-600', ring: 'ring-amber-100' },
    violet: { bg: 'bg-violet-50', iconBg: 'bg-violet-100', text: 'text-violet-600', ring: 'ring-violet-100' },
    rose: { bg: 'bg-rose-50', iconBg: 'bg-rose-100', text: 'text-rose-600', ring: 'ring-rose-100' },
  }
  const a = accentMap[accent]

  return (
    <div className={cn(
      'relative rounded-2xl border border-slate-200/60 bg-white p-5',
      'hover:shadow-md hover:shadow-slate-100/80 transition-all duration-300',
      'group'
    )}>
      <div className="flex items-start justify-between">
        <div className={cn('p-2.5 rounded-xl', a.iconBg, a.text)}>
          {icon}
        </div>
        {tooltip && <MetricInfoTip text={tooltip} />}
      </div>
      <div className="mt-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="text-2xl font-black text-slate-900 mt-1 tracking-tight">{value}</p>
        {subtitle && (
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page Component
// ---------------------------------------------------------------------------

export default function BeaconCompetitorsPage() {
  const { id: companyId } = useParams<{ id: string }>()
  const { timeRange, model } = useBeaconFilters()

  const filterParams = new URLSearchParams()
  filterParams.set('timeRange', timeRange)
  filterParams.set('model', model)
  const qs = filterParams.toString() ? `?${filterParams}` : ''

  const router = useRouter()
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

  // Fetch prompts mentioning selected competitor
  const { data: competitorPrompts, isLoading: cpLoading } = useQuery({
    queryKey: ['competitor-prompts', companyId, selectedCompetitor?.competitorName],
    queryFn: () => api.get(`/beacon/company/${companyId}/competitor-prompts?name=${encodeURIComponent(selectedCompetitor!.competitorName)}`).then(r => r.data as {
      prompts: Array<{ promptId: string; promptText: string; category: string; models: string[] }>
      total: number
    }),
    enabled: !!companyId && !!selectedCompetitor,
    staleTime: 60_000,
  })

  const { data: discovered, isLoading: discLoading } = useQuery({
    queryKey: ['discovered', companyId, timeRange, model],
    queryFn: () => api.get(`/leaderboard/company/${companyId}/discovered${qs}`).then(r => r.data as DiscoveredCompetitor[]),
    enabled: !!companyId,
  })

  // ---- Derived data ----

  const rankings = leaderboard?.rankings ?? []
  const yourPosition = leaderboard?.yourPosition

  const competitorCount = rankings.filter(r => !r.isYou).length
  const avgCompVisibility = useMemo(() => {
    const comps = rankings.filter(r => !r.isYou)
    if (!comps.length) return 0
    return Number((comps.reduce((s, c) => s + c.visibilityRate, 0) / comps.length).toFixed(1))
  }, [rankings])

  const closestGap = useMemo(() => {
    if (!yourPosition || rankings.length < 2) return null
    const yourRank = yourPosition.rank
    const above = rankings.find(r => r.rank === yourRank - 1)
    const below = rankings.find(r => r.rank === yourRank + 1)
    if (above) return { name: above.competitorName, gap: (above.visibilityRate - yourPosition.visibilityRate).toFixed(1), direction: 'above' as const }
    if (below) return { name: below.competitorName, gap: (yourPosition.visibilityRate - below.visibilityRate).toFixed(1), direction: 'below' as const }
    return null
  }, [yourPosition, rankings])

  const newThisWeek = useMemo(() => {
    if (!discovered) return []
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    return discovered.filter(d => new Date(d.firstSeenAt).getTime() > weekAgo)
  }, [discovered])

  const topCompetitors = useMemo(() => {
    const nonYou = rankings.filter(r => !r.isYou)
    if (headToHead && headToHead.length > 0) {
      const h2hNames = new Set(headToHead.filter((e: any) => e.total > 0).map((e: any) => e.competitorName))
      const withH2H = nonYou.filter(r => h2hNames.has(r.competitorName))
      if (withH2H.length >= 3) return withH2H.slice(0, 3)
      const rest = nonYou.filter(r => !h2hNames.has(r.competitorName))
      return [...withH2H, ...rest].slice(0, 3)
    }
    return nonYou.slice(0, 3)
  }, [rankings, headToHead])

  const h2hMap = useMemo(() => {
    const map = new Map<string, HeadToHeadEntry>()
    if (headToHead) {
      for (const entry of headToHead) map.set(entry.competitorName, entry)
    }
    return map
  }, [headToHead])

  const displayedRankings = expanded ? rankings : rankings.slice(0, 10)

  // Win/Loss reasons
  const winLossReasons = useMemo(() => {
    return topCompetitors.map(comp => {
      const h2h = h2hMap.get(comp.competitorName)
      if (!h2h || h2h.total === 0) {
        const reasons: string[] = []
        if (comp.visibilityRate >= (yourPosition?.visibilityRate ?? 0)) {
          reasons.push(`${comp.competitorName} has ${comp.visibilityRate}% AI visibility — matching or exceeding yours.`)
        } else {
          reasons.push(`${comp.competitorName} has ${comp.visibilityRate}% AI visibility — below your ${yourPosition?.visibilityRate ?? 0}%.`)
        }
        if (yourPosition) {
          reasons.push(`You are recommended first ${(yourPosition.firstChoiceRate - comp.firstChoiceRate).toFixed(1)}% more often.`)
        }
        return { name: comp.competitorName, reasons, winRate: 50 }
      }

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
        reasons.push(`Visibility trending upward — climbed ${Math.abs(comp.rankChange)} position${Math.abs(comp.rankChange) !== 1 ? 's' : ''}.`)
      } else if (comp.trend === 'down') {
        reasons.push(`Visibility declining — dropped ${Math.abs(comp.rankChange)} position${Math.abs(comp.rankChange) !== 1 ? 's' : ''}.`)
      }

      return { name: comp.competitorName, reasons, winRate: h2h.winRate }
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
        <div className="flex items-center justify-center">
          {row.rank <= 3 ? (
            <div className={cn(
              'w-7 h-7 rounded-full flex items-center justify-center text-xs font-black',
              row.rank === 1 ? 'bg-amber-100 text-amber-700' :
              row.rank === 2 ? 'bg-slate-100 text-slate-600' :
              'bg-orange-50 text-orange-600'
            )}>
              {row.rank}
            </div>
          ) : (
            <span className={cn('text-sm font-bold', row.isYou ? 'text-indigo-600' : 'text-slate-400')}>
              {row.rank}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'brand',
      header: 'Brand',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <div className="relative w-8 h-8 rounded-lg shrink-0 overflow-hidden bg-white ring-1 ring-slate-100">
            <img
              src={competitorLogoUrl(row.competitorName)}
              alt=""
              className="absolute inset-0 w-8 h-8 object-contain"
              style={{ zIndex: 1 }}
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
            />
            <div className={cn(
              'absolute inset-0 w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black uppercase',
              row.isYou ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'
            )} style={{ zIndex: 0 }}>
              {row.competitorName.slice(0, 2)}
            </div>
          </div>
          <div>
            <span className={cn('text-sm font-semibold', row.isYou ? 'text-indigo-700' : 'text-slate-900')}>
              {row.competitorName}
            </span>
            {row.isYou && (
              <span className="ml-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-600">You</span>
            )}
            {!row.competitorId && !row.isYou && (
              <span className="ml-2 text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-400">Discovered</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'sov',
      header: 'Share of Voice',
      render: (row) => (
        <div className="flex items-center gap-3 min-w-[140px]">
          <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                row.isYou ? 'bg-gradient-to-r from-indigo-500 to-indigo-400' : 'bg-gradient-to-r from-slate-400 to-slate-300'
              )}
              style={{ width: `${Math.min(row.visibilityRate, 100)}%` }}
            />
          </div>
          <span className={cn('text-sm font-bold tabular-nums w-12 text-right', row.isYou ? 'text-indigo-700' : 'text-slate-700')}>
            {row.visibilityRate}%
          </span>
        </div>
      ),
    },
    {
      key: 'firstChoice',
      header: 'First Choice',
      render: (row) => (
        <span className={cn('text-sm font-medium tabular-nums', row.firstChoiceRate > 0 ? 'text-slate-700' : 'text-slate-400')}>
          {row.firstChoiceRate > 0 ? `${row.firstChoiceRate}%` : '—'}
        </span>
      ),
    },
    {
      key: 'avgRank',
      header: 'Avg Rank',
      render: (row) => (
        <span className={cn('text-sm font-medium tabular-nums', row.avgPosition != null ? 'text-slate-700' : 'text-slate-400')}>
          {row.avgPosition != null ? `#${row.avgPosition}` : '—'}
        </span>
      ),
    },
    {
      key: 'mentions',
      header: 'Mentions',
      render: (row) => (
        <span className="text-sm font-medium text-slate-600 tabular-nums">{row.mentions}</span>
      ),
    },
    {
      key: 'chatgpt',
      header: () => (
        <div className="flex items-center gap-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none"><path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" fill="currentColor"/></svg>
          <span>ChatGPT</span>
        </div>
      ),
      render: (row) => {
        const count = row.platformMentions?.['openai'] ?? row.platformMentions?.['chatgpt'] ?? 0
        return (
          <span className={cn('text-sm font-semibold tabular-nums', count > 0 ? 'text-slate-700' : 'text-slate-300')}>
            {count}
          </span>
        )
      },
    },
    {
      key: 'gemini',
      header: () => (
        <div className="flex items-center gap-1.5">
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none"><path d="M12 24C12 20.8 11.1 18.15 9.3 16.05C7.5 13.95 5.15 12.55 2.25 11.85C5.15 11.15 7.5 9.75 9.3 7.65C11.1 5.55 12 2.9 12 0C12 2.9 12.9 5.55 14.7 7.65C16.5 9.75 18.85 11.15 21.75 11.85C18.85 12.55 16.5 13.95 14.7 16.05C12.9 18.15 12 20.8 12 24Z" fill="url(#gemini_grad)"/><defs><linearGradient id="gemini_grad" x1="2.25" y1="0" x2="21.75" y2="24" gradientUnits="userSpaceOnUse"><stop stopColor="#4285F4"/><stop offset="1" stopColor="#886FBF"/></linearGradient></defs></svg>
          <span>Gemini</span>
        </div>
      ),
      render: (row) => {
        const count = row.platformMentions?.['google'] ?? row.platformMentions?.['gemini'] ?? 0
        return (
          <span className={cn('text-sm font-semibold tabular-nums', count > 0 ? 'text-slate-700' : 'text-slate-300')}>
            {count}
          </span>
        )
      },
    },
  ]

  // ---- Loading state ----

  if (lbLoading) {
    return (
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
            Competitors
          </h1>
          <p className="text-sm text-slate-500 mt-1.5">
            Track how AI models rank your brand against the competition.
          </p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <div key={i} className="h-[130px] rounded-2xl bg-slate-100 animate-pulse" />)}
        </div>
        <LoadingSkeleton variant="row" count={6} />
      </div>
    )
  }

  // ---- Render ----

  return (
    <div className="space-y-10">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
          Competitors
        </h1>
        <p className="text-sm text-slate-500 mt-1.5 max-w-xl">
          See every brand AI models mention alongside yours. Track share of voice, head-to-head wins, and emerging threats — all in one view.
        </p>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          icon={<Crown className="w-5 h-5" />}
          label="Your Rank"
          value={yourPosition ? `#${yourPosition.rank}` : '—'}
          subtitle={yourPosition ? `of ${rankings.length} brands` : undefined}
          tooltip="Your position on the AI visibility leaderboard. Based on how often AI models mention and recommend you vs competitors."
          accent="indigo"
        />
        <MetricCard
          icon={<Target className="w-5 h-5" />}
          label="Closest Gap"
          value={closestGap ? `${closestGap.gap}%` : '—'}
          subtitle={closestGap ? `vs ${closestGap.name}` : 'No competitors yet'}
          tooltip="The visibility gap between you and the nearest competitor. A small gap means someone is close to overtaking you."
          accent="amber"
        />
        <MetricCard
          icon={<Users className="w-5 h-5" />}
          label="Competitors Tracked"
          value={competitorCount}
          subtitle={`avg ${avgCompVisibility}% visibility`}
          tooltip="Total number of brands detected in AI responses for your category. Includes tracked competitors and newly discovered ones."
          accent="violet"
        />
        <MetricCard
          icon={<Zap className="w-5 h-5" />}
          label="New This Week"
          value={newThisWeek.length}
          subtitle={newThisWeek.length > 0 ? newThisWeek.slice(0, 2).map(n => n.name).join(', ') : 'None detected'}
          tooltip="New competitors discovered in AI responses this week that weren't seen before."
          accent="emerald"
        />
      </div>

      {/* Leaderboard */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900" style={{ fontFamily: 'var(--font-display)' }}>
              Leaderboard
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">All brands ranked by AI share of voice</p>
          </div>
          {rankings.length > 10 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
            >
              {expanded ? (
                <>Show Top 10 <ChevronUp className="w-3.5 h-3.5" /></>
              ) : (
                <>Show All ({rankings.length}) <ChevronDown className="w-3.5 h-3.5" /></>
              )}
            </button>
          )}
        </div>

        {rankings.length === 0 ? (
          <BeaconEmptyState
            icon={<Users className="w-6 h-6" />}
            title="No competitor data yet"
            description="Run simulations to discover competitors in AI responses."
          />
        ) : (
          <StandardTable
            columns={columns}
            data={displayedRankings}
            keyExtractor={(row) => row.competitorName}
            onRowClick={(row) => {
              if (!row.isYou) setSelectedCompetitor(row)
            }}
          />
        )}
      </section>

      {/* Head-to-Head Breakdown */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900" style={{ fontFamily: 'var(--font-display)' }}>
            Head-to-Head
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">How you perform in direct comparisons against top competitors</p>
        </div>

        {h2hLoading ? (
          <div className="grid gap-4 md:grid-cols-3">
            {[1,2,3].map(i => <div key={i} className="h-[200px] rounded-2xl bg-slate-100 animate-pulse" />)}
          </div>
        ) : topCompetitors.length === 0 ? (
          <BeaconEmptyState
            icon={<Swords className="w-6 h-6" />}
            title="No competitor data yet"
            description="Head-to-head comparisons will appear once comparison simulations complete."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {winLossReasons.map(({ name, reasons, winRate }, idx) => {
              const h2h = h2hMap.get(name)
              const isWinning = winRate >= 50
              return (
                <div
                  key={`${name}-${idx}`}
                  className={cn(
                    'rounded-2xl border bg-white p-5 space-y-4 transition-all duration-300 hover:shadow-md',
                    isWinning ? 'border-emerald-200/60' : 'border-red-200/60'
                  )}
                >
                  {/* Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-xs font-black uppercase text-slate-500">
                        {name.slice(0, 2)}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{name}</p>
                        <p className="text-[10px] text-slate-400">
                          {h2h && h2h.total > 0 ? `${h2h.total} comparisons` : 'No direct comparisons'}
                        </p>
                      </div>
                    </div>
                    {h2h && h2h.total > 0 && (
                      <div className={cn(
                        'text-lg font-black tabular-nums',
                        isWinning ? 'text-emerald-600' : 'text-red-600'
                      )}>
                        {winRate.toFixed(0)}%
                      </div>
                    )}
                  </div>

                  {/* Win bar */}
                  {h2h && h2h.total > 0 && (
                    <div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                        <div
                          className="bg-emerald-500 transition-all duration-500"
                          style={{ width: `${h2h.winRate}%` }}
                        />
                        {h2h.ties > 0 && (
                          <div
                            className="bg-slate-300 transition-all duration-500"
                            style={{ width: `${(h2h.ties / h2h.total) * 100}%` }}
                          />
                        )}
                        <div
                          className="bg-red-400 transition-all duration-500"
                          style={{ width: `${((h2h.theirWins) / h2h.total) * 100}%` }}
                        />
                      </div>
                      <div className="flex justify-between mt-1.5 text-[10px] font-medium">
                        <span className="text-emerald-600">{h2h.yourWins}W</span>
                        {h2h.ties > 0 && <span className="text-slate-400">{h2h.ties}T</span>}
                        <span className="text-red-500">{h2h.theirWins}L</span>
                      </div>
                    </div>
                  )}

                  {/* Reasons */}
                  <ul className="space-y-1.5">
                    {reasons.map((reason, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                        <span className="mt-1.5 w-1 h-1 rounded-full bg-slate-300 shrink-0" />
                        {reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Emerging Threats */}
      {emergingThreats.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900" style={{ fontFamily: 'var(--font-display)' }}>
              Emerging Threats
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">New competitors discovered in AI responses — not yet in your tracked list</p>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {emergingThreats.map((threat) => {
              const severity: 'high' | 'medium' | 'low' =
                threat.confidenceScore >= 0.7 ? 'high' : threat.confidenceScore >= 0.4 ? 'medium' : 'low'

              return (
                <div
                  key={threat.id}
                  className={cn(
                    'rounded-2xl border bg-white p-4 space-y-3 transition-all hover:shadow-md',
                    severity === 'high' ? 'border-red-200/60' :
                    severity === 'medium' ? 'border-amber-200/60' : 'border-slate-200/60'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="relative w-8 h-8 rounded-lg shrink-0 overflow-hidden bg-white ring-1 ring-slate-100">
                        <img
                          src={competitorLogoUrl(threat.name)}
                          alt=""
                          className="absolute inset-0 w-8 h-8 object-contain"
                          style={{ zIndex: 1 }}
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        />
                        <div className={cn(
                          'absolute inset-0 w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black uppercase',
                          severity === 'high' ? 'bg-red-50 text-red-600' :
                          severity === 'medium' ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-500'
                        )} style={{ zIndex: 0 }}>
                          {threat.name.slice(0, 2)}
                        </div>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{threat.name}</p>
                        <p className="text-[10px] text-slate-400">{threat.mentionCount} mentions · First seen {timeSince(threat.firstSeenAt)}</p>
                      </div>
                    </div>
                    <StatusBadge
                      label={severity === 'high' ? 'High' : severity === 'medium' ? 'Medium' : 'Low'}
                      variant={severity === 'high' ? 'error' : severity === 'medium' ? 'warning' : 'neutral'}
                    />
                  </div>
                  {threat.sampleContexts[0] && (
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                      &ldquo;{threat.sampleContexts[0]}&rdquo;
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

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
                {[
                  { label: 'Share of Voice', value: `${selectedCompetitor.visibilityRate}%` },
                  { label: 'First Choice', value: `${selectedCompetitor.firstChoiceRate}%` },
                  { label: 'Leaderboard Rank', value: `#${selectedCompetitor.rank}` },
                  { label: 'Avg Position', value: selectedCompetitor.avgPosition != null ? `#${selectedCompetitor.avgPosition}` : '—' },
                  { label: 'Total Mentions', value: `${selectedCompetitor.mentions}` },
                  { label: 'First Positions', value: `${selectedCompetitor.firstPositions}` },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-slate-50/80 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{item.label}</p>
                    <p className="text-xl font-black text-slate-900 mt-1">{item.value}</p>
                  </div>
                ))}
              </div>
            </DrawerSection>

            <DrawerSection title="Head-to-Head vs You">
              {(() => {
                const h2h = h2hMap.get(selectedCompetitor.competitorName)
                if (!h2h || h2h.total === 0) return <p className="text-xs text-slate-400">No direct comparison data available yet.</p>
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3 text-center">
                      <div className="rounded-xl bg-emerald-50 p-3">
                        <p className="text-2xl font-black text-emerald-600">{h2h.yourWins}</p>
                        <p className="text-[10px] font-semibold text-emerald-600 uppercase">Your Wins</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-2xl font-black text-slate-500">{h2h.ties}</p>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase">Ties</p>
                      </div>
                      <div className="rounded-xl bg-red-50 p-3">
                        <p className="text-2xl font-black text-red-600">{h2h.theirWins}</p>
                        <p className="text-[10px] font-semibold text-red-600 uppercase">Their Wins</p>
                      </div>
                    </div>
                    <div>
                      <div className="h-3 rounded-full bg-slate-100 overflow-hidden flex">
                        <div className="bg-emerald-500" style={{ width: `${h2h.winRate}%` }} />
                        <div className="bg-red-400" style={{ width: `${100 - h2h.winRate}%` }} />
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1.5 text-center">
                        You win <span className="font-bold text-slate-600">{h2h.winRate.toFixed(0)}%</span> of direct comparisons
                      </p>
                    </div>
                  </div>
                )
              })()}
            </DrawerSection>

            <DrawerSection title="Analysis">
              <div className="space-y-2">
                {selectedCompetitor.firstChoiceRate > (yourPosition?.firstChoiceRate ?? 0) ? (
                  <div className="rounded-xl bg-red-50 border border-red-100 p-3">
                    <p className="text-xs text-red-700 font-medium">
                      ⚠️ {selectedCompetitor.competitorName} is recommended first{' '}
                      <span className="font-bold">
                        {(selectedCompetitor.firstChoiceRate - (yourPosition?.firstChoiceRate ?? 0)).toFixed(1)}%
                      </span>{' '}
                      more often than you.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3">
                    <p className="text-xs text-emerald-700 font-medium">
                      ✓ You outperform {selectedCompetitor.competitorName} in first-choice recommendations by{' '}
                      <span className="font-bold">
                        {((yourPosition?.firstChoiceRate ?? 0) - selectedCompetitor.firstChoiceRate).toFixed(1)}%
                      </span>.
                    </p>
                  </div>
                )}
                {selectedCompetitor.trend === 'up' && (
                  <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
                    <p className="text-xs text-amber-700 font-medium">
                      📈 Their visibility is trending upward — monitor closely.
                    </p>
                  </div>
                )}
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-600">
                    {selectedCompetitor.competitorName} has{' '}
                    <span className="font-bold">{selectedCompetitor.mentions}</span> total mentions
                    across AI responses with an average position of{' '}
                    <span className="font-bold">
                      {selectedCompetitor.avgPosition != null ? `#${selectedCompetitor.avgPosition}` : 'unknown'}
                    </span>.
                  </p>
                </div>
              </div>
            </DrawerSection>

            {/* Prompts where this competitor appears */}
            <DrawerSection title={`Mentioned In ${cpLoading ? '…' : `(${competitorPrompts?.total ?? 0} prompts)`}`}>
              {cpLoading ? (
                <div className="text-xs text-slate-400 animate-pulse">Loading prompts…</div>
              ) : competitorPrompts && competitorPrompts.prompts.length > 0 ? (
                <div className="space-y-1.5 max-h-[350px] overflow-y-auto">
                  {competitorPrompts.prompts.map((p, i) => {
                    const tab = p.category === 'comparison' ? 'comparison' : p.category === 'trust_validation' ? 'trust' : 'discovery'
                    const categoryLabel = p.category === 'comparison' ? 'Comparison' : p.category === 'trust_validation' ? 'Trust' : 'Discovery'
                    return (
                      <button
                        key={p.promptId}
                        onClick={() => router.push(`/companies/${companyId}/performance?tab=${tab}&highlight=${p.promptId}`)}
                        className="w-full flex items-start gap-3 p-3 rounded-xl border border-slate-200/50 bg-white hover:bg-indigo-50/40 hover:border-indigo-200/50 transition-all duration-200 text-left group"
                      >
                        <span className="shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center justify-center mt-0.5 group-hover:bg-indigo-100 group-hover:text-indigo-600">
                          {i + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-slate-800 group-hover:text-indigo-700 line-clamp-2">{p.promptText}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={cn(
                              'text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full',
                              tab === 'discovery' ? 'bg-blue-50 text-blue-600' :
                              tab === 'comparison' ? 'bg-violet-50 text-violet-600' :
                              'bg-amber-50 text-amber-600'
                            )}>
                              {categoryLabel}
                            </span>
                            <span className="text-[10px] text-slate-400">{p.models.join(', ')}</span>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-500 shrink-0 mt-1 transition-colors" />
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No prompts mention this competitor.</p>
              )}
            </DrawerSection>
          </div>
        )}
      </RightDrawer>
    </div>
  )
}
