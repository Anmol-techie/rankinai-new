'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PlatformIcon, getPlatformLabel } from '@/components/platform-icon'
import api from '@/lib/api'

interface ModelCitation {
  aiModel: string
  aiProvider: string
  count: number
}

interface CompetitorMention {
  name: string
  count: number
}

interface CitationSource {
  rank: number
  page: string
  pageTitle?: string
  domain: string
  mediaType: string
  trustTier: string
  mentioned: string
  count: number
  countDelta: number
  share: number
  shareDelta: number
  weightedShare: number
  weightedShareDelta: number
  lastCitedAt?: string
  modelCitations?: ModelCitation[]
  companyMentioned?: boolean
  competitorsMentioned?: CompetitorMention[]
}

interface CompetitorStat {
  name: string
  mentionCount: number
  citationCount: number
  shareOfVoice: number
}

interface EnhancedCitationStats {
  totalSources: number
  totalCitations: number
  earnedCount: number
  socialCount: number
  ownedCount: number
  mentionedCount: number
  undetectedCount: number
  companyMentionedInSources: number
  competitorStats: CompetitorStat[]
}

interface CitationStats {
  totalSources: number
  totalCitations: number
  earnedCount: number
  socialCount: number
  ownedCount: number
  mentionedCount: number
  undetectedCount: number
  tier1Count: number
  tier2Count: number
  tier3Count: number
}

export default function CitationsPage() {
  const params = useParams()
  const companyId = params.id as string

  const [company, setCompany] = useState<any>(null)
  const [answers, setAnswers] = useState<any[]>([])
  const [citationSources, setCitationSources] = useState<CitationSource[]>([])
  const [citationStats, setCitationStats] = useState<CitationStats | null>(null)
  const [enhancedStats, setEnhancedStats] = useState<EnhancedCitationStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [sourcesLoading, setSourcesLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'sources' | 'responses'>('sources')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [mediaFilter, setMediaFilter] = useState<'all' | 'earned' | 'social' | 'owned'>('all')
  const [timeRange, setTimeRange] = useState<'30' | '90' | 'all'>('30')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [categories, setCategories] = useState<string[]>([])
  const [diversifySources, setDiversifySources] = useState(true)
  const [checkingMentions, setCheckingMentions] = useState(false)
  const [citationsOnly, setCitationsOnly] = useState(false)
  const [companyMentionFilter, setCompanyMentionFilter] = useState(false)
  const [showAllCompetitors, setShowAllCompetitors] = useState(false)
  const [showWeightedShare, setShowWeightedShare] = useState(false)
  const [tierFilter, setTierFilter] = useState<'all' | 'tier_1' | 'tier_2' | 'tier_3'>('all')

  useEffect(() => {
    loadData()
  }, [companyId])

  useEffect(() => {
    if (!companyId) return
    loadSources()
  }, [companyId, mediaFilter, timeRange, categoryFilter, diversifySources, tierFilter])

  useEffect(() => {
    if (!companyId) return
    loadStats()
  }, [companyId, mediaFilter, timeRange, categoryFilter])

  const loadData = async () => {
    try {
      const [companyRes, citationsRes, promptsRes] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/analytics/company/${companyId}/citations`).catch(() => ({ data: { answers: [] } })),
        api.get(`/prompts/company/${companyId}`).catch(() => ({ data: { prompts: [] } })),
      ])

      setCompany(companyRes.data.company)
      setAnswers(citationsRes.data.answers || [])
      const promptCategories: string[] = Array.isArray(promptsRes.data.prompts)
        ? promptsRes.data.prompts
          .map((prompt: any) => prompt.category)
          .filter(Boolean)
        : []
      setCategories(Array.from(new Set(promptCategories)).sort() as string[])
    } catch (err) {
      console.error('Failed to load citations:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadStats = async () => {
    try {
      const statsParams = new URLSearchParams()
      if (mediaFilter !== 'all') {
        statsParams.set('mediaType', mediaFilter.toUpperCase())
      }
      if (timeRange !== 'all') {
        statsParams.set('days', timeRange)
      }
      if (categoryFilter !== 'all') {
        statsParams.set('category', categoryFilter)
      }

      const enhancedParams = new URLSearchParams()
      if (timeRange !== 'all') {
        enhancedParams.set('days', timeRange)
      }
      if (categoryFilter !== 'all') {
        enhancedParams.set('category', categoryFilter)
      }

      const [statsRes, enhancedStatsRes] = await Promise.all([
        api.get(`/citations/company/${companyId}/stats?${statsParams.toString()}`).catch(() => ({ data: { stats: null } })),
        api.get(`/citations/company/${companyId}/stats/enhanced?${enhancedParams.toString()}`).catch(() => ({ data: { stats: null } })),
      ])

      setCitationStats(statsRes.data.stats || null)
      setEnhancedStats(enhancedStatsRes.data.stats || null)
    } catch (err) {
      console.error('Failed to load citation stats:', err)
    }
  }

  const loadSources = async () => {
    try {
      setSourcesLoading(true)
      const params = new URLSearchParams()
      params.set('limit', '200')
      if (mediaFilter !== 'all') {
        params.set('mediaType', mediaFilter.toUpperCase())
      }
      if (timeRange !== 'all') {
        params.set('days', timeRange)
      }
      if (categoryFilter !== 'all') {
        params.set('category', categoryFilter)
      }
      if (diversifySources) {
        params.set('diversify', 'true')
        params.set('maxPerDomain', '2')
      }
      if (tierFilter !== 'all') {
        params.set('trustTier', tierFilter.toUpperCase())
      }

      const sourcesRes = await api
        .get(`/citations/company/${companyId}/sources?${params.toString()}`)
        .catch(() => ({ data: { sources: [] } }))
      setCitationSources(sourcesRes.data.sources || [])
    } catch (err) {
      console.error('Failed to load citation sources:', err)
    } finally {
      setSourcesLoading(false)
    }
  }

  const checkMentions = async () => {
    try {
      setCheckingMentions(true)
      await api.post(`/citations/company/${companyId}/check-mentions`, { limit: 20 })
      setTimeout(() => {
        loadData()
        loadSources()
        setCheckingMentions(false)
      }, 3000)
    } catch (err) {
      console.error('Failed to check mentions:', err)
      setCheckingMentions(false)
    }
  }

  const exportSourcesCSV = () => {
    const rows: string[][] = [
      ['Rank', 'Page', 'Domain', 'Media Type', 'Mentioned', 'Count', 'Count Delta', 'Share %', 'Share Delta'],
      ...citationSources.map(source => [
        String(source.rank),
        source.page,
        source.domain,
        source.mediaType,
        source.mentioned,
        String(source.count),
        String(source.countDelta),
        String(source.share),
        String(source.shareDelta),
      ]),
    ]

    const csv = rows
      .map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${company?.name || 'rankinai'}-citation-sources.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const filteredSources = useMemo(() => {
    if (!companyMentionFilter) return citationSources
    return citationSources.filter(source => source.companyMentioned)
  }, [citationSources, companyMentionFilter])
  const filteredAnswers = useMemo(() => {
    if (!citationsOnly) return answers
    return answers.filter(answer => answer.citationsPresent || (Array.isArray(answer.citations) && answer.citations.length > 0))
  }, [answers, citationsOnly])

  const timeRangeOptions = [
    { value: '30', label: 'Last 30 days' },
    { value: '90', label: 'Last 90 days' },
    { value: 'all', label: 'All time' },
  ]

  const getSourceLogo = (domain: string) =>
    `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(domain)}`

  const timeRangeLabel = timeRangeOptions.find(option => option.value === timeRange)?.label || 'All time'
  const categoryLabel = categoryFilter === 'all' ? 'All categories' : categoryFilter
  const mediaLabel = mediaFilter === 'all' ? 'All media' : `${mediaFilter} media`
  const diversityLabel = diversifySources ? 'Diverse domains' : 'All domains'

  if (loading) {
    return (
      <div>
        <LoadingState message="Loading citations..." />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        badge="Citations"
        title={`${company?.name || 'Your Brand'} citation coverage`}
        subtitle="Track which sources answer engines cite when discussing your brand."
        logoUrl={company?.logoUrl}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={checkMentions}
              disabled={checkingMentions}
              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              {checkingMentions ? 'Checking...' : 'Check Mentions'}
            </Button>
            <Button
              size="sm"
              className="bg-slate-900 text-white hover:bg-slate-800"
              onClick={exportSourcesCSV}
            >
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-8">
        {/* Stats Cards */}
        {citationStats && (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-4">
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-5 shadow-sm">
                <div className="flex items-center gap-1">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Sources</p>
                  <div className="group/tip relative">
                    <svg className="w-3 h-3 text-slate-300 cursor-help" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" strokeWidth="2"/><path d="M12 16v-4M12 8h.01" strokeWidth="2" strokeLinecap="round"/></svg>
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] leading-relaxed opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 pointer-events-none z-50 shadow-lg">The total number of unique web pages cited by AI models across all responses.<div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" /></div>
                  </div>
                </div>
                <p className="text-3xl font-bold text-slate-900 mt-2">{citationStats.totalSources}</p>
                <p className="text-xs text-slate-500 mt-1">Unique pages cited</p>
              </div>
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-5 shadow-sm">
                <div className="flex items-center gap-1">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Citations</p>
                  <div className="group/tip relative">
                    <svg className="w-3 h-3 text-slate-300 cursor-help" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" strokeWidth="2"/><path d="M12 16v-4M12 8h.01" strokeWidth="2" strokeLinecap="round"/></svg>
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] leading-relaxed opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 pointer-events-none z-50 shadow-lg">The total number of times any source URL was cited across all AI model responses. One page can be cited multiple times.<div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" /></div>
                  </div>
                </div>
                <p className="text-3xl font-bold text-slate-900 mt-2">{citationStats.totalCitations}</p>
                <p className="text-xs text-slate-500 mt-1">Across all responses</p>
              </div>
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-5 shadow-sm">
                <div className="flex items-center gap-1">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{company?.name} Mentioned</p>
                  <div className="group/tip relative">
                    <svg className="w-3 h-3 text-slate-300 cursor-help" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" strokeWidth="2"/><path d="M12 16v-4M12 8h.01" strokeWidth="2" strokeLinecap="round"/></svg>
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] leading-relaxed opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 pointer-events-none z-50 shadow-lg">The number of unique citation sources that specifically mention or reference your brand.<div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" /></div>
                  </div>
                </div>
                <p className="text-3xl font-bold text-emerald-600 mt-2">{enhancedStats?.companyMentionedInSources || 0}</p>
                <p className="text-xs text-slate-500 mt-1">Sources citing {company?.name}</p>
              </div>
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-5 shadow-sm">
                <div className="flex items-center gap-1">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Page Mentions</p>
                  <div className="group/tip relative">
                    <svg className="w-3 h-3 text-slate-300 cursor-help" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" strokeWidth="2"/><path d="M12 16v-4M12 8h.01" strokeWidth="2" strokeLinecap="round"/></svg>
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] leading-relaxed opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 pointer-events-none z-50 shadow-lg">The number of individual web pages that contain a direct mention of your brand name in their content.<div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" /></div>
                  </div>
                </div>
                <p className="text-3xl font-bold text-blue-600 mt-2">{citationStats.mentionedCount}</p>
                <p className="text-xs text-slate-500 mt-1">Pages mentioning {company?.name}</p>
              </div>
            </div>

            {/* Tier Breakdown */}
            {(citationStats.tier1Count > 0 || citationStats.tier2Count > 0 || citationStats.tier3Count > 0) && (
              <div className="flex items-center gap-3 px-1">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Authority</span>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="text-xs font-semibold text-amber-700">Tier 1</span>
                    <span className="text-xs font-bold text-amber-800">{citationStats.tier1Count}</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    <span className="text-xs font-semibold text-slate-600">Tier 2</span>
                    <span className="text-xs font-bold text-slate-700">{citationStats.tier2Count}</span>
                  </div>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/70">
                    <span className="w-2 h-2 rounded-full bg-slate-300" />
                    <span className="text-xs font-semibold text-slate-500">Tier 3</span>
                    <span className="text-xs font-bold text-slate-600">{citationStats.tier3Count}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Competitor Visibility */}
            {enhancedStats?.competitorStats && enhancedStats.competitorStats.length > 0 && (
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Competitor Visibility in Citations</p>
                    <p className="text-xs text-slate-500">Which competitors appear alongside cited sources</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {enhancedStats.competitorStats.slice(0, 10).map((comp, idx) => (
                    <div
                      key={comp.name}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-full border ${
                        idx === 0 ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <span className="text-sm font-medium text-slate-700">{comp.name}</span>
                      <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                        idx === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {comp.mentionCount}
                      </span>
                    </div>
                  ))}
                  {enhancedStats.competitorStats.length > 10 && (
                    <div className="relative">
                      <button
                        onClick={() => setShowAllCompetitors(!showAllCompetitors)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
                      >
                        +{enhancedStats.competitorStats.length - 10} more
                        <svg className={`w-3 h-3 transition-transform ${showAllCompetitors ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {showAllCompetitors && (
                        <div className="absolute top-full left-0 mt-2 w-64 max-h-80 overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-lg z-50">
                          <div className="p-2">
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-2 py-1">All Competitors</p>
                            {enhancedStats.competitorStats.map((comp, idx) => (
                              <div
                                key={comp.name}
                                className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50"
                              >
                                <span className="text-sm text-slate-700">{comp.name}</span>
                                <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                                  idx === 0 ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'
                                }`}>
                                  {comp.mentionCount}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-2 p-1 rounded-2xl bg-white/70 border border-slate-200/70 shadow-sm overflow-x-auto">
          {[
            { key: 'sources', label: 'Citation Sources', icon: '📄' },
            { key: 'responses', label: 'AI Responses', icon: '💬' },
          ].map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === tab.key
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 hover:bg-white'
              }`}
            >
              <span className="text-lg">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter Bar (Sources tab) */}
        {activeTab === 'sources' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 bg-white/70 border border-slate-200/70 rounded-xl p-1">
              {timeRangeOptions.map(option => (
                <button
                  key={option.value}
                  onClick={() => setTimeRange(option.value as '30' | '90' | 'all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    timeRange === option.value
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 hover:bg-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              disabled={categories.length === 0}
              className="text-xs font-semibold px-3 py-2 rounded-xl border border-slate-200/70 bg-white/70 text-slate-600 disabled:opacity-60"
            >
              <option value="all">All categories</option>
              {categories.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>

            <button
              onClick={() => setDiversifySources(prev => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                diversifySources
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white/70 text-slate-600 border-slate-200/70 hover:border-slate-300'
              }`}
            >
              {diversifySources ? 'Diverse sources' : 'All sources'}
            </button>

            <div className="flex items-center gap-1 bg-white/70 border border-slate-200/70 rounded-xl p-1">
              {(['all', 'earned', 'social', 'owned'] as const).map((filter) => (
                <button
                  key={filter}
                  onClick={() => setMediaFilter(filter)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all capitalize ${
                    mediaFilter === filter
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 hover:bg-white'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-white/70 border border-slate-200/70 rounded-xl p-1">
              {([
                { value: 'all', label: 'All tiers' },
                { value: 'tier_1', label: 'Tier 1' },
                { value: 'tier_2', label: 'Tier 2' },
                { value: 'tier_3', label: 'Tier 3' },
              ] as const).map((option) => (
                <button
                  key={option.value}
                  onClick={() => setTierFilter(option.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    tierFilter === option.value
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700 hover:bg-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setCompanyMentionFilter(prev => !prev)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                companyMentionFilter
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white/70 text-slate-600 border-slate-200/70 hover:border-emerald-300 hover:text-emerald-600'
              }`}
            >
              {companyMentionFilter ? `✓ ${company?.name} mentioned` : `Show ${company?.name} mentions`}
            </button>
          </div>
        )}

        {/* Sources Tab */}
        {activeTab === 'sources' && (
          <div className="rounded-2xl bg-white/80 border border-slate-200/70 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900">Citation Sources</h3>
                <p className="text-sm text-slate-500">
                  {timeRangeLabel} &middot; {categoryLabel} &middot; {mediaLabel} &middot; {diversityLabel}
                </p>
              </div>
              <div className="text-sm text-slate-500 font-semibold">
                {filteredSources.length} sources
              </div>
            </div>

            {sourcesLoading ? (
              <div className="flex items-center justify-center py-16">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
              </div>
            ) : filteredSources.length === 0 ? (
              <div className="text-center py-16 px-6">
                <span className="text-5xl mb-4 block">📄</span>
                <p className="text-slate-600 font-semibold mb-1">No citation sources found</p>
                <p className="text-sm text-slate-500">Run simulations to collect citation data.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider w-16">Rank</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Page</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider w-24">Media</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider w-24">Authority</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider w-28">Status</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Models</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Mentioned</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider w-20">Count</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider w-24">
                        <button
                          onClick={() => setShowWeightedShare(prev => !prev)}
                          className="hover:text-slate-600 transition-colors"
                          title={showWeightedShare ? 'Showing weighted share (click for raw)' : 'Showing raw share (click for weighted)'}
                        >
                          {showWeightedShare ? 'W. Share' : 'Share'}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredSources.map((source) => (
                      <tr key={source.page} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4">
                          <span className="text-sm font-bold text-slate-500">#{source.rank}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 rounded-xl bg-slate-100 border border-slate-200/70 flex items-center justify-center flex-shrink-0 overflow-hidden">
                              <img
                                src={getSourceLogo(source.domain)}
                                alt={source.domain}
                                className="h-6 w-6 object-contain"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).style.display = 'none'
                                }}
                              />
                            </div>
                            <div className="min-w-0">
                              <a
                                href={source.page.startsWith('http') ? source.page : `https://${source.page}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-medium text-slate-900 hover:text-blue-600 block truncate max-w-md"
                                title={source.pageTitle || source.page}
                              >
                                {source.pageTitle || source.page}
                              </a>
                              <p className="text-xs text-slate-400 truncate">{source.domain}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                            source.mediaType === 'social'
                              ? 'bg-purple-100 text-purple-700'
                              : source.mediaType === 'owned'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {source.mediaType}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          {source.trustTier === 'tier_1' ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700 border border-amber-200">
                              Gold
                            </span>
                          ) : source.trustTier === 'tier_2' ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
                              Silver
                            </span>
                          ) : source.trustTier === 'tier_3' ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              Bronze
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            source.mentioned === 'mentioned'
                              ? 'bg-emerald-100 text-emerald-700'
                              : source.mentioned === 'undetected'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}>
                            {source.mentioned}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {source.modelCitations && source.modelCitations.length > 0 ? (
                              source.modelCitations.map((mc, idx) => (
                                <div
                                  key={idx}
                                  className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200/70"
                                  title={`${getPlatformLabel(mc.aiModel) || mc.aiModel}: ${mc.count} citation${mc.count > 1 ? 's' : ''}`}
                                >
                                  <PlatformIcon platform={mc.aiModel} className="h-3.5 w-3.5" />
                                  <span className="text-[10px] font-semibold text-slate-600">{mc.count}</span>
                                </div>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1.5 max-w-xs">
                            {source.companyMentioned && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                                {company?.name}
                              </span>
                            )}
                            {source.competitorsMentioned && source.competitorsMentioned.length > 0 ? (
                              <>
                                {source.competitorsMentioned.slice(0, 3).map((comp) => (
                                  <span
                                    key={comp.name}
                                    className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200"
                                    title={`${comp.name}: ${comp.count} time${comp.count > 1 ? 's' : ''}`}
                                  >
                                    {comp.name} <span className="text-slate-400">({comp.count})</span>
                                  </span>
                                ))}
                                {source.competitorsMentioned.length > 3 && (
                                  <span className="text-[10px] text-slate-400">
                                    +{source.competitorsMentioned.length - 3}
                                  </span>
                                )}
                              </>
                            ) : !source.companyMentioned ? (
                              <span className="text-xs text-slate-400">-</span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="font-mono font-bold text-slate-900">{source.count}</span>
                          {source.countDelta !== 0 && (
                            <span className={`ml-1.5 text-xs font-semibold ${source.countDelta > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                              {source.countDelta > 0 ? '+' : ''}{source.countDelta}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="font-mono font-bold text-slate-900">
                            {showWeightedShare
                              ? source.weightedShare.toFixed(1)
                              : source.share.toFixed(1)}%
                          </span>
                          {(() => {
                            const delta = showWeightedShare ? source.weightedShareDelta : source.shareDelta
                            return delta !== 0 ? (
                              <span className={`ml-1.5 text-xs font-semibold ${delta > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                                {delta > 0 ? '+' : ''}{delta.toFixed(1)}
                              </span>
                            ) : null
                          })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Responses Tab */}
        {activeTab === 'responses' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">{filteredAnswers.length} responses</p>
              <button
                onClick={() => setCitationsOnly(!citationsOnly)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  citationsOnly
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white/70 text-slate-600 border-slate-200/70 hover:border-slate-300'
                }`}
              >
                Citations only
              </button>
            </div>

            {filteredAnswers.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white/50 p-12 text-center">
                <span className="text-5xl mb-4 block">💬</span>
                <h3 className="text-lg font-semibold text-slate-900 mb-2">No response data yet</h3>
                <p className="text-sm text-slate-500">Run simulations to collect AI responses.</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-white/80 border border-slate-200/70 overflow-hidden">
                <div className="divide-y divide-slate-100">
                  {filteredAnswers.slice(0, 50).map((answer) => {
                    const citations = Array.isArray(answer.citations) ? answer.citations : []
                    const isExpanded = expandedId === answer.id

                    return (
                      <div key={answer.id}>
                        <div
                          className="flex items-center gap-4 px-6 py-4 cursor-pointer hover:bg-slate-50/50 transition-colors"
                          onClick={() => setExpandedId(isExpanded ? null : answer.id)}
                        >
                          <svg
                            className={`w-4 h-4 text-slate-400 transition-transform flex-shrink-0 ${isExpanded ? 'rotate-90' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>

                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 line-clamp-1">
                              {answer.promptText || '-'}
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {new Date(answer.createdAt).toLocaleDateString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 text-slate-500 text-sm flex-shrink-0">
                            <PlatformIcon platform={answer.aiModel} className="h-5 w-5" />
                            <span className="text-xs">{getPlatformLabel(answer.aiModel) || '-'}</span>
                          </div>

                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex-shrink-0 ${
                            answer.presenceQuality === 'PRIMARY' ? 'bg-emerald-100 text-emerald-700' :
                            answer.presenceQuality === 'SECONDARY' ? 'bg-blue-100 text-blue-700' :
                            answer.presenceQuality === 'MENTION' ? 'bg-amber-100 text-amber-700' :
                            'bg-slate-100 text-slate-500'
                          }`}>
                            {answer.presenceQuality === 'PRIMARY' ? 'Top Pick' :
                             answer.presenceQuality === 'SECONDARY' ? 'Recommended' :
                             answer.presenceQuality === 'MENTION' ? 'Weak Mention' :
                             'Not Found'}
                          </span>

                          <div className="flex-shrink-0 w-12 text-center">
                            {citations.length > 0 ? (
                              <span className="inline-flex items-center justify-center px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-bold">
                                {citations.length}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-xs">-</span>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-6 pb-6 pt-2 ml-8 space-y-4">
                            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/70">
                              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Prompt</p>
                              <p className="text-sm text-slate-700">{answer.promptText || '-'}</p>
                            </div>

                            <div className="rounded-xl bg-slate-50 p-4 border border-slate-200/70">
                              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Response</p>
                              <div className="text-sm text-slate-600 whitespace-pre-wrap max-h-64 overflow-y-auto">
                                {answer.responseText || 'No response text'}
                              </div>
                            </div>

                            {citations.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                                  Citations ({citations.length})
                                </p>
                                <div className="space-y-2">
                                  {citations.map((citation: any, idx: number) => {
                                    const url = typeof citation === 'string' ? citation : citation.url
                                    const title = typeof citation === 'string' ? citation : (citation.title || citation.url)
                                    return (
                                      <a
                                        key={idx}
                                        href={url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200/70 hover:border-blue-300 hover:bg-blue-50/30 transition-all group"
                                      >
                                        <span className="text-xs text-slate-400 font-mono w-5 flex-shrink-0">{idx + 1}</span>
                                        <span className="text-sm text-slate-700 group-hover:text-blue-600 break-all flex-1">{title}</span>
                                        <svg className="w-4 h-4 text-slate-300 group-hover:text-blue-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                        </svg>
                                      </a>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            <div className="flex items-center gap-4 text-xs text-slate-500 pt-3 border-t border-slate-200/70">
                              <span>
                                <strong className="text-slate-600">Date:</strong> {new Date(answer.createdAt).toLocaleString()}
                              </span>
                              {answer.sentiment && (
                                <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  answer.sentiment === 'positive' ? 'bg-emerald-100 text-emerald-700' :
                                  answer.sentiment === 'negative' ? 'bg-rose-100 text-rose-700' :
                                  'bg-slate-100 text-slate-600'
                                }`}>
                                  {answer.sentiment}
                                </span>
                              )}
                              {answer.recommendationPosition && (
                                <span>
                                  <strong className="text-slate-600">Position:</strong> #{answer.recommendationPosition}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
