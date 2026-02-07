'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { GeoRankings } from '@/components/geo-rankings'
import { PlatformIcon } from '@/components/platform-icon'
import { PromptDetailPanel } from '@/components/prompt-detail-panel'
import { RecommendationsPanel } from '@/components/recommendations-panel'
import api from '@/lib/api'
import { formatPercentage } from '@/lib/utils'

const FALLBACK_TOPICS = [
  'Competitive positioning',
  'Customer conversations',
  'Implementation speed',
  'Pricing clarity',
  'ROI impact',
  'Security posture',
  'Sustainability impact',
  'Integration readiness',
]

export default function AnalyticsPage() {
  const params = useParams()
  const companyId = params.id as string

  const [company, setCompany] = useState<any>(null)
  const [sovMetrics, setSovMetrics] = useState<any>(null)
  const [sovHistory, setSovHistory] = useState<any[]>([])
  const [competitorComparison, setCompetitorComparison] = useState<any[]>([])
  const [topicMetrics, setTopicMetrics] = useState<any[]>([])
  const [marketView, setMarketView] = useState<any>(null)
  const [marketMetric, setMarketMetric] = useState('visibilityScore')
  const [platformTrends, setPlatformTrends] = useState<any>({ platforms: [], series: [] })
  const [geoSummary, setGeoSummary] = useState<any>(null)
  const [relevantPrompts, setRelevantPrompts] = useState<any[]>([])
  const [engineSnapshots, setEngineSnapshots] = useState<any[]>([])
  const [citationOverlap, setCitationOverlap] = useState<any>(null)
  const [alerts, setAlerts] = useState<any[]>([])
  const [topics, setTopics] = useState<string[]>([])
  const [topicsDraft, setTopicsDraft] = useState<string[]>([])
  const [newTopic, setNewTopic] = useState('')
  const [savingTopics, setSavingTopics] = useState(false)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'summary' | 'detailed'>('summary')
  const [summaryData, setSummaryData] = useState<any>(null)
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null)

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      const [
        companyRes,
        sovRes,
        historyRes,
        competitorsRes,
        topicsRes,
        topicMetricsRes,
        marketViewRes,
        platformTrendsRes,
        geoSummaryRes,
        relevantPromptsRes,
        engineSnapshotsRes,
        citationOverlapRes,
        alertsRes,
        summaryRes,
      ] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/analytics/company/${companyId}/sov`),
        api.get(`/analytics/company/${companyId}/sov/history?days=30`),
        api.get(`/analytics/company/${companyId}/competitors?days=7&compareDays=7`),
        api.get(`/companies/${companyId}/topics`).catch(() => ({ data: { topics: [] } })),
        api.get(`/analytics/company/${companyId}/topics`).catch(() => ({ data: { topics: [] } })),
        api.get(`/analytics/company/${companyId}/market-view?days=30`).catch(() => ({ data: { platforms: [], companies: [], cells: [] } })),
        api.get(`/analytics/company/${companyId}/platform-trends?days=30`).catch(() => ({ data: { platforms: [], series: [] } })),
        api.get(`/analytics/company/${companyId}/geo-summary`).catch(() => ({ data: null })),
        api.get(`/analytics/company/${companyId}/relevant-prompts?days=30&limit=12`).catch(() => ({ data: { prompts: [] } })),
        api.get(`/analytics/company/${companyId}/engine-snapshots?days=30&compareDays=30`).catch(() => ({ data: { snapshots: [] } })),
        api.get(`/analytics/company/${companyId}/citation-overlap?days=30&compareDays=30`).catch(() => ({ data: null })),
        api.get(`/analytics/company/${companyId}/alerts?days=7&compareDays=7`).catch(() => ({ data: { alerts: [] } })),
        api.get(`/analytics/company/${companyId}/summary?days=30`).catch(() => ({ data: null })),
      ])

      setCompany(companyRes.data.company)
      setSovMetrics(sovRes.data)
      setSovHistory(historyRes.data.history || [])
      setCompetitorComparison(competitorsRes.data.comparison || [])
      setTopicMetrics(Array.isArray(topicMetricsRes.data.topics) ? topicMetricsRes.data.topics : [])
      setMarketView(marketViewRes.data)
      setPlatformTrends(platformTrendsRes.data)
      setGeoSummary(geoSummaryRes?.data || null)
      setRelevantPrompts(Array.isArray(relevantPromptsRes.data?.prompts) ? relevantPromptsRes.data.prompts : [])
      setEngineSnapshots(Array.isArray(engineSnapshotsRes.data?.snapshots) ? engineSnapshotsRes.data.snapshots : [])
      setCitationOverlap(citationOverlapRes?.data || null)
      setAlerts(Array.isArray(alertsRes.data?.alerts) ? alertsRes.data.alerts : [])
      setSummaryData(summaryRes?.data || null)
      const loadedTopics = Array.isArray(topicsRes.data.topics) ? topicsRes.data.topics : []
      setTopics(loadedTopics)
      setTopicsDraft(loadedTopics)
    } catch (err) {
      console.error('Failed to load analytics:', err)
    } finally {
      setLoading(false)
    }
  }

  const trendValues = useMemo(() => {
    const sorted = [...sovHistory].sort((a, b) => a.date.localeCompare(b.date))
    if (sorted.length === 0) return []
    return sorted.map((day: any) => Math.min(100, Math.max(0, day.shareOfVoice)))
  }, [sovHistory])

  const trendDelta = useMemo(() => {
    const window = 7
    if (trendValues.length < window * 2) return null
    const recent = trendValues.slice(-window)
    const previous = trendValues.slice(-window * 2, -window)
    const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length
    return average(recent) - average(previous)
  }, [trendValues])

  const trendDirection = trendDelta === null ? 'flat' : trendDelta >= 0 ? 'up' : 'down'

  const competitorRows = useMemo(() => {
    return Array.isArray(competitorComparison) ? competitorComparison : []
  }, [competitorComparison])

  const marketPlatforms = useMemo(() => {
    return Array.isArray(marketView?.platforms) ? marketView.platforms : []
  }, [marketView])

  const marketCompanies = useMemo(() => {
    return Array.isArray(marketView?.companies) ? marketView.companies : []
  }, [marketView])

  const marketCellMap = useMemo(() => {
    const map = new Map<string, any>()
    const cells = Array.isArray(marketView?.cells) ? marketView.cells : []
    cells.forEach((cell: any) => {
      map.set(`${cell.company}::${cell.platform}`, cell)
    })
    return map
  }, [marketView])

  const marketScale = useMemo(() => {
    const cells = Array.isArray(marketView?.cells) ? marketView.cells : []
    const visibilityValues = cells
      .map((cell: any) => cell.visibilityScore)
      .filter((value: any) => typeof value === 'number')
    const shareValues = cells
      .map((cell: any) => cell.shareOfVoice)
      .filter((value: any) => typeof value === 'number')
    const positionValues = cells
      .map((cell: any) => cell.averagePosition)
      .filter((value: any) => typeof value === 'number')

    const maxVisibility = visibilityValues.length > 0 ? Math.max(...visibilityValues) : 0
    const maxShare = shareValues.length > 0 ? Math.max(...shareValues) : 0
    const maxPosition = positionValues.length > 0 ? Math.max(...positionValues) : 0
    const minPosition = positionValues.length > 0 ? Math.min(...positionValues) : 0

    return { maxVisibility, maxShare, maxPosition, minPosition }
  }, [marketView])

  const getMarketMetricValue = (cell: any) => {
    if (!cell) return null
    if (marketMetric === 'averagePosition') {
      return typeof cell.averagePosition === 'number' ? cell.averagePosition : null
    }
    const value = cell[marketMetric]
    return typeof value === 'number' ? value : null
  }

  const formatMarketValue = (cell: any) => {
    const value = getMarketMetricValue(cell)
    if (value === null) return '—'
    if (marketMetric === 'averagePosition') {
      return value.toFixed(1)
    }
    return `${value.toFixed(1)}%`
  }

  const getMarketIntensity = (cell: any) => {
    const value = getMarketMetricValue(cell)
    if (value === null) return 0
    if (marketMetric === 'averagePosition') {
      const range = marketScale.maxPosition - marketScale.minPosition
      if (range <= 0) return 1
      return (marketScale.maxPosition - value) / range
    }
    const maxValue = marketMetric === 'shareOfVoice' ? marketScale.maxShare : marketScale.maxVisibility
    if (maxValue <= 0) return 0
    return value / maxValue
  }

  const marketMetricOptions = [
    { id: 'visibilityScore', label: 'Visibility' },
    { id: 'shareOfVoice', label: 'Share of voice' },
    { id: 'averagePosition', label: 'Avg position' },
  ]

  const companyRank = useMemo(() => {
    if (!sovMetrics || !company?.name) return { rank: null, total: null }
    const rows = [
      ...competitorComparison.map((comp: any) => ({
        name: comp.name,
        shareOfVoice: comp.shareOfVoice ?? 0,
      })),
      {
        name: company.name,
        shareOfVoice: sovMetrics.shareOfVoice ?? 0,
      },
    ]
    rows.sort((a, b) => b.shareOfVoice - a.shareOfVoice)
    const rankIndex = rows.findIndex(row => row.name === company.name)
    return {
      rank: rankIndex === -1 ? null : rankIndex + 1,
      total: rows.length,
    }
  }, [competitorComparison, sovMetrics, company])

  const visibilityStatus = useMemo(() => {
    if (!companyRank.rank || !companyRank.total) return 'Needs Work'
    if (companyRank.rank === 1) return 'Leader'
    if (companyRank.rank <= Math.ceil(companyRank.total / 2)) return 'Middle of Pack'
    return 'Needs Work'
  }, [companyRank])

  const topicStrength = useMemo(() => {
    if (!topicMetrics.length) return { label: '—', score: null }
    const average = topicMetrics.reduce((sum, topic: any) => sum + (topic.visibility || 0), 0) / topicMetrics.length
    if (average >= 60) return { label: 'High', score: average }
    if (average >= 35) return { label: 'Medium', score: average }
    return { label: 'Low', score: average }
  }, [topicMetrics])

  const competitorLeaderboardRows = useMemo(() => {
    if (!competitorComparison.length) return []
    const sorted = [...competitorComparison].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
    return sorted.slice(0, 8).map((comp: any, index: number) => ({
      name: comp.name,
      rank: comp.rank ?? index + 1,
      shareOfVoice: comp.shareOfVoice ?? 0,
      mentions: comp.mentions ?? 0,
      totalSimulations: comp.totalSimulations ?? 0,
      firstPositions: comp.firstPositions ?? 0,
      deltaMentions: comp.delta?.mentions ?? null,
      deltaShareOfVoice: comp.delta?.shareOfVoice ?? null,
      rankChange: comp.delta?.rankChange ?? null,
    }))
  }, [competitorComparison])

  const topicInsights = useMemo(() => {
    const metrics = topicMetrics.map((topic: any) => ({
      topic: topic.topic,
      visibility: Number((topic.visibility || 0).toFixed?.(1) ?? topic.visibility ?? 0),
      mentions: topic.mentions ?? 0,
      totalSimulations: topic.totalSimulations ?? 0,
    }))

    const fallback = (topicsDraft.length > 0 ? topicsDraft : FALLBACK_TOPICS)
      .map(topic => ({
        topic: topic,
        visibility: 0,
        mentions: 0,
        totalSimulations: 0,
      }))

    const source = metrics.length > 0 ? metrics : fallback
    const drivers = [...source].sort((a, b) => b.mentions - a.mentions).slice(0, 3)
    const gaps = [...source]
      .filter(item => item.visibility <= 5 || item.mentions === 0)
      .sort((a, b) => a.visibility - b.visibility)
      .slice(0, 3)
    const monitor = [...source]
      .filter(item => item.visibility > 5 && item.visibility < 40)
      .sort((a, b) => b.mentions - a.mentions)
      .slice(0, 3)

    return {
      drivers,
      gaps,
      monitor: monitor.length > 0 ? monitor : source.slice(0, 3),
    }
  }, [topicMetrics, topicsDraft])

  const competitiveHighlights = useMemo(() => {
    const companyShare = typeof sovMetrics?.shareOfVoice === 'number' ? sovMetrics.shareOfVoice : null
    const comparison = competitorComparison.filter(comp => typeof comp.shareOfVoice === 'number')
    const deadZoneCount = comparison.filter(comp => (comp.mentions ?? 0) === 0).length

    let closest = null as any
    if (companyShare !== null && comparison.length > 0) {
      closest = comparison.reduce((best, comp) => {
        const diff = Math.abs((comp.shareOfVoice ?? 0) - companyShare)
        if (!best || diff < best.diff) {
          return { comp, diff }
        }
        return best
      }, null as any)?.comp
    }

    const emerging = [...comparison]
      .filter(comp => typeof comp?.delta?.shareOfVoice === 'number' && comp.delta.shareOfVoice > 0)
      .sort((a, b) => (b.delta?.shareOfVoice ?? -Infinity) - (a.delta?.shareOfVoice ?? -Infinity))[0]

    return {
      closest,
      emerging: emerging || null,
      deadZoneCount,
    }
  }, [competitorComparison, sovMetrics])

  const platformWins = useMemo(() => {
    if (!company?.name || marketPlatforms.length === 0) return []
    return marketPlatforms
      .map((platform: string) => {
        const cell = marketCellMap.get(`${company.name}::${platform}`)
        if (!cell) return null
        return {
          platform,
          rank: cell.visibilityRank ?? null,
          visibility: cell.visibilityScore ?? 0,
        }
      })
      .filter(Boolean)
      .filter((item: any) => item.rank === 1)
      .slice(0, 3)
  }, [company, marketPlatforms, marketCellMap])

  const topicWins = useMemo(() => {
    if (!topicMetrics.length) return []
    return [...topicMetrics]
      .filter(topic => typeof topic.visibility === 'number' && topic.visibility >= 60)
      .sort((a, b) => (b.visibility ?? 0) - (a.visibility ?? 0))
      .slice(0, 3)
      .map(topic => ({
        topic: topic.topic,
        visibility: topic.visibility,
      }))
  }, [topicMetrics])

  const citationOverlapSummary = useMemo(() => {
    if (!citationOverlap) return null
    const overlaps = Array.isArray(citationOverlap?.overlapMatrix) ? citationOverlap.overlapMatrix : []
    const drift = Array.isArray(citationOverlap?.platformDrift) ? citationOverlap.platformDrift : []
    return {
      topPairs: overlaps.slice(0, 3),
      drift: drift.slice(0, 4),
    }
  }, [citationOverlap])

  const engineSnapshotAverage = useMemo(() => {
    if (!engineSnapshots.length) return 0
    return engineSnapshots.reduce((sum, snapshot) => sum + (snapshot.shareOfVoice ?? 0), 0) / engineSnapshots.length
  }, [engineSnapshots])

  const platformRows = useMemo(() => {
    if (!company?.name || marketPlatforms.length === 0) return []
    const rows = marketPlatforms
      .map((platform: string) => {
        const cell = marketCellMap.get(`${company.name}::${platform}`)
        if (!cell) return null
        return {
          platform,
          visibility: cell.visibilityScore ?? 0,
          shareOfVoice: cell.shareOfVoice ?? 0,
          rank: cell.visibilityRank ?? null,
          delta: cell.delta?.visibilityScore ?? null,
        }
      })
      .filter(Boolean) as Array<any>

    const averageVisibility = rows.length > 0
      ? rows.reduce((sum, row) => sum + row.visibility, 0) / rows.length
      : 0

    return rows.map(row => {
      const deltaFromAverage = row.visibility - averageVisibility
      const performance = deltaFromAverage >= 5
        ? 'Overperform'
        : deltaFromAverage <= -5
          ? 'Underperform'
          : 'On par'
      return { ...row, performance }
    })
  }, [company, marketPlatforms, marketCellMap])

  const platformHighlights = useMemo(() => {
    if (platformRows.length === 0) return { best: null, worst: null }
    const sorted = [...platformRows].sort((a, b) => b.visibility - a.visibility)
    return {
      best: sorted[0],
      worst: sorted[sorted.length - 1],
    }
  }, [platformRows])

  const geoPreview = useMemo(() => {
    if (!geoSummary?.hasData || !Array.isArray(geoSummary?.geoRankings) || geoSummary.geoRankings.length === 0) {
      return null
    }
    const sorted = [...geoSummary.geoRankings].sort((a: any, b: any) => a.industryRank - b.industryRank)
    const quickWins = sorted.slice(0, 2).map((r: any) => r.geoDisplayName)
    const opportunities = sorted.slice(-2).map((r: any) => r.geoDisplayName)
    return { quickWins, opportunities }
  }, [geoSummary])

  const topicRows = useMemo(() => {
    if (topicMetrics.length > 0) {
      return topicMetrics.slice(0, 8).map((topic: any) => ({
        topic: topic.topic,
        visibility: Number((topic.visibility || 0).toFixed?.(0) ?? topic.visibility ?? 0),
        position: topic.avgPosition ?? '—',
        mentions: `${topic.mentions ?? 0} / ${topic.totalSimulations ?? 0}`,
        platforms: Array.isArray(topic.platforms) ? topic.platforms : [],
      }))
    }

    const fallbackTopics = topicsDraft.length > 0 ? topicsDraft : FALLBACK_TOPICS
    return fallbackTopics.slice(0, 8).map((topic: any, index: number) => ({
      topic: typeof topic === 'string' ? topic : topic?.name || `Topic ${index + 1}`,
      visibility: 0,
      position: '—',
      mentions: '0 / 0',
      platforms: [],
    }))
  }, [topicMetrics, topicsDraft])

  const addTopic = () => {
    const trimmed = newTopic.trim()
    if (!trimmed) return
    if (topicsDraft.some(topic => topic.toLowerCase() === trimmed.toLowerCase())) {
      setNewTopic('')
      return
    }
    setTopicsDraft(prev => [...prev, trimmed])
    setNewTopic('')
  }

  const removeTopic = (topic: string) => {
    setTopicsDraft(prev => prev.filter(item => item !== topic))
  }

  const saveTopics = async () => {
    setSavingTopics(true)
    try {
      const response = await api.put(`/companies/${companyId}/topics`, {
        topics: topicsDraft,
      })
      const savedTopics = Array.isArray(response.data.topics) ? response.data.topics : []
      setTopics(savedTopics)
      setTopicsDraft(savedTopics)
    } catch (err) {
      console.error('Failed to save topics:', err)
    } finally {
      setSavingTopics(false)
    }
  }

  const exportVisibilityCSV = () => {
    const marketPlatformsForExport = marketPlatforms
    const marketCompaniesForExport = marketCompanies
    const marketRows: string[][] = []

    if (marketPlatformsForExport.length > 0 && marketCompaniesForExport.length > 0) {
      marketRows.push(
        ['Market view heatmap (visibility)'],
        ['Company', ...marketPlatformsForExport],
        ...marketCompaniesForExport.map((companyName: string) => {
          const row = [companyName]
          marketPlatformsForExport.forEach((platform: string) => {
            const cell = marketCellMap.get(`${companyName}::${platform}`)
            const value = typeof cell?.visibilityScore === 'number' ? `${cell.visibilityScore}%` : '—'
            row.push(value)
          })
          return row
        })
      )
    }

    const trendRows: string[][] = []
    const trendSeries = Array.isArray(platformTrends?.series) ? platformTrends.series : []
    if (trendSeries.length > 0) {
      trendRows.push(
        ['Platform trends'],
        ['Date', 'Platform', 'Visibility', 'Share of voice', 'Avg position', 'Citation share', 'Sentiment score'],
        ...trendSeries.map((entry: any) => [
          entry.date,
          entry.platform,
          `${entry.visibilityScore ?? 0}%`,
          `${entry.shareOfVoice ?? 0}%`,
          entry.averagePosition ?? '—',
          `${entry.citationShare ?? 0}%`,
          `${entry.sentimentScore ?? 0}%`,
        ])
      )
    }

    const rows: string[][] = [
      ['Metric', 'Value'],
      ['Share of voice', sovMetrics ? formatPercentage(sovMetrics.shareOfVoice) : '0%'],
      ['First position rate', sovMetrics ? formatPercentage(sovMetrics.firstPositionRate) : '0%'],
      ['Avg. position', avgPosition],
      ['Total simulations', totalQueries.toString()],
      [],
      ['Competitor', 'Share of voice', 'Mentions', 'Total simulations'],
      ...competitorRows.map((comp: any) => [
        comp.name,
        formatPercentage(comp.shareOfVoice ?? 0),
        String(comp.mentions ?? 0),
        String(comp.totalSimulations ?? 0),
      ]),
      [],
      ...marketRows,
      ...(marketRows.length > 0 ? [[]] : []),
      ...trendRows,
      ...(trendRows.length > 0 ? [[]] : []),
      ['Topic', 'Visibility', 'Mentions', 'Avg. position', 'Platforms'],
      ...topicRows.map(row => [
        row.topic,
        `${row.visibility}%`,
        row.mentions,
        row.position,
        row.platforms.join(' | '),
      ]),
    ]

    const csv = rows
      .map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${company?.name || 'rankinai'}-visibility.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const visibilityScore = sovMetrics ? Math.round(sovMetrics.shareOfVoice) : 0
  const avgPosition = sovMetrics
    ? (1 + Math.max(0, 100 - sovMetrics.firstPositionRate) / 40).toFixed(1)
    : '1.3'
  const totalQueries = sovMetrics?.totalSimulations ?? 0

  if (loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading visibility analytics..." />
      </AppShell>
    )
  }

  return (
    <AppShell companyId={companyId} companyName={company?.name} companyLogoUrl={company?.logoUrl}>
      <PageHeader
        badge="Visibility"
        title={`${company?.name || 'Brand'} visibility`}
        subtitle={company?.websiteUrl || 'AI visibility across answer engines.'}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-2">
              {['Last 30 days', 'Global', 'All platforms'].map((label) => (
                <span
                  key={label}
                  className="px-4 py-2 rounded-full border border-slate-200 bg-white/80 text-xs font-semibold text-slate-600 shadow-sm"
                >
                  {label}
                </span>
              ))}
            </div>
            <Button size="sm" className="bg-slate-900 text-white hover:bg-slate-800" onClick={exportVisibilityCSV}>
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-8">
        {company?.analysisStatus !== 'COMPLETED' && (
          <Card className="border-amber-200 bg-amber-50/80">
            <CardContent className="p-4 text-sm text-amber-700">
              {company?.analysisStatus === 'PROCESSING'
                ? 'Analysis is still running. Visibility metrics will update once processing completes.'
                : 'Analysis is incomplete. Re-analyze the company to refresh visibility data.'}
            </CardContent>
          </Card>
        )}

            {/* Tab Navigation */}
            <div className="flex flex-wrap gap-2 rounded-2xl bg-white/70 border border-slate-200/70 p-2 shadow-sm">
              <button
                onClick={() => setActiveTab('summary')}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'summary'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-white'
                }`}
              >
                Summary
              </button>
              <button
                onClick={() => setActiveTab('detailed')}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  activeTab === 'detailed'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-white'
                }`}
              >
                Detailed Analytics
              </button>
            </div>

            {/* Summary Tab Content — Spec-Aligned 5 Sections */}
            {activeTab === 'summary' && summaryData && (
              <section className="space-y-8">

                {/* ━━━ SECTION 1: AI Visibility Score (Top of Page) ━━━ */}
                <Card className="border-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white shadow-xl overflow-hidden relative">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/10 via-transparent to-transparent" />
                  <CardContent className="p-8 relative">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">AI Visibility Score</span>
                          <span className="text-xs text-slate-400">Brand-agnostic prompts only</span>
                        </div>
                        <div className="flex items-baseline gap-4">
                          <span className="text-7xl font-bold tracking-tight">
                            {summaryData.discoveryVisibilityScore ?? summaryData.weightedVisibilityScore}
                          </span>
                          <span className="text-2xl text-slate-400 font-light">/100</span>
                        </div>
                        <div className="flex items-center gap-3">
                          {/* Stability Badge */}
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                            summaryData.stabilityLabel === 'High'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : summaryData.stabilityLabel === 'Medium'
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}>
                            {summaryData.stabilityLabel || 'Low'} stability
                          </span>
                          {/* Trend Indicator */}
                          <span className={`text-sm font-semibold ${
                            trendDirection === 'up' ? 'text-emerald-400' : trendDirection === 'down' ? 'text-rose-400' : 'text-slate-400'
                          }`}>
                            {trendDelta === null ? '' : `${trendDelta > 0 ? '+' : ''}${trendDelta.toFixed(1)}%`}
                            {trendDirection === 'up' ? ' improving' : trendDirection === 'down' ? ' declining' : ''}
                          </span>
                        </div>
                        <p className="text-sm text-slate-400">
                          &ldquo;If someone doesn&apos;t know you, will AI recommend you?&rdquo; &mdash; {summaryData.totalSimulations} simulations, {summaryData.periodDays} days
                        </p>
                      </div>

                      {/* Presence breakdown */}
                      <div className="grid grid-cols-4 gap-3">
                        <div className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-4 text-center min-w-[80px]">
                          <p className="text-3xl font-bold text-emerald-400">{summaryData.presenceBreakdown.primary}</p>
                          <p className="text-xs text-slate-400 mt-1">Primary</p>
                        </div>
                        <div className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-4 text-center min-w-[80px]">
                          <p className="text-3xl font-bold text-sky-400">{summaryData.presenceBreakdown.secondary}</p>
                          <p className="text-xs text-slate-400 mt-1">Secondary</p>
                        </div>
                        <div className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-4 text-center min-w-[80px]">
                          <p className="text-3xl font-bold text-amber-400">{summaryData.presenceBreakdown.mention}</p>
                          <p className="text-xs text-slate-400 mt-1">Mention</p>
                        </div>
                        <div className="rounded-xl bg-white/5 border border-white/10 backdrop-blur p-4 text-center min-w-[80px]">
                          <p className="text-3xl font-bold text-slate-500">{summaryData.presenceBreakdown.absent}</p>
                          <p className="text-xs text-slate-400 mt-1">Absent</p>
                        </div>
                      </div>
                    </div>

                    {/* Spark trend line */}
                    {trendValues.length > 1 && (
                      <div className="mt-6 h-16 rounded-xl bg-white/5 border border-white/10 p-3">
                        <Sparkline values={trendValues} />
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Key metrics row */}
                <div className="grid gap-4 md:grid-cols-4">
                  {[
                    { label: 'Share of Voice', value: `${summaryData.legacyShareOfVoice}%`, icon: '📊' },
                    { label: 'Company Mentions', value: summaryData.companyMentions, icon: '💬' },
                    { label: 'First Positions', value: summaryData.firstPositions, icon: '🏆' },
                    { label: 'First Position Rate', value: `${summaryData.firstPositionRate}%`, icon: '🎯' },
                  ].map((metric) => (
                    <Card key={metric.label} className="border-slate-200/60 bg-white shadow-sm hover:shadow-md transition-shadow">
                      <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs uppercase tracking-wide text-slate-400 font-medium">{metric.label}</p>
                          <span className="text-lg">{metric.icon}</span>
                        </div>
                        <p className="text-3xl font-bold text-slate-900 mt-2">{metric.value}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {/* ━━━ SECTION 2: Who AI Prefers Instead (Competitors) ━━━ */}
                <Card className="border-slate-200/60 bg-white shadow-sm">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">Who AI Prefers Instead</h2>
                        <p className="text-sm text-slate-500 mt-1">These are the competitors AI believes are relevant &mdash; not your assumed competitors.</p>
                      </div>
                      <Link href={`/companies/${companyId}/competitors`}>
                        <Button variant="outline" size="sm" className="border-slate-200 text-slate-600 hover:bg-slate-50">
                          View All Competitors
                        </Button>
                      </Link>
                    </div>
                    {summaryData.topCompetitors.length === 0 ? (
                      <div className="text-center py-8">
                        <p className="text-sm text-slate-400">No competitor data yet. Run simulations to discover who AI recommends.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {summaryData.topCompetitors.slice(0, 5).map((comp: any, idx: number) => {
                          const maxSOV = summaryData.topCompetitors[0]?.shareOfVoice || 1
                          const barWidth = Math.max(5, (comp.shareOfVoice / maxSOV) * 100)
                          return (
                            <div key={comp.name} className="group relative flex items-center gap-4 p-4 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition-colors">
                              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-200/80 text-sm font-bold text-slate-500">
                                {idx + 1}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between mb-2">
                                  <span className="text-sm font-semibold text-slate-800">{comp.name}</span>
                                  <span className="text-sm font-bold text-slate-900">{comp.shareOfVoice.toFixed(1)}%</span>
                                </div>
                                <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-700"
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                                  <span>{comp.mentions} mentions</span>
                                  <span>{comp.firstPositions} first positions</span>
                                  <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 font-medium">{comp.presenceScore} presence</span>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* ━━━ SECTION 3: Trust & Comparison Insights ━━━ */}
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Trust View */}
                  <Card className="border-slate-200/60 bg-white shadow-sm">
                    <CardContent className="p-6">
                      <h2 className="text-lg font-bold text-slate-900">Trust Framing</h2>
                      <p className="text-sm text-slate-500 mt-1 mb-6">When AI talks about you, does it trust you or raise doubts?</p>
                      {(() => {
                        const trust = summaryData.trustFraming || { positive: 0, neutral: 0, negative: 0, total: 0 }
                        const total = trust.total || 1
                        return (
                          <div className="space-y-4">
                            <div className="flex items-center gap-3">
                              <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex">
                                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(trust.positive / total) * 100}%` }} />
                                <div className="h-full bg-slate-300 transition-all" style={{ width: `${(trust.neutral / total) * 100}%` }} />
                                <div className="h-full bg-rose-500 transition-all" style={{ width: `${(trust.negative / total) * 100}%` }} />
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                              <div className="text-center p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                                <p className="text-2xl font-bold text-emerald-700">{trust.positive}</p>
                                <p className="text-xs text-emerald-600 mt-1">Positive</p>
                              </div>
                              <div className="text-center p-3 rounded-xl bg-slate-50 border border-slate-200">
                                <p className="text-2xl font-bold text-slate-600">{trust.neutral}</p>
                                <p className="text-xs text-slate-500 mt-1">Neutral</p>
                              </div>
                              <div className="text-center p-3 rounded-xl bg-rose-50 border border-rose-100">
                                <p className="text-2xl font-bold text-rose-700">{trust.negative}</p>
                                <p className="text-xs text-rose-600 mt-1">Negative</p>
                              </div>
                            </div>
                            <p className="text-xs text-slate-400 mt-2">
                              Based on {trust.total} brand-aware simulations where your name was in the prompt.
                            </p>
                          </div>
                        )
                      })()}
                    </CardContent>
                  </Card>

                  {/* Comparison View */}
                  <Card className="border-slate-200/60 bg-white shadow-sm">
                    <CardContent className="p-6">
                      <h2 className="text-lg font-bold text-slate-900">Comparison Outcomes</h2>
                      <p className="text-sm text-slate-500 mt-1 mb-6">When AI compares options, do you win or lose?</p>
                      {(() => {
                        const comp = summaryData.comparisonOutcomes || { wins: 0, losses: 0, ties: 0, total: 0 }
                        const total = comp.total || 1
                        return (
                          <div className="space-y-4">
                            <div className="flex items-center gap-3">
                              <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex">
                                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(comp.wins / total) * 100}%` }} />
                                <div className="h-full bg-amber-400 transition-all" style={{ width: `${(comp.ties / total) * 100}%` }} />
                                <div className="h-full bg-rose-500 transition-all" style={{ width: `${(comp.losses / total) * 100}%` }} />
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                              <div className="text-center p-3 rounded-xl bg-emerald-50 border border-emerald-100">
                                <p className="text-2xl font-bold text-emerald-700">{comp.wins}</p>
                                <p className="text-xs text-emerald-600 mt-1">Wins</p>
                              </div>
                              <div className="text-center p-3 rounded-xl bg-amber-50 border border-amber-100">
                                <p className="text-2xl font-bold text-amber-700">{comp.ties}</p>
                                <p className="text-xs text-amber-600 mt-1">Ties</p>
                              </div>
                              <div className="text-center p-3 rounded-xl bg-rose-50 border border-rose-100">
                                <p className="text-2xl font-bold text-rose-700">{comp.losses}</p>
                                <p className="text-xs text-rose-600 mt-1">Losses</p>
                              </div>
                            </div>
                            <p className="text-xs text-slate-400 mt-2">
                              Based on {comp.total} comparison-bucket simulations.
                            </p>
                          </div>
                        )
                      })()}
                    </CardContent>
                  </Card>
                </div>

                {/* ━━━ SECTION 4: Source & Influence Map ━━━ */}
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
                    {citationOverlapSummary ? (
                      <div className="grid gap-6 lg:grid-cols-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-700 mb-3">Top source overlaps</h3>
                          {citationOverlapSummary.topPairs.length > 0 ? (
                            <div className="space-y-2">
                              {citationOverlapSummary.topPairs.map((pair: any, i: number) => (
                                <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                                  <span className="text-sm text-slate-700">{pair.companyA} & {pair.companyB}</span>
                                  <span className="text-sm font-semibold text-indigo-600">{pair.overlapCount ?? pair.overlap} shared</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-slate-400">No overlap data yet.</p>
                          )}
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-slate-700 mb-3">Platform citation drift</h3>
                          {citationOverlapSummary.drift.length > 0 ? (
                            <div className="space-y-2">
                              {citationOverlapSummary.drift.map((item: any, i: number) => (
                                <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-100">
                                  <span className="text-sm text-slate-700">{item.platform}</span>
                                  <span className={`text-sm font-semibold ${
                                    (item.drift ?? item.change ?? 0) > 0 ? 'text-emerald-600' : (item.drift ?? item.change ?? 0) < 0 ? 'text-rose-600' : 'text-slate-500'
                                  }`}>
                                    {(item.drift ?? item.change ?? 0) > 0 ? '+' : ''}{(item.drift ?? item.change ?? 0).toFixed?.(1) ?? '0'}%
                                  </span>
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

                {/* ━━━ SECTION 5: What To Fix (Action Plan) ━━━ */}
                <Card className="border-slate-200/60 bg-white shadow-sm">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">What To Fix</h2>
                        <p className="text-sm text-slate-500 mt-1">Concrete actions to improve your AI visibility. Each says what, why, and where.</p>
                      </div>
                      <RecommendationsPanel companyId={companyId} />
                    </div>
                    {/* Prompt Performance Preview */}
                    {summaryData.promptResults.length > 0 && (
                      <div className="mt-6 pt-6 border-t border-slate-100">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="text-sm font-semibold text-slate-700">Prompt Performance</h3>
                          <Link href={`/companies/${companyId}/prompts`}>
                            <Button variant="outline" size="sm" className="border-slate-200 text-xs">
                              View All Prompts
                            </Button>
                          </Link>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full">
                            <thead>
                              <tr className="text-xs uppercase tracking-wide text-slate-400 border-b border-slate-200">
                                <th className="text-left py-3 px-2">Prompt</th>
                                <th className="text-right py-3 px-2 w-20">Score</th>
                                <th className="text-right py-3 px-2 w-16">Primary</th>
                                <th className="text-right py-3 px-2 w-16">Secondary</th>
                                <th className="text-right py-3 px-2 w-16">Mention</th>
                                <th className="text-right py-3 px-2 w-16">Absent</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {summaryData.promptResults.slice(0, 5).map((prompt: any) => (
                                <tr
                                  key={prompt.promptId}
                                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                                  onClick={() => setSelectedPromptId(prompt.promptId)}
                                >
                                  <td className="py-3 px-2">
                                    <p className="text-sm text-slate-700 line-clamp-1">{prompt.promptText}</p>
                                    {prompt.topic && <span className="text-xs text-slate-400">{prompt.topic}</span>}
                                  </td>
                                  <td className="py-3 px-2 text-right">
                                    <span className="text-sm font-semibold text-slate-900">{prompt.visibilityScore}</span>
                                  </td>
                                  <td className="py-3 px-2 text-right"><span className="text-sm text-emerald-600">{prompt.primaryCount}</span></td>
                                  <td className="py-3 px-2 text-right"><span className="text-sm text-sky-600">{prompt.secondaryCount}</span></td>
                                  <td className="py-3 px-2 text-right"><span className="text-sm text-amber-600">{prompt.mentionCount}</span></td>
                                  <td className="py-3 px-2 text-right"><span className="text-sm text-slate-400">{prompt.absentCount}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </section>
            )}

            {/* No Summary Data Fallback */}
            {activeTab === 'summary' && !summaryData && (
              <Card className="border-slate-200 bg-white">
                <CardContent className="p-12 text-center">
                  <p className="text-slate-500">No summary data available yet. Run simulations to see weighted visibility scores.</p>
                </CardContent>
              </Card>
            )}

            {/* Detailed Analytics Tab */}
            {activeTab === 'detailed' && (
            <>
            <section className="space-y-6">
              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <p className="text-sm text-slate-500">Visibility score</p>
                      <div className="flex items-center gap-3 mt-2">
                        <div className="text-4xl font-semibold">{visibilityScore}</div>
                        <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                          {visibilityStatus}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-2">Share of voice across AI answers.</p>
                    </div>
                    <div className="text-left lg:text-right">
                      <div className={`text-sm font-semibold ${
                        trendDirection === 'down'
                          ? 'text-rose-600'
                          : trendDirection === 'up'
                            ? 'text-emerald-600'
                            : 'text-slate-500'
                      }`}>
                        {trendDelta === null ? '—' : `${trendDelta > 0 ? '+' : ''}${trendDelta.toFixed(1)}%`}
                      </div>
                      <div className="text-xs text-slate-400">vs previous 7 days</div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4">
                    <MetricTile label="Share of voice" value={sovMetrics ? formatPercentage(sovMetrics.shareOfVoice) : '0%'} />
                    <MetricTile label="First-position wins" value={sovMetrics ? String(sovMetrics.firstPositions ?? 0) : '0'} />
                    <MetricTile label="Avg. position" value={avgPosition} />
                  </div>

                  <div>
                    <div className="text-xs uppercase tracking-[0.25em] text-slate-400">What this means</div>
                    <div className="grid md:grid-cols-3 gap-4 mt-3">
                      <InsightTile
                        label="Momentum"
                        value={
                          trendDelta === null
                            ? 'No trend yet'
                            : `${trendDirection === 'down' ? 'Down' : trendDirection === 'up' ? 'Up' : 'Flat'} ${
                                trendDelta > 0 ? '+' : ''
                              }${trendDelta.toFixed(1)}%`
                        }
                        description="vs last period"
                        tone={trendDirection === 'down' ? 'negative' : trendDirection === 'up' ? 'positive' : 'neutral'}
                      />
                      <InsightTile
                        label="Competitive rank"
                        value={companyRank.rank ? `#${companyRank.rank} of ${companyRank.total}` : '—'}
                        description="among direct competitors"
                        tone="neutral"
                      />
                      <InsightTile
                        label="Topic strength"
                        value={topicStrength.label}
                        description={topicStrength.score ? `${topicStrength.score.toFixed(0)} avg visibility` : 'No topic data yet'}
                        tone={
                          topicStrength.label === 'Low'
                            ? 'negative'
                            : topicStrength.label === '—'
                              ? 'neutral'
                              : 'positive'
                        }
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </section>

            <section className="space-y-6">
              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">Movement over time</h2>
                      <p className="text-sm text-slate-500">Visibility momentum across the last 30 days.</p>
                    </div>
                    <div className="text-right">
                      <div className={`text-sm font-semibold ${
                        trendDirection === 'down'
                          ? 'text-rose-600'
                          : trendDirection === 'up'
                            ? 'text-emerald-600'
                            : 'text-slate-500'
                      }`}>
                        {trendDelta === null ? '—' : `${trendDelta > 0 ? '+' : ''}${trendDelta.toFixed(1)}%`}
                      </div>
                      <div className="text-xs text-slate-400">vs previous 7 days</div>
                    </div>
                  </div>

                  <div className="h-32 rounded-xl border border-slate-200/70 bg-white p-4">
                    {trendValues.length > 1 ? (
                      <Sparkline values={trendValues} />
                    ) : (
                      <div className="h-full rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                        No trend data yet
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-slate-500">
                    {trendDelta === null
                      ? 'Run more simulations to unlock week-over-week momentum insights.'
                      : `Visibility is trending ${
                          trendDirection === 'down'
                            ? 'down'
                            : trendDirection === 'up'
                              ? 'up'
                              : 'flat'
                        } ${trendDelta > 0 ? '+' : ''}${trendDelta.toFixed(1)}% vs the prior period.`}
                  </p>
                </CardContent>
              </Card>
            </section>

            <section className="grid gap-6 lg:grid-cols-2">
              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold">Alerts & shifts</h2>
                    <p className="text-sm text-slate-500">Notable changes from the last period.</p>
                  </div>
                  {alerts.length === 0 ? (
                    <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-4">
                      No major shifts detected this week.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {alerts.slice(0, 4).map((alert, index) => (
                        <div
                          key={`${alert.type}-${index}`}
                          className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/80 p-3"
                        >
                          <div>
                            <div className="text-sm font-semibold text-slate-900">{alert.message}</div>
                            <div className="text-xs text-slate-500 mt-1">Signal: {alert.type.replace(/_/g, ' ')}</div>
                          </div>
                          <span
                            className={`px-2 py-1 rounded-full text-xs ${
                              alert.severity === 'high'
                                ? 'bg-rose-100 text-rose-700'
                                : alert.severity === 'medium'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {alert.severity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold">Competitive positioning</h2>
                    <p className="text-sm text-slate-500">Context for where you win and where you’re vulnerable.</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <PositioningTile
                      label="Closest competitor"
                      value={competitiveHighlights.closest?.name || '—'}
                      description={
                        competitiveHighlights.closest && typeof sovMetrics?.shareOfVoice === 'number'
                          ? `Within ${Math.abs((competitiveHighlights.closest.shareOfVoice ?? 0) - sovMetrics.shareOfVoice).toFixed(1)} SOV`
                          : 'Compare share of voice for closest peer'
                      }
                    />
                    <PositioningTile
                      label="Emerging competitor"
                      value={competitiveHighlights.emerging?.name || '—'}
                      description={
                        typeof competitiveHighlights.emerging?.delta?.shareOfVoice === 'number'
                          ? `+${competitiveHighlights.emerging.delta.shareOfVoice.toFixed(1)} SOV vs last week`
                          : 'No emerging competitor detected'
                      }
                    />
                    <PositioningTile
                      label="Dead-zone competitors"
                      value={`${competitiveHighlights.deadZoneCount}`}
                      description="0 mentions in the last 7 days"
                    />
                    <PositioningTile
                      label="Platform wins"
                      value={platformWins.length > 0 ? platformWins.map((item: any) => item.platform).join(', ') : '—'}
                      description="Platforms where you rank #1"
                    />
                  </div>
                  <div className="text-sm text-slate-500">
                    Topic wins: {topicWins.length > 0 ? topicWins.map((item: any) => item.topic).join(', ') : 'No standout topics yet.'}
                  </div>
                </CardContent>
              </Card>
            </section>

            <section className="space-y-6">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Competitive landscape</h2>
                  <p className="text-sm text-slate-500">Who is winning visibility and by how much.</p>
                </div>
                <Link href={`/companies/${companyId}/competitors`} className="text-xs text-slate-500 hover:text-slate-700">
                  View full competitor page
                </Link>
              </div>

              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold">Competitor leaderboard</h3>
                      <p className="text-sm text-slate-500">Rank changes and first-position wins vs last week.</p>
                    </div>
                  </div>

                  {competitorLeaderboardRows.length === 0 ? (
                    <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
                      Run simulations to populate competitor rankings.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <div className="min-w-[720px]">
                        <div className="grid grid-cols-[0.6fr_2fr_1fr_1fr_1fr_1fr] text-xs uppercase tracking-wide text-slate-400 pb-2 border-b border-slate-200">
                          <span>Rank</span>
                          <span>Brand</span>
                          <span>Share of voice</span>
                          <span>Mentions</span>
                          <span>First wins</span>
                          <span>Movement</span>
                        </div>
                        <div className="divide-y divide-slate-100">
                          {competitorLeaderboardRows.map(row => {
                            const deltaMentions = typeof row.deltaMentions === 'number'
                              ? `${row.deltaMentions > 0 ? '+' : ''}${row.deltaMentions}`
                              : '—'
                            const rankChange = typeof row.rankChange === 'number'
                              ? `${row.rankChange > 0 ? '↑' : row.rankChange < 0 ? '↓' : '→'}${Math.abs(row.rankChange)}`
                              : '—'
                            return (
                              <div key={row.name} className="grid grid-cols-[0.6fr_2fr_1fr_1fr_1fr_1fr] items-center py-3 text-sm">
                                <span className="font-medium text-slate-700">#{row.rank}</span>
                                <span className="text-slate-700">{row.name}</span>
                                <div className="text-slate-700">
                                  {row.shareOfVoice.toFixed(1)}%
                                  <span
                                    className={`ml-2 text-xs ${
                                      typeof row.deltaShareOfVoice === 'number'
                                        ? row.deltaShareOfVoice >= 0
                                          ? 'text-emerald-600'
                                          : 'text-rose-500'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {typeof row.deltaShareOfVoice === 'number'
                                      ? `${row.deltaShareOfVoice > 0 ? '+' : ''}${row.deltaShareOfVoice.toFixed(1)}%`
                                      : '—'}
                                  </span>
                                </div>
                                <div className="text-slate-600">
                                  {row.mentions}
                                  <span
                                    className={`ml-2 text-xs ${
                                      typeof row.deltaMentions === 'number'
                                        ? row.deltaMentions >= 0
                                          ? 'text-emerald-600'
                                          : 'text-rose-500'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {deltaMentions}
                                  </span>
                                </div>
                                <span className="text-slate-600">{row.firstPositions}</span>
                                <span className={`text-sm ${row.rankChange > 0 ? 'text-emerald-600' : row.rankChange < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                                  {rankChange}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">Market view heatmap</h2>
                      <p className="text-sm text-slate-500">Competitive visibility across answer engines.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {marketMetricOptions.map(option => (
                        <button
                          key={option.id}
                          onClick={() => setMarketMetric(option.id)}
                          className={`px-3 py-1 rounded-full text-sm border ${
                            marketMetric === option.id
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {marketPlatforms.length === 0 || marketCompanies.length === 0 ? (
                    <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
                      Run simulations to populate the market view heatmap.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <div
                        className="grid gap-2 text-sm"
                        style={{ gridTemplateColumns: `minmax(180px, 2fr) repeat(${marketPlatforms.length}, minmax(150px, 1fr))` }}
                      >
                        <div className="text-xs uppercase tracking-wide text-slate-400">Company</div>
                        {marketPlatforms.map((platform: string) => (
                          <div key={platform} className="text-xs uppercase tracking-wide text-slate-400">
                            {platform}
                          </div>
                        ))}

                        {marketCompanies.map((companyName: string) => (
                          <div key={companyName} className="contents">
                            <div className="flex items-center gap-2 font-medium text-slate-700">
                              <span className={`h-2.5 w-2.5 rounded-full ${companyName === company?.name ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                              <span>{companyName}</span>
                            </div>
                            {marketPlatforms.map((platform: string) => {
                              const cell = marketCellMap.get(`${companyName}::${platform}`)
                              const intensity = getMarketIntensity(cell)
                              const deltaKey = marketMetric === 'averagePosition' ? 'averagePosition' : marketMetric
                              const deltaValue = typeof cell?.delta?.[deltaKey] === 'number' ? cell.delta[deltaKey] : null
                              const deltaLabel = deltaValue === null
                                ? null
                                : `${deltaValue > 0 ? '+' : ''}${deltaValue.toFixed(1)}`
                              const deltaPositive = marketMetric === 'averagePosition'
                                ? deltaValue !== null && deltaValue < 0
                                : deltaValue !== null && deltaValue > 0

                              return (
                                <div
                                  key={`${companyName}-${platform}`}
                                  className="rounded-lg border border-slate-200 p-3 space-y-1"
                                  style={{ backgroundColor: `rgba(16, 185, 129, ${0.08 + intensity * 0.55})` }}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-sm font-semibold text-slate-900">
                                      {formatMarketValue(cell)}
                                    </span>
                                    {cell?.visibilityRank ? (
                                      <span className="text-xs text-slate-500">#{cell.visibilityRank}</span>
                                    ) : (
                                      <span className="text-xs text-slate-400">—</span>
                                    )}
                                  </div>
                                  <div className="flex items-center justify-between text-xs text-slate-500">
                                    <span>{cell?.mentions ?? 0} mentions</span>
                                    {deltaLabel ? (
                                      <span className={deltaPositive ? 'text-emerald-600' : 'text-rose-500'}>
                                        {deltaLabel}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="space-y-6">
            <Card className="border-slate-200/80 bg-white/95">
              <CardContent className="p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-semibold">Engine comparison snapshots</h2>
                    <p className="text-sm text-slate-500">Strengths, weaknesses, and source preferences by platform.</p>
                  </div>
                </div>
                {engineSnapshots.length === 0 ? (
                  <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
                    Run simulations to populate engine snapshots.
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-3">
                    {engineSnapshots.map(snapshot => {
                      const deltaShare = typeof snapshot.delta?.shareOfVoice === 'number' ? snapshot.delta.shareOfVoice : null
                      const deltaSentiment = typeof snapshot.delta?.sentimentScore === 'number' ? snapshot.delta.sentimentScore : null
                      const deltaCitation = typeof snapshot.delta?.citationShare === 'number' ? snapshot.delta.citationShare : null
                      const deltaAvg = typeof snapshot.delta?.avgPosition === 'number' ? snapshot.delta.avgPosition : null
                      const performance = snapshot.shareOfVoice >= engineSnapshotAverage + 5
                        ? 'Overperform'
                        : snapshot.shareOfVoice <= engineSnapshotAverage - 5
                          ? 'Underperform'
                          : 'On par'
                      return (
                        <div key={snapshot.platform} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <PlatformIcon platform={snapshot.platform} />
                              <span className="text-sm font-semibold text-slate-700">{snapshot.platform}</span>
                            </div>
                            <span className={`px-2 py-1 rounded-full text-xs ${
                              performance === 'Overperform'
                                ? 'bg-emerald-100 text-emerald-700'
                                : performance === 'Underperform'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-100 text-slate-600'
                            }`}>
                              {performance}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">SOV</div>
                              <div className="text-sm font-semibold text-slate-800">{snapshot.shareOfVoice.toFixed(1)}%</div>
                              <div className={`text-[10px] ${
                                deltaShare === null ? 'text-slate-400' : deltaShare >= 0 ? 'text-emerald-600' : 'text-rose-500'
                              }`}>
                                {deltaShare === null ? '—' : `${deltaShare > 0 ? '+' : ''}${deltaShare.toFixed(1)}%`}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Sentiment</div>
                              <div className="text-sm font-semibold text-slate-800">{snapshot.sentimentScore.toFixed(1)}%</div>
                              <div className={`text-[10px] ${
                                deltaSentiment === null ? 'text-slate-400' : deltaSentiment >= 0 ? 'text-emerald-600' : 'text-rose-500'
                              }`}>
                                {deltaSentiment === null ? '—' : `${deltaSentiment > 0 ? '+' : ''}${deltaSentiment.toFixed(1)}%`}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Citations</div>
                              <div className="text-sm font-semibold text-slate-800">{snapshot.citationShare.toFixed(1)}%</div>
                              <div className={`text-[10px] ${
                                deltaCitation === null ? 'text-slate-400' : deltaCitation >= 0 ? 'text-emerald-600' : 'text-rose-500'
                              }`}>
                                {deltaCitation === null ? '—' : `${deltaCitation > 0 ? '+' : ''}${deltaCitation.toFixed(1)}%`}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Avg pos</div>
                              <div className="text-sm font-semibold text-slate-800">{snapshot.avgPosition ?? '—'}</div>
                              <div className={`text-[10px] ${
                                deltaAvg === null
                                  ? 'text-slate-400'
                                  : deltaAvg <= 0
                                    ? 'text-emerald-600'
                                    : 'text-rose-500'
                              }`}>
                                {deltaAvg === null ? '—' : deltaAvg > 0 ? `+${deltaAvg.toFixed(1)}` : deltaAvg.toFixed(1)}
                              </div>
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400 mb-2">Top sources</div>
                            {snapshot.topDomains?.length ? (
                              <div className="flex flex-wrap gap-2">
                                {snapshot.topDomains.slice(0, 2).map((domain: any) => (
                                  <span key={domain.domain} className="px-2 py-1 rounded-full bg-slate-100 text-xs text-slate-600">
                                    {domain.domain}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <div className="text-xs text-slate-400">No citations yet</div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold">Brand-relevant prompts</h2>
                    <p className="text-sm text-slate-500">Prompts where you or competitors are mentioned.</p>
                  </div>
                  {relevantPrompts.length === 0 ? (
                    <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-4">
                      No relevant prompts captured yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {relevantPrompts.slice(0, 6).map(prompt => (
                        <div key={prompt.id} className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <div className="flex items-center gap-2">
                              <PlatformIcon platform={prompt.platform} />
                              <span>{prompt.platform}</span>
                            </div>
                            <span>{new Date(prompt.createdAt).toLocaleDateString()}</span>
                          </div>
                          <div className="mt-2 text-sm font-medium text-slate-800 line-clamp-2">
                            {prompt.promptText || 'Untitled prompt'}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2 text-xs">
                            <span className={`px-2 py-1 rounded-full ${
                              prompt.presenceQuality === 'PRIMARY' ? 'bg-emerald-100 text-emerald-700' :
                              prompt.presenceQuality === 'SECONDARY' ? 'bg-blue-100 text-blue-700' :
                              prompt.presenceQuality === 'MENTION' ? 'bg-amber-100 text-amber-700' :
                              'bg-slate-100 text-slate-500'
                            }`}>
                              {prompt.presenceQuality === 'PRIMARY' ? 'Top Pick' :
                               prompt.presenceQuality === 'SECONDARY' ? 'Recommended' :
                               prompt.presenceQuality === 'MENTION' ? 'Weak Mention' :
                               'Not Found'}
                            </span>
                            {Array.isArray(prompt.competitorMentions) && prompt.competitorMentions.length > 0 && (
                              <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-700">
                                Competitors: {prompt.competitorMentions.slice(0, 2).join(', ')}
                              </span>
                            )}
                            {prompt.topic && (
                              <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-600">
                                {prompt.topic}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-4">
                  <div>
                    <h2 className="text-lg font-semibold">Citation overlap & drift</h2>
                    <p className="text-sm text-slate-500">Where sources overlap and how fast they change.</p>
                  </div>
                  {!citationOverlapSummary ? (
                    <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-4">
                      Run simulations to populate citation overlap insights.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-2">Top overlap pairs</div>
                        {citationOverlapSummary.topPairs.length === 0 ? (
                          <div className="text-xs text-slate-400">Not enough citation overlap yet.</div>
                        ) : (
                          <div className="space-y-2 text-sm text-slate-600">
                            {citationOverlapSummary.topPairs.map((pair: any) => (
                              <div key={`${pair.platformA}-${pair.platformB}`} className="flex items-center justify-between">
                                <span>{pair.platformA} + {pair.platformB}</span>
                                <span className="font-semibold text-slate-900">{pair.overlapPercent}% shared</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mb-2">Source drift</div>
                        {citationOverlapSummary.drift.length === 0 ? (
                          <div className="text-xs text-slate-400">No drift data yet.</div>
                        ) : (
                          <div className="space-y-2 text-sm text-slate-600">
                            {citationOverlapSummary.drift.map((item: any) => (
                              <div key={item.platform} className="flex items-center justify-between">
                                <span>{item.platform}</span>
                                <span className="font-semibold text-slate-900">{item.driftPercent}% drift</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </section>

          <section className="space-y-6">
            <Card className="border-slate-200/80 bg-white/95">
              <CardContent className="p-6 space-y-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                      <h2 className="text-lg font-semibold">Topic intelligence</h2>
                      <p className="text-sm text-slate-500">Where you lead, lag, and should monitor next.</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      onClick={() => document.getElementById('topic-settings')?.scrollIntoView({ behavior: 'smooth' })}
                    >
                      Manage topics
                    </Button>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <TopicBucket
                      title="Top drivers"
                      tone="positive"
                      items={topicInsights.drivers}
                      badge="Driver"
                    />
                    <TopicBucket
                      title="Blind spots"
                      tone="negative"
                      items={topicInsights.gaps}
                      badge="Invisible"
                    />
                    <TopicBucket
                      title="Topics to monitor"
                      tone="neutral"
                      items={topicInsights.monitor}
                      badge="Monitor"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-lg font-semibold">Topic leaderboard</h2>
                      <p className="text-sm text-slate-500">Visibility ranking across core prompt clusters.</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      onClick={exportVisibilityCSV}
                    >
                      Export CSV
                    </Button>
                  </div>
                  <div className="overflow-x-auto">
                    <div className="min-w-[640px]">
                      <div className="grid grid-cols-[2fr_1fr_1fr_1fr] text-xs uppercase tracking-wide text-slate-400 pb-2 border-b border-slate-200">
                        <span>Topic</span>
                        <span>Visibility</span>
                        <span>Mentions</span>
                        <span>Avg. position</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {topicRows.slice(0, 6).map((row) => (
                          <div key={row.topic} className="grid grid-cols-[2fr_1fr_1fr_1fr] items-center py-3 text-sm">
                            <span className="font-medium text-slate-700">{row.topic}</span>
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-28 rounded-full bg-slate-100">
                                <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${row.visibility}%` }} />
                              </div>
                              <span className="text-xs text-slate-500">{row.visibility}%</span>
                            </div>
                            <span className="text-slate-500">{row.mentions}</span>
                            <span className="text-slate-500">{row.position}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card id="topic-settings" className="border-slate-200/80 bg-white/95">
                <CardContent className="p-6 space-y-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <h2 className="text-lg font-semibold">Topic cluster settings</h2>
                      <p className="text-sm text-slate-500">Tune the prompt clusters used in visibility tracking.</p>
                    </div>
                    <Button
                      size="sm"
                      className="bg-slate-900 text-white hover:bg-slate-800"
                      onClick={saveTopics}
                      disabled={savingTopics}
                    >
                      {savingTopics ? 'Saving...' : 'Save topics'}
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {topicsDraft.length > 0 ? (
                      topicsDraft.map(topic => (
                        <span
                          key={topic}
                          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-slate-600"
                        >
                          {topic}
                          <button
                            type="button"
                            onClick={() => removeTopic(topic)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            ×
                          </button>
                        </span>
                      ))
                    ) : (
                      <p className="text-sm text-slate-400">No topics added yet. Add your first topic below.</p>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Input
                      className="bg-white border-slate-200"
                      placeholder="Add a topic cluster (e.g., Sustainable construction)"
                      value={newTopic}
                      onChange={(event) => setNewTopic(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          addTopic()
                        }
                      }}
                    />
                    <Button
                      variant="outline"
                      className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      onClick={addTopic}
                    >
                      Add topic
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </section>

            <section className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold">Where to improve next</h2>
                <p className="text-sm text-slate-500">Actionable focus areas based on platform and geo performance.</p>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card className="border-slate-200/80 bg-white/95">
                  <CardContent className="p-6 space-y-4">
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold">Platform performance</h3>
                        <p className="text-sm text-slate-500">Rank and momentum by answer engine.</p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs text-slate-500">
                        {platformHighlights.best && (
                          <span className="px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">
                            Overperform: {platformHighlights.best.platform}
                          </span>
                        )}
                        {platformHighlights.worst && (
                          <span className="px-2 py-1 rounded-full bg-rose-100 text-rose-700">
                            Underperform: {platformHighlights.worst.platform}
                          </span>
                        )}
                      </div>
                    </div>

                    {platformRows.length === 0 ? (
                      <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
                        Run simulations to populate platform comparisons.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {platformRows.map(row => (
                          <div key={row.platform} className="rounded-lg border border-slate-200 p-3 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <PlatformIcon platform={row.platform} />
                              <div>
                                <div className="text-sm font-medium text-slate-700">{row.platform}</div>
                                <div className="text-xs text-slate-500">
                                  Rank {row.rank ? `#${row.rank}` : '—'}
                                </div>
                              </div>
                              <span className={`ml-2 px-2 py-1 rounded-full text-xs ${
                                row.performance === 'Overperform'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : row.performance === 'Underperform'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-slate-100 text-slate-600'
                              }`}>
                                {row.performance}
                              </span>
                            </div>
                            <div className="text-right">
                              <div className="text-sm font-semibold text-slate-900">{row.visibility.toFixed(1)}%</div>
                              <div
                                className={`text-xs ${
                                  typeof row.delta === 'number'
                                    ? row.delta >= 0
                                      ? 'text-emerald-600'
                                      : 'text-rose-500'
                                    : 'text-slate-400'
                                }`}
                              >
                                {typeof row.delta === 'number'
                                  ? `${row.delta > 0 ? '+' : ''}${row.delta.toFixed(1)}%`
                                  : '—'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-slate-200/80 bg-white/95">
                  <CardContent className="p-6 space-y-4">
                    <div>
                      <h3 className="text-lg font-semibold">Geographic preview</h3>
                      <p className="text-sm text-slate-500">Quick wins and gaps before diving deeper.</p>
                    </div>

                    <div className="space-y-3">
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
                        <div className="text-xs uppercase tracking-wide text-emerald-700">Quick wins</div>
                        <div className="text-sm font-semibold text-slate-800 mt-2">
                          {geoPreview?.quickWins?.length ? geoPreview.quickWins.join(' + ') : 'Run geo analysis to surface wins'}
                        </div>
                        <p className="text-xs text-emerald-700 mt-1">Markets where you rank strongest.</p>
                      </div>
                      <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-4">
                        <div className="text-xs uppercase tracking-wide text-rose-700">Areas of opportunity</div>
                        <div className="text-sm font-semibold text-slate-800 mt-2">
                          {geoPreview?.opportunities?.length ? geoPreview.opportunities.join(' + ') : 'Identify gaps with regional ranking'}
                        </div>
                        <p className="text-xs text-rose-700 mt-1">Where peers still outrank you.</p>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50 w-full"
                      onClick={() => document.getElementById('geo-rankings')?.scrollIntoView({ behavior: 'smooth' })}
                    >
                      Drill into regional leaderboard
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </section>

            <div id="geo-rankings">
              <GeoRankings companyId={companyId} />
            </div>
            </>
            )}

        {/* AI Recommendations */}
        <RecommendationsPanel companyId={companyId} />

        {/* Prompt Detail Slide-out Panel */}
        {selectedPromptId && (
          <PromptDetailPanel
            companyId={companyId}
            promptId={selectedPromptId}
            onClose={() => setSelectedPromptId(null)}
          />
        )}
      </div>
    </AppShell>
  )
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-lg font-semibold mt-1 text-slate-900">{value}</div>
    </div>
  )
}

function PositioningTile({
  label,
  value,
  description,
}: {
  label: string
  value: string
  description: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="text-sm font-semibold text-slate-900 mt-2">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{description}</div>
    </div>
  )
}

function InsightTile({
  label,
  value,
  description,
  tone = 'neutral',
}: {
  label: string
  value: string
  description: string
  tone?: 'positive' | 'negative' | 'neutral'
}) {
  const toneClasses = {
    positive: 'border-emerald-200 bg-emerald-50/70 text-emerald-700',
    negative: 'border-rose-200 bg-rose-50/70 text-rose-700',
    neutral: 'border-slate-200 bg-slate-50 text-slate-600',
  }

  return (
    <div className={`rounded-xl border px-4 py-3 ${toneClasses[tone]}`}>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-lg font-semibold mt-2 text-slate-900">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{description}</div>
    </div>
  )
}

function TopicBucket({
  title,
  tone,
  items,
  badge,
}: {
  title: string
  tone: 'positive' | 'negative' | 'neutral'
  items: Array<{ topic: string; visibility: number; mentions: number }>
  badge: string
}) {
  const toneClasses = {
    positive: 'border-emerald-200 bg-emerald-50/70',
    negative: 'border-rose-200 bg-rose-50/70',
    neutral: 'border-slate-200 bg-slate-50',
  }

  const badgeClasses = {
    positive: 'bg-emerald-100 text-emerald-700',
    negative: 'bg-rose-100 text-rose-700',
    neutral: 'bg-slate-100 text-slate-600',
  }

  return (
    <div className={`rounded-xl border p-4 ${toneClasses[tone]}`}>
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <div className="mt-3 space-y-3">
        {items.length === 0 ? (
          <div className="text-xs text-slate-500">No topic data yet.</div>
        ) : (
          items.map(item => (
            <div key={item.topic} className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-800">{item.topic}</div>
                <div className="text-xs text-slate-500">
                  {item.mentions} mentions | {item.visibility.toFixed(1)}% visibility
                </div>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs ${badgeClasses[tone]}`}>
                {badge}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function Sparkline({ values, invert }: { values: number[]; invert?: boolean }) {
  const width = 160
  const height = 56
  const padding = 6
  const safeValues = values.length > 0 ? values : [0]
  const min = Math.min(...safeValues)
  const max = Math.max(...safeValues)
  const range = max - min || 1

  const points = safeValues.map((value, index) => {
    const x = padding + (index / Math.max(1, safeValues.length - 1)) * (width - padding * 2)
    const normalized = (value - min) / range
    const yValue = invert ? normalized : 1 - normalized
    const y = padding + yValue * (height - padding * 2)
    return { x, y }
  })

  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ')

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full h-full">
      <path d={path} stroke="#0f172a" strokeWidth="2" fill="none" />
    </svg>
  )
}
