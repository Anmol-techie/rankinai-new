'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence, useSpring, useTransform } from 'framer-motion'
import {
  ArrowLeft, Play, Loader2, CheckCircle2, AlertTriangle, Clock,
  Activity, Settings2, ToggleLeft, ToggleRight, ChevronDown, ChevronRight,
  Trash2, X, Copy, Check, ArrowUpRight, Zap, Eye,
} from 'lucide-react'
import api from '@/lib/api'
import { cn } from '@/lib/utils'

const STATUS_META: Record<string, { label: string; dot: string; text: string; bg: string; animate?: boolean }> = {
  IDLE:      { label: 'Ready',     dot: 'bg-slate-400',  text: 'text-slate-500', bg: 'bg-slate-50' },
  RUNNING:   { label: 'Running',   dot: 'bg-blue-500',   text: 'text-blue-600',  bg: 'bg-blue-50', animate: true },
  PAUSED:    { label: 'Paused',    dot: 'bg-amber-400',  text: 'text-amber-500', bg: 'bg-amber-50' },
  ERROR:     { label: 'Error',     dot: 'bg-red-500',    text: 'text-red-500',   bg: 'bg-red-50' },
  COMPLETED: { label: 'Completed', dot: 'bg-emerald-500', text: 'text-emerald-600', bg: 'bg-emerald-50' },
  PENDING:   { label: 'Pending',   dot: 'bg-slate-300',  text: 'text-slate-400', bg: 'bg-slate-50' },
  FAILED:    { label: 'Failed',    dot: 'bg-red-500',    text: 'text-red-500',   bg: 'bg-red-50' },
  CANCELLED: { label: 'Cancelled', dot: 'bg-slate-300',  text: 'text-slate-400', bg: 'bg-slate-50' },
}

function AnimatedNumber({ value, className }: { value: number; className?: string }) {
  const spring = useSpring(0, { stiffness: 80, damping: 20 })
  const display = useTransform(spring, (v) => Math.round(v))
  const [current, setCurrent] = useState(0)
  useEffect(() => { spring.set(value) }, [value, spring])
  useEffect(() => { const unsub = display.on('change', setCurrent); return unsub }, [display])
  return <span className={className}>{current}</span>
}

function StatusDot({ status }: { status: string }) {
  const meta = STATUS_META[status] || STATUS_META.IDLE
  return (
    <span className="relative flex h-2 w-2">
      {meta.animate && <span className={cn('animate-ping absolute inline-flex h-full w-full rounded-full opacity-75', meta.dot)} />}
      <span className={cn('relative inline-flex rounded-full h-2 w-2', meta.dot)} />
    </span>
  )
}

export default function AgentDetailPage() {
  const params = useParams<{ id: string; agentId: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { id: companyId, agentId } = params
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const { data: agentData, isLoading } = useQuery({
    queryKey: ['agent-detail', agentId],
    queryFn: () => api.get(`/agents/${agentId}`).then(r => r.data),
    refetchInterval: 4000,
  })
  const { data: runsData } = useQuery({
    queryKey: ['agent-runs-full', agentId],
    queryFn: () => api.get(`/agents/${agentId}/runs?take=50`).then(r => r.data),
    refetchInterval: 4000,
  })
  const { data: expandedRunData } = useQuery({
    queryKey: ['run-detail', expandedRunId],
    queryFn: () => expandedRunId ? api.get(`/agents/runs/${expandedRunId}`).then(r => r.data) : null,
    enabled: !!expandedRunId,
    refetchInterval: expandedRunId ? 2500 : false,
  })

  const agent = agentData?.agent
  const runs = runsData?.runs || agent?.runs || []
  const expandedRun = expandedRunData?.run

  const runMutation = useMutation({
    mutationFn: () => api.post(`/agents/${agentId}/run`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-detail', agentId] })
      queryClient.invalidateQueries({ queryKey: ['agent-runs-full', agentId] })
    },
  })
  const toggleMutation = useMutation({
    mutationFn: (isEnabled: boolean) => api.patch(`/agents/${agentId}`, { isEnabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['agent-detail', agentId] }),
  })
  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/agents/${agentId}`),
    onSuccess: () => router.push(`/companies/${companyId}/agents`),
  })

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (isLoading || !agent) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
        <span className="text-[13px] text-slate-300 font-medium">Loading agent...</span>
      </div>
    )
  }

  const statusMeta = STATUS_META[agent.status] || STATUS_META.IDLE
  const isRunning = agent.status === 'RUNNING'
  const successRate = runs.length ? Math.round(runs.filter((r: any) => r.status === 'COMPLETED').length / runs.length * 100) : 0
  const avgDuration = runs.filter((r: any) => r.durationMs).length
    ? (runs.filter((r: any) => r.durationMs).reduce((s: number, r: any) => s + (r.durationMs || 0), 0) / runs.filter((r: any) => r.durationMs).length / 1000)
    : 0

  return (
    <div className="space-y-10 max-w-5xl">
      {/* Back */}
      <motion.button
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        onClick={() => router.push(`/companies/${companyId}/agents`)}
        className="flex items-center gap-1.5 text-[13px] text-slate-400 hover:text-slate-600 font-medium transition-colors group"
      >
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> All Agents
      </motion.button>

      {/* Hero Header */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-5">
            <div
              className="w-20 h-20 rounded-3xl flex items-center justify-center text-[2.5rem] shadow-xl"
              style={{
                background: `linear-gradient(135deg, ${agent.template.color}18, ${agent.template.color}08)`,
                boxShadow: `0 12px 40px ${agent.template.color}20, 0 0 0 1px ${agent.template.color}12`,
              }}
            >
              {agent.template.icon}
            </div>
            <div>
              <h1 className="text-[2rem] font-black tracking-[-0.03em] text-slate-900 leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
                {agent.name}
              </h1>
              <p className="text-[13px] text-slate-400 font-medium mt-1.5 max-w-lg leading-relaxed">{agent.template.description}</p>
              <div className="flex items-center gap-3 mt-3">
                <div className={cn('flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold', statusMeta.bg, statusMeta.text)}>
                  <StatusDot status={agent.status} />
                  {statusMeta.label}
                </div>
                <span className="text-[11px] text-slate-300">·</span>
                <span className="text-[11px] text-slate-400 font-medium">{agent.totalRuns} runs</span>
                {agent.lastRunAt && <>
                  <span className="text-[11px] text-slate-300">·</span>
                  <span className="text-[11px] text-slate-400 font-medium">Last: {timeAgo(agent.lastRunAt)}</span>
                </>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => runMutation.mutate()}
              disabled={isRunning || runMutation.isPending || !agent.isEnabled}
              className={cn(
                'flex items-center gap-2 px-6 h-11 rounded-[14px] text-[13px] font-bold transition-all disabled:opacity-40',
                isRunning
                  ? 'bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200'
                  : 'bg-slate-900 text-white hover:bg-slate-800 shadow-lg shadow-slate-900/10'
              )}
            >
              {isRunning || runMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {isRunning ? 'Running' : 'Run Now'}
            </button>
            <button
              onClick={() => toggleMutation.mutate(!agent.isEnabled)}
              className="h-11 w-11 flex items-center justify-center rounded-[14px] bg-white border border-slate-200/80 hover:bg-slate-50 transition-all"
            >
              {agent.isEnabled ? <ToggleRight className="w-5 h-5 text-emerald-500" /> : <ToggleLeft className="w-5 h-5 text-slate-300" />}
            </button>
            <button
              onClick={() => { if (confirm('Delete this agent and all its runs?')) deleteMutation.mutate() }}
              className="h-11 w-11 flex items-center justify-center rounded-[14px] bg-white border border-red-200/60 text-red-400 hover:bg-red-50 hover:text-red-500 transition-all"
            >
              <Trash2 className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </motion.div>

      {/* Stats */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4 }}
        className="grid grid-cols-4 gap-4"
      >
        {[
          { label: 'Total Runs', value: agent.totalRuns, icon: Activity },
          { label: 'Success Rate', value: successRate, suffix: '%', icon: CheckCircle2 },
          { label: 'Avg Duration', value: avgDuration, suffix: 's', decimals: true, icon: Clock },
          { label: 'Status', value: statusMeta.label, isText: true, icon: Zap },
        ].map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.05 }}
            className="relative rounded-2xl bg-white/70 backdrop-blur-xl border border-white/80 p-5 overflow-hidden group"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.08em]">{stat.label}</p>
                {stat.isText ? (
                  <p className="text-xl font-bold text-slate-900 mt-1">{stat.value}</p>
                ) : (
                  <div className="flex items-baseline gap-0.5 mt-1">
                    <AnimatedNumber value={typeof stat.value === 'number' ? (stat.decimals ? Math.round(stat.value * 10) / 10 : stat.value) : 0} className="text-2xl font-black text-slate-900" />
                    {stat.suffix && <span className="text-sm font-semibold text-slate-300">{stat.suffix}</span>}
                  </div>
                )}
              </div>
              <stat.icon className="w-5 h-5 text-slate-200" />
            </div>
          </motion.div>
        ))}
      </motion.div>

      {/* Latest Result */}
      {runs.length > 0 && runs[0].status === 'COMPLETED' && runs[0].output && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="rounded-[20px] bg-white border border-slate-100 overflow-hidden"
        >
          <div className="px-7 py-5 border-b border-slate-50 bg-gradient-to-r from-slate-50/50 to-white">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-bold text-slate-900 tracking-[-0.01em]">Latest Results</h2>
                {runs[0].summary && <p className="text-[12px] text-slate-400 font-medium mt-1">{runs[0].summary}</p>}
              </div>
              {runs[0].durationMs && (
                <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">{(runs[0].durationMs / 1000).toFixed(1)}s</span>
              )}
            </div>
          </div>
          <div className="p-7">
            <FullOutputView output={runs[0].output} template={agent.template} copyText={copyText} copied={copied} />
          </div>
        </motion.div>
      )}

      {/* Run History */}
      <div>
        <h2 className="text-[15px] font-bold text-slate-900 tracking-[-0.01em] mb-4" style={{ fontFamily: 'var(--font-display)' }}>
          All Runs <span className="text-slate-300 font-medium">({runs.length})</span>
        </h2>
        <div className="space-y-2">
          {runs.map((run: any, i: number) => {
            const sMeta = STATUS_META[run.status] || STATUS_META.IDLE
            const isExpanded = expandedRunId === run.id
            const detail = isExpanded ? (expandedRun || run) : run

            return (
              <motion.div
                key={run.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className="rounded-2xl bg-white border border-slate-100/80 overflow-hidden"
              >
                <div
                  onClick={() => setExpandedRunId(isExpanded ? null : run.id)}
                  className="flex items-center gap-4 px-5 py-4 cursor-pointer hover:bg-slate-50/50 transition-colors"
                >
                  <StatusDot status={run.status} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] text-slate-600 font-medium truncate">{run.summary || `Run #${run.id.slice(0, 8)}`}</p>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-300 font-medium">
                    {run.durationMs && <span>{(run.durationMs / 1000).toFixed(1)}s</span>}
                    <span>{timeAgo(run.createdAt)}</span>
                  </div>
                  <ChevronDown className={cn('w-4 h-4 text-slate-300 transition-transform duration-300', isExpanded && 'rotate-180')} />
                </div>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="px-7 py-6 border-t border-slate-50">
                        {/* Steps as pipeline */}
                        {detail.steps && (
                          <div className="flex flex-wrap items-center gap-1 mb-5">
                            {(detail.steps as any[]).map((step: any, si: number) => (
                              <div key={si} className="flex items-center gap-1">
                                <div className={cn(
                                  'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold',
                                  step.status === 'completed' ? 'bg-emerald-50 text-emerald-600' :
                                  step.status === 'running' ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-500'
                                )}>
                                  {step.status === 'completed' ? <CheckCircle2 className="w-3 h-3" /> :
                                   step.status === 'running' ? <Loader2 className="w-3 h-3 animate-spin" /> :
                                   <AlertTriangle className="w-3 h-3" />}
                                  {step.step?.replace(/_/g, ' ') || step.message?.slice(0, 30)}
                                </div>
                                {si < (detail.steps as any[]).length - 1 && <ChevronRight className="w-3 h-3 text-slate-200" />}
                              </div>
                            ))}
                          </div>
                        )}

                        {detail.errorMessage && (
                          <div className="p-3 rounded-xl bg-red-50/60 border border-red-100 text-[12px] text-red-600 font-medium mb-5">{detail.errorMessage}</div>
                        )}

                        {detail.output && <FullOutputView output={detail.output} template={agent.template} copyText={copyText} copied={copied} />}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}

          {runs.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center mb-3">
                <Activity className="w-5 h-5 text-slate-200" />
              </div>
              <p className="text-[14px] font-semibold text-slate-300">No runs yet</p>
              <p className="text-[12px] text-slate-300 mt-1">Click "Run Now" to start</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════
// FULL OUTPUT VIEW
// ═══════════════════════════════════════════════════════════════
function FullOutputView({ output, template, copyText, copied }: { output: any; template: any; copyText: (t: string) => void; copied: boolean }) {
  if (!output) return null

  const renderValue = (key: string, value: any, depth = 0): any => {
    if (value === null || value === undefined) return null

    if (key === 'analysis' && typeof value === 'string') {
      return (
        <div key={key} className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em]">AI Analysis</h3>
            <button onClick={() => copyText(value)} className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-slate-600 transition-colors">
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50/60 to-white border border-slate-100/60 prose prose-sm max-w-none text-[12px] text-slate-600 leading-[1.7] whitespace-pre-wrap">{value}</div>
        </div>
      )
    }

    if (key === 'blog' && typeof value === 'string') {
      return (
        <div key={key} className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em]">Generated Blog</h3>
            <button onClick={() => copyText(value)} className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-500 hover:text-indigo-600 px-2.5 py-1 rounded-lg hover:bg-indigo-50 transition-all">
              {copied ? <><Check className="w-3 h-3" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy</>}
            </button>
          </div>
          <div className="p-6 rounded-2xl bg-white border border-slate-100 max-h-[500px] overflow-y-auto prose prose-sm max-w-none text-[12.5px] text-slate-700 leading-[1.8] whitespace-pre-wrap">{value}</div>
        </div>
      )
    }

    if (typeof value === 'number') {
      return (
        <div key={key} className="p-3 rounded-xl bg-slate-50/80 border border-slate-100/60 text-center">
          <p className="text-[10px] text-slate-400 font-medium capitalize">{key.replace(/([A-Z])/g, ' $1')}</p>
          <p className="text-xl font-bold text-slate-900 mt-0.5">{value % 1 === 0 ? value : value.toFixed(2)}</p>
        </div>
      )
    }

    if (Array.isArray(value) && value.length > 0) {
      return (
        <div key={key} className="mb-5">
          <h4 className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2 capitalize">
            {key.replace(/([A-Z])/g, ' $1')} <span className="text-slate-200">({value.length})</span>
          </h4>
          <div className="space-y-1 max-h-[300px] overflow-y-auto">
            {value.slice(0, 20).map((item: any, i: number) => (
              <div key={i} className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50/60 border border-slate-100/40">
                <span className="text-[10px] font-bold text-slate-300 w-4">{i + 1}</span>
                <span className="flex-1 text-[11.5px] text-slate-600 font-medium truncate">
                  {typeof item === 'string' ? item :
                   item.name || item.domain || item.question || item.topic || item.promptText ||
                   JSON.stringify(item).substring(0, 100)}
                </span>
                {item.score && <span className="text-[11px] font-bold text-indigo-500">{item.score}</span>}
                {item.authorityScore && <span className="text-[11px] font-bold text-indigo-500">{item.authorityScore}</span>}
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

    if (typeof value === 'object' && depth < 2) {
      const entries = Object.entries(value)
      const nums = entries.filter(([_, v]) => typeof v === 'number')
      const rest = entries.filter(([_, v]) => typeof v !== 'number')
      return (
        <div key={key} className="mb-5">
          <h4 className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.1em] mb-2 capitalize">{key.replace(/([A-Z])/g, ' $1')}</h4>
          {nums.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-3">
              {nums.map(([k, v]) => (
                <div key={k} className="p-3 rounded-xl bg-slate-50/80 border border-slate-100/60 text-center">
                  <p className="text-[10px] text-slate-400 capitalize">{k.replace(/([A-Z])/g, ' $1')}</p>
                  <p className="text-lg font-bold text-slate-900">{typeof v === 'number' ? (v % 1 === 0 ? v : (v as number).toFixed(1)) : String(v)}</p>
                </div>
              ))}
            </div>
          )}
          {rest.map(([k, v]) => renderValue(k, v, depth + 1))}
        </div>
      )
    }
    return null
  }

  // Score hero
  if (output.overallScore !== undefined) {
    return (
      <div>
        <div className="relative flex items-center justify-center p-10 mb-6 rounded-2xl overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-indigo-50 via-white to-purple-50" />
          <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(0,0,0,0.4) 1px, transparent 0)', backgroundSize: '20px 20px' }} />
          <div className="relative text-center">
            <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-[0.15em] mb-2">AI Brand Score</p>
            <span className="text-[5rem] font-black tracking-tight text-slate-900 leading-none">{output.overallScore}</span>
            <span className="text-xl font-bold text-slate-300 ml-1">/100</span>
          </div>
        </div>
        {Object.entries(output).filter(([k]) => k !== 'overallScore').map(([k, v]) => renderValue(k, v))}
      </div>
    )
  }

  // Scores for blog
  if (output.scores && output.blog) {
    return (
      <div>
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            { label: 'SEO', value: output.scores.seoScore, color: 'from-sky-400 to-blue-500' },
            { label: 'AEO', value: output.scores.aeoScore, color: 'from-violet-400 to-purple-500' },
            { label: 'Readability', value: output.scores.readabilityScore, color: 'from-emerald-400 to-teal-500' },
            { label: 'Citability', value: output.scores.citabilityScore, color: 'from-amber-400 to-orange-500' },
          ].map(s => (
            <div key={s.label} className="relative p-4 rounded-2xl overflow-hidden text-center">
              <div className={cn('absolute inset-0 bg-gradient-to-br opacity-5', s.color)} />
              <div className="relative">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{s.label}</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{s.value || 0}</p>
              </div>
            </div>
          ))}
        </div>
        {Object.entries(output).map(([k, v]) => renderValue(k, v))}
      </div>
    )
  }

  // Default: render all keys
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 mb-5">
        {Object.entries(output).filter(([_, v]) => typeof v === 'number').map(([k, v]) => renderValue(k, v))}
      </div>
      {Object.entries(output).filter(([_, v]) => typeof v !== 'number').map(([k, v]) => renderValue(k, v))}
    </div>
  )
}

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
