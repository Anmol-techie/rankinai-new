'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Bot, Play, CheckCircle2, AlertTriangle, Clock, Zap, X,
  ChevronRight, Activity, Sparkles, CreditCard, BarChart3,
  Shield, FileText, Search, Swords, Globe, TrendingUp,
  MessageCircle, Trophy, HelpCircle, Link2, Eye, Loader2,
  RefreshCw, Settings2, ToggleLeft, ToggleRight, ArrowRight,
} from 'lucide-react'
import api from '@/lib/api'
import { cn } from '@/lib/utils'

// ─── Types ───────────────────────────────────────────────────
interface AgentTemplate {
  id: string
  slug: string
  name: string
  description: string
  category: string
  icon: string
  color: string
  defaultConfig: any
}

interface AgentRun {
  id: string
  status: string
  trigger: string
  summary: string | null
  steps: any[] | null
  output: any
  creditsUsed: number
  tokensUsed: number
  errorMessage: string | null
  durationMs: number | null
  startedAt: string | null
  completedAt: string | null
  createdAt: string
}

interface Agent {
  id: string
  companyId: string
  templateId: string
  name: string
  status: string
  config: any
  isEnabled: boolean
  lastRunAt: string | null
  totalRuns: number
  totalCredits: number
  createdAt: string
  template: AgentTemplate
  runs: AgentRun[]
}

// ─── Category Config ─────────────────────────────────────────
const CATEGORY_CONFIG: Record<string, { label: string; icon: any; gradient: string; bg: string; text: string }> = {
  monitoring: { label: 'Monitoring', icon: Shield, gradient: 'from-blue-500 to-blue-600', bg: 'bg-blue-50', text: 'text-blue-700' },
  content: { label: 'Content', icon: FileText, gradient: 'from-purple-500 to-purple-600', bg: 'bg-purple-50', text: 'text-purple-700' },
  research: { label: 'Research', icon: Search, gradient: 'from-emerald-500 to-emerald-600', bg: 'bg-emerald-50', text: 'text-emerald-700' },
  competitive: { label: 'Competitive', icon: Swords, gradient: 'from-amber-500 to-amber-600', bg: 'bg-amber-50', text: 'text-amber-700' },
  optimization: { label: 'Optimization', icon: TrendingUp, gradient: 'from-indigo-500 to-indigo-600', bg: 'bg-indigo-50', text: 'text-indigo-700' },
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any; pulse?: boolean }> = {
  IDLE: { label: 'Ready', color: 'text-slate-500', icon: Clock },
  RUNNING: { label: 'Running', color: 'text-blue-600', icon: Loader2, pulse: true },
  PAUSED: { label: 'Paused', color: 'text-amber-500', icon: Clock },
  ERROR: { label: 'Error', color: 'text-red-500', icon: AlertTriangle },
  COMPLETED: { label: 'Done', color: 'text-green-600', icon: CheckCircle2 },
}

const CATEGORIES = ['all', 'monitoring', 'content', 'research', 'competitive', 'optimization']

// ─── Main Page ───────────────────────────────────────────────
export default function AgentsPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const companyId = params.id

  const [selectedCategory, setSelectedCategory] = useState('all')
  const [drawerAgent, setDrawerAgent] = useState<Agent | null>(null)
  const [drawerRun, setDrawerRun] = useState<AgentRun | null>(null)
  const [pollingAgentIds, setPollingAgentIds] = useState<Set<string>>(new Set())

  // Fetch templates
  const { data: templatesData } = useQuery({
    queryKey: ['agent-templates'],
    queryFn: () => api.get('/agents/templates').then(r => r.data),
  })

  // Fetch company agents
  const { data: agentsData, refetch: refetchAgents } = useQuery({
    queryKey: ['company-agents', companyId],
    queryFn: () => api.get(`/agents/company/${companyId}`).then(r => r.data),
    refetchInterval: pollingAgentIds.size > 0 ? 3000 : false,
  })

  // Fetch activity
  const { data: activityData } = useQuery({
    queryKey: ['agent-activity', companyId],
    queryFn: () => api.get(`/agents/company/${companyId}/activity?limit=20`).then(r => r.data),
    refetchInterval: pollingAgentIds.size > 0 ? 3000 : false,
  })

  const templates: AgentTemplate[] = templatesData?.templates || []
  const agents: Agent[] = agentsData?.agents || []
  const activity: (AgentRun & { agent: Agent })[] = activityData?.activity || []

  // Track running agents for polling
  useEffect(() => {
    const running = new Set(agents.filter(a => a.status === 'RUNNING').map(a => a.id))
    setPollingAgentIds(running)
  }, [agents])

  // Activate agent
  const activateMutation = useMutation({
    mutationFn: (templateId: string) => api.post(`/agents/company/${companyId}/activate`, { templateId }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['company-agents', companyId] }) },
  })

  // Run agent
  const runMutation = useMutation({
    mutationFn: (agentId: string) => api.post(`/agents/${agentId}/run`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-agents', companyId] })
      queryClient.invalidateQueries({ queryKey: ['agent-activity', companyId] })
    },
  })

  // Toggle agent
  const toggleMutation = useMutation({
    mutationFn: ({ agentId, isEnabled }: { agentId: string; isEnabled: boolean }) =>
      api.patch(`/agents/${agentId}`, { isEnabled }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['company-agents', companyId] }) },
  })

  const getAgentForTemplate = (templateId: string) => agents.find(a => a.templateId === templateId)

  const filteredTemplates = selectedCategory === 'all'
    ? templates
    : templates.filter(t => t.category === selectedCategory)

  // Stats
  const activeAgents = agents.filter(a => a.isEnabled).length
  const totalRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0)
  const runningNow = agents.filter(a => a.status === 'RUNNING').length
  const completedRuns = activity.filter(a => a.status === 'COMPLETED').length

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900" style={{ fontFamily: 'var(--font-display)' }}>
          AI Agents
        </h1>
        <p className="mt-1 text-slate-500 text-sm">
          Autonomous agents that monitor, analyze, and optimize your AI visibility
        </p>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Active Agents', value: activeAgents, total: templates.length, icon: Bot, color: 'from-blue-500 to-indigo-500' },
          { label: 'Total Runs', value: totalRuns, icon: Activity, color: 'from-purple-500 to-pink-500' },
          { label: 'Running Now', value: runningNow, icon: Zap, color: 'from-amber-500 to-orange-500' },
          { label: 'Insights Generated', value: completedRuns, icon: Sparkles, color: 'from-emerald-500 to-teal-500' },
        ].map((stat) => (
          <motion.div
            key={stat.label}
            whileHover={{ y: -2 }}
            className="relative overflow-hidden rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">{stat.label}</p>
                <p className="text-3xl font-extrabold mt-1 text-slate-900">
                  {stat.value}
                  {stat.total !== undefined && <span className="text-sm font-normal text-slate-400">/{stat.total}</span>}
                </p>
              </div>
              <div className={cn('w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center', stat.color)}>
                <stat.icon className="w-5 h-5 text-white" />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Category Tabs */}
      <div className="flex items-center gap-2">
        {CATEGORIES.map(cat => {
          const isActive = selectedCategory === cat
          const conf = cat === 'all' ? null : CATEGORY_CONFIG[cat]
          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                'px-4 py-2 rounded-xl text-sm font-semibold transition-all',
                isActive
                  ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/10'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/60'
              )}
            >
              {cat === 'all' ? 'All Agents' : conf?.label}
            </button>
          )
        })}
      </div>

      {/* Agent Grid */}
      <div className="grid grid-cols-3 gap-5">
        {filteredTemplates.map((template, idx) => {
          const agent = getAgentForTemplate(template.id)
          const catConf = CATEGORY_CONFIG[template.category]
          const statusConf = agent ? STATUS_CONFIG[agent.status] || STATUS_CONFIG.IDLE : null
          const isActivating = activateMutation.isPending && activateMutation.variables === template.id
          const isRunning = agent?.status === 'RUNNING'
          const isRunTriggering = runMutation.isPending && runMutation.variables === agent?.id

          return (
            <motion.div
              key={template.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              whileHover={{ y: -4, boxShadow: '0 12px 40px -8px rgba(0,0,0,0.12)' }}
              className={cn(
                'group relative rounded-2xl border bg-white overflow-hidden transition-all duration-300 cursor-pointer',
                agent ? 'border-slate-200/80' : 'border-dashed border-slate-300',
                isRunning && 'ring-2 ring-blue-400/50'
              )}
              onClick={() => agent && setDrawerAgent(agent)}
            >
              {/* Top color bar */}
              <div className={cn('h-1.5 w-full bg-gradient-to-r', catConf?.gradient || 'from-slate-400 to-slate-500')} />

              <div className="p-5">
                {/* Header */}
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shadow-sm"
                      style={{ backgroundColor: template.color + '15' }}
                    >
                      {template.icon}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">{template.name}</h3>
                      <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', catConf?.bg, catConf?.text)}>
                        {catConf?.label}
                      </span>
                    </div>
                  </div>

                  {agent && (
                    <div className="flex items-center gap-1.5">
                      {statusConf && (
                        <div className={cn('flex items-center gap-1 text-xs font-medium', statusConf.color)}>
                          <statusConf.icon className={cn('w-3.5 h-3.5', statusConf.pulse && 'animate-spin')} />
                          {statusConf.label}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Description */}
                <p className="text-xs text-slate-500 leading-relaxed mb-4 line-clamp-2">{template.description}</p>

                {/* Stats row (if activated) */}
                {agent && (
                  <div className="flex items-center gap-4 mb-4 text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Activity className="w-3 h-3" /> {agent.totalRuns} runs
                    </span>
                    {agent.lastRunAt && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {timeAgo(agent.lastRunAt)}
                      </span>
                    )}
                  </div>
                )}

                {/* Last run summary */}
                {agent?.runs?.[0]?.summary && (
                  <div className="mb-4 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <p className="text-xs text-slate-600 line-clamp-2">{agent.runs[0].summary}</p>
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                  {!agent ? (
                    <button
                      onClick={() => activateMutation.mutate(template.id)}
                      disabled={isActivating}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-900 text-white text-sm font-semibold hover:from-slate-700 hover:to-slate-800 transition-all shadow-sm disabled:opacity-50"
                    >
                      {isActivating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                      Activate Agent
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={() => {
                          runMutation.mutate(agent.id)
                        }}
                        disabled={isRunning || isRunTriggering || !agent.isEnabled}
                        className={cn(
                          'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-sm disabled:opacity-50',
                          isRunning
                            ? 'bg-blue-50 text-blue-600 border border-blue-200'
                            : 'bg-gradient-to-r from-indigo-500 to-blue-500 text-white hover:from-indigo-600 hover:to-blue-600'
                        )}
                      >
                        {isRunning ? (
                          <><Loader2 className="w-4 h-4 animate-spin" /> Running...</>
                        ) : isRunTriggering ? (
                          <><Loader2 className="w-4 h-4 animate-spin" /> Starting...</>
                        ) : (
                          <><Play className="w-4 h-4" /> Run Now</>
                        )}
                      </button>
                      <button
                        onClick={() => setDrawerAgent(agent)}
                        className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 transition-all"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleMutation.mutate({ agentId: agent.id, isEnabled: !agent.isEnabled })}
                        className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 transition-all"
                      >
                        {agent.isEnabled ? <ToggleRight className="w-4 h-4 text-green-500" /> : <ToggleLeft className="w-4 h-4 text-slate-400" />}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Running overlay animation */}
              {isRunning && (
                <div className="absolute inset-0 pointer-events-none">
                  <div className="absolute inset-x-0 top-0 h-1.5">
                    <motion.div
                      className="h-full bg-gradient-to-r from-blue-400 via-indigo-400 to-blue-400"
                      animate={{ x: ['-100%', '100%'] }}
                      transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }}
                      style={{ width: '50%' }}
                    />
                  </div>
                </div>
              )}
            </motion.div>
          )
        })}
      </div>

      {/* Activity Feed */}
      {activity.length > 0 && (
        <div>
          <h2 className="text-lg font-bold text-slate-900 mb-4" style={{ fontFamily: 'var(--font-display)' }}>
            Recent Activity
          </h2>
          <div className="space-y-2">
            {activity.slice(0, 15).map((run) => {
              const runStatusConf = STATUS_CONFIG[run.status] || STATUS_CONFIG.IDLE
              return (
                <motion.div
                  key={run.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center gap-4 p-3 rounded-xl bg-white border border-slate-200/60 hover:shadow-sm transition-all cursor-pointer"
                  onClick={() => {
                    const ag = agents.find(a => a.id === run.agentId)
                    if (ag) { setDrawerAgent(ag); setDrawerRun(run) }
                  }}
                >
                  <div className="text-xl">{run.agent?.template?.icon || '🤖'}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{run.agent?.name || 'Agent'}</span>
                      <div className={cn('flex items-center gap-1 text-xs font-medium', runStatusConf.color)}>
                        <runStatusConf.icon className={cn('w-3 h-3', runStatusConf.pulse && 'animate-spin')} />
                        {runStatusConf.label}
                      </div>
                    </div>
                    {run.summary && (
                      <p className="text-xs text-slate-500 mt-0.5 truncate">{run.summary}</p>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 shrink-0">
                    {run.durationMs ? `${(run.durationMs / 1000).toFixed(1)}s` : ''} · {timeAgo(run.createdAt)}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </motion.div>
              )
            })}
          </div>
        </div>
      )}

      {/* Agent Detail Drawer */}
      <AnimatePresence>
        {drawerAgent && (
          <AgentDrawer
            agent={drawerAgent}
            initialRun={drawerRun}
            companyId={companyId}
            onClose={() => { setDrawerAgent(null); setDrawerRun(null) }}
            onRun={() => runMutation.mutate(drawerAgent.id)}
            isRunning={drawerAgent.status === 'RUNNING' || (runMutation.isPending && runMutation.variables === drawerAgent.id)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Agent Detail Drawer ─────────────────────────────────────
function AgentDrawer({ agent, initialRun, companyId, onClose, onRun, isRunning }: {
  agent: Agent
  initialRun: AgentRun | null
  companyId: string
  onClose: () => void
  onRun: () => void
  isRunning: boolean
}) {
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(initialRun)
  const router = useRouter()

  // Fetch full runs
  const { data: runsData } = useQuery({
    queryKey: ['agent-runs', agent.id],
    queryFn: () => api.get(`/agents/${agent.id}/runs`).then(r => r.data),
    refetchInterval: isRunning ? 3000 : false,
  })

  // Fetch run detail
  const { data: runDetailData } = useQuery({
    queryKey: ['agent-run-detail', selectedRun?.id],
    queryFn: () => selectedRun ? api.get(`/agents/runs/${selectedRun.id}`).then(r => r.data) : null,
    enabled: !!selectedRun?.id,
    refetchInterval: selectedRun?.status === 'RUNNING' ? 2000 : false,
  })

  const runs: AgentRun[] = runsData?.runs || agent.runs || []
  const runDetail = runDetailData?.run || selectedRun

  const catConf = CATEGORY_CONFIG[agent.template.category]

  return (
    <>
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[60]"
        onClick={onClose}
      />

      {/* Drawer */}
      <motion.div
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="fixed right-0 top-0 h-full w-[600px] bg-white/95 backdrop-blur-xl shadow-2xl z-[70] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200/60 bg-white/80 backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
                style={{ backgroundColor: agent.template.color + '15' }}
              >
                {agent.template.icon}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">{agent.name}</h2>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', catConf?.bg, catConf?.text)}>
                    {catConf?.label}
                  </span>
                  <span className="text-xs text-slate-400">{agent.totalRuns} runs</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onRun}
                disabled={isRunning || !agent.isEnabled}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all disabled:opacity-50',
                  isRunning
                    ? 'bg-blue-50 text-blue-600'
                    : 'bg-gradient-to-r from-indigo-500 to-blue-500 text-white hover:from-indigo-600 hover:to-blue-600'
                )}
              >
                {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {isRunning ? 'Running...' : 'Run Now'}
              </button>
              <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 transition-all">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
          </div>

          {/* Description */}
          <p className="text-sm text-slate-500 mt-3 leading-relaxed">{agent.template.description}</p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Run being viewed */}
          {runDetail && runDetail.output && (
            <div className="p-6 border-b border-slate-100">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-bold text-slate-900 text-sm">
                  {runDetail.status === 'RUNNING' ? '⏳ Running...' : '📋 Latest Results'}
                </h3>
                {runDetail.durationMs && (
                  <span className="text-xs text-slate-400">{(runDetail.durationMs / 1000).toFixed(1)}s</span>
                )}
              </div>

              {/* Summary */}
              {runDetail.summary && (
                <div className="p-3 rounded-xl bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 mb-4">
                  <p className="text-sm text-indigo-900 font-medium">{runDetail.summary}</p>
                </div>
              )}

              {/* Steps */}
              {runDetail.steps && Array.isArray(runDetail.steps) && runDetail.steps.length > 0 && (
                <div className="mb-4">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Steps</p>
                  <div className="space-y-1.5">
                    {(runDetail.steps as any[]).map((step: any, i: number) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        {step.status === 'completed' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                        ) : step.status === 'running' ? (
                          <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        )}
                        <span className="text-slate-600">{step.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Output Data */}
              {runDetail.output && (
                <AgentOutputView output={runDetail.output} template={agent.template} />
              )}
            </div>
          )}

          {/* Run History */}
          <div className="p-6">
            <h3 className="font-bold text-slate-900 text-sm mb-3">Run History</h3>
            {runs.length === 0 ? (
              <p className="text-sm text-slate-400">No runs yet. Click "Run Now" to start.</p>
            ) : (
              <div className="space-y-2">
                {runs.map((run) => {
                  const rsConf = STATUS_CONFIG[run.status] || STATUS_CONFIG.IDLE
                  const isSelected = selectedRun?.id === run.id
                  return (
                    <div
                      key={run.id}
                      onClick={() => setSelectedRun(run)}
                      className={cn(
                        'flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer',
                        isSelected ? 'border-indigo-300 bg-indigo-50/50' : 'border-slate-200/60 hover:bg-slate-50'
                      )}
                    >
                      <div className={cn('flex items-center gap-1 text-xs font-medium', rsConf.color)}>
                        <rsConf.icon className={cn('w-3.5 h-3.5', rsConf.pulse && 'animate-spin')} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-slate-600 truncate">{run.summary || `Run #${run.id.slice(0, 8)}`}</p>
                      </div>
                      <span className="text-xs text-slate-400 shrink-0">{timeAgo(run.createdAt)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer with View Full Page link */}
        <div className="px-6 py-4 border-t border-slate-200/60 bg-white/80">
          <button
            onClick={() => router.push(`/companies/${companyId}/agents/${agent.id}`)}
            className="flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
          >
            View Full Agent Page <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </motion.div>
    </>
  )
}

// ─── Agent Output Renderer ───────────────────────────────────
function AgentOutputView({ output, template }: { output: any; template: AgentTemplate }) {
  if (!output) return null

  // Render metrics if available
  const renderMetricCards = (metrics: Record<string, any>) => {
    const entries = Object.entries(metrics).filter(([_, v]) => typeof v === 'number' || typeof v === 'string')
    if (!entries.length) return null
    return (
      <div className="grid grid-cols-3 gap-2 mb-4">
        {entries.slice(0, 6).map(([key, val]) => (
          <div key={key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-center">
            <p className="text-xs text-slate-400 capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</p>
            <p className="text-lg font-bold text-slate-900">{typeof val === 'number' ? (val % 1 === 0 ? val : val.toFixed(1)) : val}</p>
          </div>
        ))}
      </div>
    )
  }

  // Render array data as list
  const renderList = (items: any[], label: string, maxItems = 8) => {
    if (!items?.length) return null
    return (
      <div className="mb-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{label}</p>
        <div className="space-y-1.5">
          {items.slice(0, maxItems).map((item, i) => (
            <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 text-xs text-slate-700">
              <span className="font-mono text-slate-400 w-5">{i + 1}.</span>
              <span className="flex-1 truncate">
                {typeof item === 'string' ? item : item.name || item.domain || item.question || JSON.stringify(item).substring(0, 80)}
              </span>
              {item.score !== undefined && <span className="font-bold text-indigo-600">{item.score}</span>}
              {item.authorityScore !== undefined && <span className="font-bold text-indigo-600">{item.authorityScore}</span>}
              {item.opportunityScore !== undefined && <span className="font-bold text-emerald-600">{item.opportunityScore}</span>}
              {item.mentionRate !== undefined && <span className="font-bold text-amber-600">{item.mentionRate}%</span>}
              {item.totalMentions !== undefined && <span className="text-slate-400">{item.totalMentions} mentions</span>}
              {item.winRate !== undefined && <span className="font-bold text-blue-600">{item.winRate}%</span>}
              {item.threatLevel && (
                <span className={cn('px-1.5 py-0.5 rounded text-xs font-medium',
                  item.threatLevel === 'high' ? 'bg-red-100 text-red-700' :
                  item.threatLevel === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'
                )}>
                  {item.threatLevel}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Render dimensions (Brand DNA)
  const renderDimensions = (dimensions: Record<string, any>) => {
    if (!dimensions) return null
    return (
      <div className="mb-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Dimension Scores</p>
        <div className="space-y-2">
          {Object.entries(dimensions).map(([dim, data]: [string, any]) => (
            <div key={dim} className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-700 w-20 capitalize">{dim}</span>
              <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${data.score || 0}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-blue-500"
                />
              </div>
              <span className="text-xs font-bold text-slate-900 w-8 text-right">{data.score || 0}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Render sentiment breakdown
  const renderSentiment = (dist: { positive: number; neutral: number; negative: number }) => {
    if (!dist) return null
    const total = dist.positive + dist.neutral + dist.negative
    if (!total) return null
    return (
      <div className="mb-4">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Sentiment</p>
        <div className="flex items-center gap-1 h-3 rounded-full overflow-hidden">
          <div className="bg-green-400 h-full rounded-l-full" style={{ width: `${dist.positive / total * 100}%` }} />
          <div className="bg-slate-300 h-full" style={{ width: `${dist.neutral / total * 100}%` }} />
          <div className="bg-red-400 h-full rounded-r-full" style={{ width: `${dist.negative / total * 100}%` }} />
        </div>
        <div className="flex justify-between mt-1 text-xs text-slate-500">
          <span>✅ {dist.positive} positive</span>
          <span>😐 {dist.neutral} neutral</span>
          <span>❌ {dist.negative} negative</span>
        </div>
      </div>
    )
  }

  return (
    <div>
      {/* Metrics */}
      {output.metrics && renderMetricCards(output.metrics)}
      {output.citationLandscape && renderMetricCards(output.citationLandscape)}
      {output.overallScore !== undefined && (
        <div className="flex items-center justify-center mb-4 p-4 rounded-xl bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100">
          <div className="text-center">
            <p className="text-xs text-indigo-600 font-semibold uppercase tracking-wider">AI Brand Score</p>
            <p className="text-5xl font-black text-indigo-900 mt-1">{output.overallScore}</p>
            <p className="text-xs text-indigo-400 mt-1">out of 100</p>
          </div>
        </div>
      )}
      {output.sentimentScore !== undefined && (
        <div className="flex items-center justify-center mb-4 p-4 rounded-xl bg-gradient-to-br from-blue-50 to-cyan-50 border border-blue-100">
          <div className="text-center">
            <p className="text-xs text-blue-600 font-semibold uppercase tracking-wider">Sentiment Score</p>
            <p className={cn('text-5xl font-black mt-1', output.sentimentScore >= 0 ? 'text-green-600' : 'text-red-600')}>
              {output.sentimentScore > 0 ? '+' : ''}{output.sentimentScore}
            </p>
          </div>
        </div>
      )}

      {/* Dimensions */}
      {output.dimensions && renderDimensions(output.dimensions)}

      {/* Sentiment */}
      {output.distribution && renderSentiment(output.distribution)}
      {output.sentiment && !output.distribution && renderSentiment(output.sentiment)}

      {/* Alerts */}
      {output.alerts?.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Alerts</p>
          <div className="space-y-1.5">
            {output.alerts.map((alert: any, i: number) => (
              <div key={i} className={cn('p-2.5 rounded-lg border text-xs font-medium',
                alert.severity === 'high' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-amber-50 border-amber-200 text-amber-700'
              )}>
                ⚠️ {alert.message}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lists */}
      {output.topSources && renderList(output.topSources, 'Top Citation Sources')}
      {output.gapSources && renderList(output.gapSources, 'Gap Sources (Missing Brand)')}
      {output.competitors && renderList(output.competitors, 'Competitors')}
      {output.outreachTargets && renderList(output.outreachTargets, 'Outreach Targets')}
      {output.opportunities && renderList(output.opportunities, 'Backlink Opportunities')}
      {output.briefs && renderList(output.briefs, 'Content Briefs')}
      {output.questions && renderList(output.questions, 'FAQ Questions')}
      {output.marketShare && renderList(output.marketShare, 'Market Share')}
      {output.emergingCompetitors && renderList(output.emergingCompetitors, 'Emerging Competitors')}
      {output.newCompetitors?.length > 0 && renderList(output.newCompetitors.map((c: string) => ({ name: c })), 'New Competitors')}
      {output.risingCompetitors?.length > 0 && renderList(output.risingCompetitors, 'Rising Competitors')}
      {output.prioritizedDomains && renderList(output.prioritizedDomains, 'Prioritized Domains')}
      {output.domainClusters && renderList(output.domainClusters, 'Domain Clusters')}

      {/* Trend data */}
      {output.trend && (
        <div className="mb-4 p-3 rounded-xl bg-slate-50 border border-slate-100">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Trend</p>
          <p className="text-sm font-bold text-slate-900">
            {output.trend === 'improving' ? '📈 Improving' : output.trend === 'declining' ? '📉 Declining' : '➡️ Stable'}
            {output.recentAvg !== undefined && ` — ${output.recentAvg.toFixed(1)}% visibility`}
          </p>
        </div>
      )}

      {/* Model breakdown */}
      {output.modelBreakdown && (
        <div className="mb-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Model Breakdown</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(output.modelBreakdown).map(([model, data]: [string, any]) => (
              <div key={model} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-xs font-semibold text-slate-700 capitalize">{model}</p>
                <p className="text-sm font-bold text-slate-900">{data.mentions || 0}/{data.total || 0} mentions</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Model perception */}
      {output.modelPerception && (
        <div className="mb-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Model Perception</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(output.modelPerception).map(([model, data]: [string, any]) => (
              <div key={model} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-xs font-semibold text-slate-700 capitalize">{model}</p>
                <p className="text-xs text-slate-500">{data.mentions} mentions</p>
                <p className={cn('text-xs font-bold mt-0.5',
                  data.avgSentiment === 'positive' ? 'text-green-600' :
                  data.avgSentiment === 'negative' ? 'text-red-600' : 'text-slate-500'
                )}>
                  {data.avgSentiment}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Blog Content */}
      {output.blog && (
        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">✍️ Generated Blog Post</p>
            <button
              onClick={() => { navigator.clipboard.writeText(output.blog); }}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 px-2 py-1 rounded-lg hover:bg-indigo-50 transition-all"
            >
              📋 Copy to Clipboard
            </button>
          </div>
          {output.scores && (
            <div className="grid grid-cols-4 gap-2 mb-3">
              {[
                { label: 'SEO', value: output.scores.seoScore, color: 'text-blue-600' },
                { label: 'AEO', value: output.scores.aeoScore, color: 'text-purple-600' },
                { label: 'Readability', value: output.scores.readabilityScore, color: 'text-emerald-600' },
                { label: 'Citability', value: output.scores.citabilityScore, color: 'text-amber-600' },
              ].map(s => (
                <div key={s.label} className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-center">
                  <p className="text-xs text-slate-400">{s.label}</p>
                  <p className={cn('text-lg font-bold', s.color)}>{s.value || 0}</p>
                </div>
              ))}
            </div>
          )}
          {output.scores?.improvements?.length > 0 && (
            <div className="mb-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200">
              <p className="text-xs font-semibold text-amber-700 mb-1">Improvements</p>
              {output.scores.improvements.slice(0, 3).map((imp: string, i: number) => (
                <p key={i} className="text-xs text-amber-600">• {imp}</p>
              ))}
            </div>
          )}
          <div className="p-4 rounded-xl bg-white border border-slate-200 max-h-[400px] overflow-y-auto">
            <div className="prose prose-sm max-w-none text-slate-700 text-xs leading-relaxed whitespace-pre-wrap">
              {output.blog}
            </div>
          </div>
        </div>
      )}

      {/* Topic Selection */}
      {output.topic?.title && !output.blog && (
        <div className="mb-4 p-3 rounded-xl bg-pink-50 border border-pink-200">
          <p className="text-sm font-bold text-pink-900">{output.topic.title}</p>
          {output.topic.reason && <p className="text-xs text-pink-600 mt-1">{output.topic.reason}</p>}
          {output.topic.targetKeywords?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {output.topic.targetKeywords.map((kw: string, i: number) => (
                <span key={i} className="px-2 py-0.5 rounded-full bg-pink-100 text-pink-700 text-xs">{kw}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* AI Analysis */}
      {output.analysis && (
        <div className="mb-4">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">AI Analysis</p>
          <div className="p-4 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100/50 border border-slate-200/60">
            <div className="prose prose-sm max-w-none text-slate-700 text-xs leading-relaxed whitespace-pre-wrap">
              {output.analysis}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Helpers ─────────────────────────────────────────────────
function timeAgo(dateStr: string) {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 60) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}
