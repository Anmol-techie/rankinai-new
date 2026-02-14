import { formatPercentage } from '@/lib/utils'
import type {
  SovHistoryDay,
  CompetitorRow,
  TopicMetric,
  MarketViewResponse,
  SovMetrics,
  CitationOverlapResponse,
  EngineSnapshot,
  PresenceBreakdown,
  TrustFraming,
  ComparisonOutcomes,
} from './analytics-types'

// ── Trend computations ──

export function computeTrendValues(sovHistory: SovHistoryDay[]): number[] {
  const sorted = [...sovHistory].sort((a, b) => a.date.localeCompare(b.date))
  if (sorted.length === 0) return []
  return sorted.map(day => Math.min(100, Math.max(0, day.shareOfVoice)))
}

export function computeTrendDelta(trendValues: number[]): number | null {
  const window = 7
  if (trendValues.length < window * 2) return null
  const recent = trendValues.slice(-window)
  const previous = trendValues.slice(-window * 2, -window)
  const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length
  return average(recent) - average(previous)
}

export function getTrendDirection(trendDelta: number | null): 'up' | 'down' | 'flat' {
  if (trendDelta === null) return 'flat'
  return trendDelta >= 0 ? 'up' : 'down'
}

// ── Competitor computations ──

export function computeCompanyRank(
  competitorComparison: CompetitorRow[],
  sovMetrics: SovMetrics | null,
  companyName: string | undefined
): { rank: number | null; total: number | null } {
  if (!sovMetrics || !companyName) return { rank: null, total: null }
  const rows = [
    ...competitorComparison.map(comp => ({
      name: comp.name,
      shareOfVoice: comp.shareOfVoice ?? 0,
    })),
    { name: companyName, shareOfVoice: sovMetrics.shareOfVoice ?? 0 },
  ]
  rows.sort((a, b) => b.shareOfVoice - a.shareOfVoice)
  const rankIndex = rows.findIndex(row => row.name === companyName)
  return { rank: rankIndex === -1 ? null : rankIndex + 1, total: rows.length }
}

export function computeVisibilityStatus(rank: number | null, total: number | null): string {
  if (!rank || !total) return 'Needs Work'
  if (rank === 1) return 'Leader'
  if (rank <= Math.ceil(total / 2)) return 'Middle of Pack'
  return 'Needs Work'
}

export function computeCompetitorLeaderboardRows(competitorComparison: CompetitorRow[]) {
  if (!competitorComparison.length) return []
  const sorted = [...competitorComparison].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
  return sorted.slice(0, 8).map((comp, index) => ({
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
}

export function computeCompetitiveHighlights(
  competitorComparison: CompetitorRow[],
  sovMetrics: SovMetrics | null
) {
  const companyShare = typeof sovMetrics?.shareOfVoice === 'number' ? sovMetrics.shareOfVoice : null
  const comparison = competitorComparison.filter(comp => typeof comp.shareOfVoice === 'number')
  const deadZoneCount = comparison.filter(comp => (comp.mentions ?? 0) === 0).length

  let closest = null as CompetitorRow | null
  if (companyShare !== null && comparison.length > 0) {
    closest = comparison.reduce((best: any, comp) => {
      const diff = Math.abs((comp.shareOfVoice ?? 0) - companyShare)
      if (!best || diff < best.diff) return { comp, diff }
      return best
    }, null as any)?.comp ?? null
  }

  const emerging = [...comparison]
    .filter(comp => typeof comp?.delta?.shareOfVoice === 'number' && comp.delta!.shareOfVoice > 0)
    .sort((a, b) => (b.delta?.shareOfVoice ?? -Infinity) - (a.delta?.shareOfVoice ?? -Infinity))[0] ?? null

  return { closest, emerging, deadZoneCount }
}

// ── Market view computations ──

export function computeMarketPlatforms(marketView: MarketViewResponse | null): string[] {
  return Array.isArray(marketView?.platforms) ? marketView!.platforms : []
}

export function computeMarketCompanies(marketView: MarketViewResponse | null): string[] {
  return Array.isArray(marketView?.companies) ? marketView!.companies : []
}

export function computeMarketCellMap(marketView: MarketViewResponse | null): Map<string, any> {
  const map = new Map<string, any>()
  const cells = Array.isArray(marketView?.cells) ? marketView!.cells : []
  cells.forEach(cell => {
    map.set(`${cell.company}::${cell.platform}`, cell)
  })
  return map
}

export function computeMarketScale(marketView: MarketViewResponse | null) {
  const cells = Array.isArray(marketView?.cells) ? marketView!.cells : []
  const visibilityValues = cells.map(c => c.visibilityScore).filter(v => typeof v === 'number')
  const shareValues = cells.map(c => c.shareOfVoice).filter(v => typeof v === 'number')
  const positionValues = cells.map(c => c.averagePosition).filter((v): v is number => typeof v === 'number')

  return {
    maxVisibility: visibilityValues.length > 0 ? Math.max(...visibilityValues) : 0,
    maxShare: shareValues.length > 0 ? Math.max(...shareValues) : 0,
    maxPosition: positionValues.length > 0 ? Math.max(...positionValues) : 0,
    minPosition: positionValues.length > 0 ? Math.min(...positionValues) : 0,
  }
}

export function getMarketMetricValue(cell: any, marketMetric: string): number | null {
  if (!cell) return null
  if (marketMetric === 'averagePosition') {
    return typeof cell.averagePosition === 'number' ? cell.averagePosition : null
  }
  const value = cell[marketMetric]
  return typeof value === 'number' ? value : null
}

export function formatMarketValue(cell: any, marketMetric: string): string {
  const value = getMarketMetricValue(cell, marketMetric)
  if (value === null) return '\u2014'
  if (marketMetric === 'averagePosition') return value.toFixed(1)
  return `${value.toFixed(1)}%`
}

export function getMarketIntensity(
  cell: any,
  marketMetric: string,
  scale: ReturnType<typeof computeMarketScale>
): number {
  const value = getMarketMetricValue(cell, marketMetric)
  if (value === null) return 0
  if (marketMetric === 'averagePosition') {
    const range = scale.maxPosition - scale.minPosition
    if (range <= 0) return 1
    return (scale.maxPosition - value) / range
  }
  const maxValue = marketMetric === 'shareOfVoice' ? scale.maxShare : scale.maxVisibility
  if (maxValue <= 0) return 0
  return value / maxValue
}

// ── Platform computations ──

export function computePlatformRows(
  companyName: string | undefined,
  marketPlatforms: string[],
  marketCellMap: Map<string, any>
) {
  if (!companyName || marketPlatforms.length === 0) return []
  const rows = marketPlatforms
    .map(platform => {
      const cell = marketCellMap.get(`${companyName}::${platform}`)
      if (!cell) return null
      return {
        platform,
        visibility: cell.visibilityScore ?? 0,
        shareOfVoice: cell.shareOfVoice ?? 0,
        rank: cell.visibilityRank ?? null,
        delta: cell.delta?.visibilityScore ?? null,
      }
    })
    .filter(Boolean) as any[]

  const averageVisibility = rows.length > 0
    ? rows.reduce((sum: number, row: any) => sum + row.visibility, 0) / rows.length
    : 0

  return rows.map((row: any) => {
    const deltaFromAverage = row.visibility - averageVisibility
    const performance = deltaFromAverage >= 5 ? 'Overperform' : deltaFromAverage <= -5 ? 'Underperform' : 'On par'
    return { ...row, performance }
  })
}

export function computePlatformHighlights(platformRows: any[]) {
  if (platformRows.length === 0) return { best: null, worst: null }
  const sorted = [...platformRows].sort((a, b) => b.visibility - a.visibility)
  return { best: sorted[0], worst: sorted[sorted.length - 1] }
}

export function computePlatformWins(
  companyName: string | undefined,
  marketPlatforms: string[],
  marketCellMap: Map<string, any>
) {
  if (!companyName || marketPlatforms.length === 0) return []
  return marketPlatforms
    .map(platform => {
      const cell = marketCellMap.get(`${companyName}::${platform}`)
      if (!cell) return null
      return { platform, rank: cell.visibilityRank ?? null, visibility: cell.visibilityScore ?? 0 }
    })
    .filter(Boolean)
    .filter((item: any) => item.rank === 1)
    .slice(0, 3)
}

// ── Topic computations ──

const FALLBACK_TOPICS = [
  'Competitive positioning', 'Customer conversations', 'Implementation speed',
  'Pricing clarity', 'ROI impact', 'Security posture', 'Sustainability impact', 'Integration readiness',
]

export function computeTopicStrength(topicMetrics: TopicMetric[]) {
  if (!topicMetrics.length) return { label: '\u2014', score: null }
  const average = topicMetrics.reduce((sum, t) => sum + (t.visibility || 0), 0) / topicMetrics.length
  if (average >= 60) return { label: 'High', score: average }
  if (average >= 35) return { label: 'Medium', score: average }
  return { label: 'Low', score: average }
}

export function computeTopicInsights(topicMetrics: TopicMetric[], topicsDraft: string[]) {
  const metrics = topicMetrics.map(t => ({
    topic: t.topic,
    visibility: Number((t.visibility || 0).toFixed?.(1) ?? t.visibility ?? 0),
    mentions: t.mentions ?? 0,
    totalSimulations: t.totalSimulations ?? 0,
  }))

  const fallback = (topicsDraft.length > 0 ? topicsDraft : FALLBACK_TOPICS)
    .map(topic => ({ topic, visibility: 0, mentions: 0, totalSimulations: 0 }))

  const source = metrics.length > 0 ? metrics : fallback
  const drivers = [...source].sort((a, b) => b.mentions - a.mentions).slice(0, 3)
  const gaps = [...source].filter(i => i.visibility <= 5 || i.mentions === 0).sort((a, b) => a.visibility - b.visibility).slice(0, 3)
  const monitor = [...source].filter(i => i.visibility > 5 && i.visibility < 40).sort((a, b) => b.mentions - a.mentions).slice(0, 3)

  return { drivers, gaps, monitor: monitor.length > 0 ? monitor : source.slice(0, 3) }
}

export function computeTopicWins(topicMetrics: TopicMetric[]) {
  if (!topicMetrics.length) return []
  return [...topicMetrics]
    .filter(t => typeof t.visibility === 'number' && t.visibility >= 60)
    .sort((a, b) => (b.visibility ?? 0) - (a.visibility ?? 0))
    .slice(0, 3)
    .map(t => ({ topic: t.topic, visibility: t.visibility }))
}

export function computeTopicRows(topicMetrics: TopicMetric[], topicsDraft: string[]) {
  if (topicMetrics.length > 0) {
    return topicMetrics.slice(0, 8).map(t => ({
      topic: t.topic,
      visibility: Number((t.visibility || 0).toFixed?.(0) ?? t.visibility ?? 0),
      position: t.avgPosition ?? '\u2014',
      mentions: `${t.mentions ?? 0} / ${t.totalSimulations ?? 0}`,
      platforms: Array.isArray(t.platforms) ? t.platforms : [],
    }))
  }
  const fallbackTopics = topicsDraft.length > 0 ? topicsDraft : FALLBACK_TOPICS
  return fallbackTopics.slice(0, 8).map((topic, index) => ({
    topic: typeof topic === 'string' ? topic : `Topic ${index + 1}`,
    visibility: 0,
    position: '\u2014' as string | number,
    mentions: '0 / 0',
    platforms: [] as string[],
  }))
}

// ── Citation computations ──

export function computeCitationOverlapSummary(citationOverlap: CitationOverlapResponse | null) {
  if (!citationOverlap) return null
  const overlaps = Array.isArray(citationOverlap?.overlapMatrix) ? citationOverlap.overlapMatrix : []
  const drift = Array.isArray(citationOverlap?.platformDrift) ? citationOverlap.platformDrift : []
  return { topPairs: overlaps.slice(0, 3), drift: drift.slice(0, 4) }
}

// ── Engine snapshot computations ──

export function computeEngineSnapshotAverage(engineSnapshots: EngineSnapshot[]) {
  if (!engineSnapshots.length) return 0
  return engineSnapshots.reduce((sum, s) => sum + (s.shareOfVoice ?? 0), 0) / engineSnapshots.length
}

// ── Geo computations ──

export function computeGeoPreview(geoSummary: any) {
  if (!geoSummary?.hasData || !Array.isArray(geoSummary?.geoRankings) || geoSummary.geoRankings.length === 0) {
    return null
  }
  const sorted = [...geoSummary.geoRankings].sort((a: any, b: any) => a.industryRank - b.industryRank)
  return {
    quickWins: sorted.slice(0, 2).map((r: any) => r.geoDisplayName),
    opportunities: sorted.slice(-2).map((r: any) => r.geoDisplayName),
  }
}

// ── Sentiment computations ──

export function computeSentimentTotals(trustFraming: TrustFraming | undefined, comparisonOutcomes: ComparisonOutcomes | undefined) {
  const trust = trustFraming || { positive: 0, neutral: 0, negative: 0 }
  const comp = comparisonOutcomes || { wins: 0, ties: 0, losses: 0 }
  const positive = (trust.positive || 0) + (comp.wins || 0)
  const neutral = (trust.neutral || 0) + (comp.ties || 0)
  const negative = (trust.negative || 0) + (comp.losses || 0)
  const total = positive + neutral + negative || 1
  return { positive, neutral, negative, total }
}

// ── CSV export ──

export function exportVisibilityCSV(params: {
  companyName: string
  sovMetrics: SovMetrics | null
  competitorRows: CompetitorRow[]
  marketPlatforms: string[]
  marketCompanies: string[]
  marketCellMap: Map<string, any>
  platformTrends: { series: any[] }
  topicRows: Array<{ topic: string; visibility: number; mentions: string; position: string | number; platforms: string[] }>
}) {
  const { companyName, sovMetrics, competitorRows, marketPlatforms, marketCompanies, marketCellMap, platformTrends, topicRows } = params
  const avgPosition = sovMetrics?.averageRank?.toFixed(1) ?? '—'
  const totalQueries = sovMetrics?.totalSimulations ?? 0

  const marketRows: string[][] = []
  if (marketPlatforms.length > 0 && marketCompanies.length > 0) {
    marketRows.push(
      ['Market view heatmap (visibility)'],
      ['Company', ...marketPlatforms],
      ...marketCompanies.map(cn => {
        const row = [cn]
        marketPlatforms.forEach(platform => {
          const cell = marketCellMap.get(`${cn}::${platform}`)
          row.push(typeof cell?.visibilityScore === 'number' ? `${cell.visibilityScore}%` : '\u2014')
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
        entry.date, entry.platform, `${entry.visibilityScore ?? 0}%`, `${entry.shareOfVoice ?? 0}%`,
        entry.averagePosition ?? '\u2014', `${entry.citationShare ?? 0}%`, `${entry.sentimentScore ?? 0}%`,
      ])
    )
  }

  const rows: string[][] = [
    ['Metric', 'Value'],
    ['Share of Voice (AI)', sovMetrics ? formatPercentage(sovMetrics.shareOfVoiceAI) : '0%'],
    ['Visibility Rate', sovMetrics ? formatPercentage(sovMetrics.shareOfVoice) : '0%'],
    ['First Choice Rate', sovMetrics ? formatPercentage(sovMetrics.firstPositionRate) : '0%'],
    ['Trust Sentiment', sovMetrics?.trustSentiment ? `${sovMetrics.trustSentiment.score}%` : '0%'],
    ['Average Rank', avgPosition],
    ['Total simulations', totalQueries.toString()],
    [],
    ['Competitor', 'Share of voice', 'Mentions', 'Total simulations'],
    ...competitorRows.map(comp => [
      comp.name, formatPercentage(comp.shareOfVoice ?? 0), String(comp.mentions ?? 0), String(comp.totalSimulations ?? 0),
    ]),
    [],
    ...marketRows,
    ...(marketRows.length > 0 ? [[]] : []),
    ...trendRows,
    ...(trendRows.length > 0 ? [[]] : []),
    ['Topic', 'Visibility', 'Mentions', 'Avg. position', 'Platforms'],
    ...topicRows.map(row => [
      row.topic, `${row.visibility}%`, row.mentions, String(row.position), row.platforms.join(' | '),
    ]),
  ]

  const csv = rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${companyName || 'rankinai'}-visibility.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

export const MARKET_METRIC_OPTIONS = [
  { id: 'visibilityScore', label: 'Visibility' },
  { id: 'shareOfVoice', label: 'Share of voice' },
  { id: 'averagePosition', label: 'Avg position' },
]
