// TypeScript interfaces for analytics API responses

export interface Company {
  id: string
  name: string
  websiteUrl?: string
  logoUrl?: string | null
  analysisStatus?: string
}

export interface TrustSentiment {
  positive: number
  neutral: number
  negative: number
  total: number
  score: number
}

export interface SovMetrics {
  shareOfVoice: number
  firstPositionRate: number
  totalSimulations: number
  companyMentions: number
  firstPositions: number
  periodDays: number
  averageRank: number | null
  shareOfVoiceAI: number
  trustSentiment: TrustSentiment
}

export interface SovHistoryDay {
  date: string
  shareOfVoice: number
  firstPositionRate: number
  totalSimulations: number
}

export interface CompetitorDelta {
  mentions: number
  firstPositions: number
  shareOfVoice: number
  rankChange: number
}

export interface CompetitorRow {
  name: string
  mentions: number
  firstPositions: number
  totalSimulations: number
  shareOfVoice: number
  avgPosition: number | null
  rank: number
  previous: {
    mentions: number
    firstPositions: number
    totalSimulations: number
    shareOfVoice: number
    avgPosition: number | null
    rank: number
  } | null
  delta: CompetitorDelta | null
}

export interface CompetitorsResponse {
  comparison: CompetitorRow[]
  totalSimulations: number
  periodDays: number
  comparePeriodDays: number | null
}

export interface TopicMetric {
  topic: string
  totalPrompts: number
  totalSimulations: number
  mentions: number
  mentionRate: number
  visibility: number
  avgPosition: number | null
  platforms: string[]
}

export interface MarketViewCell {
  platform: string
  company: string
  visibilityScore: number
  shareOfVoice: number
  averagePosition: number | null
  visibilityRank: number
  shareOfVoiceRank: number
  mentions: number
  totalSimulations: number
  delta: {
    visibilityScore: number | null
    shareOfVoice: number | null
    averagePosition: number | null
  }
}

export interface MarketViewResponse {
  platforms: string[]
  companies: string[]
  cells: MarketViewCell[]
  periodDays: number
}

export interface PlatformTrendPoint {
  date: string
  platform: string
  visibilityScore: number
  shareOfVoice: number
  averagePosition: number | null
  sentimentScore: number
  citationShare: number
}

export interface PlatformTrendsResponse {
  platforms: string[]
  series: PlatformTrendPoint[]
  periodDays: number
}

export interface EngineSnapshotDelta {
  shareOfVoice: number
  sentimentScore: number
  avgPosition: number | null
  citationShare: number
}

export interface EngineSnapshot {
  platform: string
  shareOfVoice: number
  avgPosition: number | null
  firstPositionRate: number
  sentimentScore: number
  citationShare: number
  topDomains: Array<{ domain: string; count: number }>
  delta: EngineSnapshotDelta
}

export interface EngineSnapshotsResponse {
  periodDays: number
  comparePeriodDays: number
  snapshots: EngineSnapshot[]
}

export interface CitationOverlapPair {
  platformA: string
  platformB: string
  overlapPercent: number
  sharedCount: number
  totalUnique: number
}

export interface CitationDrift {
  platform: string
  overlapPercent: number
  driftPercent: number
  currentCount: number
  previousCount: number
}

export interface CitationOverlapResponse {
  periodDays: number
  comparePeriodDays: number
  platforms: string[]
  platformDrift: CitationDrift[]
  overlapMatrix: CitationOverlapPair[]
}

export interface Alert {
  type: string
  severity: 'high' | 'medium' | 'low'
  message: string
  delta: number
}

export interface AlertsResponse {
  periodDays: number
  comparePeriodDays: number
  alerts: Alert[]
}

export interface PresenceBreakdown {
  primary: number
  secondary: number
  mention: number
  absent: number
}

export interface TrustFraming {
  positive: number
  neutral: number
  negative: number
  total: number
}

export interface ComparisonOutcomes {
  wins: number
  losses: number
  ties: number
  total: number
}

export interface TopCompetitor {
  name: string
  mentions: number
  firstPositions: number
  shareOfVoice: number
  presenceScore: number
}

export interface PromptResult {
  promptId: string
  promptText: string
  topic: string | null
  category: string | null
  intent: string | null
  totalRuns: number
  mentions: number
  primaryCount: number
  secondaryCount: number
  mentionCount: number
  absentCount: number
  avgPosition: number | null
  visibilityScore: number
  mentionRate: number
}

export interface SummaryResponse {
  company: { id: string; name: string }
  periodDays: number
  totalSimulations: number
  discoveryVisibilityScore: number
  stabilityLabel: string
  stabilityScore: number
  weightedVisibilityScore: number
  presenceBreakdown: PresenceBreakdown
  legacyShareOfVoice: number
  companyMentions: number
  firstPositions: number
  firstPositionRate: number
  trustFraming: TrustFraming
  comparisonOutcomes: ComparisonOutcomes
  topCompetitors: TopCompetitor[]
  totalCompetitors: number
  promptResults: PromptResult[]
  totalPrompts: number
}

export interface RelevantPrompt {
  id: string
  createdAt: string
  platform: string
  promptText: string
  topic: string | null
  mentionsCompany: boolean
  competitorMentions: string[]
  recommendationPosition: number | null
  presenceQuality?: string
}

export interface GeoSummaryResponse {
  company: string
  industry: string
  geoRankings: any[]
  topMarkets: string[]
  overallRecommendations: string[]
  hasData: boolean
}

// Tab types
export type AnalyticsTab = 'overview' | 'competitors' | 'platforms' | 'topics' | 'citations'

// Data hook return
export interface AnalyticsData {
  // Overview tier (loads on mount)
  company: Company | null
  summaryData: SummaryResponse | null
  sovMetrics: SovMetrics | null
  sovHistory: SovHistoryDay[]
  alerts: Alert[]

  // Competitors tier
  competitorComparison: CompetitorRow[]
  marketView: MarketViewResponse | null

  // Platforms tier
  engineSnapshots: EngineSnapshot[]
  platformTrends: PlatformTrendsResponse
  geoSummary: GeoSummaryResponse | null

  // Topics tier
  topicMetrics: TopicMetric[]
  topics: string[]
  topicsDraft: string[]
  relevantPrompts: RelevantPrompt[]

  // Citations tier
  citationOverlap: CitationOverlapResponse | null

  // State
  loading: boolean
  tabsLoaded: Record<AnalyticsTab, boolean>

  // Actions
  setTopicsDraft: (topics: string[]) => void
  saveTopics: () => Promise<void>
  savingTopics: boolean
  loadTab: (tab: AnalyticsTab) => void
}
