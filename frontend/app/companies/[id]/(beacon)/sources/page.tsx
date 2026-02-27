'use client'

import { useState, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Globe,
  Link2,
  ShieldAlert,
  Target,
  Search,
  ExternalLink,
  Lightbulb,
  Zap,
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  ArrowRight,
  MessageSquare,
  Info,
} from 'lucide-react'
import api from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { SummaryStrip } from '@/components/beacon/summary-strip'
import { FilterBar } from '@/components/beacon/filter-bar'
import { FilterDropdown } from '@/components/beacon/filter-dropdown'
import { StandardTable, ColumnDef } from '@/components/beacon/standard-table'
import { TypeBadge } from '@/components/beacon/type-badge'
import { RightDrawer } from '@/components/beacon/right-drawer'
import { DrawerSection } from '@/components/beacon/drawer-section'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface V2Summary {
  citationFootprint: { totalSources: number; totalModels: number; totalPrompts: number }
  brandCoverage: { coveredSources: number; totalCitedSources: number; coveragePercent: number }
  competitorGap: { count: number; topGaps: { domain: string; citationPower: number }[] }
  avgSourceAuthority: { yours: number; competitors: number }
}

interface ModelReachItem {
  provider: string
  model: string
  count: number
}

interface SourceRow {
  id: string
  url: string
  domain: string
  pageTitle: string | null
  mediaType: string
  trustTier: string
  mentionStatus: string
  citationCount: number
  citationPower: number
  aiImpact: number
  brandWinRate: number
  competitorWinRate: number
  modelReach: ModelReachItem[]
  competitorsOnSource: number
  topCompetitors: string[]
  promptReach: number
  totalPrompts: number
  actionPriority: string
  lastCitedAt: string | null
}

interface GapRow {
  id: string
  url: string
  domain: string
  pageTitle: string | null
  mediaType: string
  trustTier: string
  citationPower: number
  aiImpact: number
  topCompetitors: string[]
  modelReach: ModelReachItem[]
  promptReach: number
  totalPrompts: number
  competitorsOnSource: number
  actionPriority: string
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractDomain(urlOrDomain: string): string {
  try {
    if (urlOrDomain.includes('://')) return new URL(urlOrDomain).hostname.replace(/^www\./, '')
    return urlOrDomain.replace(/^www\./, '')
  } catch {
    return urlOrDomain
  }
}

function faviconUrl(domain: string) {
  const d = domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  return `https://img.logo.dev/${d}?token=pk_a%5DDPbSanR1GBVuEMhiYBKQ&size=64&format=png`
}

function faviconFallback(domain: string) {
  return `https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(domain)}`
}

/** For vertex redirect URLs, the pageTitle IS the real domain — use it for logos */
function logoDomain(row: { domain: string; url?: string; pageTitle?: string }): string {
  if (extractDomain(row.domain) === 'vertexaisearch.cloud.google.com' && row.pageTitle) {
    return row.pageTitle.trim()
  }
  return row.domain
}

function InfoTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative inline-block">
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(!open) }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="text-slate-300 hover:text-indigo-500 transition-colors"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3 rounded-xl bg-slate-900 text-white text-[11px] leading-relaxed shadow-xl pointer-events-none">
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" />
          {text}
        </div>
      )}
    </div>
  )
}

const PROVIDER_STYLES: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  openai: { label: 'GPT', bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  google: { label: 'Gemini', bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-500' },
  gemini: { label: 'Gemini', bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-500' },
  perplexity: { label: 'Perplexity', bg: 'bg-violet-50', text: 'text-violet-700', dot: 'bg-violet-500' },
  anthropic: { label: 'Claude', bg: 'bg-orange-50', text: 'text-orange-700', dot: 'bg-orange-500' },
}

function getProviderStyle(provider: string) {
  return PROVIDER_STYLES[provider.toLowerCase()] || { label: provider, bg: 'bg-slate-50', text: 'text-slate-600', dot: 'bg-slate-400' }
}

const PRIORITY_STYLES: Record<string, { label: string; dot: string; text: string; bg: string }> = {
  critical: { label: 'Critical', dot: 'bg-red-500 animate-pulse', text: 'text-red-700', bg: 'bg-red-50' },
  high: { label: 'High', dot: 'bg-orange-500', text: 'text-orange-700', bg: 'bg-orange-50' },
  medium: { label: 'Medium', dot: 'bg-yellow-500', text: 'text-yellow-700', bg: 'bg-yellow-50' },
  low: { label: 'Low', dot: 'bg-slate-300', text: 'text-slate-500', bg: 'bg-slate-50' },
}

function suggestedAction(mediaType: string): string {
  switch (mediaType.toLowerCase()) {
    case 'earned': return 'Outreach / PR'
    case 'owned': return 'Create Content'
    case 'social': return 'Community Engagement'
    default: return 'Research'
  }
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function CitationPowerBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2.5 min-w-[120px]">
      <span className="text-sm font-bold text-slate-900 tabular-nums w-8 text-right">{Math.round(value)}</span>
      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden max-w-[72px]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-400 to-indigo-500 transition-all duration-500"
          style={{ width: `${Math.min(value, 100)}%` }}
        />
      </div>
    </div>
  )
}

function AiImpactDisplay({ value }: { value: number }) {
  const isPositive = value > 0
  const isNegative = value < 0
  return (
    <span className={`text-sm font-bold tabular-nums ${
      isPositive ? 'text-emerald-600' : isNegative ? 'text-red-600' : 'text-slate-400'
    }`}>
      {isPositive ? '+' : ''}{value.toFixed(1)}%
    </span>
  )
}

function BrandPresencePill({ status }: { status: string }) {
  if (status === 'MENTIONED') {
    return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Present
    </span>
  }
  if (status === 'UNDETECTED') {
    return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-600">
      <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> Missing
    </span>
  }
  return <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-50 text-slate-500">
    <span className="w-1.5 h-1.5 rounded-full bg-slate-300" /> Unchecked
  </span>
}

function ModelReachPills({ models }: { models: ModelReachItem[] }) {
  // Group by provider
  const byProvider = new Map<string, number>()
  for (const m of models) {
    byProvider.set(m.provider, (byProvider.get(m.provider) || 0) + m.count)
  }
  return (
    <div className="flex items-center gap-1">
      {Array.from(byProvider.entries()).map(([provider, count]) => {
        const style = getProviderStyle(provider)
        return (
          <span key={provider} className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${style.bg} ${style.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
            {style.label}
            <span className="opacity-60">×{count}</span>
          </span>
        )
      })}
    </div>
  )
}

function PriorityBadge({ priority }: { priority: string }) {
  const style = PRIORITY_STYLES[priority] || PRIORITY_STYLES.low
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full ${style.bg} ${style.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  )
}

function MiniProgressBar({ label, value, max, color = 'bg-blue-500' }: { label: string; value: number; max: number; color?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500">{label}</span>
        <span className="font-semibold text-slate-900">{value} / {max}</span>
      </div>
      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function BeaconSourcesPage() {
  const params = useParams()
  const router = useRouter()
  const companyId = params.id as string
  const { timeRange: globalTimeRange, model: globalModel } = useBeaconFilters()

  // Filters
  const [sourceType, setSourceType] = useState('All')
  const [brandFilter, setBrandFilter] = useState('All')
  const [sortBy, setSortBy] = useState('citationPower' as string)
  const [searchDomain, setSearchDomain] = useState('')

  // Drawer
  const [selectedSource, setSelectedSource] = useState<SourceRow | null>(null)

  // ---------------------------------------------------------------------------
  // Queries
  // ---------------------------------------------------------------------------

  const summaryQ = useQuery({
    queryKey: ['beacon-sources-v2-summary', companyId],
    queryFn: () => api.get(`/beacon/company/${companyId}/sources/v2/summary`).then(r => r.data as V2Summary),
    enabled: !!companyId,
  })

  const tableQ = useQuery({
    queryKey: ['beacon-sources-v2-table', companyId, sourceType, sortBy],
    queryFn: () => {
      const p = new URLSearchParams()
      p.set('limit', '200')
      p.set('sortBy', sortBy)
      if (sourceType !== 'All') p.set('mediaType', sourceType)
      return api.get(`/beacon/company/${companyId}/sources/v2/table?${p}`).then(r => r.data as { sources: SourceRow[]; total: number })
    },
    enabled: !!companyId,
  })

  const gapsQ = useQuery({
    queryKey: ['beacon-sources-v2-gaps', companyId],
    queryFn: () => api.get(`/beacon/company/${companyId}/sources/v2/gaps`).then(r => r.data as { gaps: GapRow[] }),
    enabled: !!companyId,
  })

  // Source prompts (for drawer)
  const sourcePromptsQ = useQuery({
    queryKey: ['beacon-source-prompts', companyId, selectedSource?.id],
    queryFn: () => api.get(`/beacon/company/${companyId}/sources/v2/${selectedSource!.id}/prompts`).then(r => r.data as {
      prompts: { promptId: string; promptText: string; category: string | null; models: string[]; brandWon: number; total: number }[]
      total: number
    }),
    enabled: !!companyId && !!selectedSource?.id,
  })

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const queryClient = useQueryClient()

  const checkAllMutation = useMutation({
    mutationFn: () => api.post(`/citations/company/${companyId}/check-mentions`, { limit: 500 }),
    onSuccess: () => {
      // Refetch after a delay to let background processing start
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['beacon-sources-v2-table'] })
        queryClient.invalidateQueries({ queryKey: ['beacon-sources-v2-summary'] })
      }, 5000)
    },
  })

  const summary = summaryQ.data
  const sources = tableQ.data?.sources ?? []
  const gaps = gapsQ.data?.gaps ?? []

  const filteredSources = useMemo(() => {
    let list = sources
    if (brandFilter === 'Present') list = list.filter(s => s.mentionStatus === 'MENTIONED')
    else if (brandFilter === 'Missing') list = list.filter(s => s.mentionStatus === 'UNDETECTED' || s.mentionStatus === 'NOT_MENTIONED')
    else if (brandFilter === 'Unchecked') list = list.filter(s => s.mentionStatus === 'UNCHECKED')
    if (searchDomain) {
      const q = searchDomain.toLowerCase()
      list = list.filter(s => extractDomain(s.domain).toLowerCase().includes(q))
    }
    return list
  }, [sources, searchDomain, brandFilter])

  // ---------------------------------------------------------------------------
  // Table columns
  // ---------------------------------------------------------------------------

  const sourceColumns: ColumnDef<SourceRow>[] = [
    {
      key: 'domain',
      header: 'Domain',
      render: (row) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={faviconUrl(logoDomain(row))}
            alt=""
            className="w-6 h-6 rounded-md shrink-0 object-contain bg-white ring-1 ring-slate-100"
            onError={(e) => { const img = e.target as HTMLImageElement; if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = faviconFallback(logoDomain(row)) } else { img.style.display = 'none' } }}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {extractDomain(row.domain) === 'vertexaisearch.cloud.google.com' && row.pageTitle
                ? row.pageTitle
                : extractDomain(row.domain)}
            </p>
            {row.pageTitle && extractDomain(row.domain) !== 'vertexaisearch.cloud.google.com' && (
              <p className="text-[11px] text-slate-400 truncate max-w-[200px]">{row.pageTitle}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'citationPower',
      header: () => <span className="inline-flex items-center gap-1">Citation Power <InfoTooltip text="How influential this source is in AI responses. Formula: (Prompt Reach × 0.4 + Model Diversity × 0.35 + Trust Weight × 0.25) × 100. Higher = more important to be featured on." /></span>,
      render: (row) => <CitationPowerBar value={row.citationPower} />,
    },
    {
      key: 'brandPresence',
      header: () => <span className="inline-flex items-center gap-1">Brand Presence <InfoTooltip text="Whether your brand is mentioned on this source. ✅ Present = found, ✗ Missing = checked but not found, ? Unchecked = not yet crawled. Click 'Check All Sources' to scan unchecked ones." /></span>,
      render: (row) => <BrandPresencePill status={row.mentionStatus} />,
    },
    {
      key: 'aiImpact',
      header: () => <span className="inline-flex items-center gap-1">AI Impact <InfoTooltip text="Net effect when AI cites this source. Brand Win Rate minus Competitor Win Rate. Positive (green) = AI favors you. Negative (red) = competitors benefit more from this source." /></span>,
      render: (row) => <AiImpactDisplay value={row.aiImpact} />,
    },
    {
      key: 'modelReach',
      header: 'Model Reach',
      render: (row) => <ModelReachPills models={row.modelReach} />,
    },
    {
      key: 'competitors',
      header: 'Competitors',
      render: (row) => row.competitorsOnSource > 0 ? (
        <div className="group relative">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-xs font-bold text-slate-700">
            {row.competitorsOnSource}
          </span>
          {row.topCompetitors.length > 0 && (
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[10px] font-medium whitespace-nowrap opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 pointer-events-none">
              {row.topCompetitors.slice(0, 5).join(', ')}
              <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-px border-4 border-transparent border-t-slate-900" />
            </div>
          )}
        </div>
      ) : (
        <span className="text-xs text-slate-300">—</span>
      ),
    },
    {
      key: 'actionPriority',
      header: 'Priority',
      render: (row) => <PriorityBadge priority={row.actionPriority} />,
    },
  ]

  // ---------------------------------------------------------------------------
  // Gap table columns
  // ---------------------------------------------------------------------------

  const gapColumns: ColumnDef<GapRow>[] = [
    {
      key: 'domain',
      header: 'Domain',
      render: (row) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={faviconUrl(logoDomain(row))}
            alt=""
            className="w-6 h-6 rounded-md shrink-0 object-contain bg-white ring-1 ring-slate-100"
            onError={(e) => { const img = e.target as HTMLImageElement; if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = faviconFallback(logoDomain(row)) } else { img.style.display = 'none' } }}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {extractDomain(row.domain) === 'vertexaisearch.cloud.google.com' && row.pageTitle
                ? row.pageTitle
                : extractDomain(row.domain)}
            </p>
            {row.pageTitle && extractDomain(row.domain) !== 'vertexaisearch.cloud.google.com' && (
              <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{row.pageTitle}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'citationPower',
      header: 'Citation Power',
      render: (row) => <CitationPowerBar value={row.citationPower} />,
    },
    {
      key: 'aiImpact',
      header: 'AI Impact',
      render: (row) => <AiImpactDisplay value={row.aiImpact} />,
    },
    {
      key: 'competitors',
      header: 'Competitors Winning',
      render: (row) => row.topCompetitors.length > 0 ? (
        <div className="flex items-center gap-1 flex-wrap">
          {row.topCompetitors.slice(0, 3).map(name => (
            <span key={name} className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-purple-50 text-purple-700 truncate max-w-[80px]">
              {name}
            </span>
          ))}
          {row.topCompetitors.length > 3 && (
            <span className="text-[10px] text-slate-400">+{row.topCompetitors.length - 3}</span>
          )}
        </div>
      ) : (
        <span className="text-xs text-slate-300">—</span>
      ),
    },
    {
      key: 'modelReach',
      header: 'Models Using It',
      render: (row) => <ModelReachPills models={row.modelReach} />,
    },
    {
      key: 'suggestedAction',
      header: 'Suggested Action',
      render: (row) => (
        <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
          {suggestedAction(row.mediaType)}
        </span>
      ),
    },
  ]

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  if (summaryQ.isLoading && tableQ.isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Sources</h2>
          <p className="text-[13px] text-slate-400 mt-1.5 font-medium tracking-wide">
            Which web sources influence how AI talks about your brand — and where to act.
          </p>
        </div>
        <LoadingSkeleton variant="kpi" count={4} />
        <LoadingSkeleton variant="row" count={6} />
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Summary strip items
  // ---------------------------------------------------------------------------

  const coveragePct = summary?.brandCoverage.coveragePercent ?? 0
  const coverageColor = coveragePct >= 60 ? 'text-emerald-600' : coveragePct >= 30 ? 'text-yellow-600' : 'text-red-600'
  const authorityYours = summary?.avgSourceAuthority.yours ?? 0
  const authorityComp = summary?.avgSourceAuthority.competitors ?? 0
  const authorityColor = authorityYours >= authorityComp ? 'text-emerald-600' : 'text-red-600'

  const summaryItems = [
    {
      label: 'Citation Footprint',
      value: `${summary?.citationFootprint.totalSources ?? 0} sources`,
      icon: <Link2 className="w-4 h-4" />,
      tooltip: `AI models cited ${summary?.citationFootprint.totalSources ?? 0} unique sources across ${summary?.citationFootprint.totalModels ?? 0} models and ${summary?.citationFootprint.totalPrompts ?? 0} prompts. More sources = wider AI awareness of your category.`,
    },
    {
      label: 'Brand Coverage',
      value: `${coveragePct}%`,
      icon: <Globe className="w-4 h-4" />,
      tooltip: `Your brand is mentioned on ${summary?.brandCoverage.coveredSources ?? 0} of ${summary?.brandCoverage.totalCitedSources ?? 0} cited sources (${coveragePct}%). Higher coverage = more chances AI recommends you.`,
    },
    {
      label: 'Competitor Gaps',
      value: `${summary?.competitorGap.count ?? 0} sources`,
      icon: <ShieldAlert className="w-4 h-4" />,
      tooltip: `${summary?.competitorGap.count ?? 0} sources cite your competitors but not you. These are opportunities to close the gap and improve your AI visibility.`,
    },
    {
      label: 'Source Authority',
      value: `${authorityYours} vs ${authorityComp}`,
      icon: <Target className="w-4 h-4" />,
      tooltip: `Average trust tier weight of sources mentioning you (${authorityYours}) vs sources mentioning competitors (${authorityComp}). Scale: Tier 1=3, Tier 2=2, Tier 3=1. Higher = cited by more authoritative sources.`,
    },
  ]

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-black text-slate-900 tracking-tight">Sources</h2>
        <p className="text-[13px] text-slate-400 mt-1.5 font-medium tracking-wide">
          Which web sources influence how AI talks about your brand — and where to act.
        </p>
      </div>

      {/* Summary Strip */}
      <SummaryStrip items={summaryItems} />

      {/* Filters */}
      <FilterBar>
        <FilterDropdown
          label="Source Type"
          options={['All', 'Earned', 'Owned', 'Social']}
          value={sourceType}
          onChange={setSourceType}
        />
        <FilterDropdown
          label="Brand Presence"
          options={['All', 'Present', 'Missing', 'Unchecked']}
          value={brandFilter}
          onChange={setBrandFilter}
        />
        <FilterDropdown
          label="Sort By"
          options={['Citation Power', 'AI Impact', 'Times Cited']}
          value={sortBy === 'citationPower' ? 'Citation Power' : sortBy === 'aiImpact' ? 'AI Impact' : 'Times Cited'}
          onChange={(v) => setSortBy(v === 'Citation Power' ? 'citationPower' : v === 'AI Impact' ? 'aiImpact' : 'citationCount')}
        />
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search domain..."
            value={searchDomain}
            onChange={(e) => setSearchDomain(e.target.value)}
            className="pl-8 pr-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-300 w-48 transition-all"
          />
        </div>
        <button
          onClick={() => checkAllMutation.mutate()}
          disabled={checkAllMutation.isPending}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 rounded-xl transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checkAllMutation.isPending ? 'animate-spin' : ''}`} />
          {checkAllMutation.isPending ? 'Checking...' : 'Check All Sources'}
        </button>
      </FilterBar>

      {/* Main Table */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Citation Sources</h3>
          <p className="text-xs text-slate-400">{filteredSources.length} sources</p>
        </div>

        {tableQ.isLoading ? (
          <LoadingSkeleton variant="row" count={8} />
        ) : filteredSources.length === 0 ? (
          <BeaconEmptyState
            icon={<Globe className="w-6 h-6" />}
            title="No sources match the current filters"
            description="Try removing a filter or search term."
          />
        ) : (
          <StandardTable
            columns={sourceColumns}
            data={filteredSources}
            keyExtractor={(row) => row.id}
            onRowClick={(row) => setSelectedSource(row)}
          />
        )}
      </div>

      {/* Opportunity Board */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Target className="w-4 h-4 text-indigo-500" />
              Opportunity Board
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Sources citing competitors but not you — ranked by potential impact.
            </p>
          </div>
          <span className="text-xs text-slate-400">{gaps.length} opportunities</span>
        </div>

        {gapsQ.isLoading ? (
          <LoadingSkeleton variant="row" count={4} />
        ) : gaps.length === 0 ? (
          <BeaconEmptyState
            icon={<Zap className="w-6 h-6" />}
            title="No gaps detected"
            description="Great news — no high-impact competitor-only sources found."
          />
        ) : (
          <StandardTable
            columns={gapColumns}
            data={gaps}
            keyExtractor={(row) => row.id}
            onRowClick={(row) => setSelectedSource({
              ...row,
              citationCount: 0,
              mentionStatus: 'UNDETECTED',
              brandWinRate: 0,
              competitorWinRate: 0,
              lastCitedAt: null,
            } as SourceRow)}
          />
        )}
      </div>

      {/* Right Drawer */}
      <RightDrawer
        open={!!selectedSource}
        onClose={() => setSelectedSource(null)}
        title={selectedSource ? extractDomain(selectedSource.domain) : ''}
        subtitle={selectedSource?.pageTitle ?? undefined}
      >
        {selectedSource && (
          <>
            {/* Source Profile */}
            <DrawerSection title="Source Profile">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Trust Tier</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">{selectedSource.trustTier.replace('_', ' ')}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Media Type</p>
                  <TypeBadge
                    label={selectedSource.mediaType}
                    color={
                      selectedSource.mediaType === 'EARNED' ? 'bg-emerald-50 text-emerald-700'
                        : selectedSource.mediaType === 'OWNED' ? 'bg-blue-50 text-blue-700'
                        : selectedSource.mediaType === 'SOCIAL' ? 'bg-purple-50 text-purple-700'
                        : 'bg-slate-50 text-slate-600'
                    }
                  />
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Citation Power</p>
                  <p className="text-lg font-black text-slate-900">{Math.round(selectedSource.citationPower)}<span className="text-xs font-medium text-slate-400">/100</span></p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Times Cited</p>
                  <p className="text-lg font-black text-slate-900">{selectedSource.citationCount}</p>
                </div>
              </div>
              {selectedSource.url && (
                <a
                  href={selectedSource.url.startsWith('http') ? selectedSource.url : `https://${selectedSource.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  Visit source
                </a>
              )}
            </DrawerSection>

            {/* Citation Power Breakdown */}
            <DrawerSection title="Citation Power Breakdown" subtitle="How influential this source is across the AI ecosystem" action={<InfoTooltip text="Citation Power = (Prompt Reach × 0.4 + Model Diversity × 0.35 + Trust Weight × 0.25) × 100. Prompt Reach = how many unique prompts cite this source out of total. Model Diversity = how many AI providers (OpenAI, Gemini) cite it. Trust Weight = domain authority tier (Tier 1 = 3×, Tier 2 = 2×, Tier 3 = 1×)." />}>
              <div className="space-y-3">
                <MiniProgressBar
                  label="Prompt Reach"
                  value={selectedSource.promptReach}
                  max={selectedSource.totalPrompts}
                  color="bg-blue-500"
                />
                <MiniProgressBar
                  label="Model Diversity"
                  value={new Set(selectedSource.modelReach.map(m => m.provider)).size}
                  max={2}
                  color="bg-violet-500"
                />
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Trust Weight</span>
                    <span className="font-semibold text-slate-900">
                      {selectedSource.trustTier.replace('TIER_', 'Tier ')}
                      <span className="text-slate-400 ml-1">
                        ({selectedSource.trustTier === 'TIER_1' ? '3×' : selectedSource.trustTier === 'TIER_2' ? '2×' : '1×'})
                      </span>
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all"
                      style={{ width: `${(selectedSource.trustTier === 'TIER_1' ? 100 : selectedSource.trustTier === 'TIER_2' ? 66 : 33)}%` }}
                    />
                  </div>
                </div>
              </div>
            </DrawerSection>

            {/* AI Impact Detail */}
            <DrawerSection title="AI Impact" subtitle="When AI cites this source, does it help you or competitors?" action={<InfoTooltip text="AI Impact = Brand Win Rate − Competitor Win Rate. Brand Win Rate = % of simulations citing this source where your brand was recommended. Competitor Win Rate = % where a competitor was recommended instead. Positive = this source helps you. Negative = competitors benefit more." />}>
              <div className="space-y-4">
                <div className="text-center py-3">
                  <p className={`text-3xl font-black tabular-nums ${
                    selectedSource.aiImpact > 0 ? 'text-emerald-600' : selectedSource.aiImpact < 0 ? 'text-red-600' : 'text-slate-400'
                  }`}>
                    {selectedSource.aiImpact > 0 ? '+' : ''}{selectedSource.aiImpact.toFixed(1)}%
                  </p>
                  <p className="text-[10px] text-slate-400 mt-1 font-medium">NET AI IMPACT</p>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Brand Win Rate</span>
                    <span className="font-bold text-emerald-600">{selectedSource.brandWinRate.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${selectedSource.brandWinRate}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Competitor Win Rate</span>
                    <span className="font-bold text-red-600">{selectedSource.competitorWinRate.toFixed(1)}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-red-500 transition-all" style={{ width: `${selectedSource.competitorWinRate}%` }} />
                  </div>
                </div>
              </div>
            </DrawerSection>

            {/* Model Reach */}
            <DrawerSection title="Model Reach" action={<InfoTooltip text="Which AI models (ChatGPT, Gemini, etc.) cite this source and how often. More model diversity = higher citation power since the source is trusted across multiple AI providers." />}>
              <div className="space-y-2">
                {selectedSource.modelReach.map((m, i) => {
                  const style = getProviderStyle(m.provider)
                  return (
                    <div key={i} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                        <span className="text-xs font-medium text-slate-700">{style.label}</span>
                        <span className="text-[10px] text-slate-400">{m.model}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-900">{m.count}× cited</span>
                    </div>
                  )
                })}
                {selectedSource.modelReach.length === 0 && (
                  <p className="text-xs text-slate-400 italic">No citation data available</p>
                )}
              </div>
            </DrawerSection>

            {/* Citing Prompts */}
            <DrawerSection title="Citing Prompts" subtitle={`${sourcePromptsQ.data?.total ?? '...'} prompts reference this source`}>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {sourcePromptsQ.isLoading ? (
                  <p className="text-xs text-slate-400 italic">Loading prompts...</p>
                ) : sourcePromptsQ.data?.prompts.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No prompts found</p>
                ) : sourcePromptsQ.data?.prompts.map((p) => (
                  <div key={p.promptId} className="group rounded-xl border border-slate-100 bg-slate-50/50 p-3 hover:border-indigo-200 hover:bg-indigo-50/30 transition-all">
                    <p className="text-xs text-slate-700 line-clamp-2 leading-relaxed">{p.promptText}</p>
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-2">
                        {p.category && (
                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 uppercase">{p.category}</span>
                        )}
                        <span className="text-[10px] text-slate-400">
                          {p.models.join(', ')} · {p.brandWon}/{p.total} brand wins
                        </span>
                      </div>
                      <button
                        onClick={() => router.push(`/companies/${companyId}/prompts?promptId=${p.promptId}`)}
                        className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:text-indigo-700 transition-all"
                      >
                        View prompt <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </DrawerSection>

            {/* Competitors */}
            {selectedSource.topCompetitors.length > 0 && (
              <DrawerSection title="Competitors on this Source">
                <div className="flex flex-wrap gap-1.5">
                  {selectedSource.topCompetitors.map(name => (
                    <span key={name} className="text-xs font-medium px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-100">
                      {name}
                    </span>
                  ))}
                </div>
              </DrawerSection>
            )}

            {/* Action Priority */}
            <DrawerSection title="Recommended Action">
              <div className={`rounded-xl p-4 border ${
                selectedSource.actionPriority === 'critical' ? 'bg-red-50 border-red-100'
                  : selectedSource.actionPriority === 'high' ? 'bg-orange-50 border-orange-100'
                  : selectedSource.actionPriority === 'medium' ? 'bg-yellow-50 border-yellow-100'
                  : 'bg-blue-50 border-blue-100'
              }`}>
                <div className="flex items-start gap-3">
                  <Lightbulb className={`w-5 h-5 shrink-0 mt-0.5 ${
                    selectedSource.actionPriority === 'critical' ? 'text-red-500'
                      : selectedSource.actionPriority === 'high' ? 'text-orange-500'
                      : selectedSource.actionPriority === 'medium' ? 'text-yellow-500'
                      : 'text-blue-500'
                  }`} />
                  <div>
                    {selectedSource.mentionStatus !== 'MENTIONED' && selectedSource.aiImpact < 0 ? (
                      <>
                        <p className="text-sm font-bold text-slate-900">Get featured — competitors are winning here</p>
                        <p className="text-xs text-slate-600 mt-1">
                          This source has a Citation Power of {Math.round(selectedSource.citationPower)} and AI recommends competitors {Math.abs(selectedSource.aiImpact).toFixed(0)}% more often than you when citing it. Getting your brand featured here could flip the narrative.
                        </p>
                      </>
                    ) : selectedSource.mentionStatus !== 'MENTIONED' ? (
                      <>
                        <p className="text-sm font-bold text-slate-900">Get featured on this source</p>
                        <p className="text-xs text-slate-600 mt-1">
                          This source is cited across {selectedSource.promptReach} prompts but doesn't mention your brand. {suggestedAction(selectedSource.mediaType)} to improve coverage.
                        </p>
                      </>
                    ) : selectedSource.aiImpact < 0 ? (
                      <>
                        <p className="text-sm font-bold text-slate-900">Improve your presence on this source</p>
                        <p className="text-xs text-slate-600 mt-1">
                          You're mentioned here, but AI still favors competitors by {Math.abs(selectedSource.aiImpact).toFixed(0)}%. Update your content to be more prominent and relevant.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-bold text-slate-900">Maintain your presence</p>
                        <p className="text-xs text-slate-600 mt-1">
                          You're well-positioned on this source with a positive AI impact of +{selectedSource.aiImpact.toFixed(0)}%. Keep your content fresh to maintain this advantage.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </DrawerSection>
          </>
        )}
      </RightDrawer>
    </div>
  )
}
