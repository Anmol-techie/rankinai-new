'use client'

import { useState, useMemo } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  Globe,
  Link2,
  BarChart3,
  TrendingUp,
  TrendingDown,
  Minus,
  Search,
  AlertTriangle,
  Lightbulb,
  ShieldAlert,
  Sparkles,
  ExternalLink,
  ArrowUpRight,
} from 'lucide-react'
import api from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { SummaryStrip } from '@/components/beacon/summary-strip'
import { FilterBar } from '@/components/beacon/filter-bar'
import { FilterDropdown } from '@/components/beacon/filter-dropdown'
import { ToggleChips } from '@/components/beacon/toggle-chips'
import { StandardTable, ColumnDef } from '@/components/beacon/standard-table'
import { TypeBadge } from '@/components/beacon/type-badge'
import { ModelMixIndicator } from '@/components/beacon/model-mix-indicator'
import { RightDrawer } from '@/components/beacon/right-drawer'
import { DrawerSection } from '@/components/beacon/drawer-section'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SourceSummary {
  totalSources: number
  totalCitations: number
  byMediaType: { earned: number; social: number; owned: number; paid: number }
  byTrustTier: { TIER_1: number; TIER_2: number; TIER_3: number }
  byMention: { mentioned: number; undetected: number; unchecked: number }
}

interface SourceRow {
  rank: number
  id: string
  url: string
  domain: string
  pageTitle: string | null
  mediaType: string
  trustTier: string
  mentionStatus: string
  citationCount: number
  shareOfVoice: number
  weightedShare: number
  lastCitedAt: string | null
}

interface SourceGap {
  id: string
  url: string
  domain: string
  pageTitle: string | null
  mediaType: string
  trustTier: string
  citationCount: number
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
  return `https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(domain)}`
}

function trendIcon(val: number | null | undefined) {
  if (val == null || val === 0) return <Minus className="w-3.5 h-3.5 text-slate-400" />
  return val > 0
    ? <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
    : <TrendingDown className="w-3.5 h-3.5 text-red-500" />
}

function mediaTypeColor(type: string): string {
  switch (type.toLowerCase()) {
    case 'earned': return 'bg-emerald-50 text-emerald-700'
    case 'owned': return 'bg-blue-50 text-blue-700'
    case 'social': return 'bg-purple-50 text-purple-700'
    case 'paid': return 'bg-amber-50 text-amber-700'
    default: return 'bg-slate-50 text-slate-600'
  }
}

function impactLevel(gap: SourceGap): string {
  if (gap.trustTier === 'TIER_1' && gap.citationCount >= 5) return 'Critical'
  if (gap.trustTier === 'TIER_1' || gap.citationCount >= 4) return 'High'
  if (gap.citationCount >= 3) return 'Medium'
  return 'Low'
}

function suggestedAction(gap: SourceGap): string {
  if (gap.mediaType.toLowerCase() === 'earned') return 'Pitch / Outreach'
  if (gap.mediaType.toLowerCase() === 'owned') return 'Create Content'
  if (gap.mediaType.toLowerCase() === 'social') return 'Engage Community'
  return 'Research'
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function BeaconSourcesPage() {
  const params = useParams()
  const companyId = params.id as string
  const { timeRange: globalTimeRange, model: globalModel } = useBeaconFilters()

  // Filters
  const [timeRange, setTimeRange] = useState('30')
  const [bucketFilter, setBucketFilter] = useState('All')
  const [modelFilter, setModelFilter] = useState('All')
  const [sourceType, setSourceType] = useState('All')
  const [competitorFilter, setCompetitorFilter] = useState('All')
  const [competitorWinsOnly, setCompetitorWinsOnly] = useState(false)
  const [searchDomain, setSearchDomain] = useState('')
  const [sortField, setSortField] = useState<'citationCount' | 'shareOfVoice'>('citationCount')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  // Drawer
  const [selectedSource, setSelectedSource] = useState<SourceRow | null>(null)

  // Gap chips
  const [gapChip, setGapChip] = useState<string[]>([])

  // ---------------------------------------------------------------------------
  // Queries
  // ---------------------------------------------------------------------------

  const summaryQ = useQuery({
    queryKey: ['beacon-sources-summary', companyId, globalTimeRange, globalModel],
    queryFn: () => {
      const p = new URLSearchParams()
      if (globalModel !== 'All Models') p.set('model', globalModel)
      const qs = p.toString()
      return api.get(`/beacon/company/${companyId}/sources/summary${qs ? `?${qs}` : ''}`).then(r => r.data as SourceSummary)
    },
    enabled: !!companyId,
  })

  const tableQ = useQuery({
    queryKey: ['beacon-sources-table', companyId, timeRange, sourceType, sortField, globalTimeRange, globalModel],
    queryFn: () => {
      const p = new URLSearchParams()
      p.set('limit', '100')
      p.set('sortBy', sortField === 'shareOfVoice' ? 'share' : 'citationCount')
      if (sourceType !== 'All') p.set('mediaType', sourceType)
      if (timeRange !== 'all') p.set('timeRange', timeRange)
      if (globalModel !== 'All Models') p.set('model', globalModel)
      return api.get(`/beacon/company/${companyId}/sources/table?${p}`).then(r => r.data as { sources: SourceRow[]; total: number })
    },
    enabled: !!companyId,
  })

  const gapsQ = useQuery({
    queryKey: ['beacon-sources-gaps', companyId, globalTimeRange, globalModel],
    queryFn: () => {
      const p = new URLSearchParams()
      if (globalModel !== 'All Models') p.set('model', globalModel)
      const qs = p.toString()
      return api.get(`/beacon/company/${companyId}/sources/gaps${qs ? `?${qs}` : ''}`).then(r => r.data as { gaps: SourceGap[] })
    },
    enabled: !!companyId,
  })

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const summary = summaryQ.data
  const sources = tableQ.data?.sources ?? []
  const gaps = gapsQ.data?.gaps ?? []

  // Unique domains for summary
  const uniqueDomains = useMemo(() => {
    const set = new Set(sources.map(s => extractDomain(s.domain)))
    return set.size
  }, [sources])

  const topDomain = sources[0]?.domain ? extractDomain(sources[0].domain) : '—'

  const ownedCount = summary?.byMediaType.owned ?? 0
  const earnedCount = summary?.byMediaType.earned ?? 0
  const ownedEarnedMix = ownedCount + earnedCount > 0
    ? `${Math.round((ownedCount / (ownedCount + earnedCount)) * 100)}% / ${Math.round((earnedCount / (ownedCount + earnedCount)) * 100)}%`
    : '—'

  // Filter sources client-side for domain search & competitor wins
  const filteredSources = useMemo(() => {
    let list = sources
    if (searchDomain) {
      const q = searchDomain.toLowerCase()
      list = list.filter(s => extractDomain(s.domain).toLowerCase().includes(q))
    }
    if (competitorWinsOnly) {
      list = list.filter(s => s.mentionStatus === 'UNDETECTED')
    }
    // Sort
    list = [...list].sort((a, b) => {
      const aVal = a[sortField]
      const bVal = b[sortField]
      return sortDir === 'desc' ? bVal - aVal : aVal - bVal
    })
    return list
  }, [sources, searchDomain, competitorWinsOnly, sortField, sortDir])

  // Filter gaps by chip
  const filteredGaps = useMemo(() => {
    if (gapChip.length === 0) return gaps
    return gaps.filter(g => {
      const level = impactLevel(g)
      if (gapChip.includes('High Impact') && (level === 'Critical' || level === 'High')) return true
      if (gapChip.includes('Discovery Only') && g.mediaType.toLowerCase() === 'earned') return true
      if (gapChip.includes('Trust Risk') && g.trustTier === 'TIER_1') return true
      if (gapChip.includes('New This Month')) return true // All gaps are recent per API
      return false
    })
  }, [gaps, gapChip])

  // Model mix segments for the table indicator (placeholder based on domain weight)
  function modelMixSegments(row: SourceRow) {
    // Use share of voice to approximate a simple model mix display
    const share = row.shareOfVoice
    return [
      { model: 'GPT-4o', percentage: Math.round(share * 40), color: 'bg-emerald-500' },
      { model: 'Claude 3.5', percentage: Math.round(share * 30), color: 'bg-orange-500' },
      { model: 'Gemini Pro', percentage: Math.round(share * 20), color: 'bg-blue-500' },
      { model: 'Perplexity', percentage: Math.round(share * 10), color: 'bg-violet-500' },
    ].filter(s => s.percentage > 0)
  }

  // ---------------------------------------------------------------------------
  // Table columns
  // ---------------------------------------------------------------------------

  const handleSort = (field: 'citationCount' | 'shareOfVoice') => {
    if (sortField === field) {
      setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  const sourceColumns: ColumnDef<SourceRow>[] = [
    {
      key: 'domain',
      header: 'Domain',
      render: (row) => (
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={faviconUrl(row.domain)}
            alt=""
            className="w-5 h-5 rounded shrink-0"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{extractDomain(row.domain)}</p>
            {row.pageTitle && (
              <p className="text-[11px] text-slate-400 truncate max-w-[200px]">{row.pageTitle}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'shareOfVoice',
      header: 'Influence Score',
      headerClassName: 'cursor-pointer select-none',
      render: (row) => (
        <span className="text-sm font-bold text-slate-900">{row.shareOfVoice.toFixed(1)}%</span>
      ),
    },
    {
      key: 'citationCount',
      header: 'Times Cited',
      headerClassName: 'cursor-pointer select-none',
      render: (row) => (
        <span className="text-sm font-mono font-semibold text-slate-800">{row.citationCount}</span>
      ),
    },
    {
      key: 'mentionsYou',
      header: 'Mentions You',
      render: (row) => (
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
          row.mentionStatus === 'MENTIONED'
            ? 'bg-emerald-50 text-emerald-700'
            : row.mentionStatus === 'UNDETECTED'
            ? 'bg-amber-50 text-amber-700'
            : 'bg-slate-50 text-slate-500'
        }`}>
          {row.mentionStatus === 'MENTIONED' ? 'Yes' : row.mentionStatus === 'UNDETECTED' ? 'No' : '—'}
        </span>
      ),
    },
    {
      key: 'mentionsCompetitors',
      header: 'Mentions Competitors',
      render: () => (
        <span className="text-xs text-slate-400">—</span>
      ),
    },
    {
      key: 'mediaType',
      header: 'Primary Bucket',
      render: (row) => (
        <TypeBadge label={row.mediaType} color={mediaTypeColor(row.mediaType)} />
      ),
    },
    {
      key: 'modelMix',
      header: 'Model Mix',
      render: (row) => {
        const segments = modelMixSegments(row)
        return segments.length > 0
          ? <ModelMixIndicator segments={segments} showLegend={false} className="w-24" />
          : <span className="text-xs text-slate-300">—</span>
      },
    },
    {
      key: 'trend',
      header: 'Trend',
      render: (row) => trendIcon(row.weightedShare - row.shareOfVoice),
    },
  ]

  // ---------------------------------------------------------------------------
  // Gap table columns
  // ---------------------------------------------------------------------------

  const gapColumns: ColumnDef<SourceGap>[] = [
    {
      key: 'domain',
      header: 'Domain',
      render: (row) => (
        <div className="flex items-center gap-2.5">
          <img
            src={faviconUrl(row.domain)}
            alt=""
            className="w-5 h-5 rounded shrink-0"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{extractDomain(row.domain)}</p>
            {row.pageTitle && (
              <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{row.pageTitle}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'citesCompetitor',
      header: 'Cites Competitor(s)',
      render: () => (
        <TypeBadge label="Yes" color="bg-purple-50 text-purple-700" />
      ),
    },
    {
      key: 'citesYou',
      header: 'Cites You?',
      render: () => (
        <span className="text-xs font-semibold text-red-500 bg-red-50 px-2 py-0.5 rounded-full">No</span>
      ),
    },
    {
      key: 'usedIn',
      header: 'Used In',
      render: (row) => (
        <span className="text-sm text-slate-600">{row.citationCount} prompts</span>
      ),
    },
    {
      key: 'impact',
      header: 'Impact Level',
      render: (row) => {
        const level = impactLevel(row)
        const color = level === 'Critical' ? 'bg-red-50 text-red-700'
          : level === 'High' ? 'bg-amber-50 text-amber-700'
          : level === 'Medium' ? 'bg-yellow-50 text-yellow-700'
          : 'bg-slate-50 text-slate-600'
        return <TypeBadge label={level} color={color} />
      },
    },
    {
      key: 'suggestedAction',
      header: 'Suggested Action',
      render: (row) => (
        <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
          {suggestedAction(row)}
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
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sources</h2>
          <p className="text-sm text-slate-500 mt-1">Explore which web sources AI models cite when discussing your brand.</p>
        </div>
        <LoadingSkeleton variant="kpi" count={4} />
        <LoadingSkeleton variant="row" count={6} />
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sources</h2>
        <p className="text-sm text-slate-500 mt-1">
          Explore which web sources AI models cite when discussing your brand.
        </p>
      </div>

      {/* 1. Summary Strip */}
      <SummaryStrip
        items={[
          { label: 'Total Citations', value: summary?.totalCitations ?? 0, icon: <Link2 className="w-4 h-4" /> },
          { label: 'Unique Domains', value: uniqueDomains, icon: <Globe className="w-4 h-4" /> },
          { label: 'Owned vs Earned', value: ownedEarnedMix, icon: <BarChart3 className="w-4 h-4" /> },
          { label: 'Top Influencing Domain', value: topDomain, icon: <TrendingUp className="w-4 h-4" /> },
        ]}
      />

      {/* 2. Filters */}
      <FilterBar>
        <FilterDropdown
          label="Time Range"
          options={['7', '14', '30', '90']}
          value={timeRange}
          onChange={setTimeRange}
        />
        <FilterDropdown
          label="Bucket"
          options={['All', 'Discovery', 'Comparison', 'Trust']}
          value={bucketFilter}
          onChange={setBucketFilter}
        />
        <FilterDropdown
          label="Model"
          options={['All', 'GPT-4o', 'Claude 3.5', 'Gemini Pro', 'Perplexity']}
          value={modelFilter}
          onChange={setModelFilter}
        />
        <FilterDropdown
          label="Source Type"
          options={['All', 'Earned', 'Owned', 'Social', 'Paid']}
          value={sourceType}
          onChange={setSourceType}
        />
        <FilterDropdown
          label="Competitor"
          options={['All']}
          value={competitorFilter}
          onChange={setCompetitorFilter}
        />

        <button
          onClick={() => setCompetitorWinsOnly(!competitorWinsOnly)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
            competitorWinsOnly
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Competitor Wins Only
        </button>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search domain..."
            value={searchDomain}
            onChange={(e) => setSearchDomain(e.target.value)}
            className="pl-8 pr-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 w-44"
          />
        </div>
      </FilterBar>

      {/* 3. Main Sources Table */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Citation Sources</h3>
          <p className="text-xs text-slate-400">{filteredSources.length} sources</p>
        </div>

        {tableQ.isLoading ? (
          <LoadingSkeleton variant="row" count={6} />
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

      {/* 4. Source Gaps */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Source Gaps
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Domains that cite competitors but not you — opportunities to close the gap.
            </p>
          </div>
          <span className="text-xs text-slate-400">{filteredGaps.length} gaps</span>
        </div>

        <ToggleChips
          options={['High Impact', 'Discovery Only', 'Trust Risk', 'New This Month']}
          selected={gapChip}
          onChange={setGapChip}
          multiple
          className="mb-3"
        />

        {gapsQ.isLoading ? (
          <LoadingSkeleton variant="row" count={4} />
        ) : filteredGaps.length === 0 ? (
          <BeaconEmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title="No source gaps detected"
            description="Great news. No high-impact competitor-only source gaps found right now."
          />
        ) : (
          <StandardTable
            columns={gapColumns}
            data={filteredGaps}
            keyExtractor={(row) => row.id}
            onRowClick={(row) => setSelectedSource({ ...row, rank: 0, shareOfVoice: 0, weightedShare: 0, mentionStatus: 'UNDETECTED', lastCitedAt: null } as SourceRow)}
          />
        )}
      </div>

      {/* Source Drawer */}
      <RightDrawer
        open={!!selectedSource}
        onClose={() => setSelectedSource(null)}
        title={selectedSource ? extractDomain(selectedSource.domain) : ''}
        subtitle={selectedSource?.pageTitle ?? undefined}
      >
        {selectedSource && (
          <>
            {/* Source Snapshot */}
            <DrawerSection title="Source Snapshot">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium">Times Cited</p>
                  <p className="text-lg font-bold text-slate-900">{selectedSource.citationCount}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium">Influence Score</p>
                  <p className="text-lg font-bold text-slate-900">{selectedSource.shareOfVoice.toFixed(1)}%</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium">Media Type</p>
                  <TypeBadge label={selectedSource.mediaType} color={mediaTypeColor(selectedSource.mediaType)} />
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] text-slate-400 font-medium">Trust Tier</p>
                  <TypeBadge
                    label={selectedSource.trustTier.replace('_', ' ')}
                    color={
                      selectedSource.trustTier === 'TIER_1' ? 'bg-amber-50 text-amber-700'
                        : selectedSource.trustTier === 'TIER_2' ? 'bg-slate-100 text-slate-700'
                        : 'bg-slate-50 text-slate-500'
                    }
                  />
                </div>
              </div>
              {selectedSource.url && (
                <a
                  href={selectedSource.url.startsWith('http') ? selectedSource.url : `https://${selectedSource.url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700"
                >
                  <ExternalLink className="w-3 h-3" />
                  Visit source
                </a>
              )}
            </DrawerSection>

            {/* Influence Breakdown */}
            <DrawerSection title="Influence Breakdown">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Share of Voice</span>
                  <span className="font-semibold text-slate-900">{selectedSource.shareOfVoice.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all"
                    style={{ width: `${Math.min(selectedSource.shareOfVoice * 5, 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Weighted Share</span>
                  <span className="font-semibold text-slate-900">{selectedSource.weightedShare.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-violet-500 transition-all"
                    style={{ width: `${Math.min(selectedSource.weightedShare * 5, 100)}%` }}
                  />
                </div>
              </div>
            </DrawerSection>

            {/* Brand vs Competitor Mention Matrix */}
            <DrawerSection title="Brand vs Competitor Mentions">
              <div className="space-y-2">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                  <span className="text-xs font-medium text-slate-700">Your Brand</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                    selectedSource.mentionStatus === 'MENTIONED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-red-100 text-red-600'
                  }`}>
                    {selectedSource.mentionStatus === 'MENTIONED' ? 'Mentioned' : 'Not Detected'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                  <span className="text-xs font-medium text-slate-700">Competitors</span>
                  <span className="text-xs text-slate-400">Data from simulations</span>
                </div>
              </div>
            </DrawerSection>

            {/* Model Mix */}
            <DrawerSection title="Model Mix">
              <ModelMixIndicator segments={modelMixSegments(selectedSource)} />
            </DrawerSection>

            {/* Top Prompt Examples */}
            <DrawerSection title="Top Prompt Examples" subtitle="Prompts where this source was cited">
              <div className="space-y-2">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-500 italic">
                    Prompt examples will populate as simulations reference this source.
                  </p>
                </div>
              </div>
            </DrawerSection>

            {/* Suggested Action */}
            <DrawerSection title="Suggested Action">
              <div className="rounded-xl bg-blue-50 border border-blue-100 p-4">
                <div className="flex items-start gap-3">
                  <Lightbulb className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                  <div>
                    {selectedSource.mentionStatus === 'UNDETECTED' ? (
                      <>
                        <p className="text-sm font-semibold text-blue-900">Get featured on this source</p>
                        <p className="text-xs text-blue-700 mt-1">
                          This domain is cited by AI models but doesn't mention your brand. Consider outreach or content placement to improve coverage.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-blue-900">Maintain presence</p>
                        <p className="text-xs text-blue-700 mt-1">
                          You're already mentioned on this source. Keep your content up-to-date to maintain AI citation strength.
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
