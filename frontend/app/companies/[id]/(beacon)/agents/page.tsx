'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from 'framer-motion'
import {
  Bot, Play, CheckCircle2, AlertTriangle, Clock, Zap, X,
  ChevronRight, Activity, Sparkles, CreditCard, BarChart3,
  Shield, FileText, Search, Swords, Globe, TrendingUp,
  MessageCircle, Trophy, HelpCircle, Link2, Eye, Loader2,
  RefreshCw, Settings2, ToggleLeft, ToggleRight, ArrowRight,
  ArrowUpRight, Pause, Copy, Check,
} from 'lucide-react'
import api from '@/lib/api'
import { cn } from '@/lib/utils'

// ─── Types ───────────────────────────────────────────────────
interface AgentTemplate {
  id: string; slug: string; name: string; description: string
  category: string; icon: string; color: string; defaultConfig: any
}
interface AgentRun {
  id: string; agentId: string; status: string; trigger: string; summary: string | null
  steps: any[] | null; output: any; creditsUsed: number; tokensUsed: number
  errorMessage: string | null; durationMs: number | null
  startedAt: string | null; completedAt: string | null; createdAt: string
}
interface Agent {
  id: string; companyId: string; templateId: string; name: string
  status: string; config: any; isEnabled: boolean; lastRunAt: string | null
  totalRuns: number; totalCredits: number; createdAt: string
  template: AgentTemplate; runs: AgentRun[]
}

// ─── Design System ───────────────────────────────────────────
const CATEGORY_META: Record<string, { label: string; icon: any; gradient: string; glow: string; pill: string; pillText: string }> = {
  monitoring:   { label: 'Monitoring',   icon: Shield,     gradient: 'from-sky-400 to-blue-600',     glow: 'shadow-sky-500/20',    pill: 'bg-sky-500/10 ring-sky-500/20',     pillText: 'text-sky-600' },
  content:      { label: 'Content',      icon: FileText,   gradient: 'from-violet-400 to-purple-600', glow: 'shadow-violet-500/20', pill: 'bg-violet-500/10 ring-violet-500/20', pillText: 'text-violet-600' },
  research:     { label: 'Research',     icon: Search,     gradient: 'from-emerald-400 to-teal-600',  glow: 'shadow-emerald-500/20',pill: 'bg-emerald-500/10 ring-emerald-500/20', pillText: 'text-emerald-600' },
  competitive:  { label: 'Competitive',  icon: Swords,     gradient: 'from-amber-400 to-orange-600',  glow: 'shadow-amber-500/20',  pill: 'bg-amber-500/10 ring-amber-500/20',   pillText: 'text-amber-600' },
  optimization: { label: 'Optimization', icon: TrendingUp, gradient: 'from-indigo-400 to-blue-600',   glow: 'shadow-indigo-500/20', pill: 'bg-indigo-500/10 ring-indigo-500/20',  pillText: 'text-indigo-600' },
}

const STATUS_META: Record<string, { label: string; dot: string; text: string; animate?: boolean }> = {
  IDLE:      { label: 'Ready',    dot: 'bg-slate-400',  text: 'text-slate-500' },
  RUNNING:   { label: 'Running',  dot: 'bg-blue-500',   text: 'text-blue-600', animate: true },
  PAUSED:    { label: 'Paused',   dot: 'bg-amber-400',  text: 'text-amber-500' },
  ERROR:     { label: 'Error',    dot: 'bg-red-500',    text: 'text-red-500' },
  COMPLETED: { label: 'Done',     dot: 'bg-green-500',  text: 'text-green-600' },
}

const CATEGORIES = ['all', 'monitoring', 'content', 'research', 'competitive', 'optimization']

// ─── Animated Number ─────────────────────────────────────────
function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const spring = useSpring(0, { stiffness: 80, damping: 20 })
  const display = useTransform(spring, (v) => Math.round(v))
  const [current, setCurrent] = useState(0)

  useEffect(() => { spring.set(value) }, [value, spring])
  useEffect(() => {
    const unsub = display.on('change', (v) => setCurrent(v))
    return unsub
  }, [display])

  return <span className={className}>{current}</span>
}

// ─── Glow Card Wrapper ───────────────────────────────────────
function GlowCard({ children, className, color, onClick, active, running }: {
  children: React.ReactNode; className?: string; color?: string
  onClick?: () => void; active?: boolean; running?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })
  const [hovering, setHovering] = useState(false)

  const handleMouse = (e: React.MouseEvent) => {
    if (!ref.current) return
    const rect = ref.current.getBoundingClientRect()
    setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouse}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onClick={onClick}
      whileHover={{ y: -6, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] } }}
      whileTap={{ scale: 0.985 }}
      className={cn(
        'relative rounded-[20px] overflow-hidden cursor-pointer transition-shadow duration-500',
        running ? 'shadow-lg shadow-blue-500/15 ring-1 ring-blue-400/30' : 'shadow-sm hover:shadow-xl hover:shadow-black/[0.06]',
        active ? 'ring-1 ring-slate-900/10' : '',
        className
      )}
    >
      {/* Ambient glow on hover */}
      {hovering && (
        <div
          className="pointer-events-none absolute -inset-px z-0 rounded-[20px] opacity-60 transition-opacity duration-300"
          style={{
            background: `radial-gradient(400px circle at ${mousePos.x}px ${mousePos.y}px, ${color || 'rgba(99,102,241,0.08)'}, transparent 60%)`,
          }}
        />
      )}
      {/* Glass border */}
      <div className="absolute inset-0 rounded-[20px] ring-1 ring-inset ring-white/60 pointer-events-none z-10" />
      {/* Content */}
      <div className="relative z-[1] bg-white/80 backdrop-blur-sm rounded-[20px]">
        {children}
      </div>
      {/* Running shimmer */}
      {running && (
        <div className="absolute inset-0 z-[2] pointer-events-none overflow-hidden rounded-[20px]">
          <motion.div
            className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-blue-400 to-transparent"
            animate={{ x: ['-100%', '100%'] }}
            transition={{ repeat: Infinity, duration: 2, ease: 'linear' }}
          />
        </div>
      )}
    </motion.div>
  )
}

// ─── Status Dot ──────────────────────────────────────────────
function StatusDot({ status }: { status: string }) {
  const meta = STATUS_META[status] || STATUS_META.IDLE
  return (
    <span className="relative flex h-2 w-2">
      {meta.animate && (
        <span className={cn('animate-ping absolute inline-flex h-full w-full rounded-full opacity-75', meta.dot)} />
      )}
      <span className={cn('relative inline-flex rounded-full h-2 w-2', meta.dot)} />
    </span>
  )
}

// ═══════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════
export default function AgentsPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const companyId = params.id

  const [selectedCategory, setSelectedCategory] = useState('all')
  const [drawerAgent, setDrawerAgent] = useState<Agent | null>(null)
  const [drawerRun, setDrawerRun] = useState<AgentRun | null>(null)
  const [pollingAgentIds, setPollingAgentIds] = useState<Set<string>>(new Set())

  // Data
  const { data: templatesData } = useQuery({
    queryKey: ['agent-templates'],
    queryFn: () => api.get('/agents/templates').then(r => r.data),
  })
  const { data: agentsData, refetch: refetchAgents } = useQuery({
    queryKey: ['company-agents', companyId],
    queryFn: () => api.get(`/agents/company/${companyId}`).then(r => r.data),
    refetchInterval: pollingAgentIds.size > 0 ? 2500 : false,
  })
  const { data: activityData } = useQuery({
    queryKey: ['agent-activity', companyId],
    queryFn: () => api.get(`/agents/company/${companyId}/activity?limit=20`).then(r => r.data),
    refetchInterval: pollingAgentIds.size > 0 ? 2500 : false,
  })

  const templates: AgentTemplate[] = templatesData?.templates || []
  const agents: Agent[] = agentsData?.agents || []
  const activity: (AgentRun & { agent: Agent })[] = activityData?.activity || []

  useEffect(() => {
    setPollingAgentIds(new Set(agents.filter(a => a.status === 'RUNNING').map(a => a.id)))
  }, [agents])

  // Mutations
  const activateMutation = useMutation({
    mutationFn: (templateId: string) => api.post(`/agents/company/${companyId}/activate`, { templateId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['company-agents', companyId] }),
  })
  const runMutation = useMutation({
    mutationFn: (agentId: string) => api.post(`/agents/${agentId}/run`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-agents', companyId] })
      queryClient.invalidateQueries({ queryKey: ['agent-activity', companyId] })
    },
  })
  const toggleMutation = useMutation({
    mutationFn: ({ agentId, isEnabled }: { agentId: string; isEnabled: boolean }) =>
      api.patch(`/agents/${agentId}`, { isEnabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['company-agents', companyId] }),
  })

  const getAgentForTemplate = (templateId: string) => agents.find(a => a.templateId === templateId)
  const filteredTemplates = selectedCategory === 'all' ? templates : templates.filter(t => t.category === selectedCategory)

  const activeAgents = agents.filter(a => a.isEnabled).length
  const totalRuns = agents.reduce((sum, a) => sum + a.totalRuns, 0)
  const runningNow = agents.filter(a => a.status === 'RUNNING').length
  const completedRuns = activity.filter(a => a.status === 'COMPLETED').length

  return (
    <div className="space-y-10">
      {/* ─── Hero Header ──────────────────────────────────── */}
      <div className="relative">
        {/* Subtle gradient orb behind title */}
        <div className="absolute -top-20 -left-20 w-72 h-72 bg-gradient-to-br from-indigo-200/30 via-purple-200/20 to-transparent rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -top-10 right-0 w-60 h-60 bg-gradient-to-bl from-sky-200/20 via-blue-200/10 to-transparent rounded-full blur-3xl pointer-events-none" />

        <div className="relative">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
          >
            <div className="flex items-end justify-between">
              <div>
                <div className="flex items-center gap-2.5 mb-3">
                  <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/25">
                    <Bot className="w-4.5 h-4.5 text-white" />
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-indigo-500/80">Autonomous Intelligence</span>
                </div>
                <h1 className="text-[2.5rem] font-black tracking-[-0.03em] text-slate-900 leading-[1.1]" style={{ fontFamily: 'var(--font-display)' }}>
                  AI Agents
                </h1>
                <p className="mt-2 text-[15px] text-slate-400 font-medium leading-relaxed max-w-md">
                  Agents that think, research, and act on your behalf — monitoring visibility, generating content, and outsmarting competitors.
                </p>
              </div>

              {/* Live pulse indicator */}
              {runningNow > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/5 border border-blue-500/10"
                >
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500" />
                  </span>
                  <span className="text-sm font-semibold text-blue-600">{runningNow} agent{runningNow > 1 ? 's' : ''} running</span>
                </motion.div>
              )}
            </div>
          </motion.div>
        </div>
      </div>

      {/* ─── Stats Row ────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
        className="grid grid-cols-4 gap-4"
      >
        {[
          { label: 'Active Agents', value: activeAgents, suffix: `/${templates.length}`, icon: Bot, gradient: 'from-indigo-500 to-blue-600', glow: 'shadow-indigo-500/20' },
          { label: 'Total Runs', value: totalRuns, icon: Activity, gradient: 'from-violet-500 to-purple-600', glow: 'shadow-violet-500/20' },
          { label: 'Running Now', value: runningNow, icon: Zap, gradient: 'from-sky-500 to-cyan-600', glow: 'shadow-sky-500/20' },
          { label: 'Insights', value: completedRuns, icon: Sparkles, gradient: 'from-emerald-500 to-teal-600', glow: 'shadow-emerald-500/20' },
        ].map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.06 }}
            className="relative group"
          >
            <div className="relative rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 p-5 overflow-hidden">
              {/* Subtle gradient accent at top */}
              <div className={cn('absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r opacity-40 group-hover:opacity-100 transition-opacity duration-500', stat.gradient)} />
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">{stat.label}</p>
                  <div className="flex items-baseline gap-1 mt-2">
                    <AnimatedNumber value={stat.value} className="text-[2rem] font-black tracking-tight text-slate-900 leading-none" />
                    {stat.suffix && <span className="text-sm font-medium text-slate-300">{stat.suffix}</span>}
                  </div>
                </div>
                <div className={cn('w-9 h-9 rounded-[12px] bg-gradient-to-br flex items-center justify-center shadow-lg', stat.gradient, stat.glow)}>
                  <stat.icon className="w-[18px] h-[18px] text-white" />
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </motion.div>

      {/* ─── Category Tabs ────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.4 }}
        className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100/60 w-fit"
      >
        {CATEGORIES.map(cat => {
          const isActive = selectedCategory === cat
          const meta = cat === 'all' ? null : CATEGORY_META[cat]
          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className="relative px-4 py-2 rounded-[14px] text-[13px] font-semibold transition-all duration-300"
            >
              {isActive && (
                <motion.div
                  layoutId="category-pill"
                  className="absolute inset-0 bg-white rounded-[14px] shadow-sm"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}
              <span className={cn('relative z-10', isActive ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600')}>
                {cat === 'all' ? 'All' : meta?.label}
              </span>
            </button>
          )
        })}
      </motion.div>

      {/* ─── Agent Grid ───────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-5">
        <AnimatePresence mode="popLayout">
          {filteredTemplates.map((template, idx) => {
            const agent = getAgentForTemplate(template.id)
            const catMeta = CATEGORY_META[template.category]
            const statusMeta = agent ? STATUS_META[agent.status] || STATUS_META.IDLE : null
            const isActivating = activateMutation.isPending && activateMutation.variables === template.id
            const isRunning = agent?.status === 'RUNNING'
            const isRunTriggering = runMutation.isPending && runMutation.variables === agent?.id

            return (
              <motion.div
                key={template.id}
                layout
                initial={{ opacity: 0, scale: 0.95, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: idx * 0.04, duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
              >
                <GlowCard
                  color={template.color + '18'}
                  active={!!agent}
                  running={isRunning}
                  onClick={() => agent && setDrawerAgent(agent)}
                >
                  <div className="p-6">
                    {/* Icon + Status */}
                    <div className="flex items-start justify-between mb-5">
                      <div className="relative">
                        <div
                          className="w-14 h-14 rounded-2xl flex items-center justify-center text-[1.7rem]"
                          style={{
                            background: `linear-gradient(135deg, ${template.color}12, ${template.color}06)`,
                            boxShadow: `0 0 0 1px ${template.color}15`,
                          }}
                        >
                          {template.icon}
                        </div>
                        {/* Tiny category dot */}
                        <div className={cn('absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-gradient-to-br flex items-center justify-center ring-2 ring-white', catMeta?.gradient)}>
                          {catMeta && <catMeta.icon className="w-2 h-2 text-white" />}
                        </div>
                      </div>

                      {agent ? (
                        <div className="flex items-center gap-1.5">
                          <StatusDot status={agent.status} />
                          <span className={cn('text-[11px] font-semibold', statusMeta?.text)}>{statusMeta?.label}</span>
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-300">Not active</span>
                      )}
                    </div>

                    {/* Name + Category */}
                    <div className="mb-3">
                      <h3 className="text-[15px] font-bold text-slate-900 tracking-[-0.01em]">{template.name}</h3>
                      <div className="mt-1.5">
                        <span className={cn('inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded-full ring-1 ring-inset', catMeta?.pill, catMeta?.pillText)}>
                          {catMeta?.label}
                        </span>
                      </div>
                    </div>

                    {/* Description */}
                    <p className="text-[12.5px] text-slate-400 leading-[1.6] mb-5 line-clamp-2">{template.description}</p>

                    {/* Stats (if active) */}
                    {agent && (
                      <div className="flex items-center gap-5 mb-5">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                          <Activity className="w-3 h-3 text-slate-300" />
                          <span className="font-semibold text-slate-500">{agent.totalRuns}</span> runs
                        </div>
                        {agent.lastRunAt && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Clock className="w-3 h-3 text-slate-300" />
                            {timeAgo(agent.lastRunAt)}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Last run insight */}
                    {agent?.runs?.[0]?.summary && (
                      <div className="mb-5 p-3 rounded-xl bg-slate-50/80 border border-slate-100/80">
                        <p className="text-[11.5px] text-slate-600 leading-[1.5] line-clamp-2 font-medium">{agent.runs[0].summary}</p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                      {!agent ? (
                        <button
                          onClick={() => activateMutation.mutate(template.id)}
                          disabled={isActivating}
                          className="flex-1 flex items-center justify-center gap-2 h-10 rounded-[14px] bg-slate-900 text-white text-[13px] font-semibold hover:bg-slate-800 active:bg-slate-950 transition-all disabled:opacity-50 shadow-sm shadow-slate-900/10"
                        >
                          {isActivating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                          Activate
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => runMutation.mutate(agent.id)}
                            disabled={isRunning || isRunTriggering || !agent.isEnabled}
                            className={cn(
                              'flex-1 flex items-center justify-center gap-2 h-10 rounded-[14px] text-[13px] font-semibold transition-all disabled:opacity-40',
                              isRunning
                                ? 'bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200'
                                : 'bg-gradient-to-b from-indigo-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25 hover:shadow-lg hover:shadow-indigo-500/30 active:shadow-sm'
                            )}
                          >
                            {isRunning ? (
                              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Running</>
                            ) : isRunTriggering ? (
                              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Starting</>
                            ) : (
                              <><Play className="w-3.5 h-3.5" /> Run</>
                            )}
                          </button>
                          <button
                            onClick={() => setDrawerAgent(agent)}
                            className="h-10 w-10 flex items-center justify-center rounded-[14px] bg-slate-50 text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all ring-1 ring-inset ring-slate-200/60"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => toggleMutation.mutate({ agentId: agent.id, isEnabled: !agent.isEnabled })}
                            className="h-10 w-10 flex items-center justify-center rounded-[14px] bg-slate-50 hover:bg-slate-100 transition-all ring-1 ring-inset ring-slate-200/60"
                          >
                            {agent.isEnabled
                              ? <ToggleRight className="w-4 h-4 text-emerald-500" />
                              : <ToggleLeft className="w-4 h-4 text-slate-300" />
                            }
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </GlowCard>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      {/* ─── Activity Feed ────────────────────────────────── */}
      {activity.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-bold text-slate-900 tracking-[-0.02em]" style={{ fontFamily: 'var(--font-display)' }}>
              Activity
            </h2>
            <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-[0.1em]">Recent runs</span>
          </div>
          <div className="space-y-1.5">
            {activity.slice(0, 12).map((run, i) => {
              const sMeta = STATUS_META[run.status] || STATUS_META.IDLE
              return (
                <motion.div
                  key={run.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="group flex items-center gap-4 px-4 py-3 rounded-2xl hover:bg-white/80 transition-all duration-300 cursor-pointer"
                  onClick={() => {
                    const ag = agents.find(a => a.id === run.agentId)
                    if (ag) { setDrawerAgent(ag); setDrawerRun(run) }
                  }}
                >
                  <span className="text-lg">{run.agent?.template?.icon || '🤖'}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-slate-700">{run.agent?.name}</span>
                      <StatusDot status={run.status} />
                    </div>
                    {run.summary && (
                      <p className="text-[11.5px] text-slate-400 mt-0.5 truncate max-w-lg">{run.summary}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity">
                    {run.durationMs && <span className="font-medium">{(run.durationMs / 1000).toFixed(1)}s</span>}
                    <span>{timeAgo(run.createdAt)}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-200 group-hover:text-slate-400 transition-colors" />
                </motion.div>
              )
            })}
          </div>
        </motion.div>
      )}

      {/* ─── Drawer ───────────────────────────────────────── */}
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

// ═══════════════════════════════════════════════════════════════
// AGENT DRAWER
// ═══════════════════════════════════════════════════════════════
function AgentDrawer({ agent, initialRun, companyId, onClose, onRun, isRunning }: {
  agent: Agent; initialRun: AgentRun | null; companyId: string
  onClose: () => void; onRun: () => void; isRunning: boolean
}) {
  const [selectedRun, setSelectedRun] = useState<AgentRun | null>(initialRun)
  const router = useRouter()
  const catMeta = CATEGORY_META[agent.template.category]

  const { data: runsData } = useQuery({
    queryKey: ['agent-runs', agent.id],
    queryFn: () => api.get(`/agents/${agent.id}/runs`).then(r => r.data),
    refetchInterval: isRunning ? 2500 : false,
  })
  const { data: runDetailData } = useQuery({
    queryKey: ['agent-run-detail', selectedRun?.id],
    queryFn: () => selectedRun ? api.get(`/agents/runs/${selectedRun.id}`).then(r => r.data) : null,
    enabled: !!selectedRun?.id,
    refetchInterval: selectedRun?.status === 'RUNNING' ? 2000 : false,
  })

  const runs: AgentRun[] = runsData?.runs || agent.runs || []
  const runDetail = runDetailData?.run || selectedRun

  // Auto-select latest run if none selected
  useEffect(() => {
    if (!selectedRun && runs.length > 0) setSelectedRun(runs[0])
  }, [runs, selectedRun])

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        className="fixed inset-0 bg-black/15 backdrop-blur-[6px] z-[60]"
        onClick={onClose}
      />
      <motion.div
        initial={{ x: '100%', opacity: 0.5 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0.5 }}
        transition={{ type: 'spring', damping: 32, stiffness: 280 }}
        className="fixed right-0 top-0 h-full w-[620px] bg-white/95 backdrop-blur-2xl shadow-2xl shadow-black/10 z-[70] flex flex-col"
      >
        {/* Drawer Header */}
        <div className="px-7 pt-6 pb-5 border-b border-slate-100">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-[1.6rem]"
                style={{
                  background: `linear-gradient(135deg, ${agent.template.color}15, ${agent.template.color}08)`,
                  boxShadow: `0 0 0 1px ${agent.template.color}15`,
                }}
              >
                {agent.template.icon}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 tracking-[-0.02em]">{agent.name}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className={cn('inline-flex items-center text-[10px] font-bold uppercase tracking-[0.08em] px-2 py-0.5 rounded-full ring-1 ring-inset', catMeta?.pill, catMeta?.pillText)}>
                    {catMeta?.label}
                  </span>
                  <span className="text-[11px] text-slate-300">·</span>
                  <span className="text-[11px] text-slate-400 font-medium">{agent.totalRuns} runs</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onRun}
                disabled={isRunning || !agent.isEnabled}
                className={cn(
                  'flex items-center gap-2 px-4 h-9 rounded-[12px] text-[13px] font-semibold transition-all disabled:opacity-40',
                  isRunning
                    ? 'bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                )}
              >
                {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {isRunning ? 'Running' : 'Run'}
              </button>
              <button onClick={onClose} className="h-9 w-9 flex items-center justify-center rounded-[12px] hover:bg-slate-100 transition-colors">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
          <p className="text-[12.5px] text-slate-400 leading-relaxed">{agent.template.description}</p>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto">
          {runDetail && runDetail.output && (
            <div className="px-7 py-6 border-b border-slate-50">
              {/* Summary */}
              {runDetail.summary && (
                <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50/80 to-white border border-slate-100/80 mb-5">
                  <p className="text-[13px] text-slate-700 font-medium leading-[1.5]">{runDetail.summary}</p>
                  {runDetail.durationMs && (
                    <p className="text-[10px] text-slate-300 font-semibold mt-2 uppercase tracking-wider">{(runDetail.durationMs / 1000).toFixed(1)}s · {timeAgo(runDetail.createdAt)}</p>
                  )}
                </div>
              )}

              {/* Steps */}
              {runDetail.steps && Array.isArray(runDetail.steps) && runDetail.steps.length > 0 && (
                <div className="mb-5">
                  <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2.5">Pipeline</p>
                  <div className="flex items-center gap-1">
                    {(runDetail.steps as any[]).map((step: any, i: number) => {
                      const isLast = i === (runDetail.steps as any[]).length - 1
                      return (
                        <div key={i} className="flex items-center gap-1">
                          <div className={cn(
                            'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold',
                            step.status === 'completed' ? 'bg-emerald-50 text-emerald-600' :
                            step.status === 'running' ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-500'
                          )}>
                            {step.status === 'completed' ? <CheckCircle2 className="w-3 h-3" /> :
                             step.status === 'running' ? <Loader2 className="w-3 h-3 animate-spin" /> :
                             <AlertTriangle className="w-3 h-3" />}
                            {step.step?.replace(/_/g, ' ')}
                          </div>
                          {!isLast && <ChevronRight className="w-3 h-3 text-slate-200" />}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Output */}
              <AgentOutputView output={runDetail.output} template={agent.template} />
            </div>
          )}

          {/* Run History */}
          <div className="px-7 py-6">
            <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-3">History</p>
            {runs.length === 0 ? (
              <p className="text-[13px] text-slate-300 font-medium">No runs yet</p>
            ) : (
              <div className="space-y-1">
                {runs.map((run) => {
                  const isSelected = selectedRun?.id === run.id
                  return (
                    <div
                      key={run.id}
                      onClick={() => setSelectedRun(run)}
                      className={cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all cursor-pointer',
                        isSelected ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                      )}
                    >
                      <StatusDot status={run.status} />
                      <p className="flex-1 text-[12px] text-slate-500 truncate font-medium">{run.summary || `Run #${run.id.slice(0, 8)}`}</p>
                      <span className="text-[10px] text-slate-300 shrink-0 font-medium">{timeAgo(run.createdAt)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-7 py-4 border-t border-slate-100">
          <button
            onClick={() => router.push(`/companies/${companyId}/agents/${agent.id}`)}
            className="flex items-center gap-1.5 text-[13px] font-semibold text-indigo-500 hover:text-indigo-600 transition-colors"
          >
            Open full page <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.div>
    </>
  )
}

// ═══════════════════════════════════════════════════════════════
// OUTPUT RENDERER
// ═══════════════════════════════════════════════════════════════
function AgentOutputView({ output, template }: { output: any; template: AgentTemplate }) {
  const [copied, setCopied] = useState(false)
  if (!output) return null

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  // ─── Score Hero ────────────────────────────────────────────
  const renderScoreHero = (score: number, label: string, maxScore = 100) => (
    <div className="relative flex items-center justify-center p-8 mb-5 rounded-2xl overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-50 via-white to-purple-50" />
      <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(0,0,0,0.4) 1px, transparent 0)', backgroundSize: '20px 20px' }} />
      <div className="relative text-center">
        <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-[0.15em] mb-2">{label}</p>
        <div className="relative">
          <span className="text-[4.5rem] font-black tracking-tight text-slate-900 leading-none">{score}</span>
          <span className="text-lg font-bold text-slate-300 ml-1">/{maxScore}</span>
        </div>
      </div>
    </div>
  )

  // ─── Dimension Bars ────────────────────────────────────────
  const renderDimensions = (dimensions: Record<string, any>) => (
    <div className="mb-5">
      <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-3">Dimensions</p>
      <div className="space-y-3">
        {Object.entries(dimensions).map(([dim, data]: [string, any]) => (
          <div key={dim}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold text-slate-600 capitalize">{dim}</span>
              <span className="text-[11px] font-bold text-slate-900">{data.score}</span>
            </div>
            <div className="h-[6px] rounded-full bg-slate-100 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${data.score || 0}%` }}
                transition={{ duration: 1, ease: [0.23, 1, 0.32, 1], delay: 0.2 }}
                className="h-full rounded-full"
                style={{ background: `linear-gradient(90deg, ${template.color}88, ${template.color})` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )

  // ─── Sentiment Bar ─────────────────────────────────────────
  const renderSentiment = (dist: { positive: number; neutral: number; negative: number }) => {
    const total = dist.positive + dist.neutral + dist.negative
    if (!total) return null
    return (
      <div className="mb-5">
        <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2">Sentiment</p>
        <div className="flex items-center gap-0.5 h-2 rounded-full overflow-hidden">
          <div className="bg-emerald-400 h-full rounded-l-full transition-all" style={{ width: `${dist.positive / total * 100}%` }} />
          <div className="bg-slate-200 h-full transition-all" style={{ width: `${dist.neutral / total * 100}%` }} />
          <div className="bg-red-400 h-full rounded-r-full transition-all" style={{ width: `${dist.negative / total * 100}%` }} />
        </div>
        <div className="flex justify-between mt-1.5 text-[10px] font-semibold">
          <span className="text-emerald-500">{dist.positive} positive</span>
          <span className="text-slate-400">{dist.neutral} neutral</span>
          <span className="text-red-400">{dist.negative} negative</span>
        </div>
      </div>
    )
  }

  // ─── Metric Grid ───────────────────────────────────────────
  const renderMetrics = (data: Record<string, any>) => {
    const numEntries = Object.entries(data).filter(([_, v]) => typeof v === 'number')
    if (!numEntries.length) return null
    return (
      <div className={cn('grid gap-2 mb-5', numEntries.length <= 3 ? 'grid-cols-3' : 'grid-cols-4')}>
        {numEntries.slice(0, 8).map(([k, v]) => (
          <div key={k} className="p-3 rounded-xl bg-slate-50/80 border border-slate-100/60 text-center">
            <p className="text-[10px] text-slate-400 font-medium capitalize leading-tight">{k.replace(/([A-Z])/g, ' $1').trim()}</p>
            <p className="text-lg font-bold text-slate-900 mt-0.5">{typeof v === 'number' ? (v % 1 === 0 ? v : (v as number).toFixed(1)) : v}</p>
          </div>
        ))}
      </div>
    )
  }

  // ─── List ──────────────────────────────────────────────────
  const renderList = (items: any[], label: string, max = 6) => {
    if (!items?.length) return null
    return (
      <div className="mb-5">
        <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2">{label}</p>
        <div className="space-y-1">
          {items.slice(0, max).map((item, i) => (
            <div key={i} className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/60 border border-slate-100/40">
              <span className="text-[10px] font-bold text-slate-300 w-4">{i + 1}</span>
              <span className="flex-1 text-[11.5px] text-slate-600 font-medium truncate">
                {typeof item === 'string' ? item : item.name || item.domain || item.question || item.topic || item.promptText || JSON.stringify(item).slice(0, 80)}
              </span>
              {item.authorityScore && <span className="text-[11px] font-bold text-indigo-500">{item.authorityScore}</span>}
              {item.opportunityScore && <span className="text-[11px] font-bold text-emerald-500">{item.opportunityScore}</span>}
              {item.mentions && <span className="text-[10px] text-slate-400">{item.mentions}</span>}
              {item.share && <span className="text-[11px] font-bold text-indigo-500">{item.share}%</span>}
              {item.threatLevel && (
                <span className={cn('text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md',
                  item.threatLevel === 'high' ? 'bg-red-50 text-red-500' :
                  item.threatLevel === 'medium' ? 'bg-amber-50 text-amber-500' : 'bg-emerald-50 text-emerald-500'
                )}>{item.threatLevel}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      {/* Score heroes */}
      {output.overallScore !== undefined && renderScoreHero(output.overallScore, 'AI Brand Score')}
      {output.sentimentScore !== undefined && renderScoreHero(output.sentimentScore, 'Sentiment Score')}

      {/* Metrics */}
      {output.metrics && renderMetrics(output.metrics)}
      {output.citationLandscape && renderMetrics(output.citationLandscape)}

      {/* Dimensions */}
      {output.dimensions && renderDimensions(output.dimensions)}

      {/* Sentiment */}
      {output.distribution && renderSentiment(output.distribution)}
      {output.sentiment && !output.distribution && renderSentiment(output.sentiment)}

      {/* Alerts */}
      {output.alerts?.length > 0 && (
        <div className="mb-5 space-y-1.5">
          {output.alerts.map((alert: any, i: number) => (
            <div key={i} className={cn('flex items-start gap-2.5 p-3 rounded-xl border',
              alert.severity === 'high' ? 'bg-red-50/60 border-red-100 text-red-600' : 'bg-amber-50/60 border-amber-100 text-amber-600'
            )}>
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span className="text-[12px] font-medium leading-[1.4]">{alert.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* Blog Content */}
      {output.blog && (
        <div className="mb-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em]">Generated Blog</p>
            <button
              onClick={() => copyText(output.blog)}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-500 hover:text-indigo-600 px-2.5 py-1 rounded-lg hover:bg-indigo-50 transition-all"
            >
              {copied ? <><Check className="w-3 h-3" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy</>}
            </button>
          </div>
          {output.scores && (
            <div className="grid grid-cols-4 gap-2 mb-3">
              {[
                { label: 'SEO', value: output.scores.seoScore, color: 'text-sky-600' },
                { label: 'AEO', value: output.scores.aeoScore, color: 'text-violet-600' },
                { label: 'Readability', value: output.scores.readabilityScore, color: 'text-emerald-600' },
                { label: 'Citability', value: output.scores.citabilityScore, color: 'text-amber-600' },
              ].map(s => (
                <div key={s.label} className="p-2 rounded-xl bg-slate-50/80 border border-slate-100/60 text-center">
                  <p className="text-[9px] font-bold text-slate-300 uppercase tracking-wider">{s.label}</p>
                  <p className={cn('text-base font-black mt-0.5', s.color)}>{s.value || 0}</p>
                </div>
              ))}
            </div>
          )}
          <div className="p-5 rounded-2xl bg-white border border-slate-100 max-h-[350px] overflow-y-auto">
            <div className="prose prose-sm max-w-none text-[12px] text-slate-600 leading-[1.7] whitespace-pre-wrap">{output.blog}</div>
          </div>
        </div>
      )}

      {/* Topic */}
      {output.topic?.title && !output.blog && (
        <div className="mb-5 p-4 rounded-2xl bg-gradient-to-br from-pink-50/60 to-rose-50/40 border border-pink-100/60">
          <p className="text-[13px] font-bold text-pink-900">{output.topic.title}</p>
          {output.topic.reason && <p className="text-[11px] text-pink-500 mt-1 font-medium">{output.topic.reason}</p>}
          {output.topic.targetKeywords?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2.5">
              {output.topic.targetKeywords.map((kw: string, i: number) => (
                <span key={i} className="px-2 py-0.5 rounded-full bg-pink-100/60 text-pink-600 text-[10px] font-semibold ring-1 ring-inset ring-pink-200/40">{kw}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Trend */}
      {output.trend && (
        <div className="mb-5 p-4 rounded-2xl bg-slate-50/60 border border-slate-100/60">
          <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-1">Trend</p>
          <p className="text-[14px] font-bold text-slate-900">
            {output.trend === 'improving' ? '📈 Improving' : output.trend === 'declining' ? '📉 Declining' : '➡️ Stable'}
            {output.recentAvg !== undefined && <span className="text-slate-400 font-medium ml-2">— {output.recentAvg.toFixed(1)}% visibility</span>}
          </p>
        </div>
      )}

      {/* Model breakdown */}
      {output.modelBreakdown && (
        <div className="mb-5">
          <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2">By Model</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(output.modelBreakdown).map(([model, data]: [string, any]) => (
              <div key={model} className="p-3 rounded-xl bg-slate-50/60 border border-slate-100/40">
                <p className="text-[11px] font-bold text-slate-700 capitalize">{model}</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{data.mentions || 0}<span className="text-slate-300 font-medium">/{data.total || 0}</span></p>
              </div>
            ))}
          </div>
        </div>
      )}

      {output.modelPerception && (
        <div className="mb-5">
          <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2">Model Perception</p>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(output.modelPerception).map(([model, data]: [string, any]) => (
              <div key={model} className="p-3 rounded-xl bg-slate-50/60 border border-slate-100/40">
                <p className="text-[11px] font-bold text-slate-700 capitalize">{model}</p>
                <p className={cn('text-[11px] font-bold mt-0.5',
                  data.avgSentiment === 'positive' ? 'text-emerald-500' :
                  data.avgSentiment === 'negative' ? 'text-red-500' : 'text-slate-400'
                )}>{data.avgSentiment} · {data.mentions} mentions</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lists */}
      {output.topSources && renderList(output.topSources, 'Top Sources')}
      {output.gapSources && renderList(output.gapSources, 'Gap Sources')}
      {output.competitors && renderList(output.competitors, 'Competitors')}
      {output.outreachTargets && renderList(output.outreachTargets, 'Outreach Targets')}
      {output.opportunities && renderList(output.opportunities, 'Opportunities')}
      {output.briefs && renderList(output.briefs, 'Content Briefs')}
      {output.questions && renderList(output.questions, 'FAQ Questions')}
      {output.marketShare && renderList(output.marketShare, 'Market Share')}
      {output.emergingCompetitors && renderList(output.emergingCompetitors, 'Emerging Threats')}
      {output.newCompetitors?.length > 0 && renderList(output.newCompetitors.map((c: string) => ({ name: c })), 'New Competitors')}
      {output.risingCompetitors?.length > 0 && renderList(output.risingCompetitors, 'Rising Competitors')}
      {output.prioritizedDomains && renderList(output.prioritizedDomains, 'Priority Domains')}
      {output.domainClusters && renderList(output.domainClusters, 'Domain Clusters')}

      {/* AI Analysis */}
      {output.analysis && (
        <div className="mb-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em]">AI Analysis</p>
            <button
              onClick={() => copyText(output.analysis)}
              className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition-colors"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>
          <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50/60 to-white border border-slate-100/60">
            <div className="prose prose-sm max-w-none text-[12px] text-slate-600 leading-[1.7] whitespace-pre-wrap">{output.analysis}</div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Utils ───────────────────────────────────────────────────
function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime()
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  return `${Math.floor(hr / 24)}d ago`
}
