'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  Zap,
  LayoutDashboard,
  Database,
  Search,
  FileText,
  Layers,
  Users,
  BarChart3,
  Plus,
  Play,
  Command,
  ChevronRight,
  Sparkles,
  Bot,
  ArrowUpRight,
  ArrowRight,
  TrendingUp,
  Shield,
  BookOpen,
  Quote,
  Trophy,
  Target,
  Eye,
  X,
  Trash2,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { getPlatformLabel } from '@/components/platform-icon'
import api from '@/lib/api'
import { formatPercentage } from '@/lib/utils'

export default function DashboardPage() {
  const router = useRouter()
  const [companies, setCompanies] = useState<any[]>([])
  const [selectedCompany, setSelectedCompany] = useState<any>(null)
  const [sovMetrics, setSovMetrics] = useState<any>(null)
  const [recentSimulations, setRecentSimulations] = useState<any[]>([])
  const [runHistory, setRunHistory] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedSimId, setExpandedSimId] = useState<string | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [runningSimulation, setRunningSimulation] = useState<{
    runId: string
    progress: number
    completedTasks: number
    failedTasks: number
    totalTasks: number
  } | null>(null)
  const [discoveredCompetitors, setDiscoveredCompetitors] = useState<any[]>([])

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (selectedCompany) {
      loadCompanyMetrics()
    }
  }, [selectedCompany])

  const loadData = async () => {
    try {
      const response = await api.get('/companies')
      const companiesList = response.data.companies

      if (companiesList.length === 0) {
        router.push('/companies/new')
        return
      }

      setCompanies(companiesList)
      setSelectedCompany(companiesList[0])
    } catch (err) {
      console.error('Failed to load companies:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadCompanyMetrics = async () => {
    if (!selectedCompany) return

    try {
      const [sovResponse, simsResponse, runsResponse, discoveredResponse] = await Promise.all([
        api.get(`/analytics/company/${selectedCompany.id}/sov`).catch(() => ({ data: null })),
        api.get(`/simulations/company/${selectedCompany.id}/latest`).catch(() => ({ data: { simulations: [] } })),
        api.get(`/simulations/company/${selectedCompany.id}/runs?limit=5`).catch(() => ({ data: { runs: [] } })),
        api.get(`/leaderboard/company/${selectedCompany.id}/discovered`).catch(() => ({ data: [] })),
      ])

      const runningRun = runsResponse.data.runs?.find((r: any) => r.status === 'RUNNING')
      if (runningRun && !runningSimulation) {
        setRunningSimulation({
          runId: runningRun.id,
          progress: runningRun.totalTasks > 0 ? Math.round((runningRun.completedTasks / runningRun.totalTasks) * 100) : 0,
          completedTasks: runningRun.completedTasks || 0,
          failedTasks: runningRun.failedTasks || 0,
          totalTasks: runningRun.totalTasks || 0,
        })
        setTimeout(() => pollRunProgress(runningRun.id), 2000)
      }

      setSovMetrics(sovResponse.data)

      setRecentSimulations(simsResponse.data.simulations || [])
      setRunHistory(runsResponse.data.runs || [])
      const sortedDiscovered = (discoveredResponse.data || [])
        .sort((a: any, b: any) => b.mentionCount - a.mentionCount)
        .slice(0, 10)
      setDiscoveredCompetitors(sortedDiscovered)
    } catch (err) {
      console.error('Failed to load metrics:', err)
    }
  }

  const pollRunProgress = async (runId: string) => {
    try {
      const response = await api.get(`/simulations/run/${runId}/progress`)
      const data = response.data

      setRunningSimulation({
        runId: data.id,
        progress: data.progress,
        completedTasks: data.completedTasks,
        failedTasks: data.failedTasks,
        totalTasks: data.totalTasks,
      })

      if (data.status === 'RUNNING') {
        setTimeout(() => pollRunProgress(runId), 3000)
      } else {
        setTimeout(() => {
          setRunningSimulation(null)
          loadCompanyMetrics()
        }, 1000)
      }
    } catch (err) {
      console.error('Failed to poll progress:', err)
      setRunningSimulation(null)
    }
  }

  const runSimulations = async () => {
    if (!selectedCompany) return

    try {
      const response = await api.post('/simulations/batch', {
        companyId: selectedCompany.id,
      })

      setRunningSimulation({
        runId: response.data.runId,
        progress: 0,
        completedTasks: 0,
        failedTasks: 0,
        totalTasks: response.data.totalTasks,
      })

      setTimeout(() => pollRunProgress(response.data.runId), 2000)
    } catch (err: any) {
      if (err.response?.status === 409) {
        const data = err.response.data
        setRunningSimulation({
          runId: data.runId,
          progress: Math.round((data.completedTasks / data.totalTasks) * 100),
          completedTasks: data.completedTasks,
          failedTasks: data.failedTasks,
          totalTasks: data.totalTasks,
        })
        setTimeout(() => pollRunProgress(data.runId), 2000)
      } else {
        alert(err.response?.data?.message || 'Failed to start simulations')
      }
    }
  }

  const handleDeleteCompany = async (companyId: string) => {
    try {
      await api.delete(`/companies/${companyId}`)
      const updatedCompanies = companies.filter(c => c.id !== companyId)
      setCompanies(updatedCompanies)
      setDeleteConfirm(null)

      if (selectedCompany?.id === companyId) {
        if (updatedCompanies.length > 0) {
          setSelectedCompany(updatedCompanies[0])
        } else {
          router.push('/companies/new')
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete company')
    }
  }

  const avgPosition = useMemo(() => {
    if (!sovMetrics || !sovMetrics.totalSimulations) return '—'
    return (1 + Math.max(0, 100 - sovMetrics.firstPositionRate) / 40).toFixed(1)
  }, [sovMetrics])

  const getRunStatusConfig = (status?: string) => {
    switch (status) {
      case 'COMPLETED':
        return { bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'completed' }
      case 'COMPLETED_WITH_ERRORS':
        return { bg: 'bg-amber-50', text: 'text-amber-700', label: 'partial' }
      case 'FAILED':
        return { bg: 'bg-red-50', text: 'text-red-700', label: 'failed' }
      case 'RUNNING':
        return { bg: 'bg-blue-50', text: 'text-blue-700', label: 'running' }
      default:
        return { bg: 'bg-slate-100', text: 'text-slate-500', label: 'stale' }
    }
  }

  const metrics = [
    {
      label: 'Share of Voice',
      value: sovMetrics ? formatPercentage(sovMetrics.shareOfVoice) : '0.0%',
      description: 'Across tracked AI answers',
      icon: BarChart3,
      color: 'from-blue-500 to-cyan-400',
      bg: 'bg-blue-500/10',
      text: 'text-blue-600',
    },
    {
      label: 'First Position Rate',
      value: sovMetrics ? formatPercentage(sovMetrics.firstPositionRate) : '0.0%',
      description: 'Mentioned first in answers',
      icon: Trophy,
      color: 'from-purple-500 to-pink-500',
      bg: 'bg-purple-500/10',
      text: 'text-purple-600',
    },
    {
      label: 'Avg. Position',
      value: avgPosition,
      description: 'Average rank when mentioned',
      icon: Target,
      color: 'from-amber-500 to-orange-400',
      bg: 'bg-amber-500/10',
      text: 'text-amber-600',
    },
    {
      label: 'Tracked Answers',
      value: sovMetrics ? String(sovMetrics.totalSimulations) : '0',
      description: 'Last 7 days',
      icon: Eye,
      color: 'from-emerald-500 to-teal-400',
      bg: 'bg-emerald-500/10',
      text: 'text-emerald-600',
    },
  ]

  const actions = [
    { title: 'Brand hub', desc: 'Update profile, competitors, and topics.', icon: Shield, color: 'text-blue-500', bg: 'bg-blue-50', href: `/companies/${selectedCompany?.id}/brand-hub` },
    { title: 'Visibility overview', desc: 'Track share of voice and topic visibility.', icon: BarChart3, color: 'text-purple-500', bg: 'bg-purple-50', href: `/companies/${selectedCompany?.id}/analytics` },
    { title: 'Prompt library', desc: 'Refine prompt coverage and clusters.', icon: BookOpen, color: 'text-amber-500', bg: 'bg-amber-50', href: `/companies/${selectedCompany?.id}/prompts` },
    { title: 'Platform coverage', desc: 'Compare performance across AI engines.', icon: Layers, color: 'text-emerald-500', bg: 'bg-emerald-50', href: `/companies/${selectedCompany?.id}/platforms` },
    { title: 'Citation coverage', desc: 'Monitor sources cited in responses.', icon: Quote, color: 'text-pink-500', bg: 'bg-pink-50', href: `/companies/${selectedCompany?.id}/citations` },
  ]

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA]">
        <div className="text-center space-y-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            className="w-12 h-12 mx-auto"
          >
            <div className="w-full h-full rounded-full border-2 border-slate-200 border-t-blue-500" />
          </motion.div>
          <p className="text-sm text-slate-500 font-medium">Loading your dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full bg-[#FAFAFA] text-slate-900 font-sans antialiased selection:bg-blue-500/20 selection:text-blue-900 overflow-x-hidden flex">
      {/* Ambient Background Mesh */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-purple-200/30 rounded-full blur-[120px] mix-blend-multiply animate-pulse" />
        <div className="absolute top-[-20%] right-[-10%] w-[600px] h-[600px] bg-blue-200/30 rounded-full blur-[100px] mix-blend-multiply" />
        <div className="absolute bottom-[-20%] left-[20%] w-[600px] h-[600px] bg-pink-200/30 rounded-full blur-[100px] mix-blend-multiply" />
      </div>

      {/* Vertical Sidebar Navigation */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-white/80 backdrop-blur-xl border-r border-slate-200/50 z-50 flex flex-col">
        {/* Logo */}
        <div className="h-16 flex items-center px-5 border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-br from-slate-900 to-slate-700 rounded-xl flex items-center justify-center text-white shadow-lg shadow-slate-900/10">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <span className="font-bold text-slate-900 text-base tracking-tight">RankInAI</span>
          </Link>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <SidebarNavItem active icon={<LayoutDashboard className="w-5 h-5" />} href="/dashboard">Dashboard</SidebarNavItem>
          <SidebarNavItem icon={<Database className="w-5 h-5" />} href={`/companies/${selectedCompany?.id}/brand-hub`}>Brand Hub</SidebarNavItem>
          <SidebarNavItem icon={<Search className="w-5 h-5" />} href={`/companies/${selectedCompany?.id}/analytics`}>Visibility</SidebarNavItem>
          <SidebarNavItem icon={<FileText className="w-5 h-5" />} href={`/companies/${selectedCompany?.id}/prompts`}>Prompts</SidebarNavItem>
          <SidebarNavItem icon={<Users className="w-5 h-5" />} href={`/companies/${selectedCompany?.id}/competitors`}>Competitors</SidebarNavItem>
          <SidebarNavItem icon={<BarChart3 className="w-5 h-5" />} href={`/companies/${selectedCompany?.id}/leaderboard`}>Leaderboard</SidebarNavItem>
          <SidebarNavItem icon={<Quote className="w-5 h-5" />} href={`/companies/${selectedCompany?.id}/citations`}>Citations</SidebarNavItem>
        </nav>

        {/* Bottom Actions */}
        <div className="px-3 py-4 border-t border-slate-100 space-y-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => router.push('/companies/new')}
            className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <Plus className="w-5 h-5" />
            Add Company
          </motion.button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 ml-64">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-40 h-16 bg-white/80 backdrop-blur-xl border-b border-slate-200/50 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-bold text-slate-900">Dashboard</h1>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100/50 border border-slate-200/50 text-xs font-medium text-slate-500">
              <Command className="w-3 h-3" />
              <span>K</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {runningSimulation ? (
              <div className="flex items-center gap-3 px-4 py-2 bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl shadow-lg shadow-slate-900/20">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                  className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
                />
                <span className="text-xs font-bold text-white">
                  {runningSimulation.completedTasks}/{runningSimulation.totalTasks}
                </span>
              </div>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02, boxShadow: '0 10px 20px -5px rgba(59, 130, 246, 0.4)' }}
                whileTap={{ scale: 0.98 }}
                onClick={runSimulations}
                className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl hover:from-slate-800 hover:to-slate-700 transition-all shadow-lg shadow-slate-900/20"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Run Simulations
              </motion.button>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-[1400px] mx-auto px-6 py-10 relative z-10">
        {/* Header */}
        <div className="mb-12 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            className="relative"
          >
            <div className="absolute -top-10 -left-10 w-32 h-32 bg-blue-400/20 rounded-full blur-3xl" />

            <div className="flex items-center gap-2 mb-3">
              <span className="px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm flex items-center gap-1.5">
                <Sparkles className="w-3 h-3" />
                Command Center
              </span>
            </div>

            <div className="flex items-center gap-4 mb-2">
              {selectedCompany?.logoUrl ? (
                <img
                  src={selectedCompany.logoUrl}
                  alt={selectedCompany.name}
                  className="w-16 h-16 md:w-20 md:h-20 rounded-2xl object-contain bg-white border border-slate-200 p-2 shadow-lg"
                  onError={(e) => {
                    const img = e.target as HTMLImageElement
                    img.style.display = 'none'
                  }}
                />
              ) : null}
              <h1 className="text-5xl md:text-6xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-slate-900 via-slate-800 to-slate-600 drop-shadow-sm">
                {selectedCompany?.name || 'Your Company'}
              </h1>
            </div>

            <a
              href={selectedCompany?.websiteUrl || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="text-base text-slate-500 hover:text-blue-600 transition-colors font-medium flex items-center gap-1 group"
            >
              {selectedCompany?.websiteUrl || 'Visibility snapshot across AI answers'}
              <span className="opacity-0 group-hover:opacity-100 transition-opacity">↗</span>
            </a>
          </motion.div>

          {/* Company Pills */}
          <div className="flex flex-wrap gap-3 mt-8">
            {companies.map((company, index) => (
              <motion.div
                key={company.id}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 + index * 0.05, type: 'spring' }}
                className="relative group"
              >
                <motion.button
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setSelectedCompany(company)}
                  className={`
                    flex items-center gap-2 px-3 py-2 pr-8 rounded-xl text-xs font-semibold transition-all duration-300 border backdrop-blur-md shadow-sm
                    ${selectedCompany?.id === company.id
                      ? 'bg-slate-900 text-white border-slate-900 shadow-lg shadow-slate-900/20'
                      : 'bg-white/50 text-slate-600 border-white/60 hover:bg-white hover:border-blue-200 hover:text-blue-600 hover:shadow-md'
                    }
                  `}
                >
                  {company.logoUrl ? (
                    <img
                      src={company.logoUrl}
                      alt={company.name}
                      className="w-5 h-5 rounded object-contain"
                      onError={(e) => {
                        const img = e.target as HTMLImageElement
                        img.style.display = 'none'
                      }}
                    />
                  ) : (
                    <span className="w-5 h-5 rounded bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-[9px] font-bold">
                      {company.name.substring(0, 2).toUpperCase()}
                    </span>
                  )}
                  {company.name}
                </motion.button>
                <button
                  onClick={(e) => { e.stopPropagation(); setDeleteConfirm(company.id) }}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-200 ${
                    selectedCompany?.id === company.id
                      ? 'text-white/60 hover:text-white hover:bg-white/20'
                      : 'text-slate-400 hover:text-red-500 hover:bg-red-50'
                  }`}
                >
                  <X className="w-3 h-3" />
                </button>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Estimated Data Warning */}
        {sovMetrics?.isEstimated && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50/80 border border-amber-200/50 backdrop-blur-sm mb-8"
          >
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <p className="font-semibold text-amber-800">AI-estimated baseline</p>
              <p className="text-sm text-amber-700">Run simulations to replace these estimates with measured visibility data.</p>
            </div>
          </motion.div>
        )}

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {metrics.map((metric, index) => (
            <Card key={index} hover gradientBorder className="group">
              <div className="flex flex-col h-full justify-between relative z-10">
                <div className="flex justify-between items-start mb-4">
                  <div className={`p-3 rounded-xl ${metric.bg} backdrop-blur-sm`}>
                    <metric.icon className={`w-5 h-5 ${metric.text}`} />
                  </div>
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.5 + index * 0.1 }}
                    className="w-2 h-2 rounded-full bg-slate-200 group-hover:bg-green-400 transition-colors duration-500"
                  />
                </div>

                <div>
                  <div className="text-4xl font-bold tracking-tight mb-1">
                    <span className={`bg-clip-text text-transparent bg-gradient-to-r ${metric.color}`}>
                      {metric.value}
                    </span>
                  </div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    {metric.label}
                  </div>
                  <div className="text-sm text-slate-500 font-medium">
                    {metric.description}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left Column - Latest AI Responses */}
          <div className="lg:col-span-8">
            <div className="space-y-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 tracking-tight">Latest AI responses</h2>
                  <p className="text-sm text-slate-500 font-medium">Recent prompts and visibility signals.</p>
                </div>
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => router.push(`/companies/${selectedCompany?.id}/prompts`)}
                  className="text-sm font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-4 py-2 rounded-lg transition-colors"
                >
                  View all
                </motion.button>
              </div>

              {recentSimulations.length === 0 ? (
                <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-200">
                  <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                    <Sparkles className="w-5 h-5 text-slate-400" />
                  </div>
                  <p className="text-sm text-slate-500 font-medium">Run simulations to populate this feed.</p>
                </Card>
              ) : (
                <div className="space-y-4">
                  {recentSimulations.slice(0, 5).map((sim, index) => {
                    const isExpanded = expandedSimId === sim.id
                    const citations = sim.responseMetadata?.citations || []
                    const platformLabel = getPlatformLabel(sim.aiModel)
                    const isGemini = platformLabel === 'Gemini'

                    return (
                      <motion.div
                        key={sim.id}
                        initial={{ opacity: 0, x: -20 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: index * 0.1 }}
                      >
                        <Card
                          noPadding
                          hover
                          className="group cursor-pointer border-l-4 border-l-transparent hover:border-l-blue-500 transition-all duration-300"
                        >
                          <div
                            className="p-6 flex gap-5 relative overflow-hidden"
                            onClick={() => setExpandedSimId(isExpanded ? null : sim.id)}
                          >
                            {/* Hover Gradient Background */}
                            <div className="absolute inset-0 bg-gradient-to-r from-blue-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

                            <div className="mt-1 text-slate-300 group-hover:text-blue-500 transition-colors relative z-10">
                              <div className={`p-2 rounded-lg bg-slate-50 group-hover:bg-white group-hover:shadow-md transition-all duration-300 ${isExpanded ? 'rotate-90' : ''}`}>
                                <ChevronRight className="w-4 h-4" />
                              </div>
                            </div>

                            <div className="flex-1 min-w-0 relative z-10">
                              <div className="flex items-start justify-between gap-4 mb-2">
                                <h3 className={`text-[15px] font-semibold text-slate-900 leading-snug group-hover:text-blue-600 transition-colors ${isExpanded ? '' : 'line-clamp-1'}`}>
                                  {sim.prompt?.promptText}
                                </h3>
                                <span className={`shrink-0 inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide border ${
                                  sim.presenceQuality === 'PRIMARY' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                  sim.presenceQuality === 'SECONDARY' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                  sim.presenceQuality === 'MENTION' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                                  'bg-slate-100 text-slate-500 border-slate-200'
                                }`}>
                                  {sim.presenceQuality === 'PRIMARY' ? 'Top Pick' :
                                   sim.presenceQuality === 'SECONDARY' ? 'Recommended' :
                                   sim.presenceQuality === 'MENTION' ? 'Weak Mention' :
                                   'Not Found'}
                                </span>
                              </div>

                              {!isExpanded && (
                                <p className="text-sm text-slate-500 line-clamp-2 mb-4 leading-relaxed">
                                  {sim.responseText}
                                </p>
                              )}

                              <div className="flex items-center gap-4 text-xs font-medium">
                                <span className="text-slate-400">
                                  {new Date(sim.createdAt).toLocaleDateString('en-US', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                                </span>
                                <div className={`flex items-center gap-1.5 px-2 py-1 rounded-md ${isGemini ? 'bg-blue-50' : 'bg-emerald-50'}`}>
                                  {isGemini ? (
                                    <Sparkles className="w-3 h-3 text-blue-500" />
                                  ) : (
                                    <Bot className="w-3 h-3 text-emerald-500" />
                                  )}
                                  <span className="font-semibold text-slate-700">{platformLabel}</span>
                                </div>
                                {sim.recommendationPosition && (
                                  <span className="px-2 py-1 rounded-md bg-indigo-50 text-indigo-700 font-bold">
                                    #{sim.recommendationPosition}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 transform translate-x-2 group-hover:translate-x-0">
                              <ArrowUpRight className="w-4 h-4 text-blue-400" />
                            </div>
                          </div>

                          {/* Expanded Content */}
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="px-6 pb-6 pt-0 ml-12 space-y-4 border-t border-slate-100"
                            >
                              <div className="pt-4">
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Response</p>
                                <div className="text-sm text-slate-600 whitespace-pre-wrap bg-slate-50/80 rounded-xl p-4 max-h-48 overflow-y-auto border border-slate-100">
                                  {sim.responseText || 'No response text'}
                                </div>
                              </div>

                              {citations.length > 0 && (
                                <div>
                                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                                    Citations ({citations.length})
                                  </p>
                                  <div className="flex flex-wrap gap-2">
                                    {citations.map((citation: any, idx: number) => (
                                      <a
                                        key={idx}
                                        href={citation.url || citation}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-xs text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-100 transition-colors truncate max-w-xs border border-blue-100"
                                        title={citation.url || citation}
                                      >
                                        {citation.title || citation.url || citation}
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {sim.sentiment && (
                                <div className="flex items-center gap-2">
                                  <span className="text-xs text-slate-400 font-medium">Sentiment:</span>
                                  <span className={`text-xs px-2 py-1 rounded-full font-bold ${
                                    sim.sentiment === 'positive' ? 'bg-emerald-50 text-emerald-700' :
                                    sim.sentiment === 'negative' ? 'bg-red-50 text-red-700' :
                                    'bg-slate-100 text-slate-600'
                                  }`}>
                                    {sim.sentiment}
                                  </span>
                                </div>
                              )}
                            </motion.div>
                          )}
                        </Card>
                      </motion.div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column - Sidebar */}
          <div className="lg:col-span-4 space-y-8 lg:sticky lg:top-24 lg:self-start">
            {/* Trending Competitors */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">Trending Competitors</h2>
                </div>
                <Link href={`/companies/${selectedCompany?.id}/leaderboard?tab=discovered`} className="text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors">
                  View all
                </Link>
              </div>

              {discoveredCompetitors.length === 0 ? (
                <Card noPadding className="p-6 text-center border-2 border-dashed border-slate-200">
                  <p className="text-sm text-slate-500 font-medium">Run simulations to discover competitors</p>
                </Card>
              ) : (
                <Card className="divide-y divide-slate-100/50" noPadding>
                  {discoveredCompetitors.slice(0, 5).map((comp, i) => {
                    const colors = [
                      'from-blue-500 to-cyan-500',
                      'from-indigo-500 to-purple-500',
                      'from-purple-500 to-pink-500',
                      'from-emerald-500 to-teal-500',
                      'from-lime-500 to-green-500',
                    ]
                    return (
                      <motion.div
                        key={comp.id}
                        whileHover={{ x: 4, backgroundColor: 'rgba(248, 250, 252, 0.5)' }}
                        className="p-4 flex items-center justify-between transition-colors group cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${colors[i % colors.length]} flex items-center justify-center text-white text-xs font-bold shadow-md shadow-slate-200`}>
                            {comp.name?.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-[13px] font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                              {comp.name}
                            </div>
                            <div className="text-[11px] text-slate-500 font-medium">
                              {comp.name?.toLowerCase().replace(/\s+/g, '')}.com
                            </div>
                          </div>
                        </div>
                        <div className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[10px] font-bold border border-amber-100/50 shadow-sm">
                          {comp.mentionCount}
                        </div>
                      </motion.div>
                    )
                  })}
                  <div className="p-3 text-center border-t border-slate-100/50 border-dashed">
                    <Link
                      href={`/companies/${selectedCompany?.id}/leaderboard?tab=discovered`}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 flex items-center justify-center gap-1 w-full group"
                    >
                      Track these competitors
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </div>
                </Card>
              )}
            </section>

            {/* Next Actions */}
            <section>
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-4 flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                Next actions
              </h2>
              <div className="space-y-3">
                {actions.map((action, i) => (
                  <Link key={i} href={action.href}>
                    <Card noPadding hover className="cursor-pointer group">
                      <div className="p-4 flex items-center justify-between">
                        <div className="flex gap-3">
                          <div className={`p-2 rounded-lg ${action.bg} ${action.color} h-fit`}>
                            <action.icon className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-[13px] font-semibold text-slate-900 mb-0.5 group-hover:text-blue-600 transition-colors">
                              {action.title}
                            </div>
                            <div className="text-[12px] text-slate-500 font-medium">
                              {action.desc}
                            </div>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-500 transition-colors opacity-0 group-hover:opacity-100 transform -translate-x-2 group-hover:translate-x-0 duration-300" />
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </section>

            {/* Simulation Runs */}
            <section>
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-4">Simulation runs</h2>
              {runHistory.length === 0 ? (
                <Card noPadding className="p-6 text-center border-2 border-dashed border-slate-200">
                  <p className="text-sm text-slate-500 font-medium">No runs yet. Start a batch to track history.</p>
                </Card>
              ) : (
                <Card noPadding>
                  <div className="divide-y divide-slate-100/50">
                    {runHistory.map((run) => {
                      const statusConfig = getRunStatusConfig(run.status)
                      return (
                        <div key={run.id} className="p-4 hover:bg-slate-50/50 transition-colors">
                          <div className="flex items-center justify-between mb-2">
                            <div className="text-[13px] font-semibold text-slate-900">
                              {new Date(run.createdAt).toLocaleDateString('en-US', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                            </div>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border uppercase tracking-wider ${statusConfig.bg} ${statusConfig.text} border-slate-200`}>
                              {statusConfig.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium flex items-center gap-2">
                            <span>{run.completedTasks}/{run.totalTasks} tasks</span>
                            <span className="w-1 h-1 rounded-full bg-slate-300" />
                            <span>{run.models?.length || 0} models</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Card>
              )}
            </section>
          </div>
        </div>
      </main>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[100]"
          onClick={() => setDeleteConfirm(null)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="bg-white border border-slate-200 rounded-2xl p-6 max-w-md mx-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6 text-red-600" />
            </div>
            <h3 className="text-lg font-bold text-center mb-2">Delete Company</h3>
            <p className="text-slate-500 text-center mb-6">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">
                {companies.find(c => c.id === deleteConfirm)?.name}
              </span>
              ? This will remove all data including prompts, simulations, and analytics.
            </p>
            <div className="flex gap-3">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
              >
                Cancel
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleDeleteCompany(deleteConfirm)}
                className="flex-1 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors"
              >
                Delete
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  )
}

// Sidebar Navigation Item Component
function SidebarNavItem({
  children,
  active = false,
  icon,
  href,
}: {
  children: React.ReactNode
  active?: boolean
  icon?: React.ReactNode
  href: string
}) {
  return (
    <Link href={href}>
      <motion.div
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.98 }}
        className={`
          flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer
          ${active
            ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/10'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }
        `}
      >
        <span className={active ? 'text-white' : 'text-slate-400'}>{icon}</span>
        {children}
      </motion.div>
    </Link>
  )
}
