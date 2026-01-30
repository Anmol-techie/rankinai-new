'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PlatformIcon } from '@/components/platform-icon'
import { FileText, TrendingUp, Target, Zap, Search, Filter, ChevronRight, Play, Trash2, Tag, Clock, BarChart3 } from 'lucide-react'
import api from '@/lib/api'

const BRAND_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

const getBrandColor = (name: string) => {
  let hash = 0
  const normalized = name.toLowerCase()
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0
  }
  return BRAND_COLORS[hash % BRAND_COLORS.length]
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const buildMentionRegex = (name: string) => {
  const trimmed = name.trim()
  if (!trimmed) return null
  const escaped = escapeRegExp(trimmed)
  const startsWord = /[a-z0-9]/i.test(trimmed[0])
  const endsWord = /[a-z0-9]/i.test(trimmed[trimmed.length - 1])
  const prefix = startsWord ? '\\b' : ''
  const suffix = endsWord ? '\\b' : ''
  return new RegExp(`${prefix}${escaped}${suffix}`, 'gi')
}

const buildHighlightRegex = (names: string[]) => {
  const patterns = names
    .map((name) => {
      const trimmed = name.trim()
      if (!trimmed) return null
      const escaped = escapeRegExp(trimmed)
      const startsWord = /[a-z0-9]/i.test(trimmed[0])
      const endsWord = /[a-z0-9]/i.test(trimmed[trimmed.length - 1])
      const prefix = startsWord ? '\\b' : ''
      const suffix = endsWord ? '\\b' : ''
      return `${prefix}${escaped}${suffix}`
    })
    .filter((x): x is string => Boolean(x))
    .sort((a, b) => b.length - a.length)

  if (patterns.length === 0) return null
  return new RegExp(`(${patterns.join('|')})`, 'gi')
}

const renderHighlightedText = (
  text: string,
  highlights: Array<{ name: string; color: string }>
) => {
  if (!text || highlights.length === 0) return text
  const highlightMap = new Map(highlights.map((item) => [item.name.toLowerCase(), item.color]))
  const regex = buildHighlightRegex(highlights.map((item) => item.name))
  if (!regex) return text

  const parts = text.split(regex)
  return parts.map((part, index) => {
    const color = highlightMap.get(part.toLowerCase())
    if (!color) {
      return <span key={`text-${index}`}>{part}</span>
    }
    return (
      <span
        key={`hl-${index}`}
        className="rounded px-1"
        style={{ backgroundColor: color, color: '#fff' }}
      >
        {part}
      </span>
    )
  })
}

const countMentions = (text: string, name: string) => {
  const regex = buildMentionRegex(name)
  if (!regex) return 0
  const matches = text.match(regex)
  return matches ? matches.length : 0
}

const getMentionSummary = (text: string, names: Array<string | null | undefined>) => {
  const unique = new Map<string, string>()
  names.forEach((name) => {
    const trimmed = (name || '').trim()
    if (!trimmed) return
    const key = trimmed.toLowerCase()
    if (!unique.has(key)) unique.set(key, trimmed)
  })

  return Array.from(unique.values())
    .map((name) => ({
      name,
      count: countMentions(text, name),
      color: getBrandColor(name),
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
}

const buildDiscoverySummary = (simulations: any[]) => {
  const totalRuns = simulations.length
  const mentionsCompany = simulations.filter(sim => sim.mentionsCompany).length
  const mentionRate = totalRuns > 0 ? mentionsCompany / totalRuns : 0

  const competitorCounts = new Map<string, number>()
  simulations.forEach((sim) => {
    const competitors = Array.isArray(sim.mentionsCompetitors) ? sim.mentionsCompetitors : []
    competitors.forEach((comp: any) => {
      if (!comp?.name || !comp?.mentioned) return
      const name = String(comp.name)
      competitorCounts.set(name, (competitorCounts.get(name) || 0) + 1)
    })
    const discovered = Array.isArray(sim?.analysisData?.newCompetitorsDiscovered)
      ? sim.analysisData.newCompetitorsDiscovered
      : []
    discovered.forEach((comp: any) => {
      if (!comp?.name) return
      const name = String(comp.name)
      competitorCounts.set(name, (competitorCounts.get(name) || 0) + 1)
    })
  })

  const discoveryRate = totalRuns > 0 ? Math.min(1, competitorCounts.size / totalRuns) : 0
  const visibilityScore = Math.round((mentionRate * 0.7 + (1 - discoveryRate) * 0.3) * 100)
  const stabilityScore = totalRuns > 0 ? mentionRate * (1 - discoveryRate) : 0

  let stabilityLabel = 'Not enough data'
  let stabilityTone = 'bg-slate-100 text-slate-600'
  if (totalRuns >= 3) {
    if (stabilityScore >= 0.7) {
      stabilityLabel = 'Stable'
      stabilityTone = 'bg-emerald-100 text-emerald-700'
    } else if (stabilityScore >= 0.4) {
      stabilityLabel = 'Mixed'
      stabilityTone = 'bg-amber-100 text-amber-700'
    } else {
      stabilityLabel = 'Volatile'
      stabilityTone = 'bg-rose-100 text-rose-700'
    }
  }

  const topCompetitors = Array.from(competitorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({
      name,
      count,
      color: getBrandColor(name),
    }))

  return {
    totalRuns,
    visibilityScore,
    stabilityScore,
    stabilityLabel,
    stabilityTone,
    topCompetitors,
  }
}

export default function PromptsPage() {
  const params = useParams()
  const companyId = params.id as string

  const [prompts, setPrompts] = useState<any[]>([])
  const [company, setCompany] = useState<any>(null)
  const [promptMetrics, setPromptMetrics] = useState<Record<string, any>>({})
  const [loading, setLoading] = useState(true)
  const [bucketFilter, setBucketFilter] = useState('all')
  const [filter, setFilter] = useState('all')
  const [topicFilter, setTopicFilter] = useState('all')
  const [intentFilter, setIntentFilter] = useState('all')
  const [personaFilter, setPersonaFilter] = useState('all')
  const [platformFilter, setPlatformFilter] = useState('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [newPrompt, setNewPrompt] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [runningPromptId, setRunningPromptId] = useState<string | null>(null)
  const [expandedPromptId, setExpandedPromptId] = useState<string | null>(null)
  const [promptSimulations, setPromptSimulations] = useState<Record<string, any[]>>({})
  const [loadingSimulations, setLoadingSimulations] = useState<string | null>(null)
  const [citationsOnly, setCitationsOnly] = useState(false)
  const [coverageMatrix, setCoverageMatrix] = useState<any>({ platforms: [], prompts: [] })
  const [coverageMetric, setCoverageMetric] = useState('visibility')
  const [tagDrafts, setTagDrafts] = useState<Record<string, string>>({})

  const defaultRunsPerPrompt = useMemo(() => {
    const value = Number(company?.analyzedData?.brandHub?.promptSettings?.runsPerPrompt)
    if (!Number.isFinite(value) || value < 1) return 3
    return Math.min(10, Math.floor(value))
  }, [company])

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      const [companyRes, promptsRes, metricsRes, coverageRes] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/prompts/company/${companyId}`),
        api.get(`/analytics/company/${companyId}/prompts?days=30`).catch(() => ({ data: { metrics: [] } })),
        api.get(`/analytics/company/${companyId}/coverage-matrix?days=30`).catch(() => ({ data: { platforms: [], prompts: [] } })),
      ])

      setCompany(companyRes.data.company)
      setPrompts(promptsRes.data.prompts || [])
      const metricsList = Array.isArray(metricsRes.data.metrics) ? metricsRes.data.metrics : []
      const metricsMap = metricsList.reduce((acc: Record<string, any>, metric: any) => {
        acc[metric.promptId] = metric
        return acc
      }, {})
      setPromptMetrics(metricsMap)
      setCoverageMatrix(coverageRes.data || { platforms: [], prompts: [] })
    } catch (err) {
      console.error('Failed to load data:', err)
    } finally {
      setLoading(false)
    }
  }

  const generatePrompts = async () => {
    try {
      setLoading(true)
      await api.post(`/prompts/company/${companyId}/generate`)
      await loadData()
      alert('Prompts generated successfully!')
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to generate prompts')
    } finally {
      setLoading(false)
    }
  }

  const addPrompt = async () => {
    if (!newPrompt.trim()) return

    try {
      await api.post('/prompts', {
        companyId,
        promptText: newPrompt,
        category: 'manual',
      })
      setNewPrompt('')
      setShowAddForm(false)
      await loadData()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to add prompt')
    }
  }

  const deletePrompt = async (promptId: string) => {
    if (!confirm('Delete this prompt?')) return

    try {
      await api.delete(`/prompts/${promptId}`)
      await loadData()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete prompt')
    }
  }

  const runPromptSimulation = async (promptId: string) => {
    try {
      setRunningPromptId(promptId)
      const runCount = Math.max(1, defaultRunsPerPrompt)
      await api.post('/simulations/run-defaults', {
        promptId,
        runsPerPrompt: runCount,
      })
      alert('Simulations started for this prompt.')
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to run simulation')
    } finally {
      setRunningPromptId(null)
    }
  }

  const toggleExpand = async (promptId: string) => {
    if (expandedPromptId === promptId) {
      setExpandedPromptId(null)
      return
    }

    setExpandedPromptId(promptId)

    // Fetch simulations if not already loaded
    if (!promptSimulations[promptId]) {
      setLoadingSimulations(promptId)
      try {
        const res = await api.get(`/simulations/prompt/${promptId}`)
        setPromptSimulations(prev => ({
          ...prev,
          [promptId]: res.data.simulations || []
        }))
      } catch (err) {
        console.error('Failed to load simulations:', err)
        setPromptSimulations(prev => ({
          ...prev,
          [promptId]: []
        }))
      } finally {
        setLoadingSimulations(null)
      }
    }
  }

  const savePromptTags = async (promptId: string) => {
    const raw = tagDrafts[promptId] ?? ''
    const tags = raw
      .split(',')
      .map(value => value.trim())
      .filter(Boolean)
    try {
      await api.patch(`/prompts/${promptId}`, { tags })
      await loadData()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save tags')
    }
  }

  const filteredPrompts = prompts.filter(p => {
    const matchesBucket = bucketFilter === 'all' ? true : p.category === bucketFilter
    const matchesCategory = filter === 'all' ? true : p.category === filter
    const matchesTopic = topicFilter === 'all' ? true : p.topic === topicFilter
    const matchesIntent = intentFilter === 'all' ? true : (p.intent || 'informational') === intentFilter
    const matchesPersona = personaFilter === 'all' ? true : (p.targetPersona || 'General User') === personaFilter
    const metrics = promptMetrics[p.id] || {}
    const matchesPlatform = platformFilter === 'all'
      ? true
      : Array.isArray(metrics.platforms) && metrics.platforms.includes(platformFilter)
    const tags = Array.isArray(p.tags) ? p.tags : (Array.isArray(metrics.tags) ? metrics.tags : [])
    const matchesTag = tagFilter === 'all' ? true : tags.includes(tagFilter)
    const matchesQuery = searchQuery
      ? p.promptText?.toLowerCase().includes(searchQuery.toLowerCase())
      : true
    return matchesBucket && matchesCategory && matchesTopic && matchesIntent && matchesPersona && matchesPlatform && matchesTag && matchesQuery
  })

  const promptRows = useMemo(() => {
    return filteredPrompts.map((prompt) => {
      const metrics = promptMetrics[prompt.id] || {}
      const visibility = metrics.visibility ?? 0
      const mentionRate = metrics.mentionRate ?? 0
      const avgPosition = metrics.avgPosition ?? '—'
      const platforms = Array.isArray(metrics.platforms) && metrics.platforms.length > 0
        ? metrics.platforms
        : []
      const tags = Array.isArray(prompt.tags) ? prompt.tags : (Array.isArray(metrics.tags) ? metrics.tags : [])

      return {
        ...prompt,
        visibility,
        mentionRate,
        avgPosition,
        platforms,
        visibilityDelta: metrics.delta?.visibility ?? null,
        mentionRateDelta: metrics.delta?.mentionRate ?? null,
        avgPositionDelta: metrics.delta?.avgPosition ?? null,
        visibilityRank: metrics.visibilityRank ?? null,
        intent: prompt.intent || metrics.intent,
        targetPersona: prompt.targetPersona || metrics.targetPersona,
        tags,
      }
    })
  }, [filteredPrompts, promptMetrics])

  const coveragePlatforms = useMemo(() => {
    return Array.isArray(coverageMatrix?.platforms) ? coverageMatrix.platforms : []
  }, [coverageMatrix])

  const coverageRows = useMemo(() => {
    const rows = Array.isArray(coverageMatrix?.prompts) ? coverageMatrix.prompts : []
    if (rows.length === 0) return []
    const promptIds = new Set(filteredPrompts.map(prompt => prompt.id))
    return rows.filter((row: any) => promptIds.has(row.promptId))
  }, [coverageMatrix, filteredPrompts])

  const coverageScale = useMemo(() => {
    const rows = Array.isArray(coverageMatrix?.prompts) ? coverageMatrix.prompts : []
    const values: number[] = []
    const positions: number[] = []

    rows.forEach((row: any) => {
      Object.values(row.values || {}).forEach((cell: any) => {
        if (typeof cell?.visibility === 'number') {
          values.push(cell.visibility)
        }
        if (typeof cell?.avgPosition === 'number') {
          positions.push(cell.avgPosition)
        }
      })
    })

    const maxVisibility = values.length > 0 ? Math.max(...values) : 0
    const maxPosition = positions.length > 0 ? Math.max(...positions) : 0
    const minPosition = positions.length > 0 ? Math.min(...positions) : 0
    return { maxVisibility, maxPosition, minPosition }
  }, [coverageMatrix])

  const getCoverageValue = (cell: any) => {
    if (!cell) return null
    if (coverageMetric === 'avgPosition') {
      return typeof cell.avgPosition === 'number' ? cell.avgPosition : null
    }
    return typeof cell.visibility === 'number' ? cell.visibility : null
  }

  const formatCoverageValue = (cell: any) => {
    const value = getCoverageValue(cell)
    if (value === null) return '—'
    if (coverageMetric === 'avgPosition') {
      return value.toFixed(1)
    }
    return `${value.toFixed(1)}%`
  }

  const getCoverageIntensity = (cell: any) => {
    const value = getCoverageValue(cell)
    if (value === null) return 0
    if (coverageMetric === 'avgPosition') {
      const range = coverageScale.maxPosition - coverageScale.minPosition
      if (range <= 0) return 1
      return (coverageScale.maxPosition - value) / range
    }
    if (coverageScale.maxVisibility <= 0) return 0
    return value / coverageScale.maxVisibility
  }

  const exportPromptsCSV = () => {
    const rows: string[][] = [
      ['Prompt', 'Category', 'Visibility', 'Mention rate', 'Avg position', 'Platforms', 'Created at'],
      ...promptRows.map(prompt => [
        prompt.promptText,
        prompt.category || 'general',
        `${prompt.visibility}%`,
        `${prompt.mentionRate}%`,
        prompt.avgPosition,
        prompt.platforms.join(' | '),
        new Date(prompt.createdAt).toLocaleDateString(),
      ]),
    ]

    const csv = rows
      .map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${company?.name || 'rankinai'}-prompts.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const categories = ['all', ...Array.from(new Set(prompts.map(p => p.category).filter(Boolean)))]
  const topics = ['all', ...Array.from(new Set(prompts.map(p => p.topic).filter(Boolean)))]
  const intents = ['all', ...Array.from(new Set(prompts.map(p => p.intent || 'informational').filter(Boolean)))]
  const personas = ['all', ...Array.from(new Set(prompts.map(p => p.targetPersona || 'General User').filter(Boolean)))]
  const platformOptions = ['all', ...Array.from(new Set(
    Object.values(promptMetrics)
      .flatMap((metric: any) => Array.isArray(metric.platforms) ? metric.platforms : [])
  ))]
  const tagOptions = ['all', ...Array.from(new Set(
    prompts.flatMap(p => Array.isArray(p.tags) ? p.tags : [])
  ))]

  // Calculate summary stats
  const summaryStats = useMemo(() => {
    const totalPrompts = prompts.length
    const avgVisibility = promptRows.length > 0
      ? Math.round(promptRows.reduce((sum, p) => sum + (p.visibility || 0), 0) / promptRows.length)
      : 0
    const highPerformers = promptRows.filter(p => p.visibility >= 70).length
    const needsWork = promptRows.filter(p => p.visibility < 30).length
    return { totalPrompts, avgVisibility, highPerformers, needsWork }
  }, [prompts, promptRows])

  // Bucket counts for tabs
  const bucketCounts = useMemo(() => {
    const counts = { all: prompts.length, discovery: 0, comparison: 0, trust_validation: 0 }
    prompts.forEach(p => {
      const bucket = p.category as keyof typeof counts
      if (bucket && counts[bucket] !== undefined) {
        counts[bucket] += 1
      }
    })
    return counts
  }, [prompts])

  if (loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading prompt intelligence..." />
      </AppShell>
    )
  }

  return (
    <AppShell companyId={companyId} companyName={company?.name}>
      <PageHeader
        badge="Prompts"
        title={`${company?.name || 'Brand'} prompt library`}
        subtitle={`${prompts.length} prompts monitored across answer engines.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button
                variant="outline"
                size="sm"
                className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                onClick={() => setShowAddForm(!showAddForm)}
              >
                {showAddForm ? 'Close editor' : 'Modify Prompts'}
              </Button>
            </motion.div>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button
                variant="outline"
                size="sm"
                className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                onClick={exportPromptsCSV}
              >
                Export CSV
              </Button>
            </motion.div>
            <motion.div whileHover={{ scale: 1.02, boxShadow: '0 10px 20px -5px rgba(0, 0, 0, 0.2)' }} whileTap={{ scale: 0.98 }}>
              <Button size="sm" className="bg-gradient-to-r from-slate-900 to-slate-800 text-white hover:from-slate-800 hover:to-slate-700 shadow-lg shadow-slate-900/20" onClick={generatePrompts}>
                <Zap className="w-3.5 h-3.5 mr-1.5" />
                Regenerate All
              </Button>
            </motion.div>
          </div>
        }
      />

      <div className="space-y-8">
        {/* Premium Stats Cards */}
        <div className="grid gap-4 md:grid-cols-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm">
              <div className="absolute top-0 right-0 w-20 h-20 bg-blue-500/10 rounded-full blur-2xl -mr-10 -mt-10" />
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Prompts</p>
                    <p className="text-2xl font-bold text-slate-900">{summaryStats.totalPrompts}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm">
              <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/10 rounded-full blur-2xl -mr-10 -mt-10" />
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
                    <TrendingUp className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Avg Visibility</p>
                    <p className="text-2xl font-bold text-slate-900">{summaryStats.avgVisibility}%</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm">
              <div className="absolute top-0 right-0 w-20 h-20 bg-purple-500/10 rounded-full blur-2xl -mr-10 -mt-10" />
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600">
                    <Target className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">High Performers</p>
                    <p className="text-2xl font-bold text-slate-900">{summaryStats.highPerformers}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm">
              <div className="absolute top-0 right-0 w-20 h-20 bg-amber-500/10 rounded-full blur-2xl -mr-10 -mt-10" />
              <CardContent className="p-5">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Needs Work</p>
                    <p className="text-2xl font-bold text-slate-900">{summaryStats.needsWork}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Bucket Tabs (Spec: Discovery | Comparison | Trust) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.45 }}
        >
          <div className="flex flex-wrap gap-2 rounded-2xl bg-white/70 border border-slate-200/70 p-2 shadow-sm">
            {[
              { id: 'all', label: 'All Prompts', desc: 'All buckets' },
              { id: 'discovery', label: 'Discovery', desc: 'Brand-agnostic. Will AI recommend you?' },
              { id: 'comparison', label: 'Comparison', desc: 'Head-to-head. Do you win or lose?' },
              { id: 'trust_validation', label: 'Trust & Validation', desc: 'Brand-aware. Does AI trust you?' },
            ].map((bucket) => (
              <button
                key={bucket.id}
                onClick={() => setBucketFilter(bucket.id)}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 ${
                  bucketFilter === bucket.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-white'
                }`}
              >
                {bucket.label}
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  bucketFilter === bucket.id
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}>
                  {bucketCounts[bucket.id as keyof typeof bucketCounts] ?? 0}
                </span>
              </button>
            ))}
          </div>
        </motion.div>

        {/* Filters Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
        <Card className="bg-white/90 border-slate-200/60 backdrop-blur-sm shadow-sm">
          <CardContent className="p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-slate-400">
                <Filter className="w-4 h-4" />
                <span className="text-xs font-medium uppercase tracking-wider">Category</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {categories.map((cat) => (
                  <motion.button
                    key={cat}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setFilter(cat)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      filter === cat
                        ? 'bg-gradient-to-r from-slate-900 to-slate-800 text-white border-slate-900 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </motion.button>
                ))}
              </div>
              <div className="flex-1 min-w-[220px] max-w-sm relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  className="bg-white/80 border-slate-200 pl-10 rounded-xl focus:ring-2 focus:ring-blue-500/20"
                  placeholder="Search prompts or responses..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </div>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                  citationsOnly
                    ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white border-blue-600 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
                onClick={() => setCitationsOnly(!citationsOnly)}
              >
                Citations only
              </motion.button>
            </div>

            {topics.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 text-slate-400">
                  <Tag className="w-4 h-4" />
                  <span className="text-xs font-medium uppercase tracking-wider">Topics</span>
                </div>
                {topics.map((topic) => (
                  <motion.button
                    key={topic}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setTopicFilter(topic)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                      topicFilter === topic
                        ? 'bg-gradient-to-r from-purple-600 to-purple-500 text-white border-purple-600 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {topic}
                  </motion.button>
                ))}
              </div>
            )}

            {(intents.length > 1 || personas.length > 1 || platformOptions.length > 1 || tagOptions.length > 1) && (
              <div className="flex flex-wrap items-end gap-4 text-sm text-slate-600 pt-2 border-t border-slate-100">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Intent</span>
                  <select
                    className="h-10 rounded-xl border border-slate-200 bg-white/80 px-4 text-xs font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    value={intentFilter}
                    onChange={(event) => setIntentFilter(event.target.value)}
                  >
                    {intents.map(intent => (
                      <option key={intent} value={intent}>{intent}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Persona</span>
                  <select
                    className="h-10 rounded-xl border border-slate-200 bg-white/80 px-4 text-xs font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    value={personaFilter}
                    onChange={(event) => setPersonaFilter(event.target.value)}
                  >
                    {personas.map(persona => (
                      <option key={persona} value={persona}>{persona}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Platform</span>
                  <select
                    className="h-10 rounded-xl border border-slate-200 bg-white/80 px-4 text-xs font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    value={platformFilter}
                    onChange={(event) => setPlatformFilter(event.target.value)}
                  >
                    {platformOptions.map(platform => (
                      <option key={platform} value={platform}>{platform}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Tags</span>
                  <select
                    className="h-10 rounded-xl border border-slate-200 bg-white/80 px-4 text-xs font-semibold text-slate-600 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    value={tagFilter}
                    onChange={(event) => setTagFilter(event.target.value)}
                  >
                    {tagOptions.map(tag => (
                      <option key={tag} value={tag}>{tag}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        </motion.div>

            <AnimatePresence>
            {showAddForm && (
              <motion.div
                initial={{ opacity: 0, y: -10, height: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto' }}
                exit={{ opacity: 0, y: -10, height: 0 }}
                transition={{ duration: 0.2 }}
              >
              <Card className="border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm shadow-sm overflow-hidden">
                <CardContent className="p-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                      <FileText className="w-5 h-5 text-blue-500" />
                      <h3 className="text-lg font-semibold text-slate-900">Add New Prompt</h3>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Prompt Text</Label>
                      <Input
                        className="bg-white/80 border-slate-200 mt-1.5 rounded-xl focus:ring-2 focus:ring-blue-500/20"
                        placeholder="What's the best tool for..."
                        value={newPrompt}
                        onChange={(e) => setNewPrompt(e.target.value)}
                      />
                    </div>
                    <div className="flex gap-2">
                      <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                        <Button onClick={addPrompt} className="bg-gradient-to-r from-blue-600 to-blue-500 text-white hover:from-blue-500 hover:to-blue-400 shadow-lg shadow-blue-500/20">
                          Add Prompt
                        </Button>
                      </motion.div>
                      <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                        <Button
                          variant="outline"
                          onClick={() => setShowAddForm(false)}
                          className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </Button>
                      </motion.div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              </motion.div>
            )}
            </AnimatePresence>

            {promptRows.length == 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
              >
              <Card className="border-2 border-dashed border-slate-200 bg-gradient-to-br from-white to-slate-50/50">
                <CardContent className="pt-6 text-center py-16">
                  <motion.div
                    className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500/10 to-purple-500/10 flex items-center justify-center mx-auto mb-6"
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.1 }}
                  >
                    <FileText className="w-10 h-10 text-blue-500" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-slate-900 mb-2">No prompts yet</h3>
                  <p className="text-slate-500 mb-8 max-w-md mx-auto">Generate prompts to test how AI talks about your brand across different answer engines</p>
                  <motion.div whileHover={{ scale: 1.02, boxShadow: '0 10px 20px -5px rgba(0, 0, 0, 0.2)' }} whileTap={{ scale: 0.98 }}>
                    <Button onClick={generatePrompts} className="bg-gradient-to-r from-slate-900 to-slate-800 text-white hover:from-slate-800 hover:to-slate-700 shadow-lg shadow-slate-900/20 px-8 py-5 text-base">
                      <Zap className="w-4 h-4 mr-2" />
                      Generate Prompts
                    </Button>
                  </motion.div>
                </CardContent>
              </Card>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
              >
              <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm shadow-sm">
                <CardContent className="p-6">
                  <div className="overflow-x-auto">
                    <div className="min-w-[900px]">
                      <div className="grid grid-cols-[2.5fr_1fr_1fr_1fr_1fr_0.6fr] text-xs uppercase tracking-wider font-semibold text-slate-400 pb-3 border-b border-slate-200/70">
                        <span className="flex items-center gap-2"><FileText className="w-3.5 h-3.5" /> Prompt</span>
                        <span className="flex items-center gap-2"><TrendingUp className="w-3.5 h-3.5" /> Visibility</span>
                        <span className="flex items-center gap-2"><Target className="w-3.5 h-3.5" /> Mention rate</span>
                        <span>Avg position</span>
                        <span>Platforms</span>
                        <span />
                      </div>
                      <div className="divide-y divide-slate-100">
                        {promptRows.map((prompt) => {
                          const isExpanded = expandedPromptId === prompt.id
                          const simulations = promptSimulations[prompt.id] || []
                          const filteredSimulations = citationsOnly
                            ? simulations.filter(sim => sim.responseMetadata?.citationsPresent || (Array.isArray(sim.responseMetadata?.citations) && sim.responseMetadata.citations.length > 0))
                            : simulations
                          const isLoadingSims = loadingSimulations === prompt.id
                          const topAnswers = filteredSimulations
                            .filter((sim: any) => sim.mentionsCompany && sim.recommendationPosition === 1)
                            .slice(0, 2)
                          const runHistory = Array.from(
                            new Map(
                              simulations
                                .filter((sim: any) => sim.run)
                                .map((sim: any) => [sim.run.id, sim.run])
                            ).values()
                          ).sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                          const tagValue = tagDrafts[prompt.id] ?? (Array.isArray(prompt.tags) ? prompt.tags.join(', ') : '')
                          const discoverySummary = buildDiscoverySummary(simulations)
                          const stabilityPercent = Math.round(discoverySummary.stabilityScore * 100)
                          const stabilityDisplay = discoverySummary.totalRuns >= 3 ? `${stabilityPercent}%` : 'N/A'

                          return (
                            <motion.div
                              key={prompt.id}
                              className="py-4"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              transition={{ delay: 0.05 }}
                            >
                              {/* Main row - clickable to expand */}
                              <motion.div
                                className="grid grid-cols-[2.5fr_1fr_1fr_1fr_1fr_0.6fr] items-center text-sm cursor-pointer hover:bg-slate-50/80 -mx-3 px-3 py-3 rounded-xl transition-all border border-transparent hover:border-slate-200/50 hover:shadow-sm"
                                onClick={() => toggleExpand(prompt.id)}
                                whileHover={{ x: 2 }}
                              >
                                <div className="flex items-start gap-2">
                                  <motion.div
                                    animate={{ rotate: isExpanded ? 90 : 0 }}
                                    transition={{ duration: 0.2 }}
                                    className="flex-shrink-0 mt-1"
                                  >
                                    <ChevronRight className="w-4 h-4 text-slate-400" />
                                  </motion.div>
                                  <div className="min-w-0">
                                    <p className={`font-medium text-slate-700 ${isExpanded ? '' : 'line-clamp-2'}`}>
                                      {prompt.promptText}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                      {/* Bucket badge */}
                                      <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                                        prompt.category === 'discovery'
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : prompt.category === 'comparison'
                                            ? 'bg-blue-100 text-blue-700'
                                            : prompt.category === 'trust_validation'
                                              ? 'bg-purple-100 text-purple-700'
                                              : 'bg-slate-100 text-slate-600'
                                      }`}>
                                        {prompt.category === 'trust_validation' ? 'trust' : prompt.category || 'general'}
                                      </span>
                                      {/* Brand awareness badge */}
                                      {(() => {
                                        const tags = Array.isArray(prompt.tags) ? prompt.tags : []
                                        const isBrandAware = tags.some((t: string) => t === 'brand_awareness:known')
                                        return (
                                          <span className={`px-2 py-0.5 text-[11px] rounded-full ${
                                            isBrandAware
                                              ? 'bg-amber-100 text-amber-700'
                                              : 'bg-slate-100 text-slate-500'
                                          }`}>
                                            {isBrandAware ? 'brand-aware' : 'brand-agnostic'}
                                          </span>
                                        )
                                      })()}
                                      {/* Stability from backend metrics */}
                                      {(() => {
                                        const m = promptMetrics[prompt.id]
                                        if (!m?.stabilityLabel) return null
                                        return (
                                          <span className={`px-2 py-0.5 text-[11px] font-medium rounded-full ${
                                            m.stabilityLabel === 'High'
                                              ? 'bg-emerald-100 text-emerald-700'
                                              : m.stabilityLabel === 'Medium'
                                                ? 'bg-amber-100 text-amber-700'
                                                : 'bg-rose-100 text-rose-700'
                                          }`}>
                                            {m.stabilityLabel} stability
                                          </span>
                                        )
                                      })()}
                                      <span className="text-xs text-slate-400">
                                        {prompt.topic ? `${prompt.topic} • ` : ''}{prompt.intent || 'informational'} • {prompt.targetPersona || 'General User'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="h-2 w-24 rounded-full bg-slate-100">
                                    <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${prompt.visibility}%` }} />
                                  </div>
                                  <div className="flex flex-col items-end text-xs text-slate-500">
                                    <span>{prompt.visibility}%</span>
                                    {typeof prompt.visibilityDelta === 'number' && (
                                      <span className={prompt.visibilityDelta >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                                        {prompt.visibilityDelta > 0 ? '+' : ''}{prompt.visibilityDelta}%
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <div className="h-2 w-20 rounded-full bg-slate-100">
                                    <div className="h-2 rounded-full bg-sky-400" style={{ width: `${prompt.mentionRate}%` }} />
                                  </div>
                                  <div className="flex flex-col items-end text-xs text-slate-500">
                                    <span>{prompt.mentionRate}%</span>
                                    {typeof prompt.mentionRateDelta === 'number' && (
                                      <span className={prompt.mentionRateDelta >= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                                        {prompt.mentionRateDelta > 0 ? '+' : ''}{prompt.mentionRateDelta}%
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-col text-xs text-slate-500">
                                  <span>{prompt.avgPosition}</span>
                                  {typeof prompt.avgPositionDelta === 'number' && (
                                    <span className={prompt.avgPositionDelta <= 0 ? 'text-emerald-600' : 'text-rose-500'}>
                                      {prompt.avgPositionDelta > 0 ? '+' : ''}{prompt.avgPositionDelta}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  {prompt.platforms.map((platform: string) => (
                                    <PlatformIcon key={platform} platform={platform} />
                                  ))}
                                </div>
                                <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="border-slate-200 bg-white text-slate-700"
                                    onClick={() => runPromptSimulation(prompt.id)}
                                    disabled={runningPromptId === prompt.id}
                                  >
                                    {runningPromptId === prompt.id ? 'Running...' : 'Run'}
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => deletePrompt(prompt.id)}>
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </Button>
                                </div>
                              </motion.div>

                              {/* Expanded content */}
                              {isExpanded && (
                                <div className="mt-4 ml-6 space-y-4">
                                  <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                      <p className="text-xs uppercase tracking-wide text-slate-400">Prompt tags</p>
                                      <span className="text-xs text-slate-400">Comma separated</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                      <Input
                                        className="flex-1 min-w-[220px] bg-white border-slate-200"
                                        placeholder="e.g. high_intent, competitive"
                                        value={tagValue}
                                        onChange={(event) => setTagDrafts(prev => ({ ...prev, [prompt.id]: event.target.value }))}
                                      />
                                      <Button
                                        size="sm"
                                        className="bg-slate-900 text-white hover:bg-slate-800"
                                        onClick={() => savePromptTags(prompt.id)}
                                      >
                                        Save tags
                                      </Button>
                                    </div>
                                  </div>

                                  {runHistory.length > 0 && (
                                    <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                                      <p className="text-xs uppercase tracking-wide text-slate-400">Run history</p>
                                      <div className="flex flex-wrap gap-2">
                                        {runHistory.slice(0, 4).map((run: any) => (
                                          <div key={run.id} className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                                            <div className="font-semibold text-slate-700">{run.status}</div>
                                            <div>{new Date(run.createdAt).toLocaleDateString()}</div>
                                            <div className="text-slate-400">{Array.isArray(run.models) ? run.models.join(', ') : ''}</div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                                    <div className="flex flex-wrap items-start justify-between gap-4">
                                      <div>
                                        <p className="text-xs uppercase tracking-wide text-slate-400">
                                          Discovery visibility score (basic)
                                        </p>
                                        <div className="flex items-baseline gap-2 mt-2">
                                          <span className="text-2xl font-semibold text-slate-900">
                                            {discoverySummary.visibilityScore}
                                          </span>
                                          <span className="text-xs text-slate-400">/ 100</span>
                                        </div>
                                        <p className="text-xs text-slate-400 mt-1">
                                          Based on {discoverySummary.totalRuns} runs
                                        </p>
                                      </div>
                                      <div className="text-right">
                                        <span className={`px-2 py-1 text-xs rounded-full ${discoverySummary.stabilityTone}`}>
                                          {discoverySummary.stabilityLabel}
                                        </span>
                                        <div className="text-xs text-slate-400 mt-1">
                                          Stability {stabilityDisplay}
                                        </div>
                                      </div>
                                    </div>
                                    <div>
                                      <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                        Top competitors
                                      </p>
                                      {discoverySummary.topCompetitors.length > 0 ? (
                                        <div className="flex flex-wrap gap-2 mt-2">
                                          {discoverySummary.topCompetitors.map((competitor) => (
                                            <span
                                              key={competitor.name}
                                              className="px-2 py-1 text-xs rounded-full"
                                              style={{ backgroundColor: competitor.color, color: '#fff' }}
                                            >
                                              {competitor.name} ({competitor.count})
                                            </span>
                                          ))}
                                        </div>
                                      ) : (
                                        <p className="text-xs text-slate-400 mt-2">No competitor mentions yet.</p>
                                      )}
                                    </div>
                                  </div>

                                  {topAnswers.length > 0 && (
                                    <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                                      <p className="text-xs uppercase tracking-wide text-slate-400">Top answers</p>
                                      <div className="space-y-3">
                                        {topAnswers.map((sim: any) => (
                                          <div key={sim.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
                                            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                                              <span>{sim.aiModel}</span>
                                              <span>{new Date(sim.createdAt).toLocaleDateString()}</span>
                                            </div>
                                            <p className="line-clamp-3">{sim.responseText}</p>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                  {isLoadingSims ? (
                                    <div className="flex items-center gap-2 text-sm text-slate-500">
                                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-slate-600" />
                                      Loading responses...
                                    </div>
                                  ) : filteredSimulations.length === 0 ? (
                                    <div className="text-sm text-slate-500 bg-slate-50 rounded-lg p-4">
                                      No responses yet. Click "Run" to simulate this prompt.
                                    </div>
                                  ) : (
                                    <div className="space-y-4">
                                      {filteredSimulations.map((sim: any) => {
                                        const citations = Array.isArray(sim.responseMetadata?.citations)
                                          ? sim.responseMetadata.citations
                                          : []
                                        const hasCitations = Boolean(sim.responseMetadata?.citationsPresent || citations.length > 0)
                                        const competitorMentions = Array.isArray(sim.mentionsCompetitors)
                                          ? sim.mentionsCompetitors
                                          : []
                                        const discoveredCompetitors = Array.isArray(sim?.analysisData?.newCompetitorsDiscovered)
                                          ? sim.analysisData.newCompetitorsDiscovered
                                          : []
                                        const mentionedCompetitors = competitorMentions.filter((comp: any) => comp?.mentioned)
                                        const competitorHighlights = new Map<string, { name: string; position?: number | null; source: 'tracked' | 'discovered' }>()
                                        mentionedCompetitors.forEach((comp: any) => {
                                          if (!comp?.name) return
                                          competitorHighlights.set(String(comp.name).toLowerCase(), {
                                            name: String(comp.name),
                                            position: typeof comp.position === 'number' ? comp.position : null,
                                            source: 'tracked',
                                          })
                                        })
                                        discoveredCompetitors.forEach((comp: any) => {
                                          if (!comp?.name) return
                                          const key = String(comp.name).toLowerCase()
                                          if (!competitorHighlights.has(key)) {
                                            competitorHighlights.set(key, {
                                              name: String(comp.name),
                                              position: null,
                                              source: 'discovered',
                                            })
                                          }
                                        })
                                        const competitorChips = Array.from(competitorHighlights.values())
                                        const responseText = sim.responseText || ''
                                        const mentionSummary = responseText
                                          ? getMentionSummary(responseText, [
                                            company?.name,
                                            ...competitorMentions.map((comp: any) => comp?.name),
                                            ...discoveredCompetitors.map((comp: any) => comp?.name),
                                          ])
                                          : []
                                        const highlightedResponse = responseText
                                          ? renderHighlightedText(responseText, mentionSummary)
                                          : null

                                        return (
                                        <div key={sim.id} className="bg-slate-50 rounded-lg p-4 space-y-3">
                                          {/* Response header */}
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              <PlatformIcon platform={sim.aiProvider} />
                                              <span className="text-sm font-medium text-slate-700">
                                                {sim.aiModel}
                                              </span>
                                              <span className="text-xs text-slate-400">
                                                {new Date(sim.createdAt).toLocaleString()}
                                              </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              {sim.mentionsCompany && (
                                                <span className="px-2 py-0.5 text-xs bg-emerald-100 text-emerald-700 rounded-full">
                                                  Mentioned
                                                </span>
                                              )}
                                              {hasCitations ? (
                                                <span className="px-2 py-0.5 text-xs bg-sky-100 text-sky-700 rounded-full">
                                                  Citations
                                                </span>
                                              ) : (
                                                <span className="px-2 py-0.5 text-xs bg-slate-100 text-slate-600 rounded-full">
                                                  No citations
                                                </span>
                                              )}
                                              {sim.recommendationPosition && (
                                                <span className="px-2 py-0.5 text-xs bg-sky-100 text-sky-700 rounded-full">
                                                  #{sim.recommendationPosition}
                                                </span>
                                              )}
                                              {sim.sentiment && (
                                                <span className={`px-2 py-0.5 text-xs rounded-full ${
                                                  sim.sentiment === 'positive' ? 'bg-emerald-100 text-emerald-700' :
                                                  sim.sentiment === 'negative' ? 'bg-red-100 text-red-700' :
                                                  'bg-slate-100 text-slate-700'
                                                }`}>
                                                  {sim.sentiment}
                                                </span>
                                              )}
                                              {sim.presenceQuality && (
                                                <span className={`px-2 py-0.5 text-xs rounded-full ${
                                                  sim.presenceQuality === 'PRIMARY' ? 'bg-emerald-100 text-emerald-700' :
                                                  sim.presenceQuality === 'SECONDARY' ? 'bg-sky-100 text-sky-700' :
                                                  sim.presenceQuality === 'MENTION' ? 'bg-amber-100 text-amber-700' :
                                                  'bg-slate-100 text-slate-600'
                                                }`}>
                                                  {sim.presenceQuality}
                                                </span>
                                              )}
                                            </div>
                                          </div>

                                          {/* Response text */}
                                          {sim.responseText && (
                                            <div className="text-sm text-slate-600 whitespace-pre-wrap bg-white rounded-lg p-3 border border-slate-200 max-h-64 overflow-y-auto">
                                              {highlightedResponse || sim.responseText}
                                            </div>
                                          )}

                                          {mentionSummary.length > 0 && (
                                            <div className="space-y-2">
                                              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                                Mentions in response
                                              </p>
                                              <div className="flex flex-wrap gap-2">
                                                {mentionSummary.map((item) => (
                                                  <span
                                                    key={item.name}
                                                    className="px-2 py-1 text-xs rounded-full"
                                                    style={{ backgroundColor: item.color, color: '#fff' }}
                                                  >
                                                    {item.name} · {item.count}
                                                  </span>
                                                ))}
                                              </div>
                                            </div>
                                          )}

                                          {competitorChips.length > 0 ? (
                                            <div className="space-y-2">
                                              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                                Competitors in response
                                              </p>
                                              <div className="flex flex-wrap gap-2">
                                                {competitorChips.map((comp, index: number) => {
                                                  const position = typeof comp.position === 'number' ? comp.position : null
                                                  const label = `${comp.name}${position ? ` #${position}` : ''}`
                                                  return (
                                                    <span
                                                      key={`${comp.name}-${index}`}
                                                      className={`px-2 py-1 text-xs rounded-full ${
                                                        comp.source === 'discovered'
                                                          ? 'bg-sky-100 text-sky-700'
                                                          : 'bg-amber-100 text-amber-700'
                                                      }`}
                                                    >
                                                      {label}{comp.source === 'discovered' ? ' · New' : ''}
                                                    </span>
                                                  )
                                                })}
                                              </div>
                                            </div>
                                          ) : (
                                            <div className="text-xs text-slate-400">
                                              No competitors mentioned in this response.
                                            </div>
                                          )}

                                          {/* Citations */}
                                          {citations.length > 0 && (
                                            <div className="space-y-2">
                                              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                                                Citations ({citations.length})
                                              </p>
                                              <div className="flex flex-wrap gap-2">
                                                {citations.map((citation: any, idx: number) => (
                                                  <a
                                                    key={idx}
                                                    href={citation.url || citation}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-xs text-sky-600 hover:text-sky-700 bg-sky-50 px-2 py-1 rounded hover:bg-sky-100 transition-colors truncate max-w-xs"
                                                    title={citation.url || citation}
                                                  >
                                                    {citation.title || citation.url || citation}
                                                  </a>
                                                ))}
                                              </div>
                                            </div>
                                          )}

                                          {/* Analysis data */}
                                          {sim.analysisData && (
                                            <details className="text-xs">
                                              <summary className="text-slate-500 cursor-pointer hover:text-slate-700">
                                                View analysis details
                                              </summary>
                                              <pre className="mt-2 p-2 bg-white rounded border border-slate-200 overflow-x-auto text-slate-600">
                                                {JSON.stringify(sim.analysisData, null, 2)}
                                              </pre>
                                            </details>
                                          )}
                                        </div>
                                        )
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}
                            </motion.div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              </motion.div>
            )}

            {promptRows.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 }}
              >
              <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm shadow-sm">
                <CardContent className="p-6 space-y-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600">
                          <BarChart3 className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Coverage matrix</span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900">Prompt × platform coverage</h2>
                      <p className="text-sm text-slate-500 mt-1">Spot gaps where prompts underperform on specific engines.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {['visibility', 'avgPosition'].map(metric => (
                        <motion.button
                          key={metric}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => setCoverageMetric(metric)}
                          className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${
                            coverageMetric === metric
                              ? 'bg-gradient-to-r from-slate-900 to-slate-800 text-white border-slate-900 shadow-sm'
                              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {metric === 'visibility' ? 'Visibility' : 'Avg position'}
                        </motion.button>
                      ))}
                    </div>
                  </div>

                  {coveragePlatforms.length === 0 || coverageRows.length === 0 ? (
                    <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-6">
                      Run simulations to populate the coverage matrix.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <div
                        className="grid gap-2 text-sm"
                        style={{ gridTemplateColumns: `minmax(240px, 2fr) repeat(${coveragePlatforms.length}, minmax(160px, 1fr))` }}
                      >
                        <div className="text-xs uppercase tracking-wide text-slate-400">Prompt</div>
                        {coveragePlatforms.map((platform: string) => (
                          <div key={platform} className="text-xs uppercase tracking-wide text-slate-400">
                            {platform}
                          </div>
                        ))}

                        {coverageRows.map((row: any) => (
                          <div key={row.promptId} className="contents">
                            <div className="pr-2">
                              <p className="font-medium text-slate-700 line-clamp-2">{row.promptText}</p>
                              <p className="text-xs text-slate-400 mt-1">
                                {row.topic ? `${row.topic} • ` : ''}{row.category || 'general'}
                              </p>
                            </div>
                            {coveragePlatforms.map((platform: string) => {
                              const cell = row.values?.[platform]
                              const intensity = getCoverageIntensity(cell)
                              return (
                                <div
                                  key={`${row.promptId}-${platform}`}
                                  className="rounded-lg border border-slate-200 p-3"
                                  style={{ backgroundColor: `rgba(16, 185, 129, ${0.06 + intensity * 0.5})` }}
                                >
                                  <div className="flex items-center justify-between text-xs text-slate-500">
                                    <span className="font-semibold text-slate-800">{formatCoverageValue(cell)}</span>
                                    <span>{cell?.mentions ?? 0}/{cell?.totalSimulations ?? 0}</span>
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
              </motion.div>
            )}
      </div>
    </AppShell>
  )
}
