'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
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
  Rocket,
  LineChart,
  Zap as ZapIcon,
  Activity,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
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
  const [summaryData, setSummaryData] = useState<any>(null)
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
      const [sovResponse, simsResponse, runsResponse, discoveredResponse, summaryResponse] = await Promise.all([
        api.get(`/analytics/company/${selectedCompany.id}/sov`).catch(() => ({ data: null })),
        api.get(`/simulations/company/${selectedCompany.id}/latest`).catch(() => ({ data: { simulations: [] } })),
        api.get(`/simulations/company/${selectedCompany.id}/runs?limit=5`).catch(() => ({ data: { runs: [] } })),
        api.get(`/leaderboard/company/${selectedCompany.id}/discovered`).catch(() => ({ data: [] })),
        api.get(`/analytics/company/${selectedCompany.id}/summary?days=30`).catch(() => ({ data: null })),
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
      setSummaryData(summaryResponse.data)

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

  const sentimentSummary = useMemo(() => {
    if (!summaryData) return null
    const trust = summaryData.trustFraming || { positive: 0, neutral: 0, negative: 0 }
    const comp = summaryData.comparisonOutcomes || { wins: 0, ties: 0, losses: 0 }
    const positive = (trust.positive || 0) + (comp.wins || 0)
    const neutral = (trust.neutral || 0) + (comp.ties || 0)
    const negative = (trust.negative || 0) + (comp.losses || 0)
    const total = positive + neutral + negative
    if (total === 0) return { positive: 0, neutral: 0, negative: 0, total: 0 }
    return {
      positive,
      neutral,
      negative,
      total,
      positivePct: (positive / total) * 100,
      neutralPct: (neutral / total) * 100,
      negativePct: (negative / total) * 100,
    }
  }, [summaryData])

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
      label: 'Discovery Share of Voice',
      value: sovMetrics ? formatPercentage(sovMetrics.shareOfVoice) : '0.0%',
      description: 'Discovery prompts only',
      icon: BarChart3,
      color: 'from-blue-500 to-cyan-400',
      bg: 'bg-blue-500/10',
      text: 'text-blue-600',
    },
    {
      label: 'Discovery First Position Rate',
      value: sovMetrics ? formatPercentage(sovMetrics.firstPositionRate) : '0.0%',
      description: 'Discovery prompts only',
      icon: Trophy,
      color: 'from-purple-500 to-pink-500',
      bg: 'bg-purple-500/10',
      text: 'text-purple-600',
    },
    {
      label: 'Avg. Position',
      value: avgPosition,
      description: 'Derived from discovery wins',
      icon: Target,
      color: 'from-amber-500 to-orange-400',
      bg: 'bg-amber-500/10',
      text: 'text-amber-600',
    },
    {
      label: 'Tracked Answers',
      value: sovMetrics ? String(sovMetrics.totalSimulations) : '0',
      description: 'Discovery prompts, last 7 days',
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
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20">
        {/* Ambient Background */}
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <div className="absolute top-[-10%] left-[-5%] w-[600px] h-[600px] bg-gradient-to-br from-blue-400/20 to-indigo-400/20 rounded-full blur-[120px] animate-pulse" />
          <div className="absolute top-[20%] right-[-10%] w-[500px] h-[500px] bg-gradient-to-bl from-purple-300/20 to-pink-300/20 rounded-full blur-[100px]" />
        </div>

        <div className="text-center space-y-6 relative z-10">
          {/* Logo */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-slate-900 to-slate-700 rounded-3xl shadow-2xl shadow-slate-900/30 mb-4"
          >
            <Zap className="w-10 h-10 text-white fill-current" />
          </motion.div>

          {/* Spinner */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            className="w-16 h-16 mx-auto"
          >
            <div className="w-full h-full rounded-full border-4 border-slate-200 border-t-blue-500 shadow-lg" />
          </motion.div>

          {/* Loading Text */}
          <div>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="text-lg font-bold text-slate-900 mb-2"
            >
              Loading your dashboard
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="text-sm text-slate-500 font-medium"
            >
              Preparing your AI visibility insights...
            </motion.p>
          </div>

          {/* Loading Dots */}
          <div className="flex items-center justify-center gap-2">
            {[0, 1, 2].map((i) => (
              <motion.div
                key={i}
                animate={{
                  scale: [1, 1.5, 1],
                  opacity: [0.3, 1, 0.3]
                }}
                transition={{
                  duration: 1.5,
                  repeat: Infinity,
                  delay: i * 0.2,
                  ease: "easeInOut"
                }}
                className="w-2 h-2 rounded-full bg-blue-500"
              />
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/20 text-slate-900 font-sans antialiased selection:bg-blue-500/20 selection:text-blue-900 overflow-x-hidden flex">
      {/* Enhanced Ambient Background */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-5%] w-[600px] h-[600px] bg-gradient-to-br from-blue-400/20 to-indigo-400/20 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute top-[20%] right-[-10%] w-[500px] h-[500px] bg-gradient-to-bl from-purple-300/20 to-pink-300/20 rounded-full blur-[100px]" />
        <div className="absolute bottom-[-10%] left-[30%] w-[400px] h-[400px] bg-gradient-to-tr from-emerald-300/15 to-teal-300/15 rounded-full blur-[90px]" />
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
        {/* Company Header Section */}
        <div className="mb-10 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex items-center gap-5"
          >
            {/* Company Logo */}
            {selectedCompany?.logoUrl ? (
              <img
                src={selectedCompany.logoUrl}
                alt={selectedCompany.name}
                className="w-14 h-14 rounded-2xl object-contain bg-white border border-slate-200 p-2 shadow-sm"
                onError={(e) => {
                  const img = e.target as HTMLImageElement
                  img.style.display = 'none'
                }}
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
                {selectedCompany?.name?.substring(0, 2).toUpperCase() || 'AI'}
              </div>
            )}

            <div className="flex-1">
              <h1 className="text-2xl font-bold text-slate-900 mb-1">
                {selectedCompany?.name || 'Dashboard'}
              </h1>
              <p className="text-sm text-slate-500">
                Track how AI engines discover and recommend your brand
              </p>
            </div>

            {selectedCompany?.websiteUrl && (
              <a
                href={selectedCompany.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden md:inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                {selectedCompany.websiteUrl.replace(/^https?:\/\//, '')}
              </a>
            )}
          </motion.div>

          {/* Company Switcher Pills */}
          {companies.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 mt-6 pt-5 border-t border-slate-200/50">
              <span className="text-xs font-medium text-slate-400 mr-2">
                Switch company:
              </span>
              {companies.map((company) => (
                <div key={company.id} className="relative group">
                  <button
                    onClick={() => setSelectedCompany(company)}
                    className={`
                      flex items-center gap-2 px-3 py-1.5 pr-7 rounded-lg text-sm font-medium transition-all border
                      ${selectedCompany?.id === company.id
                        ? 'bg-slate-900 text-white border-slate-800'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                      }
                    `}
                  >
                    {company.logoUrl ? (
                      <img
                        src={company.logoUrl}
                        alt={company.name}
                        className="w-4 h-4 rounded object-contain"
                        onError={(e) => {
                          const img = e.target as HTMLImageElement
                          img.style.display = 'none'
                        }}
                      />
                    ) : (
                      <span className={`w-4 h-4 rounded flex items-center justify-center text-[9px] font-bold ${
                        selectedCompany?.id === company.id
                          ? 'bg-white/20 text-white'
                          : 'bg-blue-500 text-white'
                      }`}>
                        {company.name.substring(0, 2).toUpperCase()}
                      </span>
                    )}
                    {company.name}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirm(company.id) }}
                    className={`absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded opacity-0 group-hover:opacity-100 transition-opacity ${
                      selectedCompany?.id === company.id
                        ? 'text-white/60 hover:text-white'
                        : 'text-slate-400 hover:text-red-500'
                    }`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Stats Overview */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mb-12"
        >
          {/* Estimated Data Warning */}
          {sovMetrics?.isEstimated && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.9 }}
              className="flex items-start gap-4 p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-amber-50/80 to-orange-50/50 border-2 border-amber-200/50 backdrop-blur-sm mb-8 shadow-lg shadow-amber-500/10"
            >
              <div className="flex-shrink-0 w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shadow-amber-500/30">
                <AlertCircle className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <p className="font-bold text-amber-900 text-lg mb-1">AI-estimated baseline data</p>
                <p className="text-sm text-amber-700 leading-relaxed">
                  Run simulations to replace these estimates with real visibility measurements from AI engines.
                </p>
              </div>
            </motion.div>
          )}

          {/* Performance Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {metrics.map((metric, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  delay: 0.1 + index * 0.1,
                  type: 'spring',
                  stiffness: 200,
                  damping: 20
                }}
              >
                <Card hover className="group relative overflow-hidden h-full">
                  {/* Gradient Overlay on Hover */}
                  <div className={`absolute inset-0 bg-gradient-to-br ${metric.color} opacity-0 group-hover:opacity-5 transition-opacity duration-500`} />

                  <div className="flex flex-col h-full justify-between relative z-10">
                    {/* Icon and Indicator */}
                    <div className="flex justify-between items-start mb-6">
                      <motion.div
                        whileHover={{ scale: 1.1, rotate: 5 }}
                        transition={{ type: 'spring', stiffness: 400 }}
                        className={`p-3.5 rounded-2xl ${metric.bg} backdrop-blur-sm shadow-lg group-hover:shadow-xl transition-shadow`}
                      >
                        <metric.icon className={`w-6 h-6 ${metric.text}`} />
                      </motion.div>
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.5 + index * 0.1, type: 'spring' }}
                        className="flex items-center gap-1.5"
                      >
                        <Activity className="w-3.5 h-3.5 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                        <div className="w-2 h-2 rounded-full bg-slate-200 group-hover:bg-emerald-400 transition-all duration-500 group-hover:shadow-lg group-hover:shadow-emerald-400/50" />
                      </motion.div>
                    </div>

                    {/* Value and Labels */}
                    <div>
                      <motion.div
                        className="text-5xl font-black tracking-tight mb-2"
                        whileHover={{ scale: 1.05 }}
                        transition={{ type: 'spring', stiffness: 400 }}
                      >
                        <span className={`bg-clip-text text-transparent bg-gradient-to-r ${metric.color} drop-shadow-sm`}>
                          {metric.value}
                        </span>
                      </motion.div>
                      <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2 group-hover:text-slate-500 transition-colors">
                        {metric.label}
                      </div>
                      <div className="text-sm text-slate-500 font-medium leading-snug">
                        {metric.description}
                      </div>
                    </div>
                  </div>

                  {/* Decorative Bottom Border */}
                  <div className={`absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r ${metric.color} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />
                </Card>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Sentiment Analysis */}
        {sentimentSummary && sentimentSummary.total > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="mb-12"
          >
            <Card className="overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 rounded-xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10">
                      <TrendingUp className="w-5 h-5 text-indigo-600" />
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900">Sentiment Analysis</h2>
                  </div>
                  <p className="text-sm text-slate-500 font-medium">Comparison outcomes + trust framing</p>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 border border-slate-200">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Signals</span>
                  <span className="text-lg font-bold text-slate-900">{sentimentSummary.total}</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="relative w-full h-4 rounded-full bg-slate-100 overflow-hidden mb-6 shadow-inner">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${sentimentSummary.positivePct ?? 0}%` }}
                  transition={{ delay: 0.6, duration: 0.8, ease: 'easeOut' }}
                  className="absolute left-0 top-0 h-full bg-gradient-to-r from-emerald-400 to-emerald-500 shadow-lg shadow-emerald-500/30"
                />
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${sentimentSummary.neutralPct ?? 0}%` }}
                  transition={{ delay: 0.7, duration: 0.8, ease: 'easeOut' }}
                  className="absolute top-0 h-full bg-gradient-to-r from-slate-300 to-slate-400"
                  style={{ left: `${sentimentSummary.positivePct ?? 0}%` }}
                />
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${sentimentSummary.negativePct ?? 0}%` }}
                  transition={{ delay: 0.8, duration: 0.8, ease: 'easeOut' }}
                  className="absolute top-0 h-full bg-gradient-to-r from-rose-400 to-rose-500 shadow-lg shadow-rose-500/30"
                  style={{ left: `${(sentimentSummary.positivePct ?? 0) + (sentimentSummary.neutralPct ?? 0)}%` }}
                />
              </div>

              {/* Sentiment Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <motion.div
                  whileHover={{ scale: 1.02, y: -2 }}
                  transition={{ type: 'spring', stiffness: 300 }}
                  className="text-center p-6 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/50 border-2 border-emerald-200/50 shadow-lg shadow-emerald-500/10 cursor-pointer group"
                >
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-500 text-white mb-3 shadow-lg shadow-emerald-500/30 group-hover:shadow-xl group-hover:shadow-emerald-500/40 transition-shadow">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <p className="text-4xl font-black text-emerald-700 mb-1">
                    {(sentimentSummary.positivePct ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">Positive</p>
                  <p className="text-sm text-emerald-600/80 mt-2 font-medium">{sentimentSummary.positive} signals</p>
                </motion.div>

                <motion.div
                  whileHover={{ scale: 1.02, y: -2 }}
                  transition={{ type: 'spring', stiffness: 300 }}
                  className="text-center p-6 rounded-2xl bg-gradient-to-br from-slate-50 to-slate-100/50 border-2 border-slate-200/50 shadow-lg cursor-pointer group"
                >
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-slate-400 to-slate-500 text-white mb-3 shadow-lg shadow-slate-500/20 group-hover:shadow-xl group-hover:shadow-slate-500/30 transition-shadow">
                    <Activity className="w-6 h-6" />
                  </div>
                  <p className="text-4xl font-black text-slate-700 mb-1">
                    {(sentimentSummary.neutralPct ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Neutral</p>
                  <p className="text-sm text-slate-500 mt-2 font-medium">{sentimentSummary.neutral} signals</p>
                </motion.div>

                <motion.div
                  whileHover={{ scale: 1.02, y: -2 }}
                  transition={{ type: 'spring', stiffness: 300 }}
                  className="text-center p-6 rounded-2xl bg-gradient-to-br from-rose-50 to-red-50/50 border-2 border-rose-200/50 shadow-lg shadow-rose-500/10 cursor-pointer group"
                >
                  <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-rose-400 to-rose-500 text-white mb-3 shadow-lg shadow-rose-500/30 group-hover:shadow-xl group-hover:shadow-rose-500/40 transition-shadow">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <p className="text-4xl font-black text-rose-700 mb-1">
                    {(sentimentSummary.negativePct ?? 0).toFixed(1)}%
                  </p>
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-600">Negative</p>
                  <p className="text-sm text-rose-600/80 mt-2 font-medium">{sentimentSummary.negative} signals</p>
                </motion.div>
              </div>
            </Card>
          </motion.div>
        )}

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
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.2 }}
                >
                  <Card noPadding className="p-12 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-blue-50/30">
                    <motion.div
                      animate={{
                        y: [0, -10, 0],
                        rotate: [0, 5, 0, -5, 0]
                      }}
                      transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                      className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500/10 to-indigo-500/10 border-2 border-blue-200/50 mx-auto mb-6"
                    >
                      <Rocket className="w-10 h-10 text-blue-500" />
                    </motion.div>
                    <h3 className="text-xl font-bold text-slate-900 mb-2">Ready to launch</h3>
                    <p className="text-sm text-slate-500 font-medium max-w-md mx-auto mb-6">
                      Run your first simulation to see how AI engines discover and recommend your brand
                    </p>
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={runSimulations}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Run Your First Simulation
                    </motion.button>
                  </Card>
                </motion.div>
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
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                >
                  <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-indigo-50/30">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border-2 border-indigo-200/50 mx-auto mb-4">
                      <Users className="w-8 h-8 text-indigo-500" />
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mb-2">No competitors yet</h4>
                    <p className="text-xs text-slate-500 font-medium">
                      Run simulations to discover trending competitors
                    </p>
                  </Card>
                </motion.div>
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

            {/* Quick Actions */}
            <section>
              <div className="flex items-center gap-2 mb-4">
                <motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  className="w-2 h-2 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 shadow-lg shadow-blue-500/50"
                />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Quick Actions
                </h2>
              </div>
              <div className="space-y-2.5">
                {actions.map((action, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 * i }}
                  >
                    <Link href={action.href}>
                      <Card noPadding hover className="cursor-pointer group relative overflow-hidden">
                        {/* Hover Background Effect */}
                        <div className={`absolute inset-0 ${action.bg} opacity-0 group-hover:opacity-100 transition-opacity duration-300`} />

                        <div className="relative p-4 flex items-center justify-between">
                          <div className="flex gap-3 items-center">
                            <motion.div
                              whileHover={{ rotate: 5, scale: 1.1 }}
                              transition={{ type: 'spring', stiffness: 400 }}
                              className={`p-2.5 rounded-xl ${action.bg} ${action.color} shadow-sm group-hover:shadow-md transition-shadow`}
                            >
                              <action.icon className="w-4 h-4" />
                            </motion.div>
                            <div>
                              <div className="text-sm font-bold text-slate-900 mb-0.5 group-hover:text-blue-600 transition-colors">
                                {action.title}
                              </div>
                              <div className="text-xs text-slate-500 font-medium leading-snug">
                                {action.desc}
                              </div>
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-blue-500 transition-all opacity-0 group-hover:opacity-100 transform -translate-x-2 group-hover:translate-x-0 duration-300" />
                        </div>
                      </Card>
                    </Link>
                  </motion.div>
                ))}
              </div>
            </section>

            {/* Recent Simulation Runs */}
            <section>
              <div className="flex items-center gap-2 mb-4">
                <div className="p-1.5 rounded-lg bg-slate-100">
                  <LineChart className="w-4 h-4 text-slate-600" />
                </div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  Recent Runs
                </h2>
              </div>

              {runHistory.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                >
                  <Card noPadding className="p-8 text-center border-2 border-dashed border-slate-300/60 bg-gradient-to-br from-slate-50/50 to-slate-100/30">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-100 border-2 border-slate-200/50 mx-auto mb-4">
                      <Activity className="w-8 h-8 text-slate-400" />
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mb-2">No runs yet</h4>
                    <p className="text-xs text-slate-500 font-medium">
                      Start a simulation to track history
                    </p>
                  </Card>
                </motion.div>
              ) : (
                <Card noPadding className="divide-y divide-slate-100/50">
                  {runHistory.map((run, index) => {
                    const statusConfig = getRunStatusConfig(run.status)
                    const completionRate = run.totalTasks > 0 ? (run.completedTasks / run.totalTasks) * 100 : 0

                    return (
                      <motion.div
                        key={run.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05 }}
                        className="p-4 hover:bg-slate-50/80 transition-all duration-200 group cursor-pointer"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <div className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                            {new Date(run.createdAt).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </div>
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border uppercase tracking-wider ${statusConfig.bg} ${statusConfig.text} border-opacity-30 shadow-sm`}>
                            {statusConfig.label}
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div className="mb-3">
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${completionRate}%` }}
                              transition={{ duration: 0.5, ease: 'easeOut' }}
                              className={`h-full ${
                                run.status === 'COMPLETED' ? 'bg-gradient-to-r from-emerald-400 to-emerald-500' :
                                run.status === 'COMPLETED_WITH_ERRORS' ? 'bg-gradient-to-r from-amber-400 to-amber-500' :
                                run.status === 'FAILED' ? 'bg-gradient-to-r from-red-400 to-red-500' :
                                'bg-gradient-to-r from-blue-400 to-blue-500'
                              }`}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                          <div className="flex items-center gap-3">
                            <span className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              {run.completedTasks}/{run.totalTasks}
                            </span>
                            {run.failedTasks > 0 && (
                              <span className="flex items-center gap-1.5 text-red-500">
                                <AlertCircle className="w-3 h-3" />
                                {run.failedTasks} failed
                              </span>
                            )}
                          </div>
                          <span className="text-slate-400">{run.models?.length || 0} models</span>
                        </div>
                      </motion.div>
                    )
                  })}
                </Card>
              )}
            </section>
          </div>
        </div>
      </main>
      </div>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-[100] p-4"
            onClick={() => setDeleteConfirm(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="bg-white border-2 border-slate-200/50 rounded-3xl p-8 max-w-md w-full shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Warning Icon */}
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
                className="w-16 h-16 rounded-2xl bg-gradient-to-br from-red-500 to-red-600 flex items-center justify-center mx-auto mb-6 shadow-lg shadow-red-500/30"
              >
                <Trash2 className="w-8 h-8 text-white" />
              </motion.div>

              {/* Title */}
              <h3 className="text-2xl font-black text-center mb-3 text-slate-900">
                Delete Company?
              </h3>

              {/* Description */}
              <div className="bg-red-50/50 border border-red-100 rounded-xl p-4 mb-6">
                <p className="text-sm text-slate-600 text-center leading-relaxed">
                  You're about to permanently delete{' '}
                  <span className="font-bold text-slate-900">
                    {companies.find(c => c.id === deleteConfirm)?.name}
                  </span>
                  . This action cannot be undone.
                </p>
                <div className="mt-3 pt-3 border-t border-red-200/50 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-red-700">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>All prompts and simulations will be deleted</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-red-700">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>Analytics and historical data will be lost</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 px-5 py-3 text-sm font-bold text-slate-700 bg-slate-100 border-2 border-slate-200 rounded-xl hover:bg-slate-200 transition-all shadow-sm"
                >
                  Cancel
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleDeleteCompany(deleteConfirm)}
                  className="flex-1 px-5 py-3 text-sm font-bold text-white bg-gradient-to-r from-red-600 to-red-700 hover:from-red-700 hover:to-red-800 rounded-xl transition-all shadow-lg shadow-red-500/30 hover:shadow-xl hover:shadow-red-500/40"
                >
                  Delete Forever
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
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
