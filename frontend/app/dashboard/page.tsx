'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Zap,
  LayoutDashboard,
  FileText,
  Users,
  BarChart3,
  Plus,
  Play,
  ChevronRight,
  Sparkles,
  ArrowUpRight,
  TrendingUp,
  Trophy,
  Target,
  Eye,
  X,
  Trash2,
  Settings,
  Bell,
  ChevronDown,
  Activity,
  Layers,
  Award,
  Link2,
} from 'lucide-react'
import { getPlatformLabel } from '@/components/platform-icon'
import api from '@/lib/api'
import { formatPercentage } from '@/lib/utils'

type TabId = 'overview' | 'visibility' | 'prompts' | 'competitors' | 'citations'

interface NavItemData {
  id: TabId
  label: string
  icon: React.ElementType
  description: string
}

const navItems: NavItemData[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, description: 'Dashboard summary' },
  { id: 'visibility', label: 'Visibility', icon: Eye, description: 'AI visibility score' },
  { id: 'prompts', label: 'Prompts', icon: FileText, description: 'Prompt library' },
  { id: 'competitors', label: 'Competitors', icon: Users, description: 'Who AI prefers' },
  { id: 'citations', label: 'Citations', icon: Link2, description: 'Source tracking' },
]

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
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [runningSimulation, setRunningSimulation] = useState<{
    runId: string
    progress: number
    completedTasks: number
    failedTasks: number
    totalTasks: number
  } | null>(null)
  const [discoveredCompetitors, setDiscoveredCompetitors] = useState<any[]>([])
  const [summaryData, setSummaryData] = useState<any>(null)
  const [citationData, setCitationData] = useState<any>(null)
  const [promptMetrics, setPromptMetrics] = useState<any[]>([])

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
      const [sovResponse, simsResponse, runsResponse, discoveredResponse, summaryResponse, citationResponse, promptsResponse] = await Promise.all([
        api.get(`/analytics/company/${selectedCompany.id}/sov`).catch(() => ({ data: null })),
        api.get(`/simulations/company/${selectedCompany.id}/latest`).catch(() => ({ data: { simulations: [] } })),
        api.get(`/simulations/company/${selectedCompany.id}/runs?limit=5`).catch(() => ({ data: { runs: [] } })),
        api.get(`/leaderboard/company/${selectedCompany.id}/discovered`).catch(() => ({ data: [] })),
        api.get(`/analytics/company/${selectedCompany.id}/summary?days=30`).catch(() => ({ data: null })),
        api.get(`/citations/company/${selectedCompany.id}/sources?days=30`).catch(() => ({ data: { sources: [] } })),
        api.get(`/analytics/company/${selectedCompany.id}/prompts?days=30`).catch(() => ({ data: { metrics: [] } })),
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
      setSummaryData(summaryResponse.data)
      setCitationData(citationResponse.data)
      setPromptMetrics(Array.isArray(promptsResponse.data?.metrics) ? promptsResponse.data.metrics : [])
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
        return { bg: 'bg-emerald-500/10', text: 'text-emerald-600', label: 'completed' }
      case 'COMPLETED_WITH_ERRORS':
        return { bg: 'bg-amber-500/10', text: 'text-amber-600', label: 'partial' }
      case 'FAILED':
        return { bg: 'bg-red-500/10', text: 'text-red-600', label: 'failed' }
      case 'RUNNING':
        return { bg: 'bg-blue-500/10', text: 'text-blue-600', label: 'running' }
      default:
        return { bg: 'bg-slate-100', text: 'text-slate-500', label: 'stale' }
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center space-y-4">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            className="w-12 h-12 mx-auto"
          >
            <div className="w-full h-full rounded-full border-2 border-slate-200 border-t-slate-900" />
          </motion.div>
          <p className="text-sm text-slate-500 font-medium">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 font-sans antialiased flex">
      {/* Vertical Sidebar */}
      <aside className={`fixed left-0 top-0 h-full bg-white border-r border-slate-200 z-50 flex flex-col transition-all duration-300 ${sidebarCollapsed ? 'w-20' : 'w-64'}`}>
        {/* Logo */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-br from-slate-900 to-slate-700 rounded-xl flex items-center justify-center text-white shadow-lg shadow-slate-900/10">
              <Zap className="w-4.5 h-4.5 fill-current" />
            </div>
            {!sidebarCollapsed && (
              <span className="font-bold text-slate-900 text-sm tracking-tight">RankInAI</span>
            )}
          </Link>
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <ChevronRight className={`w-4 h-4 transition-transform ${sidebarCollapsed ? '' : 'rotate-180'}`} />
          </button>
        </div>

        {/* Company Selector */}
        <div className="px-3 py-4 border-b border-slate-100">
          <div className={`relative ${sidebarCollapsed ? 'flex justify-center' : ''}`}>
            {sidebarCollapsed ? (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm">
                {selectedCompany?.name?.substring(0, 2).toUpperCase()}
              </div>
            ) : (
              <button className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors group">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
                    {selectedCompany?.name?.substring(0, 2).toUpperCase()}
                  </div>
                  <div className="text-left min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{selectedCompany?.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{companies.length} companies</p>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 flex-shrink-0" />
              </button>
            )}
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <motion.button
                key={item.id}
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/10'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                } ${sidebarCollapsed ? 'justify-center' : ''}`}
              >
                <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold ${isActive ? 'text-white' : ''}`}>{item.label}</p>
                  </div>
                )}
              </motion.button>
            )
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="px-3 py-4 border-t border-slate-100 space-y-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => router.push('/companies/new')}
            className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors ${sidebarCollapsed ? 'justify-center' : ''}`}
          >
            <Plus className="w-5 h-5" />
            {!sidebarCollapsed && 'Add Company'}
          </motion.button>

          {!sidebarCollapsed && (
            <Link href={`/companies/${selectedCompany?.id}/brand-hub`}>
              <button className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors">
                <Settings className="w-5 h-5" />
                Brand Settings
              </button>
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className={`flex-1 transition-all duration-300 ${sidebarCollapsed ? 'ml-20' : 'ml-64'}`}>
        {/* Top Header Bar */}
        <header className="sticky top-0 z-40 h-16 bg-white/80 backdrop-blur-xl border-b border-slate-200 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-bold text-slate-900">{navItems.find(n => n.id === activeTab)?.label}</h1>
            <span className="text-sm text-slate-500">{navItems.find(n => n.id === activeTab)?.description}</span>
          </div>

          <div className="flex items-center gap-3">
            <button className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition-colors relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
            </button>

            {runningSimulation ? (
              <div className="flex items-center gap-3 px-4 py-2 bg-slate-900 rounded-xl">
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
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={runSimulations}
                className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors shadow-lg shadow-slate-900/10"
              >
                <Play className="w-4 h-4 fill-current" />
                Run Simulations
              </motion.button>
            )}
          </div>
        </header>

        {/* Content */}
        <div className="p-6">
          <AnimatePresence mode="wait">
            {activeTab === 'overview' && (
              <OverviewTab
                key="overview"
                selectedCompany={selectedCompany}
                sovMetrics={sovMetrics}
                avgPosition={avgPosition}
                summaryData={summaryData}
                recentSimulations={recentSimulations}
                runHistory={runHistory}
                discoveredCompetitors={discoveredCompetitors}
                getRunStatusConfig={getRunStatusConfig}
                expandedSimId={expandedSimId}
                setExpandedSimId={setExpandedSimId}
                router={router}
              />
            )}
            {activeTab === 'visibility' && (
              <VisibilityTab
                key="visibility"
                selectedCompany={selectedCompany}
                summaryData={summaryData}
              />
            )}
            {activeTab === 'prompts' && (
              <PromptsTab
                key="prompts"
                selectedCompany={selectedCompany}
                promptMetrics={promptMetrics}
                router={router}
              />
            )}
            {activeTab === 'competitors' && (
              <CompetitorsTab
                key="competitors"
                selectedCompany={selectedCompany}
                discoveredCompetitors={discoveredCompetitors}
                summaryData={summaryData}
              />
            )}
            {activeTab === 'citations' && (
              <CitationsTab
                key="citations"
                selectedCompany={selectedCompany}
                citationData={citationData}
              />
            )}
          </AnimatePresence>
        </div>
      </main>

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
            className="bg-white rounded-2xl p-6 max-w-md mx-4 shadow-2xl"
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
              ? This will remove all data.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteCompany(deleteConfirm)}
                className="flex-1 px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl"
              >
                Delete
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  )
}

// ========================== TAB COMPONENTS ==========================

function OverviewTab({
  selectedCompany,
  sovMetrics,
  avgPosition,
  summaryData,
  recentSimulations,
  runHistory,
  discoveredCompetitors,
  getRunStatusConfig,
  expandedSimId,
  setExpandedSimId,
  router,
}: any) {
  const metrics = [
    {
      label: 'AI Visibility Score',
      value: summaryData?.discoveryVisibilityScore ?? summaryData?.weightedVisibilityScore ?? 0,
      suffix: '/100',
      icon: Eye,
      color: 'from-emerald-500 to-teal-500',
      bg: 'bg-emerald-500/10',
      iconColor: 'text-emerald-600',
    },
    {
      label: 'Share of Voice',
      value: sovMetrics ? formatPercentage(sovMetrics.shareOfVoice) : '0%',
      icon: BarChart3,
      color: 'from-blue-500 to-cyan-500',
      bg: 'bg-blue-500/10',
      iconColor: 'text-blue-600',
    },
    {
      label: 'First Position Rate',
      value: sovMetrics ? formatPercentage(sovMetrics.firstPositionRate) : '0%',
      icon: Trophy,
      color: 'from-amber-500 to-orange-500',
      bg: 'bg-amber-500/10',
      iconColor: 'text-amber-600',
    },
    {
      label: 'Avg Position',
      value: avgPosition,
      icon: Target,
      color: 'from-purple-500 to-pink-500',
      bg: 'bg-purple-500/10',
      iconColor: 'text-purple-600',
    },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((metric, index) => (
          <motion.div
            key={metric.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="group relative overflow-hidden rounded-2xl bg-white border border-slate-200 p-6 hover:shadow-lg hover:shadow-slate-200/50 transition-all duration-300"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-slate-50/50 to-white opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative">
              <div className={`w-12 h-12 rounded-xl ${metric.bg} flex items-center justify-center mb-4`}>
                <metric.icon className={`w-6 h-6 ${metric.iconColor}`} />
              </div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{metric.label}</p>
              <div className="flex items-baseline gap-1">
                <span className={`text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r ${metric.color}`}>
                  {metric.value}
                </span>
                {metric.suffix && <span className="text-sm text-slate-400">{metric.suffix}</span>}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Latest Responses - Larger */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Latest AI Responses</h2>
            <button
              onClick={() => router.push(`/companies/${selectedCompany?.id}/prompts`)}
              className="text-sm font-semibold text-blue-600 hover:text-blue-700"
            >
              View all
            </button>
          </div>

          {recentSimulations.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
              <Sparkles className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm text-slate-500">Run simulations to see AI responses</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentSimulations.slice(0, 4).map((sim: any, index: number) => {
                const platformLabel = getPlatformLabel(sim.aiModel)
                return (
                  <motion.div
                    key={sim.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.1 }}
                    className="group rounded-xl bg-white border border-slate-200 p-4 hover:shadow-md hover:border-slate-300 transition-all cursor-pointer"
                    onClick={() => setExpandedSimId(expandedSimId === sim.id ? null : sim.id)}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 line-clamp-1 group-hover:text-blue-600 transition-colors">
                          {sim.prompt?.promptText}
                        </p>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{sim.responseText}</p>
                        <div className="flex items-center gap-3 mt-2">
                          <span className="text-xs text-slate-400">{platformLabel}</span>
                          <span className="text-xs text-slate-400">
                            {new Date(sim.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <span className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        sim.presenceQuality === 'PRIMARY' ? 'bg-emerald-100 text-emerald-700' :
                        sim.presenceQuality === 'SECONDARY' ? 'bg-blue-100 text-blue-700' :
                        sim.presenceQuality === 'MENTION' ? 'bg-amber-100 text-amber-700' :
                        'bg-slate-100 text-slate-500'
                      }`}>
                        {sim.presenceQuality === 'PRIMARY' ? 'Top Pick' :
                         sim.presenceQuality === 'SECONDARY' ? 'Recommended' :
                         sim.presenceQuality === 'MENTION' ? 'Weak Mention' :
                         'Not Found'}
                      </span>
                    </div>

                    {expandedSimId === sim.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-4 pt-4 border-t border-slate-100"
                      >
                        <p className="text-sm text-slate-600 whitespace-pre-wrap bg-slate-50 rounded-lg p-3 max-h-40 overflow-y-auto">
                          {sim.responseText}
                        </p>
                      </motion.div>
                    )}
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <div className="space-y-6">
          {/* Top Competitors */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900">Top Competitors</h3>
              <TrendingUp className="w-4 h-4 text-slate-400" />
            </div>
            {discoveredCompetitors.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">No data yet</p>
            ) : (
              <div className="space-y-3">
                {discoveredCompetitors.slice(0, 5).map((comp: any, i: number) => (
                  <div key={comp.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-500">
                        {i + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-700">{comp.name}</span>
                    </div>
                    <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded-lg">
                      {comp.mentionCount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Run History */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-4">Recent Runs</h3>
            {runHistory.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">No runs yet</p>
            ) : (
              <div className="space-y-3">
                {runHistory.slice(0, 4).map((run: any) => {
                  const statusConfig = getRunStatusConfig(run.status)
                  return (
                    <div key={run.id} className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-slate-700">
                          {new Date(run.createdAt).toLocaleDateString()}
                        </p>
                        <p className="text-xs text-slate-400">{run.completedTasks}/{run.totalTasks} tasks</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${statusConfig.bg} ${statusConfig.text}`}>
                        {statusConfig.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function VisibilityTab({ selectedCompany, summaryData }: any) {
  const presenceBreakdown = summaryData?.presenceBreakdown || { primary: 0, secondary: 0, mention: 0, absent: 0 }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      {/* Hero Score Card */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-8 overflow-hidden relative">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-emerald-500/20 via-transparent to-transparent" />
        <div className="relative">
          <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider mb-2">AI Visibility Score</p>
          <div className="flex items-baseline gap-3">
            <span className="text-7xl font-bold">{summaryData?.discoveryVisibilityScore ?? 0}</span>
            <span className="text-2xl text-slate-400">/100</span>
          </div>
          <div className="flex items-center gap-4 mt-4">
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${
              summaryData?.stabilityLabel === 'High' ? 'bg-emerald-500/20 text-emerald-300' :
              summaryData?.stabilityLabel === 'Medium' ? 'bg-amber-500/20 text-amber-300' :
              'bg-rose-500/20 text-rose-300'
            }`}>
              {summaryData?.stabilityLabel || 'Low'} stability
            </span>
            <span className="text-sm text-slate-400">{summaryData?.totalSimulations || 0} simulations</span>
          </div>
        </div>
      </div>

      {/* Presence Breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Top Pick', value: presenceBreakdown.primary, color: 'emerald', icon: Award },
          { label: 'Recommended', value: presenceBreakdown.secondary, color: 'blue', icon: TrendingUp },
          { label: 'Weak Mention', value: presenceBreakdown.mention, color: 'amber', icon: Activity },
          { label: 'Not Found', value: presenceBreakdown.absent, color: 'slate', icon: X },
        ].map((item) => (
          <div key={item.label} className={`rounded-xl bg-${item.color}-50 border border-${item.color}-100 p-5`}>
            <item.icon className={`w-5 h-5 text-${item.color}-600 mb-3`} />
            <p className={`text-3xl font-bold text-${item.color}-700`}>{item.value}</p>
            <p className={`text-xs font-medium text-${item.color}-600 mt-1`}>{item.label}</p>
          </div>
        ))}
      </div>

      {/* Trust & Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4">Trust Framing</h3>
          <p className="text-sm text-slate-500 mb-4">How AI frames your brand</p>
          {(() => {
            const trust = summaryData?.trustFraming || { positive: 0, neutral: 0, negative: 0, total: 0 }
            const total = trust.total || 1
            return (
              <div className="space-y-4">
                <div className="h-4 rounded-full bg-slate-100 overflow-hidden flex">
                  <div className="h-full bg-emerald-500" style={{ width: `${(trust.positive / total) * 100}%` }} />
                  <div className="h-full bg-slate-300" style={{ width: `${(trust.neutral / total) * 100}%` }} />
                  <div className="h-full bg-rose-500" style={{ width: `${(trust.negative / total) * 100}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-emerald-50">
                    <p className="text-xl font-bold text-emerald-700">{trust.positive}</p>
                    <p className="text-xs text-emerald-600">Positive</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <p className="text-xl font-bold text-slate-600">{trust.neutral}</p>
                    <p className="text-xs text-slate-500">Neutral</p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50">
                    <p className="text-xl font-bold text-rose-700">{trust.negative}</p>
                    <p className="text-xs text-rose-600">Negative</p>
                  </div>
                </div>
              </div>
            )
          })()}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-4">Comparison Outcomes</h3>
          <p className="text-sm text-slate-500 mb-4">When AI compares options</p>
          {(() => {
            const comp = summaryData?.comparisonOutcomes || { wins: 0, losses: 0, ties: 0, total: 0 }
            const total = comp.total || 1
            return (
              <div className="space-y-4">
                <div className="h-4 rounded-full bg-slate-100 overflow-hidden flex">
                  <div className="h-full bg-emerald-500" style={{ width: `${(comp.wins / total) * 100}%` }} />
                  <div className="h-full bg-amber-400" style={{ width: `${(comp.ties / total) * 100}%` }} />
                  <div className="h-full bg-rose-500" style={{ width: `${(comp.losses / total) * 100}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-xl bg-emerald-50">
                    <p className="text-xl font-bold text-emerald-700">{comp.wins}</p>
                    <p className="text-xs text-emerald-600">Wins</p>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50">
                    <p className="text-xl font-bold text-amber-700">{comp.ties}</p>
                    <p className="text-xs text-amber-600">Ties</p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50">
                    <p className="text-xl font-bold text-rose-700">{comp.losses}</p>
                    <p className="text-xs text-rose-600">Losses</p>
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      </div>

      {/* View Full Analytics Link */}
      <Link href={`/companies/${selectedCompany?.id}/analytics`}>
        <div className="rounded-xl bg-slate-100 hover:bg-slate-200 p-4 flex items-center justify-between transition-colors cursor-pointer">
          <span className="text-sm font-semibold text-slate-700">View Full Analytics Dashboard</span>
          <ArrowUpRight className="w-4 h-4 text-slate-500" />
        </div>
      </Link>
    </motion.div>
  )
}

function PromptsTab({ selectedCompany, promptMetrics, router }: any) {
  const bucketCounts = useMemo(() => {
    const counts = { all: promptMetrics.length, discovery: 0, comparison: 0, trust_validation: 0 }
    promptMetrics.forEach((p: any) => {
      const bucket = p.category as keyof typeof counts
      if (bucket && counts[bucket] !== undefined) {
        counts[bucket] += 1
      }
    })
    return counts
  }, [promptMetrics])

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      {/* Bucket Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'All Prompts', value: bucketCounts.all, color: 'slate' },
          { label: 'Discovery', value: bucketCounts.discovery, color: 'emerald' },
          { label: 'Comparison', value: bucketCounts.comparison, color: 'blue' },
          { label: 'Trust', value: bucketCounts.trust_validation, color: 'purple' },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-white border border-slate-200 p-5 hover:shadow-md transition-shadow">
            <p className="text-3xl font-bold text-slate-900">{item.value}</p>
            <p className="text-sm text-slate-500 mt-1">{item.label}</p>
          </div>
        ))}
      </div>

      {/* Prompt List */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Prompt Performance</h3>
          <button
            onClick={() => router.push(`/companies/${selectedCompany?.id}/prompts`)}
            className="text-sm font-semibold text-blue-600 hover:text-blue-700"
          >
            View All
          </button>
        </div>
        {promptMetrics.length === 0 ? (
          <div className="p-12 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500">No prompts yet. Generate prompts to get started.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {promptMetrics.slice(0, 8).map((prompt: any) => (
              <div key={prompt.promptId} className="p-4 hover:bg-slate-50 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 line-clamp-1">{prompt.promptText}</p>
                    <div className="flex items-center gap-3 mt-2">
                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                        prompt.category === 'discovery' ? 'bg-emerald-100 text-emerald-700' :
                        prompt.category === 'comparison' ? 'bg-blue-100 text-blue-700' :
                        'bg-purple-100 text-purple-700'
                      }`}>
                        {prompt.category}
                      </span>
                      <span className="text-xs text-slate-400">{prompt.mentionRate || 0}% mention rate</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-bold text-slate-900">{prompt.visibility || 0}%</p>
                    <p className="text-xs text-slate-400">visibility</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}

function CompetitorsTab({ selectedCompany, discoveredCompetitors, summaryData }: any) {
  const topCompetitors = summaryData?.topCompetitors || []

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      {/* Hero Section */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white p-8">
        <h2 className="text-2xl font-bold mb-2">Who AI Prefers Instead</h2>
        <p className="text-indigo-100">These are competitors AI recommends — not your assumed competitors.</p>
      </div>

      {/* Competitor Rankings */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">AI-Discovered Competitors</h3>
          <Link href={`/companies/${selectedCompany?.id}/leaderboard`}>
            <span className="text-sm font-semibold text-blue-600 hover:text-blue-700">View Leaderboard</span>
          </Link>
        </div>
        {topCompetitors.length === 0 && discoveredCompetitors.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500">Run simulations to discover competitors</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {(topCompetitors.length > 0 ? topCompetitors : discoveredCompetitors).slice(0, 10).map((comp: any, idx: number) => {
              const maxSOV = (topCompetitors[0]?.shareOfVoice || discoveredCompetitors[0]?.mentionCount) || 1
              const value = comp.shareOfVoice || comp.mentionCount || 0
              const barWidth = Math.max(5, (value / maxSOV) * 100)
              return (
                <div key={comp.name || comp.id} className="p-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center gap-4">
                    <span className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-sm font-bold text-slate-500">
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-semibold text-slate-900">{comp.name}</span>
                        <span className="text-sm font-bold text-slate-700">
                          {comp.shareOfVoice ? `${comp.shareOfVoice.toFixed(1)}%` : `${comp.mentionCount} mentions`}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </motion.div>
  )
}

function CitationsTab({ selectedCompany, citationData }: any) {
  const sources = citationData?.sources || []

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Total Sources', value: sources.length, icon: Link2 },
          { label: 'Unique Domains', value: new Set(sources.map((s: any) => s.domain)).size, icon: Layers },
          { label: 'Company Mentions', value: sources.filter((s: any) => s.mentionsCompany).length, icon: Award },
          { label: 'Competitor Mentions', value: sources.filter((s: any) => s.mentionsCompetitor).length, icon: Users },
        ].map((item) => (
          <div key={item.label} className="rounded-xl bg-white border border-slate-200 p-5">
            <item.icon className="w-5 h-5 text-slate-400 mb-3" />
            <p className="text-2xl font-bold text-slate-900">{item.value}</p>
            <p className="text-xs text-slate-500 mt-1">{item.label}</p>
          </div>
        ))}
      </div>

      {/* Source List */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">Top Sources</h3>
          <Link href={`/companies/${selectedCompany?.id}/citations`}>
            <span className="text-sm font-semibold text-blue-600 hover:text-blue-700">View All Citations</span>
          </Link>
        </div>
        {sources.length === 0 ? (
          <div className="p-12 text-center">
            <Link2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500">No citations yet. Run simulations to track sources.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {sources.slice(0, 10).map((source: any, idx: number) => (
              <div key={idx} className="p-4 hover:bg-slate-50 transition-colors flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={`https://www.google.com/s2/favicons?domain=${source.domain}&sz=32`}
                    alt=""
                    className="w-6 h-6 rounded"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{source.domain}</p>
                    <p className="text-xs text-slate-400">{source.count || 1} citations</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {source.mentionsCompany && (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-emerald-100 text-emerald-700">
                      You
                    </span>
                  )}
                  {source.mentionsCompetitor && (
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-amber-100 text-amber-700">
                      Competitor
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  )
}
