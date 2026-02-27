'use client'

import React, { useState, useMemo, useCallback, useEffect, Suspense } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useParams, useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  Search,
  Eye,
  Award,
  Hash,
  Layers,
  Trophy,
  XCircle,
  Equal,
  UserX,
  ShieldCheck,
  ThumbsUp,
  ThumbsDown,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  Star,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Lightbulb,
  RefreshCw,
} from 'lucide-react'
import { api } from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { SummaryStrip } from '@/components/beacon/summary-strip'
import { FilterBar } from '@/components/beacon/filter-bar'
import { FilterDropdown } from '@/components/beacon/filter-dropdown'
import { ToggleChips } from '@/components/beacon/toggle-chips'
import { StandardTable, ColumnDef } from '@/components/beacon/standard-table'
import { StatusBadge } from '@/components/beacon/status-badge'
import { RightDrawer } from '@/components/beacon/right-drawer'
import { DrawerSection } from '@/components/beacon/drawer-section'
import { EvidenceBlock } from '@/components/beacon/evidence-block'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DiscoveryRow {
  id: string
  prompt: string
  topic: string
  starred: boolean
  avgRank: number | null
  mentioned: boolean
  bestModel: string | null
  trend: 'up' | 'down' | 'flat'
  status: 'visible' | 'partially_visible' | 'not_visible'
  visibilityRate: number
  firstChoiceRate: number
  totalRuns: number
  modelResults?: ModelResult[]
  responseSnippets?: ResponseSnippet[]
  competitorContext?: CompetitorContext[]
  citations?: Citation[]
}

interface ComparisonRow {
  id: string
  prompt: string
  starred: boolean
  competitor: string
  outcome: 'win' | 'loss' | 'tie'
  outcomeReason?: string
  winConfidence: number
  bestModel: string | null
  trend: 'up' | 'down' | 'flat'
  modelComparisons?: ModelComparison[]
  whyCompetitorWon?: string
  sourceEvidence?: Citation[]
  suggestedAction?: string
  competitors?: { name: string; mentionCount: number; positions: number[] }[]
}

interface TrustRow {
  id: string
  prompt: string
  starred: boolean
  sentiment: 'positive' | 'negative' | 'neutral'
  riskLevel: 'high' | 'medium' | 'low'
  modelsAffected: string[]
  trend: 'up' | 'down' | 'flat'
  primaryIssueTag: string
  modelTrustOutputs?: ModelTrustOutput[]
  negativeHighlights?: string[]
  positiveHighlights?: string[]
  neutralHighlights?: string[]
  neutralReason?: string | null
  sourceEvidence?: Citation[]
  suggestedFix?: string
  citations?: Citation[]
  competitorContext?: CompetitorContext[]
}

interface ModelResult {
  model: string
  mentioned: boolean
  rank: number | null
  snippet: string
  competitors?: { name: string; position: number | null }[]
}

interface ResponseSnippet {
  model: string
  text: string
}

interface CompetitorContext {
  competitor: string
  rank: number | null
  mentioned: boolean
}

interface Citation {
  source: string
  url?: string
  quote: string
  model?: string
}

interface FeatureResult {
  feature: string
  winner: 'company' | 'competitor' | 'tie'
  detail: string
}

interface ModelComparison {
  model: string
  outcome: 'win' | 'loss' | 'tie'
  outcomeReason?: string
  featureBreakdown?: FeatureResult[]
  comparisonTone?: { tone: string; reason: string } | null
  snippet: string
}

interface ModelTrustOutput {
  model: string
  sentiment: 'positive' | 'negative' | 'neutral'
  snippet: string
}

type SubTab = 'discovery' | 'comparison' | 'trust'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SUB_TABS: { key: SubTab; label: string; icon: typeof Eye; gradient: string }[] = [
  { key: 'discovery', label: 'Discovery', icon: Eye, gradient: 'from-indigo-500 to-violet-400' },
  { key: 'comparison', label: 'Comparison', icon: Trophy, gradient: 'from-purple-500 to-pink-500' },
  { key: 'trust', label: 'Trust', icon: ShieldCheck, gradient: 'from-rose-500 to-pink-400' },
]

const STATUS_OPTIONS = ['All', 'Visible', 'Partially Visible', 'Not Visible']
const MODEL_OPTIONS = ['All', 'GPT-4', 'Claude', 'Gemini', 'Perplexity']
const RANK_OPTIONS = ['All', '#1', 'Top 3', 'Top 5', 'Not Ranked']
const OUTCOME_OPTIONS = ['All', 'Win', 'Loss', 'Tie']
const RISK_OPTIONS = ['All', 'High', 'Medium', 'Low']
const SENTIMENT_OPTIONS = ['All', 'Positive', 'Negative', 'Neutral']

function TrendIndicator({ trend }: { trend: 'up' | 'down' | 'flat' }) {
  if (trend === 'up') return <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
  if (trend === 'down') return <TrendingDown className="w-3.5 h-3.5 text-red-500" />
  return <Minus className="w-3.5 h-3.5 text-slate-400" />
}

function statusVariant(status: string): 'success' | 'warning' | 'error' | 'neutral' {
  if (status === 'visible') return 'success'
  if (status === 'partially_visible') return 'warning'
  if (status === 'not_visible') return 'error'
  return 'neutral'
}

function outcomeVariant(outcome: string): 'success' | 'error' | 'neutral' {
  if (outcome === 'win') return 'success'
  if (outcome === 'loss') return 'error'
  return 'neutral'
}

function riskVariant(risk: string): 'error' | 'warning' | 'success' {
  if (risk === 'high') return 'error'
  if (risk === 'medium') return 'warning'
  return 'success'
}

function sentimentVariant(s: string): 'success' | 'error' | 'neutral' {
  if (s === 'positive') return 'success'
  if (s === 'negative') return 'error'
  return 'neutral'
}

// ---------------------------------------------------------------------------
// Data transformation helpers
// ---------------------------------------------------------------------------

function transformDiscoveryData(data: any): { summary: any; rows: DiscoveryRow[] } {
  const total = data?.totalSimulations ?? 0
  const quality = data?.qualityBreakdown ?? {}
  const prompts = data?.prompts ?? []

  const mentioned = (quality.PRIMARY ?? 0) + (quality.SECONDARY ?? 0) + (quality.MENTION ?? 0)
  const visibilityRate = total > 0 ? ((mentioned / total) * 100) : 0
  const firstChoiceRate = total > 0 ? ((quality.PRIMARY ?? 0) / total) * 100 : 0

  const withAvgPos = prompts.filter((p: any) => p.avgPosition !== null)
  const avgRank = withAvgPos.length > 0
    ? withAvgPos.reduce((sum: number, p: any) => sum + p.avgPosition, 0) / withAvgPos.length
    : null

  const rows: DiscoveryRow[] = prompts.map((p: any) => {
    const bestModel = p.modelResults?.find((m: any) => m.mentioned && m.rank === 1)?.model
      ?? p.modelResults?.find((m: any) => m.mentioned)?.model
      ?? null

    return {
      id: p.promptId,
      prompt: p.promptText,
      topic: p.topic,
      starred: p.starred ?? false,
      avgRank: p.avgPosition,
      mentioned: p.visibilityRate > 0,
      bestModel,
      trend: p.visibilityRate > 50 ? 'up' as const : p.visibilityRate > 20 ? 'flat' as const : 'down' as const,
      status: p.visibilityRate >= 70 ? 'visible' as const : p.visibilityRate >= 30 ? 'partially_visible' as const : 'not_visible' as const,
      visibilityRate: p.visibilityRate,
      firstChoiceRate: p.firstChoiceRate,
      totalRuns: p.totalRuns,
      modelResults: p.modelResults ?? [],
      responseSnippets: p.responseSnippets ?? [],
      competitorContext: p.competitorContext ?? [],
      citations: p.citations ?? [],
    }
  })

  return {
    summary: {
      visibilityRate: Number(visibilityRate.toFixed(1)),
      firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
      avgRank: avgRank !== null ? Number(avgRank.toFixed(1)) : '—',
      promptCoverage: `${prompts.length} prompts`,
    },
    rows,
  }
}

function transformComparisonData(data: any): { summary: any; rows: ComparisonRow[] } {
  const prompts = data?.prompts ?? []

  let totalWins = 0, totalLosses = 0, totalTies = 0
  const rows: ComparisonRow[] = prompts.map((p: any) => {
    totalWins += p.wins || 0
    totalLosses += p.losses || 0
    totalTies += p.ties || 0

    const bestModel = p.modelComparisons?.find((m: any) => m.outcome === 'win')?.model ?? null
    return {
      id: p.promptId,
      prompt: p.promptText,
      starred: p.starred ?? false,
      competitor: p.topCompetitor || '—',
      outcome: p.outcome as 'win' | 'loss' | 'tie',
      outcomeReason: p.outcomeReason || undefined,
      winConfidence: p.winRate ?? 0,
      bestModel,
      trend: p.outcome === 'win' ? 'up' as const : p.outcome === 'loss' ? 'down' as const : 'flat' as const,
      modelComparisons: p.modelComparisons ?? [],
      sourceEvidence: p.citations ?? [],
      suggestedAction: p.suggestedAction ?? null,
      competitors: p.competitors ?? [],
    }
  })

  const totalAll = totalWins + totalLosses + totalTies || 1

  // Find the competitor that beats us most often (count losses per competitor)
  const lossCountByCompetitor = new Map<string, number>()
  for (const p of prompts) {
    if (p.outcome === 'loss' && p.topCompetitor) {
      lossCountByCompetitor.set(p.topCompetitor, (lossCountByCompetitor.get(p.topCompetitor) || 0) + (p.losses || 1))
    }
  }
  const mostChallenging = lossCountByCompetitor.size > 0
    ? Array.from(lossCountByCompetitor.entries()).sort((a, b) => b[1] - a[1])[0][0]
    : '—'

  return {
    summary: {
      winRate: `${((totalWins / totalAll) * 100).toFixed(0)}%`,
      lossRate: `${((totalLosses / totalAll) * 100).toFixed(0)}%`,
      tieRate: `${((totalTies / totalAll) * 100).toFixed(0)}%`,
      mostChallenging,
    },
    rows,
  }
}

function transformTrustData(data: any): { summary: any; rows: TrustRow[] } {
  const sentiment = data?.sentiment ?? {}
  const prompts = data?.prompts ?? []
  const total = sentiment.total ?? 0

  const negCount = Math.round((sentiment.negative ?? 0) * total / 100)
  const trustScore = total > 0
    ? Math.round(((sentiment.positive ?? 0) * 1 + (sentiment.neutral ?? 0) * 0.5))
    : 0

  const rows: TrustRow[] = prompts.map((p: any) => ({
    id: p.promptId,
    prompt: p.promptText,
    starred: p.starred ?? false,
    sentiment: p.sentiment as 'positive' | 'negative' | 'neutral',
    riskLevel: p.riskLevel as 'low' | 'medium' | 'high',
    modelsAffected: p.modelsAffected ?? [],
    trend: p.sentiment === 'positive' ? 'up' as const : p.sentiment === 'negative' ? 'down' as const : 'flat' as const,
    primaryIssueTag: p.primaryIssueTag ?? '',
    modelTrustOutputs: p.modelTrustOutputs ?? [],
    negativeHighlights: p.negativeHighlights ?? [],
    positiveHighlights: p.positiveHighlights ?? [],
    neutralHighlights: p.neutralHighlights ?? [],
    neutralReason: p.neutralReason ?? null,
    sourceEvidence: p.citations ?? [],
    suggestedFix: p.suggestedFix ?? null,
    citations: p.citations ?? [],
    competitorContext: p.competitorContext ?? [],
  }))

  const highRisk = rows.filter(r => r.riskLevel === 'high').length

  return {
    summary: {
      trustScore: `${trustScore}%`,
      positivePercent: `${sentiment.positive ?? 0}%`,
      negativePercent: `${sentiment.negative ?? 0}%`,
      highRiskCount: highRisk,
    },
    rows,
  }
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

function BeaconPerformanceInner() {
  const params = useParams<{ id: string }>()
  const searchParams = useSearchParams()
  const companyId = params.id
  const { timeRange, model } = useBeaconFilters()

  // Read tab + highlight from URL params
  const urlTab = searchParams.get('tab') as SubTab | null
  const highlightPromptId = searchParams.get('highlight')

  const [activeTab, setActiveTab] = useState<SubTab>(
    urlTab && ['discovery', 'comparison', 'trust'].includes(urlTab) ? urlTab : 'discovery'
  )
  const [highlightedRow, setHighlightedRow] = useState<string | null>(highlightPromptId)

  // Sync tab from URL when navigating from overview
  useEffect(() => {
    if (urlTab && ['discovery', 'comparison', 'trust'].includes(urlTab)) {
      setActiveTab(urlTab)
    }
    if (highlightPromptId) {
      setHighlightedRow(highlightPromptId)
    }
  }, [urlTab, highlightPromptId])

  // Auto-scroll to highlighted prompt
  useEffect(() => {
    if (highlightedRow) {
      const timer = setTimeout(() => {
        const el = document.getElementById(`prompt-row-${highlightedRow}`)
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' })
          el.classList.add('ring-2', 'ring-indigo-400', 'ring-offset-1', 'bg-indigo-50/50')
          setTimeout(() => {
            el.classList.remove('ring-2', 'ring-indigo-400', 'ring-offset-1', 'bg-indigo-50/50')
            setHighlightedRow(null)
          }, 3000)
        }
      }, 500)
      return () => clearTimeout(timer)
    }
  }, [highlightedRow, activeTab])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [modelFilter, setModelFilter] = useState('All')
  const [rankFilter, setRankFilter] = useState('All')
  const [outcomeFilter, setOutcomeFilter] = useState('All')
  const [riskFilter, setRiskFilter] = useState('All')
  const [sentimentFilter, setSentimentFilter] = useState('All')
  const [starredOnly, setStarredOnly] = useState(false)

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [selectedRow, setSelectedRow] = useState<any>(null)

  // Fetch company name for highlighting
  const companyQuery = useQuery({
    queryKey: ['company', companyId],
    queryFn: () => api.get(`/companies/${companyId}`).then(r => r.data),
  })
  const companyName = companyQuery.data?.name || companyQuery.data?.company?.name || ''

  // Build shared query string from global filters
  const fp = new URLSearchParams()
  fp.set('timeRange', timeRange)
  fp.set('model', model)
  const qs = fp.toString() ? '?' + fp : ''

  // Queries
  const discoveryQuery = useQuery({
    queryKey: ['beacon', 'discovery', companyId, timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/discovery${qs}`).then(r => r.data),
    enabled: activeTab === 'discovery',
  })

  const comparisonQuery = useQuery({
    queryKey: ['beacon', 'comparison', companyId, timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/comparison${qs}`).then(r => r.data),
    enabled: activeTab === 'comparison',
  })

  const trustQuery = useQuery({
    queryKey: ['beacon', 'trust', companyId, timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/trust${qs}`).then(r => r.data),
    enabled: activeTab === 'trust',
  })

  // Transform data
  const discoveryData = useMemo(
    () => discoveryQuery.data ? transformDiscoveryData(discoveryQuery.data) : null,
    [discoveryQuery.data]
  )
  const comparisonData = useMemo(
    () => comparisonQuery.data ? transformComparisonData(comparisonQuery.data) : null,
    [comparisonQuery.data]
  )
  const trustData = useMemo(
    () => trustQuery.data ? transformTrustData(trustQuery.data) : null,
    [trustQuery.data]
  )

  // Filtered rows
  const filteredDiscoveryRows = useMemo(() => {
    if (!discoveryData) return []
    let rows = discoveryData.rows
    if (starredOnly) rows = rows.filter(r => r.starred)
    if (search) rows = rows.filter(r => r.prompt.toLowerCase().includes(search.toLowerCase()))
    if (statusFilter !== 'All') {
      const mapped = statusFilter.toLowerCase().replace(' ', '_')
      rows = rows.filter(r => r.status === mapped)
    }
    if (rankFilter !== 'All') {
      if (rankFilter === '#1') rows = rows.filter(r => r.avgRank === 1)
      else if (rankFilter === 'Top 3') rows = rows.filter(r => r.avgRank !== null && r.avgRank <= 3)
      else if (rankFilter === 'Top 5') rows = rows.filter(r => r.avgRank !== null && r.avgRank <= 5)
      else if (rankFilter === 'Not Ranked') rows = rows.filter(r => r.avgRank === null)
    }
    return rows
  }, [discoveryData, search, statusFilter, rankFilter, starredOnly])

  const filteredComparisonRows = useMemo(() => {
    if (!comparisonData) return []
    let rows = comparisonData.rows
    if (starredOnly) rows = rows.filter(r => r.starred)
    if (search) rows = rows.filter(r => r.prompt.toLowerCase().includes(search.toLowerCase()) || r.competitor.toLowerCase().includes(search.toLowerCase()))
    if (outcomeFilter !== 'All') rows = rows.filter(r => r.outcome === outcomeFilter.toLowerCase())
    return rows
  }, [comparisonData, search, outcomeFilter])

  const filteredTrustRows = useMemo(() => {
    if (!trustData) return []
    let rows = trustData.rows
    if (starredOnly) rows = rows.filter(r => r.starred)
    if (search) rows = rows.filter(r => r.prompt.toLowerCase().includes(search.toLowerCase()))
    if (sentimentFilter !== 'All') rows = rows.filter(r => r.sentiment === sentimentFilter.toLowerCase())
    if (riskFilter !== 'All') rows = rows.filter(r => r.riskLevel === riskFilter.toLowerCase())
    return rows
  }, [trustData, search, sentimentFilter, riskFilter])

  const isLoading =
    (activeTab === 'discovery' && discoveryQuery.isLoading) ||
    (activeTab === 'comparison' && comparisonQuery.isLoading) ||
    (activeTab === 'trust' && trustQuery.isLoading)

  // Star toggle
  const queryClient = useQueryClient()
  const toggleStar = useCallback(async (promptId: string, currentStarred: boolean) => {
    try {
      await api.patch(`/beacon/prompts/${promptId}/star`, { starred: !currentStarred })
      queryClient.invalidateQueries({ queryKey: ['beacon', 'discovery', companyId] })
      queryClient.invalidateQueries({ queryKey: ['beacon', 'comparison', companyId] })
      queryClient.invalidateQueries({ queryKey: ['beacon', 'trust', companyId] })
      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'starred-prompts'] })
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to star prompt')
    }
  }, [companyId, queryClient])

  const handleRowClick = (row: any) => {
    setSelectedRow(row)
    setDrawerOpen(true)
  }

  // ---------------------------------------------------------------------------
  // Column definitions
  // ---------------------------------------------------------------------------

  const discoveryColumns: ColumnDef<DiscoveryRow>[] = [
    {
      key: 'star',
      header: '',
      render: (row) => (
        <button
          onClick={(e) => { e.stopPropagation(); toggleStar(row.id, row.starred) }}
          className={`p-1 rounded transition-colors ${row.starred ? 'text-amber-500 hover:text-amber-600' : 'text-slate-300 hover:text-amber-400'}`}
          title={row.starred ? 'Unstar' : 'Star prompt'}
        >
          <Star className="w-4 h-4" fill={row.starred ? 'currentColor' : 'none'} />
        </button>
      ),
      className: 'w-8 text-center',
      headerClassName: 'w-8 text-center',
    },
    {
      key: 'prompt',
      header: 'Prompt / Topic',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900 text-sm leading-snug" style={{ fontFamily: 'var(--font-display)' }}>{row.prompt}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{row.totalRuns} runs</p>
        </div>
      ),
    },
    {
      key: 'avgRank',
      header: 'Avg Rank',
      render: (row) => (
        <span className={`font-bold text-sm ${
          row.avgRank !== null && row.avgRank <= 2 ? 'text-emerald-600' :
          row.avgRank !== null && row.avgRank <= 5 ? 'text-amber-600' :
          'text-slate-700'
        }`}>
          {row.avgRank !== null ? `#${row.avgRank}` : '—'}
        </span>
      ),
      className: 'text-center',
      headerClassName: 'text-center',
    },
    {
      key: 'mentioned',
      header: 'Mentioned?',
      render: (row) => (
        <StatusBadge
          label={row.mentioned ? 'Yes' : 'No'}
          variant={row.mentioned ? 'success' : 'error'}
        />
      ),
    },
    {
      key: 'bestModel',
      header: 'Best Model',
      render: (row) => (
        <span className="text-xs text-slate-600 font-medium">{row.bestModel ?? '—'}</span>
      ),
    },
    {
      key: 'trend',
      header: 'Trend',
      render: (row) => <TrendIndicator trend={row.trend} />,
      className: 'text-center',
      headerClassName: 'text-center',
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={row.status.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}
          variant={statusVariant(row.status)}
        />
      ),
    },
  ]

  const comparisonColumns: ColumnDef<ComparisonRow>[] = [
    {
      key: 'star',
      header: '',
      render: (row) => (
        <button
          onClick={(e) => { e.stopPropagation(); toggleStar(row.id, row.starred) }}
          className={`p-1 rounded transition-colors ${row.starred ? 'text-amber-500 hover:text-amber-600' : 'text-slate-300 hover:text-amber-400'}`}
          title={row.starred ? 'Unstar' : 'Star prompt'}
        >
          <Star className="w-4 h-4" fill={row.starred ? 'currentColor' : 'none'} />
        </button>
      ),
      className: 'w-8 text-center',
      headerClassName: 'w-8 text-center',
    },
    {
      key: 'prompt',
      header: 'Prompt',
      render: (row) => (
        <p className="font-medium text-slate-900 text-sm">{row.prompt}</p>
      ),
    },
    {
      key: 'competitor',
      header: 'Competitor',
      render: (row) => (
        <span className="text-sm font-medium text-slate-700">{row.competitor}</span>
      ),
    },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (row) => (
        <StatusBadge
          label={row.outcome.charAt(0).toUpperCase() + row.outcome.slice(1)}
          variant={outcomeVariant(row.outcome)}
        />
      ),
    },
    {
      key: 'winConfidence',
      header: 'Confidence',
      render: (row) => (
        <div className="flex items-center gap-2">
          <div className="w-16 h-2 rounded-full bg-slate-100 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${row.winConfidence}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className={`h-full rounded-full ${
                row.outcome === 'win' ? 'bg-gradient-to-r from-emerald-400 to-emerald-500' :
                row.outcome === 'loss' ? 'bg-gradient-to-r from-red-400 to-red-500' :
                'bg-gradient-to-r from-slate-300 to-slate-400'
              }`}
            />
          </div>
          <span className="text-[11px] text-slate-500 font-semibold">{row.winConfidence}%</span>
        </div>
      ),
    },
    {
      key: 'bestModel',
      header: 'Best Model',
      render: (row) => (
        <span className="text-xs text-slate-600 font-medium">{row.bestModel ?? '—'}</span>
      ),
    },
    {
      key: 'trend',
      header: 'Trend',
      render: (row) => <TrendIndicator trend={row.trend} />,
      className: 'text-center',
      headerClassName: 'text-center',
    },
  ]

  const trustColumns: ColumnDef<TrustRow>[] = [
    {
      key: 'star',
      header: '',
      render: (row) => (
        <button
          onClick={(e) => { e.stopPropagation(); toggleStar(row.id, row.starred) }}
          className={`p-1 rounded transition-colors ${row.starred ? 'text-amber-500 hover:text-amber-600' : 'text-slate-300 hover:text-amber-400'}`}
          title={row.starred ? 'Unstar' : 'Star prompt'}
        >
          <Star className="w-4 h-4" fill={row.starred ? 'currentColor' : 'none'} />
        </button>
      ),
      className: 'w-8 text-center',
      headerClassName: 'w-8 text-center',
    },
    {
      key: 'prompt',
      header: 'Prompt',
      render: (row) => (
        <p className="font-medium text-slate-900 text-sm">{row.prompt}</p>
      ),
    },
    {
      key: 'sentiment',
      header: 'Sentiment',
      render: (row) => (
        <StatusBadge
          label={row.sentiment.charAt(0).toUpperCase() + row.sentiment.slice(1)}
          variant={sentimentVariant(row.sentiment)}
        />
      ),
    },
    {
      key: 'riskLevel',
      header: 'Risk Level',
      render: (row) => (
        <StatusBadge
          label={row.riskLevel.charAt(0).toUpperCase() + row.riskLevel.slice(1)}
          variant={riskVariant(row.riskLevel)}
        />
      ),
    },
    {
      key: 'modelsAffected',
      header: 'Models Affected',
      render: (row) => (
        <span className="text-xs text-slate-600 font-medium">
          {row.modelsAffected.length > 0 ? row.modelsAffected.join(', ') : '—'}
        </span>
      ),
    },
    {
      key: 'trend',
      header: 'Trend',
      render: (row) => <TrendIndicator trend={row.trend} />,
      className: 'text-center',
      headerClassName: 'text-center',
    },
    {
      key: 'primaryIssueTag',
      header: 'Primary Issue',
      render: (row) => (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/50">
          {row.primaryIssueTag}
        </span>
      ),
    },
  ]

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-8">
      {/* Page header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h2 className="text-3xl font-black text-slate-900 tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>Performance</h2>
        <p className="text-[13px] text-slate-400 mt-1.5 font-medium tracking-wide">
          Visibility scores, comparison outcomes, and brand trust signals across AI models.
        </p>
      </motion.div>

      {/* Sub-tab navigation — premium pill style */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="flex items-center gap-1 p-1 rounded-2xl bg-white/70 backdrop-blur-xl border border-slate-200/40 shadow-sm w-fit"
      >
        {SUB_TABS.map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <motion.button
              key={tab.key}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => { setActiveTab(tab.key); setSearch(''); setDrawerOpen(false) }}
              className={`relative flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 ${
                isActive
                  ? 'bg-slate-900 text-white shadow-md shadow-slate-900/25'
                  : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50/80'
              }`}
            >
              <tab.icon className={`w-4 h-4 ${isActive ? 'text-white' : ''}`} />
              {tab.label}
              {isActive && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full bg-white/60"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
            </motion.button>
          )
        })}
      </motion.div>

      {/* Loading state */}
      {isLoading && (
        <div className="space-y-4">
          <LoadingSkeleton variant="kpi" count={4} />
          <LoadingSkeleton variant="row" count={5} />
        </div>
      )}

      {/* ================================================================= */}
      {/* DISCOVERY TAB                                                      */}
      {/* ================================================================= */}
      {activeTab === 'discovery' && !isLoading && (
        <>
          {discoveryData ? (
            <>
              <SummaryStrip
                items={[
                  {
                    label: 'Discovery Visibility Rate',
                    value: `${discoveryData.summary.visibilityRate}%`,
                    icon: <Eye className="w-4 h-4" />,
                    tooltip: 'The percentage of discovery prompts where your brand is mentioned by the selected AI models.',
                    gradient: 'from-indigo-500 to-violet-400',
                    iconBg: 'bg-indigo-500/10',
                    iconColor: 'text-indigo-600',
                  },
                  {
                    label: 'First Choice Rate',
                    value: `${discoveryData.summary.firstChoiceRate}%`,
                    icon: <Award className="w-4 h-4" />,
                    tooltip: 'The percentage of discovery prompts where your brand is ranked or recommended in the first position.',
                    gradient: 'from-purple-500 to-pink-500',
                    iconBg: 'bg-purple-500/10',
                    iconColor: 'text-purple-600',
                  },
                  {
                    label: 'Avg Rank',
                    value: discoveryData.summary.avgRank,
                    icon: <Hash className="w-4 h-4" />,
                    tooltip: 'Your average position when your brand is mentioned in relevant prompts. Lower is better (rank 1 is strongest).',
                    gradient: 'from-amber-500 to-orange-400',
                    iconBg: 'bg-amber-500/10',
                    iconColor: 'text-amber-600',
                  },
                  {
                    label: 'Prompt Coverage',
                    value: discoveryData.summary.promptCoverage,
                    icon: <Layers className="w-4 h-4" />,
                    gradient: 'from-emerald-500 to-teal-400',
                    iconBg: 'bg-emerald-500/10',
                    iconColor: 'text-emerald-600',
                  },
                ]}
              />

              <FilterBar>
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search prompts..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white/80 border border-slate-200/60 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-300/60 transition-all duration-200 placeholder:text-slate-400"
                  />
                </div>
                <FilterDropdown label="Status" options={STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
                <FilterDropdown label="Model" options={MODEL_OPTIONS} value={modelFilter} onChange={setModelFilter} />
                <FilterDropdown label="Rank" options={RANK_OPTIONS} value={rankFilter} onChange={setRankFilter} />
                <button
                  onClick={() => setStarredOnly(!starredOnly)}
                  className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    starredOnly
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  Starred
                </button>
                <RegeneratePromptsButton companyId={companyId} bucket="discovery" label="Discovery" />
              </FilterBar>

              {filteredDiscoveryRows.length > 0 ? (
                <StandardTable
                  columns={discoveryColumns}
                  data={filteredDiscoveryRows}
                  keyExtractor={(row) => row.id}
                  onRowClick={handleRowClick}
                />
              ) : (
                <BeaconEmptyState
                  icon={<Eye className="w-6 h-6" />}
                  title="No prompts match these filters"
                  description="Try removing a filter or search term."
                />
              )}
            </>
          ) : (
            <BeaconEmptyState
              icon={<Eye className="w-6 h-6" />}
              title="No discovery data yet"
              description="Run discovery simulations to see how AI models find and recommend your brand."
            />
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* COMPARISON TAB                                                     */}
      {/* ================================================================= */}
      {activeTab === 'comparison' && !isLoading && (
        <>
          {comparisonData ? (
            <>
              <SummaryStrip
                items={[
                  {
                    label: 'Win Rate',
                    value: comparisonData.summary.winRate,
                    icon: <Trophy className="w-4 h-4" />,
                    tooltip: 'The percentage of comparison prompts where your brand is favored over the selected competitor.',
                    gradient: 'from-emerald-500 to-teal-400',
                    iconBg: 'bg-emerald-500/10',
                    iconColor: 'text-emerald-600',
                  },
                  {
                    label: 'Loss Rate',
                    value: comparisonData.summary.lossRate,
                    icon: <XCircle className="w-4 h-4" />,
                    tooltip: 'The percentage of comparison prompts where the competitor is favored over your brand.',
                    gradient: 'from-red-500 to-rose-400',
                    iconBg: 'bg-red-500/10',
                    iconColor: 'text-red-600',
                  },
                  {
                    label: 'Tie Rate',
                    value: comparisonData.summary.tieRate,
                    icon: <Equal className="w-4 h-4" />,
                    tooltip: 'The percentage of comparison prompts where neither brand has a clear advantage.',
                    gradient: 'from-blue-500 to-cyan-400',
                    iconBg: 'bg-blue-500/10',
                    iconColor: 'text-blue-600',
                  },
                  {
                    label: 'Most Challenging',
                    value: comparisonData.summary.mostChallenging,
                    icon: <UserX className="w-4 h-4" />,
                    tooltip: 'The competitor that most frequently outperforms your brand in head-to-head comparison prompts.',
                    gradient: 'from-amber-500 to-orange-400',
                    iconBg: 'bg-amber-500/10',
                    iconColor: 'text-amber-600',
                  },
                ]}
              />

              <FilterBar>
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search prompts or competitors..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white/80 border border-slate-200/60 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-300/60 transition-all duration-200 placeholder:text-slate-400"
                  />
                </div>
                <FilterDropdown label="Outcome" options={OUTCOME_OPTIONS} value={outcomeFilter} onChange={setOutcomeFilter} />
                <FilterDropdown label="Model" options={MODEL_OPTIONS} value={modelFilter} onChange={setModelFilter} />
                <button
                  onClick={() => setStarredOnly(!starredOnly)}
                  className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    starredOnly
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  Starred
                </button>
                <RegeneratePromptsButton companyId={companyId} bucket="comparison" label="Comparison" />
              </FilterBar>

              {filteredComparisonRows.length > 0 ? (
                <StandardTable
                  columns={comparisonColumns}
                  data={filteredComparisonRows}
                  keyExtractor={(row) => row.id}
                  onRowClick={handleRowClick}
                />
              ) : (
                <BeaconEmptyState
                  icon={<Trophy className="w-6 h-6" />}
                  title="No prompts match these filters"
                  description="Try removing a filter or search term."
                />
              )}
            </>
          ) : (
            <BeaconEmptyState
              icon={<Trophy className="w-6 h-6" />}
              title="No comparison data yet"
              description="Run comparison simulations to see how your brand stacks up against competitors."
            />
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* TRUST TAB                                                          */}
      {/* ================================================================= */}
      {activeTab === 'trust' && !isLoading && (
        <>
          {trustData ? (
            <>
              <SummaryStrip
                items={[
                  {
                    label: 'Trust Score',
                    value: trustData.summary.trustScore,
                    icon: <ShieldCheck className="w-4 h-4" />,
                    tooltip: 'A summary of trust sentiment across trust/validation prompts, based on how AI models describe your brand.',
                    gradient: 'from-rose-500 to-pink-400',
                    iconBg: 'bg-rose-500/10',
                    iconColor: 'text-rose-600',
                  },
                  {
                    label: 'Positive %',
                    value: trustData.summary.positivePercent,
                    icon: <ThumbsUp className="w-4 h-4" />,
                    tooltip: 'The percentage of trust simulations where AI models describe your brand in a positive light.',
                    gradient: 'from-emerald-500 to-teal-400',
                    iconBg: 'bg-emerald-500/10',
                    iconColor: 'text-emerald-600',
                  },
                  {
                    label: 'Negative %',
                    value: trustData.summary.negativePercent,
                    icon: <ThumbsDown className="w-4 h-4" />,
                    tooltip: 'The percentage of trust simulations where AI models express concerns or negative sentiment.',
                    gradient: 'from-red-500 to-rose-400',
                    iconBg: 'bg-red-500/10',
                    iconColor: 'text-red-600',
                  },
                  {
                    label: 'High-Risk Count',
                    value: trustData.summary.highRiskCount,
                    icon: <AlertTriangle className="w-4 h-4" />,
                    tooltip: 'The number of trust prompts where at least one AI model expressed negative sentiment.',
                    gradient: 'from-amber-500 to-orange-400',
                    iconBg: 'bg-amber-500/10',
                    iconColor: 'text-amber-600',
                  },
                ]}
              />

              <FilterBar>
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search prompts..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white/80 border border-slate-200/60 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/15 focus:border-indigo-300/60 transition-all duration-200 placeholder:text-slate-400"
                  />
                </div>
                <FilterDropdown label="Sentiment" options={SENTIMENT_OPTIONS} value={sentimentFilter} onChange={setSentimentFilter} />
                <FilterDropdown label="Risk" options={RISK_OPTIONS} value={riskFilter} onChange={setRiskFilter} />
                <FilterDropdown label="Model" options={MODEL_OPTIONS} value={modelFilter} onChange={setModelFilter} />
                <button
                  onClick={() => setStarredOnly(!starredOnly)}
                  className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                    starredOnly
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  Starred
                </button>
                <RegeneratePromptsButton companyId={companyId} bucket="trust_validation" label="Trust" />
              </FilterBar>

              {filteredTrustRows.length > 0 ? (
                <StandardTable
                  columns={trustColumns}
                  data={filteredTrustRows}
                  keyExtractor={(row) => row.id}
                  onRowClick={handleRowClick}
                />
              ) : (
                <BeaconEmptyState
                  icon={<ShieldCheck className="w-6 h-6" />}
                  title="No high-risk trust prompts found in this period"
                  description="Try removing a filter or search term."
                />
              )}
            </>
          ) : (
            <BeaconEmptyState
              icon={<ShieldCheck className="w-6 h-6" />}
              title="No trust data yet"
              description="Run trust validation simulations to monitor brand sentiment and risk signals."
            />
          )}
        </>
      )}

      {/* ================================================================= */}
      {/* SHARED RIGHT DRAWER                                                */}
      {/* ================================================================= */}
      <RightDrawer
        open={drawerOpen}
        onClose={() => { setDrawerOpen(false); setSelectedRow(null) }}
        title={selectedRow?.prompt ?? selectedRow?.competitor ?? 'Details'}
        subtitle={
          activeTab === 'discovery' ? 'Discovery Details' :
          activeTab === 'comparison' ? 'Comparison Details' :
          'Trust & Sentiment Details'
        }
      >
        {selectedRow && activeTab === 'discovery' && (
          <DiscoveryDrawerContent key={selectedRow.id} row={selectedRow as DiscoveryRow} companyName={companyName} companyId={companyId} />
        )}
        {selectedRow && activeTab === 'comparison' && (
          <ComparisonDrawerContent key={selectedRow.id} row={selectedRow as ComparisonRow} companyName={companyName} companyId={companyId} />
        )}
        {selectedRow && activeTab === 'trust' && (
          <TrustDrawerContent key={selectedRow.id} row={selectedRow as TrustRow} companyName={companyName} companyId={companyId} />
        )}
      </RightDrawer>
    </div>
  )
}

export default function BeaconPerformancePage() {
  return (
    <Suspense fallback={null}>
      <BeaconPerformanceInner />
    </Suspense>
  )
}

// ---------------------------------------------------------------------------
// Drawer Content: Discovery
// ---------------------------------------------------------------------------

function highlightBrands(text: string, competitors: string[], companyName?: string): React.ReactNode {
  const allHighlights = [...competitors]
  if (companyName) allHighlights.push(companyName)
  if (allHighlights.length === 0) return text

  const escaped = allHighlights.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const regex = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi')
  const parts = text.split(regex)

  return (
    <>
      {parts.map((part, i) => {
        if (companyName && part.toLowerCase() === companyName.toLowerCase()) {
          return <span key={i} className="bg-blue-100 text-blue-800 font-semibold px-0.5 rounded">{part}</span>
        }
        if (competitors.some(h => h.toLowerCase() === part.toLowerCase())) {
          return <span key={i} className="bg-amber-100 text-amber-800 font-semibold px-0.5 rounded">{part}</span>
        }
        return <span key={i}>{part}</span>
      })}
    </>
  )
}

function HighlightedResponse({ text, competitors = [], companyName }: { text: string; competitors?: string[]; companyName?: string }) {
  if (!text) return null

  // Custom renderer that highlights brand names inside markdown text nodes
  const createHighlightComponent = (Tag: string, baseClass?: string) => {
    return ({ children, ...props }: any) => {
      const processChildren = (kids: React.ReactNode): React.ReactNode => {
        return React.Children.map(kids, child => {
          if (typeof child === 'string') return highlightBrands(child, competitors, companyName)
          if (React.isValidElement(child) && (child as any).props?.children) {
            return React.cloneElement(child as any, {}, processChildren((child as any).props.children))
          }
          return child
        })
      }
      return React.createElement(Tag, { ...props, className: baseClass }, processChildren(children))
    }
  }

  return (
    <div className="prose prose-sm max-w-none prose-headings:text-slate-800 prose-headings:font-semibold prose-h1:text-lg prose-h2:text-base prose-h3:text-sm prose-p:text-slate-700 prose-p:leading-relaxed prose-li:text-slate-700 prose-strong:text-slate-800 prose-table:text-xs prose-th:bg-slate-100 prose-th:px-3 prose-th:py-2 prose-th:text-left prose-th:font-semibold prose-th:text-slate-700 prose-th:border prose-th:border-slate-200 prose-td:px-3 prose-td:py-2 prose-td:border prose-td:border-slate-200 prose-td:text-slate-600 prose-a:text-blue-600 prose-a:no-underline hover:prose-a:underline">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: createHighlightComponent('p'),
          li: createHighlightComponent('li'),
          td: createHighlightComponent('td'),
          th: createHighlightComponent('th'),
          strong: createHighlightComponent('strong', 'font-semibold text-slate-800'),
          h1: createHighlightComponent('h1', 'text-lg font-semibold text-slate-800 mt-4 mb-2'),
          h2: createHighlightComponent('h2', 'text-base font-semibold text-slate-800 mt-3 mb-1.5'),
          h3: createHighlightComponent('h3', 'text-sm font-semibold text-slate-700 mt-2 mb-1'),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}

function RegeneratePromptsButton({ companyId, bucket, label }: { companyId: string; bucket: string; label: string }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => api.post(`/beacon/company/${companyId}/regenerate-prompts`, { bucket }).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beacon'] })
    },
  })

  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      onClick={() => {
        if (mutation.isPending) return
        if (!confirm(`This will delete all existing ${label} prompts and generate new ones. Continue?`)) return
        mutation.mutate()
      }}
      disabled={mutation.isPending}
      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
        mutation.isPending
          ? 'bg-slate-100 text-slate-400 cursor-wait'
          : mutation.isSuccess
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            : mutation.isError
              ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-sm'
      }`}
    >
      <RefreshCw className={`w-3.5 h-3.5 ${mutation.isPending ? 'animate-spin' : ''}`} />
      {mutation.isPending
        ? 'Generating...'
        : mutation.isSuccess
          ? `✓ Generated ${(mutation.data as any)?.count ?? ''} prompts${(mutation.data as any)?.simulationStarted ? ' — simulations running ⚡' : ''}`
          : mutation.isError
            ? 'Failed — retry'
            : `Regenerate ${label} Prompts`}
    </motion.button>
  )
}

function ReAnalyzeButton({ promptId, companyId }: { promptId: string; companyId: string }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: () => api.post(`/beacon/prompts/${promptId}/reanalyze`).then(r => r.data),
    onSuccess: (data) => {
      // Invalidate all beacon queries for this company
      queryClient.invalidateQueries({ queryKey: ['beacon'] })
    },
  })

  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      onClick={() => mutation.mutate()}
      disabled={mutation.isPending}
      className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all w-full justify-center ${
        mutation.isPending
          ? 'bg-slate-100 text-slate-400 cursor-wait'
          : mutation.isSuccess
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            : mutation.isError
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-gradient-to-r from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40'
      }`}
    >
      <RefreshCw className={`w-4 h-4 ${mutation.isPending ? 'animate-spin' : ''}`} />
      {mutation.isPending
        ? 'Re-analyzing...'
        : mutation.isSuccess
          ? `✓ Updated ${(mutation.data as any)?.updated ?? ''} simulations`
          : mutation.isError
            ? 'Failed — try again'
            : 'Re-Analyze Prompt'}
    </motion.button>
  )
}

function DiscoveryDrawerContent({ row, companyName, companyId }: { row: DiscoveryRow; companyName?: string; companyId: string }) {
  // Build a merged model list: use responseSnippets (has ALL responses) grouped by model,
  // enriched with metadata from modelResults (rank, mentioned, competitors)
  const modelMetaMap = new Map<string, ModelResult>()
  for (const m of row.modelResults || []) {
    modelMetaMap.set(m.model, m)
  }

  // Group responseSnippets by model — keeps ALL responses including duplicates
  const snippetsByModel = new Map<string, ResponseSnippet[]>()
  for (const s of row.responseSnippets || []) {
    if (!snippetsByModel.has(s.model)) snippetsByModel.set(s.model, [])
    snippetsByModel.get(s.model)!.push(s)
  }

  // Build unified model list: every model that appears in either source
  const allModelLabels = new Set<string>([
    ...(row.modelResults || []).map(m => m.model),
    ...(row.responseSnippets || []).map(s => s.model),
  ])
  const modelEntries = Array.from(allModelLabels).map(label => {
    const meta = modelMetaMap.get(label)
    const snippets = snippetsByModel.get(label) || []
    // Use the longest snippet text available
    const bestSnippet = meta?.snippet
      || snippets.sort((a, b) => (b.text?.length || 0) - (a.text?.length || 0))[0]?.text
      || ''
    return {
      model: label,
      mentioned: meta?.mentioned ?? snippets.length > 0,
      rank: meta?.rank ?? null,
      snippet: bestSnippet,
      competitors: meta?.competitors || [],
    }
  })

  // Expand ALL models by default
  const allKeys = modelEntries.map((_, i) => `model-${i}`)
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set(allKeys))
  const toggleModel = (key: string) => {
    setExpandedModels(prev => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }
  const allCompetitorNames = row.competitorContext?.map(c => c.competitor) || []
  const citationsByModel = new Map<string, Citation[]>()
  for (const c of row.citations || []) {
    const key = c.model || 'Unknown'
    if (!citationsByModel.has(key)) citationsByModel.set(key, [])
    citationsByModel.get(key)!.push(c)
  }

  return (
    <div className="space-y-0">
      <DrawerSection title="Overview">
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { label: 'Visibility', value: `${row.visibilityRate}%`, gradient: 'from-indigo-500 to-violet-400', bg: 'from-indigo-50/80 to-indigo-100/30', border: 'border-indigo-100/40', text: 'text-indigo-500' },
            { label: 'Avg Rank', value: row.avgRank !== null ? `#${row.avgRank}` : '—', gradient: 'from-amber-500 to-orange-400', bg: 'from-amber-50/80 to-amber-100/30', border: 'border-amber-100/40', text: 'text-amber-500' },
            { label: 'First Choice', value: `${row.firstChoiceRate}%`, gradient: 'from-purple-500 to-pink-500', bg: 'from-purple-50/80 to-purple-100/30', border: 'border-purple-100/40', text: 'text-purple-500' },
            { label: 'Total Runs', value: `${row.totalRuns}`, gradient: 'from-emerald-500 to-teal-400', bg: 'from-emerald-50/80 to-emerald-100/30', border: 'border-emerald-100/40', text: 'text-emerald-500' },
          ].map((card) => (
            <div key={card.label} className={`rounded-xl bg-gradient-to-br ${card.bg} p-4 border ${card.border} backdrop-blur-sm`}>
              <p className={`text-[10px] ${card.text} uppercase font-bold tracking-wider`}>{card.label}</p>
              <p className="text-2xl font-black mt-1.5">
                <span className={`bg-clip-text text-transparent bg-gradient-to-r ${card.gradient}`}>{card.value}</span>
              </p>
            </div>
          ))}
        </div>
      </DrawerSection>

      {row.competitorContext && row.competitorContext.filter(c => c.mentioned).length > 0 && (
        <DrawerSection title={`All Competitors Mentioned (${row.competitorContext.filter(c => c.mentioned).length})`}>
          <div className="flex flex-wrap gap-1.5">
            {row.competitorContext.filter(c => c.mentioned).map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border bg-emerald-50 border-emerald-200 text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {c.competitor}
                {c.rank && <span className="font-bold">#{c.rank}</span>}
              </span>
            ))}
          </div>
        </DrawerSection>
      )}

      <DrawerSection title="AI Model Responses">
        {modelEntries.length > 0 ? (
          <div className="space-y-4">
            {modelEntries.map((m, i) => {
              const key = `model-${i}`
              const isExpanded = expandedModels.has(key)
              const modelCitations = citationsByModel.get(m.model) || []
              return (
                <div key={i} className="rounded-xl border border-slate-200/50 overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-200">
                  <button
                    onClick={() => toggleModel(key)}
                    className="w-full flex items-center justify-between py-3.5 px-4 bg-gradient-to-r from-slate-50/80 to-white hover:from-slate-100/60 hover:to-slate-50/60 transition-all duration-200"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-800">{m.model}</span>
                      {m.rank && <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">#{m.rank}</span>}
                      <StatusBadge label={m.mentioned ? 'Mentioned' : 'Not Found'} variant={m.mentioned ? 'success' : 'error'} />
                    </div>
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                  </button>
                  {isExpanded && (
                    <div>
                      {m.competitors && m.competitors.length > 0 && (
                        <div className="px-4 py-2 border-t border-slate-100 bg-amber-50/30">
                          <p className="text-[10px] text-amber-700 uppercase font-bold tracking-wider mb-1.5">Competitors in this response</p>
                          <div className="flex flex-wrap gap-1.5">
                            {m.competitors.map((c: any, ci: number) => (
                              <span key={ci} className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                                {c.name}
                                {c.position && <span className="font-bold">#{c.position}</span>}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {m.snippet ? (
                        <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          <HighlightedResponse text={m.snippet} competitors={allCompetitorNames} companyName={companyName} />
                        </div>
                      ) : (
                        <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-400 italic">
                          No response text available for this model.
                        </div>
                      )}
                      {modelCitations.length > 0 && (
                        <div className="px-4 py-3 border-t border-slate-100 bg-blue-50/30">
                          <p className="text-[10px] text-blue-700 uppercase font-bold tracking-wider mb-2">Citations ({modelCitations.length})</p>
                          <div className="space-y-1.5">
                            {modelCitations.map((c, ci) => (
                              <div key={ci} className="flex items-center gap-2 text-xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                                {c.url ? (
                                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 hover:underline truncate">{c.source}</a>
                                ) : (
                                  <span className="text-slate-600 truncate">{c.source}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Model-level breakdown will appear after simulations run.</p>
        )}
      </DrawerSection>

      <div className="px-1 pt-2 pb-4">
        <ReAnalyzeButton promptId={row.id} companyId={companyId} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drawer Content: Comparison
// ---------------------------------------------------------------------------

function ComparisonDrawerContent({ row, companyName, companyId }: { row: ComparisonRow; companyName?: string; companyId: string }) {
  const allCompKeys = (row.modelComparisons || []).map((_, i) => `model-${i}`)
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set(allCompKeys))
  const toggleModel = (key: string) => {
    setExpandedModels(prev => { const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next })
  }
  const allHighlights = [row.competitor, ...(row.competitors?.map(c => c.name) || [])]
  const citationsByModel = new Map<string, Citation[]>()
  for (const c of row.sourceEvidence || []) {
    const key = c.model || 'Unknown'
    if (!citationsByModel.has(key)) citationsByModel.set(key, [])
    citationsByModel.get(key)!.push(c)
  }

  return (
    <div className="space-y-0">
      <DrawerSection title="Outcome Summary">
        <div className={`p-4 rounded-xl border ${
          row.outcome === 'win' ? 'bg-emerald-50 border-emerald-200/60' :
          row.outcome === 'loss' ? 'bg-red-50 border-red-200/60' :
          'bg-slate-50 border-slate-200/60'
        }`}>
          <div className="flex items-center gap-3">
            <StatusBadge
              label={row.outcome.charAt(0).toUpperCase() + row.outcome.slice(1)}
              variant={outcomeVariant(row.outcome)}
              className="text-sm px-3 py-1"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {row.outcome === 'win' ? 'Your brand outperforms' : row.outcome === 'loss' ? 'Competitor outperforms' : 'Evenly matched with'}{' '}
                <span className="font-bold">{row.competitor}</span>
              </p>
              <p className="text-xs text-slate-500 mt-0.5">Confidence: {row.winConfidence}%</p>
            </div>
          </div>
          {row.outcomeReason && (
            <p className={`text-xs mt-2.5 pt-2.5 border-t font-medium leading-relaxed ${
              row.outcome === 'win' ? 'border-emerald-200/60 text-emerald-700' :
              row.outcome === 'loss' ? 'border-red-200/60 text-red-700' :
              'border-slate-200/60 text-slate-600'
            }`}>
              {row.outcome === 'win' ? '🏆' : row.outcome === 'loss' ? '📉' : '⚖️'}{' '}
              {row.outcomeReason}
            </p>
          )}
        </div>
      </DrawerSection>

      {/* Competitors shown in Discovery and Trust drawers, not Comparison (it's inherently about competitors) */}

      <DrawerSection title="AI Model Responses">
        {row.modelComparisons && row.modelComparisons.length > 0 ? (
          <div className="space-y-4">
            {row.modelComparisons.map((m, i) => {
              const key = `model-${i}`
              const isExpanded = expandedModels.has(key)
              const modelCitations = citationsByModel.get(m.model) || []
              return (
                <div key={i} className="rounded-xl border border-slate-200/50 overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-200">
                  <button
                    onClick={() => toggleModel(key)}
                    className="w-full flex items-center justify-between py-3.5 px-4 bg-gradient-to-r from-slate-50/80 to-white hover:from-slate-100/60 hover:to-slate-50/60 transition-all duration-200"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-800">{m.model}</span>
                      <StatusBadge label={m.outcome.charAt(0).toUpperCase() + m.outcome.slice(1)} variant={outcomeVariant(m.outcome)} />
                    </div>
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                  </button>
                  {isExpanded && (
                    <div>
                      {m.outcomeReason && (
                        <div className={`px-4 py-2.5 border-t text-xs font-medium ${
                          m.outcome === 'win' ? 'bg-emerald-50/50 border-emerald-100 text-emerald-700' :
                          m.outcome === 'loss' ? 'bg-red-50/50 border-red-100 text-red-700' :
                          'bg-slate-50/50 border-slate-100 text-slate-600'
                        }`}>
                          {m.outcome === 'win' ? '🏆' : m.outcome === 'loss' ? '📉' : '⚖️'}{' '}
                          {m.outcomeReason}
                        </div>
                      )}
                      {m.featureBreakdown && m.featureBreakdown.length > 0 && (
                        <div className="px-4 py-3 border-t border-slate-100 bg-violet-50/30">
                          <p className="text-[10px] text-violet-700 uppercase font-bold tracking-wider mb-2">Feature Breakdown</p>
                          <div className="space-y-1">
                            {m.featureBreakdown.map((f, fi) => (
                              <div key={fi} className="flex items-center gap-2 text-xs">
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                  f.winner === 'company' ? 'bg-emerald-100 text-emerald-700' :
                                  f.winner === 'competitor' ? 'bg-red-100 text-red-700' :
                                  'bg-slate-100 text-slate-500'
                                }`}>
                                  {f.winner === 'company' ? '✓' : f.winner === 'competitor' ? '✗' : '='}
                                </span>
                                <span className="font-semibold text-slate-700 capitalize">{f.feature}</span>
                                <span className="text-slate-400">—</span>
                                <span className="text-slate-600">{f.detail}</span>
                              </div>
                            ))}
                          </div>
                          {m.comparisonTone && (
                            <p className="text-[11px] text-violet-600 mt-2 pt-2 border-t border-violet-100">
                              <span className="font-semibold">Tone:</span>{' '}
                              {m.comparisonTone.tone === 'recommends_company' ? '👍 Recommends your brand' :
                               m.comparisonTone.tone === 'recommends_competitor' ? '👎 Recommends competitor' :
                               m.comparisonTone.tone === 'conditional' ? '🔀 Conditional (depends on use case)' :
                               '⚖️ Balanced comparison'}
                              {m.comparisonTone.reason ? ` — ${m.comparisonTone.reason}` : ''}
                            </p>
                          )}
                        </div>
                      )}
                      {m.snippet && (
                        <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          <HighlightedResponse text={m.snippet} competitors={allHighlights} companyName={companyName} />
                        </div>
                      )}
                      {modelCitations.length > 0 && (
                        <div className="px-4 py-3 border-t border-slate-100 bg-blue-50/30">
                          <p className="text-[10px] text-blue-700 uppercase font-bold tracking-wider mb-2">Citations ({modelCitations.length})</p>
                          <div className="space-y-1.5">
                            {modelCitations.map((c, ci) => (
                              <div key={ci} className="flex items-center gap-2 text-xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                                {c.url ? (
                                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 hover:underline truncate">{c.source}</a>
                                ) : (
                                  <span className="text-slate-600 truncate">{c.source}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Model-level comparison details will appear after simulations.</p>
        )}
      </DrawerSection>

      {row.suggestedAction && (
        <DrawerSection title="Suggested Action">
          <div className="flex gap-2 p-3 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-100">
            <Lightbulb className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-700 leading-relaxed">{row.suggestedAction}</p>
          </div>
        </DrawerSection>
      )}

      <div className="px-1 pt-2 pb-4">
        <ReAnalyzeButton promptId={row.id} companyId={companyId} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drawer Content: Trust
// ---------------------------------------------------------------------------

function TrustDrawerContent({ row, companyName, companyId }: { row: TrustRow; companyName?: string; companyId: string }) {
  const allTrustKeys = (row.modelTrustOutputs || []).map((_, i) => `model-${i}`)
  const [expandedModels, setExpandedModels] = useState<Set<string>>(new Set(allTrustKeys))
  const toggleModel = (key: string) => {
    setExpandedModels(prev => { const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next })
  }
  const citationsByModel = new Map<string, Citation[]>()
  for (const c of row.sourceEvidence || []) {
    const key = c.model || 'Unknown'
    if (!citationsByModel.has(key)) citationsByModel.set(key, [])
    citationsByModel.get(key)!.push(c)
  }

  return (
    <div className="space-y-0">
      <DrawerSection title="Sentiment Overview">
        <div className="grid grid-cols-2 gap-3">
          <div className={`rounded-xl p-4 border ${
            row.sentiment === 'positive' ? 'bg-gradient-to-br from-emerald-50 to-emerald-100/50 border-emerald-100/50' :
            row.sentiment === 'negative' ? 'bg-gradient-to-br from-red-50 to-red-100/50 border-red-100/50' :
            'bg-gradient-to-br from-slate-50 to-slate-100/50 border-slate-100/50'
          }`}>
            <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Sentiment</p>
            <StatusBadge
              label={row.sentiment.charAt(0).toUpperCase() + row.sentiment.slice(1)}
              variant={sentimentVariant(row.sentiment)}
              className="mt-1.5"
            />
          </div>
          <div className={`rounded-xl p-4 border ${
            row.riskLevel === 'high' ? 'bg-gradient-to-br from-red-50 to-red-100/50 border-red-100/50' :
            row.riskLevel === 'medium' ? 'bg-gradient-to-br from-amber-50 to-amber-100/50 border-amber-100/50' :
            'bg-gradient-to-br from-emerald-50 to-emerald-100/50 border-emerald-100/50'
          }`}>
            <p className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Risk Level</p>
            <StatusBadge
              label={row.riskLevel.charAt(0).toUpperCase() + row.riskLevel.slice(1)}
              variant={riskVariant(row.riskLevel)}
              className="mt-1.5"
            />
          </div>
        </div>
      </DrawerSection>

      {/* Sentiment Highlights — shows evidence for whatever sentiment was detected */}
      {row.positiveHighlights && row.positiveHighlights.length > 0 && (
        <DrawerSection title="Why Positive">
          <div className="space-y-1.5">
            {row.positiveHighlights.map((phrase, i) => (
              <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <ThumbsUp className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <p className="text-xs text-emerald-700 leading-relaxed">{phrase}</p>
              </div>
            ))}
          </div>
        </DrawerSection>
      )}

      {row.sentiment === 'neutral' && (
        <DrawerSection title="Why Neutral">
          <div className="space-y-1.5">
            {row.neutralReason && (
              <div className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <Minus className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-600 leading-relaxed">{row.neutralReason}</p>
              </div>
            )}
            {row.neutralHighlights && row.neutralHighlights.map((phrase, i) => (
              <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <Minus className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-600 leading-relaxed">{phrase}</p>
              </div>
            ))}
          </div>
        </DrawerSection>
      )}

      {row.negativeHighlights && row.negativeHighlights.length > 0 && (
        <DrawerSection title="Why Negative">
          <div className="space-y-1.5">
            {row.negativeHighlights.map((phrase, i) => (
              <div key={i} className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200">
                <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                <p className="text-xs text-red-700 leading-relaxed">{phrase}</p>
              </div>
            ))}
          </div>
        </DrawerSection>
      )}

      {row.competitorContext && row.competitorContext.filter(c => c.mentioned).length > 0 && (
        <DrawerSection title={`Competitors Mentioned (${row.competitorContext.filter(c => c.mentioned).length})`}>
          <div className="flex flex-wrap gap-1.5">
            {row.competitorContext.filter(c => c.mentioned).map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border bg-emerald-50 border-emerald-200 text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                {c.competitor}
                {c.rank && <span className="font-bold">#{c.rank}</span>}
              </span>
            ))}
          </div>
        </DrawerSection>
      )}

      <DrawerSection title="AI Model Responses">
        {row.modelTrustOutputs && row.modelTrustOutputs.length > 0 ? (
          <div className="space-y-4">
            {row.modelTrustOutputs.map((m, i) => {
              const key = `model-${i}`
              const isExpanded = expandedModels.has(key)
              const modelCitations = citationsByModel.get(m.model) || []
              return (
                <div key={i} className="rounded-xl border border-slate-200/50 overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-200">
                  <button
                    onClick={() => toggleModel(key)}
                    className="w-full flex items-center justify-between py-3.5 px-4 bg-gradient-to-r from-slate-50/80 to-white hover:from-slate-100/60 hover:to-slate-50/60 transition-all duration-200"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-800">{m.model}</span>
                      <StatusBadge
                        label={m.sentiment.charAt(0).toUpperCase() + m.sentiment.slice(1)}
                        variant={sentimentVariant(m.sentiment)}
                      />
                    </div>
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                  </button>
                  {isExpanded && (
                    <div>
                      {m.snippet && (
                        <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                          <HighlightedResponse text={m.snippet} companyName={companyName} />
                        </div>
                      )}
                      {modelCitations.length > 0 && (
                        <div className="px-4 py-3 border-t border-slate-100 bg-blue-50/30">
                          <p className="text-[10px] text-blue-700 uppercase font-bold tracking-wider mb-2">Citations ({modelCitations.length})</p>
                          <div className="space-y-1.5">
                            {modelCitations.map((c, ci) => (
                              <div key={ci} className="flex items-center gap-2 text-xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                                {c.url ? (
                                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 hover:underline truncate">{c.source}</a>
                                ) : (
                                  <span className="text-slate-600 truncate">{c.source}</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Model-level trust breakdown will appear after simulations.</p>
        )}
      </DrawerSection>

      {row.suggestedFix && (
        <DrawerSection title="Suggested Fix">
          <div className="flex gap-2 p-3 rounded-xl bg-gradient-to-br from-emerald-50 to-teal-50/50 border border-emerald-100">
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-700 leading-relaxed">{row.suggestedFix}</p>
          </div>
        </DrawerSection>
      )}

      <div className="px-1 pt-2 pb-4">
        <ReAnalyzeButton promptId={row.id} companyId={companyId} />
      </div>
    </div>
  )
}
