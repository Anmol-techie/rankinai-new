'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import api from '@/lib/api'
import type {
  AnalyticsTab,
  AnalyticsData,
  Company,
  SummaryResponse,
  SovMetrics,
  SovHistoryDay,
  Alert,
  CompetitorRow,
  MarketViewResponse,
  EngineSnapshot,
  PlatformTrendsResponse,
  GeoSummaryResponse,
  TopicMetric,
  RelevantPrompt,
  CitationOverlapResponse,
} from '@/lib/analytics-types'

export function useAnalyticsData(companyId: string): AnalyticsData {
  // Overview tier
  const [company, setCompany] = useState<Company | null>(null)
  const [summaryData, setSummaryData] = useState<SummaryResponse | null>(null)
  const [sovMetrics, setSovMetrics] = useState<SovMetrics | null>(null)
  const [sovHistory, setSovHistory] = useState<SovHistoryDay[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])

  // Competitors tier
  const [competitorComparison, setCompetitorComparison] = useState<CompetitorRow[]>([])
  const [marketView, setMarketView] = useState<MarketViewResponse | null>(null)

  // Platforms tier
  const [engineSnapshots, setEngineSnapshots] = useState<EngineSnapshot[]>([])
  const [platformTrends, setPlatformTrends] = useState<PlatformTrendsResponse>({ platforms: [], series: [], periodDays: 30 })
  const [geoSummary, setGeoSummary] = useState<GeoSummaryResponse | null>(null)

  // Topics tier
  const [topicMetrics, setTopicMetrics] = useState<TopicMetric[]>([])
  const [topics, setTopics] = useState<string[]>([])
  const [topicsDraft, setTopicsDraft] = useState<string[]>([])
  const [relevantPrompts, setRelevantPrompts] = useState<RelevantPrompt[]>([])
  const [savingTopics, setSavingTopics] = useState(false)

  // Citations tier
  const [citationOverlap, setCitationOverlap] = useState<CitationOverlapResponse | null>(null)

  // State
  const [loading, setLoading] = useState(true)
  const [tabsLoaded, setTabsLoaded] = useState<Record<AnalyticsTab, boolean>>({
    overview: false,
    competitors: false,
    platforms: false,
    topics: false,
    citations: false,
  })

  const loadingRef = useRef<Record<AnalyticsTab, boolean>>({
    overview: false,
    competitors: false,
    platforms: false,
    topics: false,
    citations: false,
  })

  // Overview loads on mount
  useEffect(() => {
    loadOverview()
  }, [companyId])

  const loadOverview = async () => {
    try {
      const [companyRes, summaryRes, sovRes, historyRes, alertsRes] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/analytics/company/${companyId}/summary?days=30`).catch(() => ({ data: null })),
        api.get(`/analytics/company/${companyId}/sov`),
        api.get(`/analytics/company/${companyId}/sov/history?days=30`),
        api.get(`/analytics/company/${companyId}/alerts?days=7&compareDays=7`).catch(() => ({ data: { alerts: [] } })),
      ])

      setCompany(companyRes.data.company)
      setSummaryData(summaryRes?.data || null)
      setSovMetrics(sovRes.data)
      setSovHistory(historyRes.data.history || [])
      setAlerts(Array.isArray(alertsRes.data?.alerts) ? alertsRes.data.alerts : [])
      setTabsLoaded(prev => ({ ...prev, overview: true }))
    } catch (err) {
      console.error('Failed to load overview:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadCompetitors = async () => {
    if (loadingRef.current.competitors) return
    loadingRef.current.competitors = true
    try {
      const [competitorsRes, marketViewRes] = await Promise.all([
        api.get(`/analytics/company/${companyId}/competitors?days=7&compareDays=7`),
        api.get(`/analytics/company/${companyId}/market-view?days=30`).catch(() => ({ data: { platforms: [], companies: [], cells: [] } })),
      ])
      setCompetitorComparison(competitorsRes.data.comparison || [])
      setMarketView(marketViewRes.data)
      setTabsLoaded(prev => ({ ...prev, competitors: true }))
    } catch (err) {
      console.error('Failed to load competitors:', err)
    }
  }

  const loadPlatforms = async () => {
    if (loadingRef.current.platforms) return
    loadingRef.current.platforms = true
    try {
      const [snapshotsRes, trendsRes, geoRes, marketViewRes] = await Promise.all([
        api.get(`/analytics/company/${companyId}/engine-snapshots?days=30&compareDays=30`).catch(() => ({ data: { snapshots: [] } })),
        api.get(`/analytics/company/${companyId}/platform-trends?days=30`).catch(() => ({ data: { platforms: [], series: [] } })),
        api.get(`/analytics/company/${companyId}/geo-summary`).catch(() => ({ data: null })),
        !marketView ? api.get(`/analytics/company/${companyId}/market-view?days=30`).catch(() => ({ data: { platforms: [], companies: [], cells: [] } })) : null,
      ])
      setEngineSnapshots(Array.isArray(snapshotsRes.data?.snapshots) ? snapshotsRes.data.snapshots : [])
      setPlatformTrends(trendsRes.data)
      setGeoSummary(geoRes?.data || null)
      if (marketViewRes) setMarketView(marketViewRes.data)
      setTabsLoaded(prev => ({ ...prev, platforms: true }))
    } catch (err) {
      console.error('Failed to load platforms:', err)
    }
  }

  const loadTopics = async () => {
    if (loadingRef.current.topics) return
    loadingRef.current.topics = true
    try {
      const [topicMetricsRes, topicsRes, promptsRes] = await Promise.all([
        api.get(`/analytics/company/${companyId}/topics`).catch(() => ({ data: { topics: [] } })),
        api.get(`/companies/${companyId}/topics`).catch(() => ({ data: { topics: [] } })),
        api.get(`/analytics/company/${companyId}/relevant-prompts?days=30&limit=12`).catch(() => ({ data: { prompts: [] } })),
      ])
      setTopicMetrics(Array.isArray(topicMetricsRes.data.topics) ? topicMetricsRes.data.topics : [])
      const loadedTopics = Array.isArray(topicsRes.data.topics) ? topicsRes.data.topics : []
      setTopics(loadedTopics)
      setTopicsDraft(loadedTopics)
      setRelevantPrompts(Array.isArray(promptsRes.data?.prompts) ? promptsRes.data.prompts : [])
      setTabsLoaded(prev => ({ ...prev, topics: true }))
    } catch (err) {
      console.error('Failed to load topics:', err)
    }
  }

  const loadCitations = async () => {
    if (loadingRef.current.citations) return
    loadingRef.current.citations = true
    try {
      const res = await api.get(`/analytics/company/${companyId}/citation-overlap?days=30&compareDays=30`).catch(() => ({ data: null }))
      setCitationOverlap(res?.data || null)
      setTabsLoaded(prev => ({ ...prev, citations: true }))
    } catch (err) {
      console.error('Failed to load citations:', err)
    }
  }

  const loadTab = useCallback((tab: AnalyticsTab) => {
    switch (tab) {
      case 'overview': break // already loaded on mount
      case 'competitors': if (!tabsLoaded.competitors) loadCompetitors(); break
      case 'platforms': if (!tabsLoaded.platforms) loadPlatforms(); break
      case 'topics': if (!tabsLoaded.topics) loadTopics(); break
      case 'citations': if (!tabsLoaded.citations) loadCitations(); break
    }
  }, [tabsLoaded, companyId])

  const saveTopics = async () => {
    setSavingTopics(true)
    try {
      const response = await api.put(`/companies/${companyId}/topics`, { topics: topicsDraft })
      const savedTopics = Array.isArray(response.data.topics) ? response.data.topics : []
      setTopics(savedTopics)
      setTopicsDraft(savedTopics)
    } catch (err) {
      console.error('Failed to save topics:', err)
    } finally {
      setSavingTopics(false)
    }
  }

  return {
    company,
    summaryData,
    sovMetrics,
    sovHistory,
    alerts,
    competitorComparison,
    marketView,
    engineSnapshots,
    platformTrends,
    geoSummary,
    topicMetrics,
    topics,
    topicsDraft,
    relevantPrompts,
    citationOverlap,
    loading,
    tabsLoaded,
    setTopicsDraft,
    saveTopics,
    savingTopics,
    loadTab,
  }
}
