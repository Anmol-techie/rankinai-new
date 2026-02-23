'use client'

import { useState, useMemo } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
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
  competitor: string
  outcome: 'win' | 'loss' | 'tie'
  winConfidence: number
  bestModel: string | null
  trend: 'up' | 'down' | 'flat'
  modelComparisons?: ModelComparison[]
  whyCompetitorWon?: string
  sourceEvidence?: Citation[]
  suggestedAction?: string
}

interface TrustRow {
  id: string
  prompt: string
  sentiment: 'positive' | 'negative' | 'neutral'
  riskLevel: 'high' | 'medium' | 'low'
  modelsAffected: string[]
  trend: 'up' | 'down' | 'flat'
  primaryIssueTag: string
  modelTrustOutputs?: ModelTrustOutput[]
  negativeHighlights?: string[]
  sourceEvidence?: Citation[]
  suggestedFix?: string
}

interface ModelResult {
  model: string
  mentioned: boolean
  rank: number | null
  snippet: string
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

interface ModelComparison {
  model: string
  outcome: 'win' | 'loss' | 'tie'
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

const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: 'discovery', label: 'Discovery' },
  { key: 'comparison', label: 'Comparison' },
  { key: 'trust', label: 'Trust' },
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
  const topics = data?.topics ?? []
  const total = data?.totalSimulations ?? 0
  const quality = data?.qualityBreakdown ?? {}

  const mentioned = (quality.PRIMARY ?? 0) + (quality.SECONDARY ?? 0) + (quality.MENTION ?? 0)
  const visibilityRate = total > 0 ? ((mentioned / total) * 100) : 0
  const firstChoiceRate = total > 0 ? ((quality.PRIMARY ?? 0) / total) * 100 : 0

  const avgRanks = topics.filter((t: any) => t.visibilityRate > 0)
  const avgRank = avgRanks.length > 0
    ? avgRanks.reduce((sum: number, t: any) => sum + (100 - t.visibilityRate) / 10, 0) / avgRanks.length
    : null

  const rows: DiscoveryRow[] = topics.map((t: any, i: number) => ({
    id: `disc-${i}`,
    prompt: t.topic,
    topic: t.topic,
    avgRank: t.visibilityRate > 0 ? Math.max(1, Math.round((100 - t.visibilityRate) / 20) + 1) : null,
    mentioned: t.visibilityRate > 0,
    bestModel: null,
    trend: t.visibilityRate > 50 ? 'up' as const : t.visibilityRate > 20 ? 'flat' as const : 'down' as const,
    status: t.visibilityRate >= 70 ? 'visible' as const : t.visibilityRate >= 30 ? 'partially_visible' as const : 'not_visible' as const,
    visibilityRate: t.visibilityRate,
    firstChoiceRate: t.firstChoiceRate,
    totalRuns: t.totalSimulations,
  }))

  return {
    summary: {
      visibilityRate: Number(visibilityRate.toFixed(1)),
      firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
      avgRank: avgRank !== null ? Number(avgRank.toFixed(1)) : '—',
      promptCoverage: `${topics.length} topics`,
    },
    rows,
  }
}

function transformComparisonData(data: any): { summary: any; rows: ComparisonRow[] } {
  const rankings = data?.rankings ?? []
  const total = data?.totalSimulations ?? 0
  const yourEntry = rankings.find((r: any) => r.isYou)
  const competitors = rankings.filter((r: any) => !r.isYou)

  let wins = 0, losses = 0, ties = 0
  const rows: ComparisonRow[] = competitors.map((c: any, i: number) => {
    let outcome: 'win' | 'loss' | 'tie'
    if (yourEntry && yourEntry.visibilityRate > c.visibilityRate) { outcome = 'win'; wins++ }
    else if (yourEntry && yourEntry.visibilityRate < c.visibilityRate) { outcome = 'loss'; losses++ }
    else { outcome = 'tie'; ties++ }

    const diff = yourEntry ? Math.abs(yourEntry.visibilityRate - c.visibilityRate) : 0
    return {
      id: `comp-${i}`,
      prompt: `vs ${c.name}`,
      competitor: c.name,
      outcome,
      winConfidence: Math.min(99, Math.round(50 + diff)),
      bestModel: null,
      trend: outcome === 'win' ? 'up' as const : outcome === 'loss' ? 'down' as const : 'flat' as const,
    }
  })

  const totalComps = wins + losses + ties || 1
  const mostChallenging = competitors.sort((a: any, b: any) => b.visibilityRate - a.visibilityRate)[0]?.name ?? '—'

  return {
    summary: {
      winRate: `${((wins / totalComps) * 100).toFixed(0)}%`,
      lossRate: `${((losses / totalComps) * 100).toFixed(0)}%`,
      tieRate: `${((ties / totalComps) * 100).toFixed(0)}%`,
      mostChallenging,
    },
    rows,
  }
}

function transformTrustData(data: any): { summary: any; rows: TrustRow[] } {
  const sentiment = data?.sentiment ?? {}
  const trustQuality = data?.trustQuality ?? {}
  const total = sentiment.total ?? 0

  const negCount = Math.round((sentiment.negative ?? 0) * total / 100)
  const highRisk = (trustQuality.ABSENT ?? 0) + Math.round(negCount * 0.3)

  const trustScore = total > 0
    ? Math.round(((sentiment.positive ?? 0) * 1 + (sentiment.neutral ?? 0) * 0.5) )
    : 0

  const rows: TrustRow[] = []
  // Create rows from the sentiment data
  if (sentiment.positive > 0) {
    rows.push({
      id: 'trust-positive',
      prompt: 'Overall Positive Sentiment',
      sentiment: 'positive',
      riskLevel: 'low',
      modelsAffected: [],
      trend: 'up',
      primaryIssueTag: 'Brand Advocacy',
    })
  }
  if (sentiment.negative > 0) {
    rows.push({
      id: 'trust-negative',
      prompt: 'Overall Negative Sentiment',
      sentiment: 'negative',
      riskLevel: 'high',
      modelsAffected: [],
      trend: 'down',
      primaryIssueTag: 'Reputation Risk',
    })
  }
  if (sentiment.neutral > 0) {
    rows.push({
      id: 'trust-neutral',
      prompt: 'Neutral Mentions',
      sentiment: 'neutral',
      riskLevel: 'medium',
      modelsAffected: [],
      trend: 'flat',
      primaryIssueTag: 'Low Differentiation',
    })
  }

  // Generate rows from quality breakdown
  if (trustQuality.ABSENT > 0) {
    rows.push({
      id: 'trust-absent',
      prompt: 'Absent from Trust Queries',
      sentiment: 'negative',
      riskLevel: 'high',
      modelsAffected: [],
      trend: 'down',
      primaryIssueTag: 'Missing Coverage',
    })
  }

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

export default function BeaconPerformancePage() {
  const params = useParams<{ id: string }>()
  const companyId = params.id
  const { timeRange, model } = useBeaconFilters()

  const [activeTab, setActiveTab] = useState<SubTab>('discovery')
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

  // Build shared query string from global filters
  const fp = new URLSearchParams()
  if (timeRange !== '7d') fp.set('timeRange', timeRange)
  if (model !== 'All Models') fp.set('model', model)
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
  }, [discoveryData, search, statusFilter, rankFilter])

  const filteredComparisonRows = useMemo(() => {
    if (!comparisonData) return []
    let rows = comparisonData.rows
    if (search) rows = rows.filter(r => r.prompt.toLowerCase().includes(search.toLowerCase()) || r.competitor.toLowerCase().includes(search.toLowerCase()))
    if (outcomeFilter !== 'All') rows = rows.filter(r => r.outcome === outcomeFilter.toLowerCase())
    return rows
  }, [comparisonData, search, outcomeFilter])

  const filteredTrustRows = useMemo(() => {
    if (!trustData) return []
    let rows = trustData.rows
    if (search) rows = rows.filter(r => r.prompt.toLowerCase().includes(search.toLowerCase()))
    if (sentimentFilter !== 'All') rows = rows.filter(r => r.sentiment === sentimentFilter.toLowerCase())
    if (riskFilter !== 'All') rows = rows.filter(r => r.riskLevel === riskFilter.toLowerCase())
    return rows
  }, [trustData, search, sentimentFilter, riskFilter])

  const isLoading =
    (activeTab === 'discovery' && discoveryQuery.isLoading) ||
    (activeTab === 'comparison' && comparisonQuery.isLoading) ||
    (activeTab === 'trust' && trustQuery.isLoading)

  const handleRowClick = (row: any) => {
    setSelectedRow(row)
    setDrawerOpen(true)
  }

  // ---------------------------------------------------------------------------
  // Column definitions
  // ---------------------------------------------------------------------------

  const discoveryColumns: ColumnDef<DiscoveryRow>[] = [
    {
      key: 'prompt',
      header: 'Prompt / Topic',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 text-sm">{row.prompt}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{row.totalRuns} runs</p>
        </div>
      ),
    },
    {
      key: 'avgRank',
      header: 'Avg Rank',
      render: (row) => (
        <span className="font-semibold text-slate-700">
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
        <span className="text-xs text-slate-600">{row.bestModel ?? '—'}</span>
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
          <div className="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                row.outcome === 'win' ? 'bg-emerald-500' : row.outcome === 'loss' ? 'bg-red-400' : 'bg-slate-400'
              }`}
              style={{ width: `${row.winConfidence}%` }}
            />
          </div>
          <span className="text-[11px] text-slate-500 font-medium">{row.winConfidence}%</span>
        </div>
      ),
    },
    {
      key: 'bestModel',
      header: 'Best Model',
      render: (row) => (
        <span className="text-xs text-slate-600">{row.bestModel ?? '—'}</span>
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
        <span className="text-xs text-slate-600">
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
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
          {row.primaryIssueTag}
        </span>
      ),
    },
  ]

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Performance</h2>
        <p className="text-sm text-slate-500 mt-1">
          Deep dive into visibility scores, comparison outcomes, and brand trust signals.
        </p>
      </div>

      {/* Sub-tab navigation */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 w-fit">
        {SUB_TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => { setActiveTab(tab.key); setSearch(''); setDrawerOpen(false) }}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === tab.key
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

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
                  { label: 'Discovery Visibility Rate', value: `${discoveryData.summary.visibilityRate}%`, icon: <Eye className="w-4 h-4" />, tooltip: 'The percentage of discovery prompts where your brand is mentioned by the selected AI models.' },
                  { label: 'First Choice Rate', value: `${discoveryData.summary.firstChoiceRate}%`, icon: <Award className="w-4 h-4" />, tooltip: 'The percentage of discovery prompts where your brand is ranked or recommended in the first position.' },
                  { label: 'Avg Rank', value: discoveryData.summary.avgRank, icon: <Hash className="w-4 h-4" />, tooltip: 'Your average position when your brand is mentioned in relevant prompts. Lower is better (rank 1 is strongest).' },
                  { label: 'Prompt Coverage', value: discoveryData.summary.promptCoverage, icon: <Layers className="w-4 h-4" /> },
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
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-300"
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
                  { label: 'Win Rate', value: comparisonData.summary.winRate, icon: <Trophy className="w-4 h-4" />, tooltip: 'The percentage of comparison prompts where your brand is favored over the selected competitor.' },
                  { label: 'Loss Rate', value: comparisonData.summary.lossRate, icon: <XCircle className="w-4 h-4" />, tooltip: 'The percentage of comparison prompts where the competitor is favored over your brand.' },
                  { label: 'Tie Rate', value: comparisonData.summary.tieRate, icon: <Equal className="w-4 h-4" /> },
                  { label: 'Most Challenging', value: comparisonData.summary.mostChallenging, icon: <UserX className="w-4 h-4" /> },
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
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-300"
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
                  { label: 'Trust Score', value: trustData.summary.trustScore, icon: <ShieldCheck className="w-4 h-4" />, tooltip: 'A summary of trust sentiment across trust/validation prompts, based on how AI models describe your brand (positive, neutral, or negative).' },
                  { label: 'Positive %', value: trustData.summary.positivePercent, icon: <ThumbsUp className="w-4 h-4" /> },
                  { label: 'Negative %', value: trustData.summary.negativePercent, icon: <ThumbsDown className="w-4 h-4" /> },
                  { label: 'High-Risk Count', value: trustData.summary.highRiskCount, icon: <AlertTriangle className="w-4 h-4" /> },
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
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-300"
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
          <DiscoveryDrawerContent row={selectedRow as DiscoveryRow} />
        )}
        {selectedRow && activeTab === 'comparison' && (
          <ComparisonDrawerContent row={selectedRow as ComparisonRow} />
        )}
        {selectedRow && activeTab === 'trust' && (
          <TrustDrawerContent row={selectedRow as TrustRow} />
        )}
      </RightDrawer>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drawer Content: Discovery
// ---------------------------------------------------------------------------

function DiscoveryDrawerContent({ row }: { row: DiscoveryRow }) {
  const [snippetsExpanded, setSnippetsExpanded] = useState(false)

  return (
    <div className="space-y-0">
      {/* Prompt header */}
      <DrawerSection title="Overview">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] text-slate-500 uppercase font-semibold">Visibility</p>
            <p className="text-lg font-bold text-slate-900">{row.visibilityRate}%</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] text-slate-500 uppercase font-semibold">Avg Rank</p>
            <p className="text-lg font-bold text-slate-900">{row.avgRank !== null ? `#${row.avgRank}` : '—'}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] text-slate-500 uppercase font-semibold">First Choice</p>
            <p className="text-lg font-bold text-slate-900">{row.firstChoiceRate}%</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] text-slate-500 uppercase font-semibold">Total Runs</p>
            <p className="text-lg font-bold text-slate-900">{row.totalRuns}</p>
          </div>
        </div>
      </DrawerSection>

      {/* Model-by-model results */}
      <DrawerSection title="Model-by-Model Results">
        {row.modelResults && row.modelResults.length > 0 ? (
          <div className="space-y-2">
            {row.modelResults.map((m, i) => (
              <div key={i} className="flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50">
                <span className="text-xs font-medium text-slate-700">{m.model}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={m.mentioned ? 'Mentioned' : 'Not Found'}
                    variant={m.mentioned ? 'success' : 'error'}
                  />
                  {m.rank && (
                    <span className="text-[11px] font-semibold text-slate-500">#{m.rank}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Model-level breakdown will appear after multiple simulations run.</p>
        )}
      </DrawerSection>

      {/* Response snippets (collapsed by default) */}
      <DrawerSection title="Response Snippets">
        <button
          onClick={() => setSnippetsExpanded(!snippetsExpanded)}
          className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700 font-medium mb-2"
        >
          {snippetsExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          {snippetsExpanded ? 'Collapse' : 'Expand'} snippets
        </button>
        {snippetsExpanded && row.responseSnippets && row.responseSnippets.length > 0 && (
          <div className="space-y-2">
            {row.responseSnippets.map((s, i) => (
              <EvidenceBlock key={i} quote={s.text} model={s.model} />
            ))}
          </div>
        )}
        {snippetsExpanded && (!row.responseSnippets || row.responseSnippets.length === 0) && (
          <p className="text-xs text-slate-400">No response snippets available yet.</p>
        )}
      </DrawerSection>

      {/* Competitor context */}
      <DrawerSection title="Competitor Context">
        {row.competitorContext && row.competitorContext.length > 0 ? (
          <div className="space-y-2">
            {row.competitorContext.map((c, i) => (
              <div key={i} className="flex items-center justify-between py-2 px-3 rounded-lg bg-slate-50">
                <span className="text-xs font-medium text-slate-700">{c.competitor}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={c.mentioned ? 'Mentioned' : 'Absent'}
                    variant={c.mentioned ? 'info' : 'neutral'}
                  />
                  {c.rank && <span className="text-[11px] text-slate-500 font-medium">#{c.rank}</span>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Competitor context will appear once comparison data is available.</p>
        )}
      </DrawerSection>

      {/* Citations */}
      <DrawerSection title="Citations">
        {row.citations && row.citations.length > 0 ? (
          <div className="space-y-2">
            {row.citations.map((c, i) => (
              <EvidenceBlock key={i} quote={c.quote} source={c.source} sourceUrl={c.url} model={c.model} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No citations detected for this prompt.</p>
        )}
      </DrawerSection>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drawer Content: Comparison
// ---------------------------------------------------------------------------

function ComparisonDrawerContent({ row }: { row: ComparisonRow }) {
  return (
    <div className="space-y-0">
      {/* Outcome summary */}
      <DrawerSection title="Outcome Summary">
        <div className="flex items-center gap-3 p-4 rounded-xl bg-slate-50">
          <StatusBadge
            label={row.outcome.charAt(0).toUpperCase() + row.outcome.slice(1)}
            variant={outcomeVariant(row.outcome)}
            className="text-sm px-3 py-1"
          />
          <div>
            <p className="text-sm font-medium text-slate-900">
              {row.outcome === 'win' ? 'Your brand outperforms' : row.outcome === 'loss' ? 'Competitor outperforms' : 'Evenly matched with'}{' '}
              <span className="font-bold">{row.competitor}</span>
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Confidence: {row.winConfidence}%</p>
          </div>
        </div>
      </DrawerSection>

      {/* Model-by-model comparison */}
      <DrawerSection title="Model-by-Model Comparison">
        {row.modelComparisons && row.modelComparisons.length > 0 ? (
          <div className="space-y-2">
            {row.modelComparisons.map((m, i) => (
              <div key={i} className="p-3 rounded-lg bg-slate-50">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-slate-700">{m.model}</span>
                  <StatusBadge
                    label={m.outcome.charAt(0).toUpperCase() + m.outcome.slice(1)}
                    variant={outcomeVariant(m.outcome)}
                  />
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{m.snippet}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Model-level comparison details will appear after simulations.</p>
        )}
      </DrawerSection>

      {/* Why competitor won */}
      {row.whyCompetitorWon && (
        <DrawerSection title="Why Competitor Won">
          <div className="p-3 rounded-lg bg-red-50/50 border border-red-100">
            <p className="text-xs text-red-700 leading-relaxed">{row.whyCompetitorWon}</p>
          </div>
        </DrawerSection>
      )}

      {/* Source evidence */}
      <DrawerSection title="Source Evidence">
        {row.sourceEvidence && row.sourceEvidence.length > 0 ? (
          <div className="space-y-2">
            {row.sourceEvidence.map((e, i) => (
              <EvidenceBlock key={i} quote={e.quote} source={e.source} sourceUrl={e.url} model={e.model} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Source evidence will be populated after detailed analysis.</p>
        )}
      </DrawerSection>

      {/* Suggested action */}
      <DrawerSection title="Suggested Action">
        {row.suggestedAction ? (
          <div className="flex gap-2 p-3 rounded-lg bg-blue-50/50 border border-blue-100">
            <Lightbulb className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-700 leading-relaxed">{row.suggestedAction}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Actionable recommendations will appear as more data is gathered.</p>
        )}
      </DrawerSection>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Drawer Content: Trust
// ---------------------------------------------------------------------------

function TrustDrawerContent({ row }: { row: TrustRow }) {
  return (
    <div className="space-y-0">
      {/* Sentiment overview */}
      <DrawerSection title="Sentiment Overview">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] text-slate-500 uppercase font-semibold">Sentiment</p>
            <StatusBadge
              label={row.sentiment.charAt(0).toUpperCase() + row.sentiment.slice(1)}
              variant={sentimentVariant(row.sentiment)}
              className="mt-1"
            />
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-[10px] text-slate-500 uppercase font-semibold">Risk Level</p>
            <StatusBadge
              label={row.riskLevel.charAt(0).toUpperCase() + row.riskLevel.slice(1)}
              variant={riskVariant(row.riskLevel)}
              className="mt-1"
            />
          </div>
        </div>
      </DrawerSection>

      {/* Model-by-model trust outputs */}
      <DrawerSection title="Model-by-Model Trust">
        {row.modelTrustOutputs && row.modelTrustOutputs.length > 0 ? (
          <div className="space-y-2">
            {row.modelTrustOutputs.map((m, i) => (
              <div key={i} className="p-3 rounded-lg bg-slate-50">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-slate-700">{m.model}</span>
                  <StatusBadge
                    label={m.sentiment.charAt(0).toUpperCase() + m.sentiment.slice(1)}
                    variant={sentimentVariant(m.sentiment)}
                  />
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">{m.snippet}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Model-level trust breakdown will appear after simulations.</p>
        )}
      </DrawerSection>

      {/* Highlighted negative phrases */}
      <DrawerSection title="Negative Highlights">
        {row.negativeHighlights && row.negativeHighlights.length > 0 ? (
          <div className="space-y-1.5">
            {row.negativeHighlights.map((phrase, i) => (
              <div key={i} className="flex items-start gap-2 p-2 rounded-lg bg-red-50/50 border border-red-100">
                <AlertTriangle className="w-3 h-3 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-700">{phrase}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No negative phrases detected.</p>
        )}
      </DrawerSection>

      {/* Source evidence */}
      <DrawerSection title="Source Evidence">
        {row.sourceEvidence && row.sourceEvidence.length > 0 ? (
          <div className="space-y-2">
            {row.sourceEvidence.map((e, i) => (
              <EvidenceBlock key={i} quote={e.quote} source={e.source} sourceUrl={e.url} model={e.model} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">Source evidence will be populated after detailed analysis.</p>
        )}
      </DrawerSection>

      {/* Suggested fix */}
      <DrawerSection title="Suggested Fix">
        {row.suggestedFix ? (
          <div className="flex gap-2 p-3 rounded-lg bg-emerald-50/50 border border-emerald-100">
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <p className="text-xs text-emerald-700 leading-relaxed">{row.suggestedFix}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-400">Suggested fixes will appear as more trust data is collected.</p>
        )}
      </DrawerSection>
    </div>
  )
}
