'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PlatformIcon } from '@/components/platform-icon'
import { Users, TrendingUp, TrendingDown, Target, Zap, Trophy, Eye, Plus, ExternalLink, ArrowRight, Sparkles, Crown, ChevronRight } from 'lucide-react'
import api from '@/lib/api'
import { formatPercentage } from '@/lib/utils'

export default function CompetitorsPage() {
  const params = useParams()
  const companyId = params.id as string

  const [competitors, setCompetitors] = useState<any[]>([])
  const [company, setCompany] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCompetitor, setNewCompetitor] = useState({ name: '', websiteUrl: '' })
  const [competitorComparison, setCompetitorComparison] = useState<any[]>([])
  const [sovMetrics, setSovMetrics] = useState<any>(null)
  const [topicMetrics, setTopicMetrics] = useState<any[]>([])
  const [companyTopics, setCompanyTopics] = useState<string[]>([])
  const [selectedCompetitor, setSelectedCompetitor] = useState<any>(null)
  const [competitorDetails, setCompetitorDetails] = useState<Record<string, any>>({})
  const [detailLoading, setDetailLoading] = useState(false)
  const [showAllVisibility, setShowAllVisibility] = useState(false)
  const [showAllClusters, setShowAllClusters] = useState(false)

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      const [
        companyRes,
        competitorsRes,
        competitorsMetricsRes,
        sovRes,
        topicsRes,
        topicMetricsRes,
      ] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/companies/${companyId}/competitors`),
        api.get(`/analytics/company/${companyId}/competitors?days=7&compareDays=7`).catch(() => ({ data: { comparison: [] } })),
        api.get(`/analytics/company/${companyId}/sov`).catch(() => ({ data: null })),
        api.get(`/companies/${companyId}/topics`).catch(() => ({ data: { topics: [] } })),
        api.get(`/analytics/company/${companyId}/topics`).catch(() => ({ data: { topics: [] } })),
      ])

      setCompany(companyRes.data.company)
      setCompetitors(competitorsRes.data.competitors || [])
      setCompetitorComparison(competitorsMetricsRes.data.comparison || [])
      setSovMetrics(sovRes.data)
      setCompanyTopics(Array.isArray(topicsRes.data.topics) ? topicsRes.data.topics : [])
      setTopicMetrics(Array.isArray(topicMetricsRes.data.topics) ? topicMetricsRes.data.topics : [])
    } catch (err) {
      console.error('Failed to load data:', err)
    } finally {
      setLoading(false)
    }
  }

  const addCompetitor = async () => {
    if (!newCompetitor.name.trim()) {
      alert('Please enter competitor name')
      return
    }

    try {
      await api.post(`/companies/${companyId}/competitors`, newCompetitor)
      setNewCompetitor({ name: '', websiteUrl: '' })
      setShowAddForm(false)
      await loadData()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to add competitor')
    }
  }

  const deleteCompetitor = async (competitorId: string) => {
    if (!confirm('Remove this competitor?')) return

    try {
      await api.delete(`/companies/${companyId}/competitors/${competitorId}`)
      await loadData()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to remove competitor')
    }
  }

  const stats = useMemo(() => {
    const manual = competitors.filter(comp => comp.source === 'MANUAL').length
    const auto = competitors.filter(comp => comp.source !== 'MANUAL').length
    return [
      { label: 'Total competitors', value: competitors.length },
      { label: 'Auto-discovered', value: auto },
      { label: 'Manual entries', value: manual },
    ]
  }, [competitors])

  const comparisonMap = useMemo(() => {
    const map = new Map<string, any>()
    competitorComparison.forEach((comp: any) => {
      if (comp?.name) {
        map.set(comp.name.toLowerCase(), comp)
      }
    })
    return map
  }, [competitorComparison])

  const competitorCards = useMemo(() => {
    return competitors.map(comp => {
      const metrics = comp?.name ? comparisonMap.get(comp.name.toLowerCase()) : null
      return { ...comp, metrics }
    })
  }, [competitors, comparisonMap])

  const weakTopics = useMemo(() => {
    return [...topicMetrics]
      .filter(topic => topic?.topic)
      .sort((a, b) => (a.visibility ?? 0) - (b.visibility ?? 0))
      .slice(0, 3)
      .map(topic => topic.topic)
  }, [topicMetrics])

  const highlights = useMemo(() => {
    const companyShare = typeof sovMetrics?.shareOfVoice === 'number' ? sovMetrics.shareOfVoice : null
    const comparison = competitorComparison.filter(comp => typeof comp.shareOfVoice === 'number')
    const deadZoneCount = comparison.filter(comp => (comp.mentions ?? 0) === 0).length

    // Build a name->logoUrl lookup from the competitors array
    const logoMap = new Map<string, string>()
    competitors.forEach(c => {
      if (c.name && c.logoUrl) logoMap.set(c.name.toLowerCase(), c.logoUrl)
    })

    let closest = null as any
    if (companyShare !== null && comparison.length > 0) {
      closest = comparison.reduce((best, comp) => {
        const diff = Math.abs((comp.shareOfVoice ?? 0) - companyShare)
        if (!best || diff < best.diff) {
          return { comp, diff }
        }
        return best
      }, null as any)?.comp
      if (closest) closest = { ...closest, logoUrl: logoMap.get(closest.name?.toLowerCase()) || null }
    }

    let emerging = [...comparison]
      .filter(comp => typeof comp?.delta?.shareOfVoice === 'number' && comp.delta.shareOfVoice > 0)
      .sort((a, b) => (b.delta?.shareOfVoice ?? -Infinity) - (a.delta?.shareOfVoice ?? -Infinity))[0]
    if (emerging) emerging = { ...emerging, logoUrl: logoMap.get(emerging.name?.toLowerCase()) || null }

    return {
      closest,
      emerging: emerging || null,
      deadZoneCount,
    }
  }, [competitorComparison, sovMetrics, competitors])

  const competitorClusters = useMemo(() => {
    const sorted = [...competitorCards].sort((a, b) => {
      const aShare = a.metrics?.shareOfVoice ?? 0
      const bShare = b.metrics?.shareOfVoice ?? 0
      return bShare - aShare
    })

    return {
      direct: sorted.slice(0, 2),
      indirect: sorted.slice(2, 5),
      peripheral: sorted.slice(5),
    }
  }, [competitorCards])

  const comparisonRows = useMemo(() => {
    const rows = competitorComparison.map(item => ({
      name: item.name,
      shareOfVoice: item.shareOfVoice ?? 0,
      mentions: item.mentions ?? 0,
      totalSimulations: item.totalSimulations ?? 0,
      firstPositions: item.firstPositions ?? 0,
      deltaShareOfVoice: item.delta?.shareOfVoice ?? null,
      deltaMentions: item.delta?.mentions ?? null,
      rankChange: item.delta?.rankChange ?? null,
      type: 'competitor',
    }))

    if (sovMetrics) {
      rows.push({
        name: company?.name || 'Your brand',
        shareOfVoice: sovMetrics.shareOfVoice ?? 0,
        mentions: sovMetrics.companyMentions ?? 0,
        totalSimulations: sovMetrics.totalSimulations ?? 0,
        firstPositions: sovMetrics.firstPositions ?? 0,
        deltaShareOfVoice: null,
        deltaMentions: null,
        rankChange: null,
        type: 'company',
      })
    }

    rows.sort((a, b) => b.shareOfVoice - a.shareOfVoice)
    return rows.map((row, index) => ({ ...row, rank: index + 1 }))
  }, [competitorComparison, sovMetrics, company])

  const getTrendIndicator = (metrics: any): { label: string; icon: string; tone: 'positive' | 'negative' | 'neutral' } => {
    const delta = metrics?.delta?.shareOfVoice
    if (typeof delta !== 'number') {
      return { label: 'Flat', icon: '→', tone: 'neutral' }
    }
    if (delta > 0.8) {
      return { label: 'Improving', icon: '↑', tone: 'positive' }
    }
    if (delta < -0.8) {
      return { label: 'Dropping', icon: '↓', tone: 'negative' }
    }
    return { label: 'Flat', icon: '→', tone: 'neutral' }
  }

  const getCompetitorReason = (competitor: any) => {
    if (competitor?.overview) {
      const sentence = competitor.overview.split('. ')[0]
      return sentence || competitor.overview
    }
    if (companyTopics.length > 0) {
      return `Shared category keywords: ${companyTopics.slice(0, 2).join(', ')}`
    }
    return 'Compared based on shared category signals.'
  }

  const getEdgeTopic = (competitor: any) => {
    if (weakTopics.length === 0) {
      return companyTopics.length > 0 ? companyTopics[0] : null
    }
    const overview = (competitor?.overview || '').toLowerCase()
    const matched = weakTopics.find(topic => overview.includes(topic.toLowerCase()))
    return matched || weakTopics[0]
  }

  const openCompetitor = async (competitor: any) => {
    setSelectedCompetitor(competitor)
    if (!competitor?.id) return
    if (competitorDetails[competitor.id]) return
    setDetailLoading(true)
    try {
      const res = await api.get(`/analytics/company/${companyId}/competitors/${competitor.id}/details?days=30`)
      setCompetitorDetails(prev => ({ ...prev, [competitor.id]: res.data }))
    } catch (err) {
      console.error('Failed to load competitor details:', err)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeCompetitor = () => {
    setSelectedCompetitor(null)
  }

  const selectedDetail = selectedCompetitor ? competitorDetails[selectedCompetitor.id] : null

  const renderCompetitorCard = (competitor: any) => {
    const metrics = competitor.metrics || {}
    const trend = getTrendIndicator(metrics)
    const edgeTopic = getEdgeTopic(competitor)
    const reason = getCompetitorReason(competitor)

    return (
      <CompetitorCard
        key={competitor.id}
        competitor={competitor}
        metrics={metrics}
        trend={trend}
        reason={reason}
        edgeTopic={edgeTopic}
        onDelete={() => deleteCompetitor(competitor.id)}
        onViewDetails={() => openCompetitor(competitor)}
      />
    )
  }

  if (loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading competitor intelligence..." />
      </AppShell>
    )
  }

  return (
    <AppShell companyId={companyId} companyName={company?.name} companyLogoUrl={company?.logoUrl}>
      <PageHeader
        badge="Competitors"
        title={`${company?.name || 'Brand'} competitors`}
        subtitle="Discovery prompts only. These are not your assumed competitors; these are the brands AI believes are relevant."
        logoUrl={company?.logoUrl}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button
                variant="outline"
                size="sm"
                className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                onClick={() => setShowAddForm(!showAddForm)}
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                {showAddForm ? 'Close form' : 'Add competitor'}
              </Button>
            </motion.div>
            <Link href={`/companies/${companyId}/leaderboard`}>
              <motion.div whileHover={{ scale: 1.02, boxShadow: '0 10px 20px -5px rgba(0, 0, 0, 0.2)' }} whileTap={{ scale: 0.98 }}>
                <Button size="sm" className="bg-gradient-to-r from-slate-900 to-slate-800 text-white hover:from-slate-800 hover:to-slate-700 shadow-lg shadow-slate-900/20">
                  <Trophy className="w-3.5 h-3.5 mr-1.5" />
                  View leaderboard
                </Button>
              </motion.div>
            </Link>
          </div>
        }
      />

      <div className="space-y-8">
        {company?.analysisStatus !== 'COMPLETED' && (
          <Card className="border-amber-200 bg-amber-50/80">
            <CardContent className="p-4 text-sm text-amber-700">
              {company?.analysisStatus === 'PROCESSING'
                ? 'Analysis is still running. Competitor analytics will populate once simulations run.'
                : 'Analysis is incomplete. Update competitors in Brand Hub and re-run simulations.'}
            </CardContent>
          </Card>
        )}

            {/* Premium Highlight Cards */}
            <div className="grid gap-4 md:grid-cols-3">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
              >
                <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm h-full">
                  <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl -mr-12 -mt-12" />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600">
                        <Target className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Closest Competitor</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {highlights.closest?.logoUrl && (
                        <img
                          src={highlights.closest.logoUrl}
                          alt={highlights.closest.name}
                          className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-sm"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        />
                      )}
                      <div className="text-xl font-bold text-slate-900">{highlights.closest?.name || '—'}</div>
                    </div>
                    <p className="text-sm text-slate-500">
                      {highlights.closest && typeof sovMetrics?.shareOfVoice === 'number'
                        ? `Within ${Math.abs((highlights.closest.shareOfVoice ?? 0) - sovMetrics.shareOfVoice).toFixed(1)}% discovery SOV`
                        : 'Compare discovery share of voice to find your closest peer'}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
              >
                <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-emerald-50/50 backdrop-blur-sm h-full">
                  <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/10 rounded-full blur-2xl -mr-12 -mt-12" />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Emerging Competitor</span>
                    </div>
                    <div className="flex items-center gap-3">
                      {highlights.emerging?.logoUrl && (
                        <img
                          src={highlights.emerging.logoUrl}
                          alt={highlights.emerging.name}
                          className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-1 shadow-sm"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        />
                      )}
                      <div className="text-xl font-bold text-slate-900">{highlights.emerging?.name || '—'}</div>
                    </div>
                    <p className="text-sm text-slate-500">
                      {typeof highlights.emerging?.delta?.shareOfVoice === 'number'
                        ? `+${highlights.emerging.delta.shareOfVoice.toFixed(1)}% discovery SOV vs last week`
                        : 'No emerging competitor yet'}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
              >
                <Card className="relative overflow-hidden border-slate-200/60 bg-gradient-to-br from-white to-rose-50/50 backdrop-blur-sm h-full">
                  <div className="absolute top-0 right-0 w-24 h-24 bg-rose-500/10 rounded-full blur-2xl -mr-12 -mt-12" />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600">
                        <Eye className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Dead-zone Competitors</span>
                    </div>
                    <div className="text-xl font-bold text-slate-900">{highlights.deadZoneCount}</div>
                    <p className="text-sm text-slate-500">0 discovery mentions in the last 7 days</p>
                  </CardContent>
                </Card>
              </motion.div>
            </div>

            {/* Premium Leaderboard CTA */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
            >
              <Card className="relative overflow-hidden border-emerald-200/60 bg-gradient-to-r from-emerald-50/90 via-teal-50/80 to-cyan-50/70 backdrop-blur-sm">
                <div className="absolute top-0 right-0 w-40 h-40 bg-emerald-400/20 rounded-full blur-3xl -mr-20 -mt-20" />
                <div className="absolute bottom-0 left-0 w-32 h-32 bg-teal-400/20 rounded-full blur-3xl -ml-16 -mb-16" />
                <CardContent className="p-6 flex flex-col md:flex-row items-center justify-between gap-6 relative z-10">
                  <div className="flex items-center gap-5">
                    <motion.div
                      className="p-4 rounded-2xl bg-gradient-to-br from-yellow-400 to-amber-500 shadow-lg shadow-amber-500/30"
                      animate={{ rotate: [0, -5, 5, 0] }}
                      transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    >
                      <Trophy className="w-8 h-8 text-white" />
                    </motion.div>
                    <div>
                      <h3 className="text-xl font-bold text-slate-900">Competitor Battle Arena</h3>
                      <p className="text-sm text-slate-600 mt-1">Track discovery rankings, win streaks, head-to-head battles, and new competitors from AI responses</p>
                    </div>
                  </div>
                  <Link href={`/companies/${companyId}/leaderboard`}>
                    <motion.div whileHover={{ scale: 1.02, x: 5 }} whileTap={{ scale: 0.98 }}>
                      <Button className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white whitespace-nowrap shadow-lg shadow-emerald-500/30 px-6 py-5">
                        View Leaderboard
                        <ArrowRight className="w-4 h-4 ml-2" />
                      </Button>
                    </motion.div>
                  </Link>
                </CardContent>
              </Card>
            </motion.div>

            {/* Stats Grid */}
            <div className="grid gap-4 md:grid-cols-3">
              {stats.map((stat, idx) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.5 + idx * 0.1 }}
                >
                  <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm hover:shadow-md transition-shadow">
                    <CardContent className="p-5">
                      <div className="flex items-center gap-3">
                        <div className="p-2 rounded-xl bg-slate-100 text-slate-600">
                          <Users className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{stat.label}</p>
                          <p className="text-2xl font-bold text-slate-900 mt-1">{stat.value}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>

            {competitorCards.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
              >
              <Card className="border-2 border-dashed border-slate-200 bg-gradient-to-br from-white to-slate-50/50">
                <CardContent className="p-12 text-center">
                  <motion.div
                    className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-500/10 to-purple-500/10 flex items-center justify-center mx-auto mb-6"
                    initial={{ scale: 0.8 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.1 }}
                  >
                    <Users className="w-10 h-10 text-blue-500" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-slate-900 mb-2">No competitors yet</h3>
                  <p className="text-slate-500 max-w-md mx-auto mb-6">Add competitors to track how AI talks about them vs your brand across different answer engines</p>
                  <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                    <Button
                      onClick={() => setShowAddForm(true)}
                      className="bg-gradient-to-r from-slate-900 to-slate-800 text-white shadow-lg shadow-slate-900/20"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Competitor
                    </Button>
                  </motion.div>
                </CardContent>
              </Card>
              </motion.div>
            ) : (
              <motion.section
                className="space-y-8"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Competitor clusters</h2>
                    <p className="text-sm text-slate-500">Grouped by direct overlap, substitutes, and peripheral brands.</p>
                  </div>
                </div>

                <ClusterSection
                  title="Direct replacements"
                  description="Closest competitors with the most discovery share-of-voice overlap."
                  competitors={competitorClusters.direct}
                  renderCompetitor={renderCompetitorCard}
                  icon={<Crown className="w-4 h-4" />}
                  iconColor="text-amber-600"
                  iconBg="bg-amber-500/10"
                  showAll={showAllClusters}
                  onToggleShowAll={() => setShowAllClusters(!showAllClusters)}
                  maxInitial={10}
                />
                <ClusterSection
                  title="Indirect substitutes"
                  description="Adjacent tools that appear in similar AI conversations."
                  competitors={competitorClusters.indirect}
                  renderCompetitor={renderCompetitorCard}
                  icon={<Target className="w-4 h-4" />}
                  iconColor="text-blue-600"
                  iconBg="bg-blue-500/10"
                  showAll={showAllClusters}
                  onToggleShowAll={() => setShowAllClusters(!showAllClusters)}
                  maxInitial={10}
                />
                <ClusterSection
                  title="Peripheral brands"
                  description="Low-mention or emerging brands worth watching."
                  competitors={competitorClusters.peripheral}
                  renderCompetitor={renderCompetitorCard}
                  icon={<Eye className="w-4 h-4" />}
                  iconColor="text-slate-600"
                  iconBg="bg-slate-500/10"
                  showAll={showAllClusters}
                  onToggleShowAll={() => setShowAllClusters(!showAllClusters)}
                  maxInitial={10}
                />
              </motion.section>
            )}

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
            <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600">
                      <TrendingUp className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-900">Discovery visibility</h2>
                      <p className="text-sm text-slate-500">Discovery prompts only. Rank changes, deltas, and first-position wins.</p>
                    </div>
                  </div>
                  {comparisonRows.length > 10 && (
                    <button
                      onClick={() => setShowAllVisibility(!showAllVisibility)}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors text-sm font-medium text-slate-700"
                    >
                      <span>{comparisonRows.length} brands</span>
                      <svg
                        className={`w-4 h-4 transition-transform ${showAllVisibility ? 'rotate-180' : ''}`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  )}
                </div>
                {comparisonRows.length === 0 ? (
                  <div className="text-sm text-slate-500 text-center py-6">Run simulations to populate mention stats.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <div className="min-w-[760px]">
                      <div className="grid grid-cols-[0.6fr_1.6fr_1fr_1fr_1fr_1fr] text-xs uppercase tracking-wide text-slate-400 pb-2 border-b border-slate-200">
                        <span>Rank</span>
                        <span>Brand</span>
                        <span>Discovery SOV</span>
                        <span>Discovery mentions</span>
                        <span>First wins</span>
                        <span>Trend</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {(showAllVisibility ? comparisonRows : comparisonRows.slice(0, 10)).map(row => {
                          const rankChange = typeof row.rankChange === 'number'
                            ? `${row.rankChange > 0 ? '↑' : row.rankChange < 0 ? '↓' : '→'}${Math.abs(row.rankChange)}`
                            : '—'
                          const trend = row.type === 'company'
                            ? { icon: '—', label: '—', tone: 'neutral' }
                            : getTrendIndicator({ delta: { shareOfVoice: row.deltaShareOfVoice } })
                          return (
                            <div key={`${row.type}-${row.name}`} className="grid grid-cols-[0.6fr_1.6fr_1fr_1fr_1fr_1fr] items-center py-3 text-sm">
                              <div className="text-slate-700">
                                #{row.rank}
                                <span className="ml-2 text-xs text-slate-400">{rankChange}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`h-2 w-2 rounded-full ${row.type === 'company' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                                <span className={row.type === 'company' ? 'font-semibold text-slate-800' : 'text-slate-600'}>
                                  {row.name}
                                </span>
                              </div>
                              <div className="text-slate-700">
                                {formatPercentage(row.shareOfVoice ?? 0)}
                                <span className={`ml-2 text-xs ${
                                  typeof row.deltaShareOfVoice === 'number'
                                    ? row.deltaShareOfVoice >= 0
                                      ? 'text-emerald-600'
                                      : 'text-rose-500'
                                    : 'text-slate-400'
                                }`}>
                                  {typeof row.deltaShareOfVoice === 'number'
                                    ? `${row.deltaShareOfVoice > 0 ? '+' : ''}${row.deltaShareOfVoice.toFixed(1)}`
                                    : '—'}
                                </span>
                              </div>
                              <div className="text-slate-600">
                                {row.mentions}
                                <span className={`ml-2 text-xs ${
                                  typeof row.deltaMentions === 'number'
                                    ? row.deltaMentions >= 0
                                      ? 'text-emerald-600'
                                      : 'text-rose-500'
                                    : 'text-slate-400'
                                }`}>
                                  {typeof row.deltaMentions === 'number'
                                    ? `${row.deltaMentions > 0 ? '+' : ''}${row.deltaMentions}`
                                    : '—'}
                                </span>
                              </div>
                              <span className="text-slate-600">{row.firstPositions}</span>
                              <span className={`text-sm ${
                                trend.tone === 'positive'
                                  ? 'text-emerald-600'
                                  : trend.tone === 'negative'
                                    ? 'text-rose-500'
                                    : 'text-slate-500'
                              }`}>
                                {trend.icon} {trend.label}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {!showAllVisibility && comparisonRows.length > 10 && (
                      <div className="pt-4 mt-4 border-t border-slate-200">
                        <button
                          onClick={() => setShowAllVisibility(true)}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-medium text-slate-700"
                        >
                          <span>Show all {comparisonRows.length} brands</span>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                    )}

                    {showAllVisibility && comparisonRows.length > 10 && (
                      <div className="pt-4 mt-4 border-t border-slate-200">
                        <button
                          onClick={() => setShowAllVisibility(false)}
                          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-medium text-slate-700"
                        >
                          <span>Show less</span>
                          <svg className="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      </div>
                    )}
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
              <Card className="border-slate-200/60 bg-gradient-to-br from-white to-slate-50/80 backdrop-blur-sm overflow-hidden">
                <CardContent className="p-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Users className="w-5 h-5 text-blue-500" />
                    <h3 className="text-lg font-semibold text-slate-900">Add New Competitor</h3>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Competitor Name</Label>
                      <Input
                        className="bg-white/80 border-slate-200 mt-1.5 rounded-xl focus:ring-2 focus:ring-blue-500/20"
                        placeholder="Competitor Inc"
                        value={newCompetitor.name}
                        onChange={(e) => setNewCompetitor({ ...newCompetitor, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Website URL (optional)</Label>
                      <Input
                        className="bg-white/80 border-slate-200 mt-1.5 rounded-xl focus:ring-2 focus:ring-blue-500/20"
                        placeholder="https://competitor.com"
                        value={newCompetitor.websiteUrl}
                        onChange={(e) => setNewCompetitor({ ...newCompetitor, websiteUrl: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 mt-5">
                    <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                      <Button className="bg-gradient-to-r from-blue-600 to-blue-500 text-white hover:from-blue-500 hover:to-blue-400 shadow-lg shadow-blue-500/20" onClick={addCompetitor}>
                        Add competitor
                      </Button>
                    </motion.div>
                    <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                      <Button
                        variant="outline"
                        className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        onClick={() => setShowAddForm(false)}
                      >
                        Cancel
                      </Button>
                    </motion.div>
                  </div>
                </CardContent>
              </Card>
              </motion.div>
            )}
            </AnimatePresence>
      </div>

      {selectedCompetitor && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-slate-900/40" onClick={closeCompetitor} />
          <div className="relative h-full w-full max-w-md bg-white shadow-2xl overflow-y-auto">
            <div className="p-6 border-b border-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{selectedCompetitor.name}</h3>
                  <p className="text-sm text-slate-500">Competitor insight snapshot</p>
                </div>
                <Button variant="ghost" size="sm" onClick={closeCompetitor}>
                  Close
                </Button>
              </div>
            </div>
            <div className="p-6 space-y-6">
              {detailLoading && (
                <div className="text-sm text-slate-500">Loading competitor insights...</div>
              )}

              {!detailLoading && !selectedDetail && (
                <div className="text-sm text-slate-500">No competitor details available yet.</div>
              )}

              {!detailLoading && selectedDetail && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="text-xs text-slate-500">Discovery SOV</div>
                      <div className="text-lg font-semibold text-slate-900">
                        {formatPercentage(selectedDetail.shareOfVoice ?? 0)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3">
                      <div className="text-xs text-slate-500">Outranked you</div>
                      <div className="text-lg font-semibold text-slate-900">
                        {selectedDetail.outrankedDays ?? 0} days
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-3">Discovery mentions by platform</h4>
                    {selectedDetail.platforms?.length ? (
                      <div className="space-y-2">
                        {selectedDetail.platforms.slice(0, 6).map((platform: any) => (
                          <div key={platform.platform} className="flex items-center justify-between text-sm text-slate-600">
                            <div className="flex items-center gap-2">
                              <PlatformIcon platform={platform.platform} />
                              <span>{platform.platform}</span>
                            </div>
                            <span className="font-medium text-slate-900">
                              {formatPercentage(platform.shareOfVoice ?? 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">No platform data yet.</div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-3">Discovery mentions by topic</h4>
                    {selectedDetail.topics?.length ? (
                      <div className="space-y-2">
                        {selectedDetail.topics.slice(0, 6).map((topic: any) => (
                          <div key={topic.topic} className="flex items-center justify-between text-sm text-slate-600">
                            <span>{topic.topic}</span>
                            <span className="font-medium text-slate-900">{formatPercentage(topic.shareOfVoice ?? 0)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">No topic data yet.</div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 mb-3">AI citations</h4>
                    {selectedDetail.citations?.length ? (
                      <div className="space-y-2">
                        {selectedDetail.citations.slice(0, 6).map((citation: string) => (
                          <a
                            key={citation}
                            href={citation}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm text-emerald-600 hover:text-emerald-700 block truncate"
                          >
                            {citation.replace('https://', '').replace('http://', '')}
                          </a>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">No citations captured yet.</div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}

function ClusterSection({
  title,
  description,
  competitors,
  renderCompetitor,
  icon,
  iconColor = 'text-slate-600',
  iconBg = 'bg-slate-500/10',
  showAll = false,
  onToggleShowAll,
  maxInitial = 10,
}: {
  title: string
  description: string
  competitors: any[]
  renderCompetitor: (competitor: any) => JSX.Element
  icon?: React.ReactNode
  iconColor?: string
  iconBg?: string
  showAll?: boolean
  onToggleShowAll?: () => void
  maxInitial?: number
}) {
  const displayedCompetitors = showAll ? competitors : competitors.slice(0, maxInitial)
  const hasMore = competitors.length > maxInitial

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {icon && (
            <div className={`p-2 rounded-xl ${iconBg} ${iconColor}`}>
              {icon}
            </div>
          )}
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            <p className="text-sm text-slate-500">{description}</p>
          </div>
        </div>
        {hasMore && onToggleShowAll && (
          <button
            onClick={onToggleShowAll}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors text-sm font-medium text-slate-700"
          >
            <span>{competitors.length} competitors</span>
            <svg
              className={`w-4 h-4 transition-transform ${showAll ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        )}
      </div>
      {competitors.length === 0 ? (
        <div className="text-sm text-slate-400 border-2 border-dashed border-slate-200 rounded-xl p-6 text-center bg-slate-50/50">
          No competitors in this cluster yet.
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {displayedCompetitors.map(renderCompetitor)}
          </div>
          {hasMore && onToggleShowAll && (
            <div className="pt-2">
              <button
                onClick={onToggleShowAll}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors text-sm font-medium text-slate-700 border border-slate-200"
              >
                <span>{showAll ? 'Show less' : `Show all ${competitors.length} competitors`}</span>
                <svg
                  className={`w-4 h-4 transition-transform ${showAll ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function CompetitorCard({
  competitor,
  metrics,
  trend,
  reason,
  edgeTopic,
  onDelete,
  onViewDetails,
}: {
  competitor: any
  metrics: any
  trend: { label: string; icon: string; tone: 'positive' | 'negative' | 'neutral' }
  reason: string
  edgeTopic: string | null
  onDelete: () => void
  onViewDetails: () => void
}) {
  const trendTone = {
    positive: 'bg-emerald-100 text-emerald-700',
    negative: 'bg-rose-100 text-rose-700',
    neutral: 'bg-slate-100 text-slate-600',
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
    >
      <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm hover:shadow-lg transition-all h-full">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-slate-100 to-slate-50 flex items-center justify-center overflow-hidden border border-slate-200/50 shadow-sm">
                  {competitor.logoUrl ? (
                    <img src={competitor.logoUrl} alt={`${competitor.name} logo`} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-base font-bold text-slate-400">{competitor.name?.[0]}</span>
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{competitor.name}</h3>
                  {competitor.websiteUrl && (
                    <a
                      href={competitor.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-slate-500 hover:text-blue-600 flex items-center gap-1"
                    >
                      {competitor.websiteUrl.replace('https://', '').replace('http://', '')}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              onClick={onDelete}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </motion.button>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {metrics?.rank && (
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-semibold">
                Rank #{metrics.rank}
              </span>
            )}
            <span className={`px-2.5 py-1 rounded-lg font-semibold ${trendTone[trend.tone]}`}>
              {trend.icon} {trend.label}
            </span>
            {edgeTopic && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-700 font-semibold">
                Edge: {edgeTopic}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-100">
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Disc SOV</div>
              <div className="text-lg font-bold text-slate-900">{formatPercentage(metrics?.shareOfVoice ?? 0)}</div>
            </div>
            <div className="text-center border-l border-r border-slate-200/50">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Disc mentions</div>
              <div className="text-lg font-bold text-slate-900">{metrics?.mentions ?? 0}</div>
            </div>
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">First wins</div>
              <div className="text-lg font-bold text-slate-900">{metrics?.firstPositions ?? 0}</div>
            </div>
          </div>

          <p className="text-sm text-slate-500">
            <span className="font-medium">Why they matter:</span> <span className="text-slate-700">{reason}</span>
          </p>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold">
              {competitor.source === 'MANUAL' ? 'Manual' : 'Auto-discovered'}
            </span>
            {competitor.confidenceScore && (
              <span className="font-semibold">{Math.round(competitor.confidenceScore * 100)}% match</span>
            )}
          </div>

          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Button
              variant="outline"
              size="sm"
              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 w-full font-semibold"
              onClick={onViewDetails}
            >
              View details
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </motion.div>
        </CardContent>
      </Card>
    </motion.div>
  )
}
