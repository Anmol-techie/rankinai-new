'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft, Play, Loader2, CheckCircle2, AlertTriangle, Clock,
  Activity, Settings2, ToggleLeft, ToggleRight, ChevronDown, ChevronRight,
  Trash2, X, RefreshCw, Eye, Download,
} from 'lucide-react'
import api from '@/lib/api'
import { cn } from '@/lib/utils'

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: any; pulse?: boolean }> = {
  IDLE: { label: 'Ready', color: 'text-slate-500', bg: 'bg-slate-100', icon: Clock },
  RUNNING: { label: 'Running', color: 'text-blue-600', bg: 'bg-blue-100', icon: Loader2, pulse: true },
  PAUSED: { label: 'Paused', color: 'text-amber-500', bg: 'bg-amber-100', icon: Clock },
  ERROR: { label: 'Error', color: 'text-red-500', bg: 'bg-red-100', icon: AlertTriangle },
  COMPLETED: { label: 'Completed', color: 'text-green-600', bg: 'bg-green-100', icon: CheckCircle2 },
  PENDING: { label: 'Pending', color: 'text-slate-400', bg: 'bg-slate-50', icon: Clock },
  FAILED: { label: 'Failed', color: 'text-red-500', bg: 'bg-red-100', icon: AlertTriangle },
  CANCELLED: { label: 'Cancelled', color: 'text-slate-400', bg: 'bg-slate-50', icon: X },
}

export default function AgentDetailPage() {
  const params = useParams<{ id: string; agentId: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { id: companyId, agentId } = params

  const [expandedRunId, setExpandedRunId] = useState<string | null>(null)

  // Fetch agent
  const { data: agentData, isLoading } = useQuery({
    queryKey: ['agent-detail', agentId],
    queryFn: () => api.get(`/agents/${agentId}`).then(r => r.data),
    refetchInterval: 5000,
  })

  // Fetch runs
  const { data: runsData } = useQuery({
    queryKey: ['agent-runs-full', agentId],
    queryFn: () => api.get(`/agents/${agentId}/runs?take=50`).then(r => r.data),
    refetchInterval: 5000,
  })

  // Fetch expanded run detail
  const { data: expandedRunData } = useQuery({
    queryKey: ['run-detail', expandedRunId],
    queryFn: () => expandedRunId ? api.get(`/agents/runs/${expandedRunId}`).then(r => r.data) : null,
    enabled: !!expandedRunId,
    refetchInterval: expandedRunId ? 3000 : false,
  })

  const agent = agentData?.agent
  const runs = runsData?.runs || agent?.runs || []
  const expandedRun = expandedRunData?.run

  // Run agent
  const runMutation = useMutation({
    mutationFn: () => api.post(`/agents/${agentId}/run`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-detail', agentId] })
      queryClient.invalidateQueries({ queryKey: ['agent-runs-full', agentId] })
    },
  })

  // Toggle
  const toggleMutation = useMutation({
    mutationFn: (isEnabled: boolean) => api.patch(`/agents/${agentId}`, { isEnabled }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['agent-detail', agentId] }) },
  })

  // Delete
  const deleteMutation = useMutation({
    mutationFn: () => api.delete(`/agents/${agentId}`),
    onSuccess: () => router.push(`/companies/${companyId}/agents`),
  })

  if (isLoading || !agent) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
      </div>
    )
  }

  const statusConf = STATUS_CONFIG[agent.status] || STATUS_CONFIG.IDLE
  const isRunning = agent.status === 'RUNNING'

  return (
    <div className="space-y-8 max-w-5xl">
      {/* Back + Header */}
      <div>
        <button
          onClick={() => router.push(`/companies/${companyId}/agents`)}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 transition-colors mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Agents
        </button>

        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-lg"
              style={{ backgroundColor: agent.template.color + '20', boxShadow: `0 8px 32px ${agent.template.color}30` }}
            >
              {agent.template.icon}
            </div>
            <div>
              <h1 className="text-3xl font-black tracking-tight text-slate-900" style={{ fontFamily: 'var(--font-display)' }}>
                {agent.name}
              </h1>
              <p className="text-sm text-slate-500 mt-1 max-w-xl">{agent.template.description}</p>
              <div className="flex items-center gap-3 mt-2">
                <div className={cn('flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold', statusConf.bg, statusConf.color)}>
                  <statusConf.icon className={cn('w-3.5 h-3.5', statusConf.pulse && 'animate-spin')} />
                  {statusConf.label}
                </div>
                <span className="text-xs text-slate-400">{agent.totalRuns} total runs</span>
                {agent.lastRunAt && <span className="text-xs text-slate-400">Last: {timeAgo(agent.lastRunAt)}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => runMutation.mutate()}
              disabled={isRunning || runMutation.isPending || !agent.isEnabled}
              className={cn(
                'flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all shadow-lg disabled:opacity-50',
                isRunning
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-gradient-to-r from-indigo-500 to-blue-500 text-white hover:from-indigo-600 hover:to-blue-600 shadow-indigo-500/25'
              )}
            >
              {isRunning || runMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {isRunning ? 'Running...' : 'Run Now'}
            </button>
            <button
              onClick={() => toggleMutation.mutate(!agent.isEnabled)}
              className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition-all"
              title={agent.isEnabled ? 'Disable' : 'Enable'}
            >
              {agent.isEnabled ? <ToggleRight className="w-5 h-5 text-green-500" /> : <ToggleLeft className="w-5 h-5 text-slate-400" />}
            </button>
            <button
              onClick={() => { if (confirm('Delete this agent?')) deleteMutation.mutate() }}
              className="p-2.5 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 transition-all"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total Runs', value: agent.totalRuns, icon: Activity },
          { label: 'Status', value: statusConf.label, icon: statusConf.icon },
          { label: 'Success Rate', value: runs.length ? `${Math.round(runs.filter((r: any) => r.status === 'COMPLETED').length / runs.length * 100)}%` : 'N/A', icon: CheckCircle2 },
          { label: 'Avg Duration', value: runs.length ? `${(runs.filter((r: any) => r.durationMs).reduce((s: number, r: any) => s + (r.durationMs || 0), 0) / Math.max(1, runs.filter((r: any) => r.durationMs).length) / 1000).toFixed(1)}s` : 'N/A', icon: Clock },
        ].map((stat) => (
          <div key={stat.label} className="p-4 rounded-2xl bg-white border border-slate-200/60">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <stat.icon className="w-3.5 h-3.5" /> {stat.label}
            </div>
            <p className="text-2xl font-extrabold text-slate-900">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Latest Run Result */}
      {runs.length > 0 && runs[0].status === 'COMPLETED' && runs[0].output && (
        <div className="rounded-2xl bg-white border border-slate-200/60 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50 to-blue-50">
            <h2 className="font-bold text-slate-900">Latest Results</h2>
            {runs[0].summary && <p className="text-sm text-indigo-700 mt-1">{runs[0].summary}</p>}
          </div>
          <div className="p-6">
            <FullOutputView output={runs[0].output} />
          </div>
        </div>
      )}

      {/* Run History */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 mb-4" style={{ fontFamily: 'var(--font-display)' }}>
          All Runs ({runs.length})
        </h2>
        <div className="space-y-2">
          {runs.map((run: any) => {
            const rsConf = STATUS_CONFIG[run.status] || STATUS_CONFIG.IDLE
            const isExpanded = expandedRunId === run.id

            return (
              <div key={run.id} className="rounded-xl border border-slate-200/60 bg-white overflow-hidden">
                <div
                  onClick={() => setExpandedRunId(isExpanded ? null : run.id)}
                  className="flex items-center gap-4 p-4 cursor-pointer hover:bg-slate-50 transition-all"
                >
                  <div className={cn('flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold', rsConf.bg, rsConf.color)}>
                    <rsConf.icon className={cn('w-3.5 h-3.5', rsConf.pulse && 'animate-spin')} />
                    {rsConf.label}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 truncate">{run.summary || `Run #${run.id.slice(0, 8)}`}</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400 shrink-0">
                    {run.durationMs && <span>{(run.durationMs / 1000).toFixed(1)}s</span>}
                    <span>{timeAgo(run.createdAt)}</span>
                    <ChevronDown className={cn('w-4 h-4 transition-transform', isExpanded && 'rotate-180')} />
                  </div>
                </div>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-slate-100 overflow-hidden"
                    >
                      <div className="p-6">
                        {/* Steps */}
                        {(expandedRun || run).steps && (
                          <div className="mb-4">
                            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Steps</p>
                            <div className="space-y-1">
                              {((expandedRun || run).steps as any[]).map((step: any, i: number) => (
                                <div key={i} className="flex items-center gap-2 text-xs">
                                  {step.status === 'completed' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                                  ) : step.status === 'running' ? (
                                    <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin" />
                                  ) : (
                                    <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                                  )}
                                  <span className="text-slate-600">{step.message}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Error */}
                        {(expandedRun || run).errorMessage && (
                          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700 mb-4">
                            {(expandedRun || run).errorMessage}
                          </div>
                        )}

                        {/* Output */}
                        {(expandedRun || run).output && (
                          <FullOutputView output={(expandedRun || run).output} />
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}

          {runs.length === 0 && (
            <div className="text-center py-12 text-slate-400">
              <Activity className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No runs yet</p>
              <p className="text-sm mt-1">Click "Run Now" to execute this agent</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Full Output View ────────────────────────────────────────
function FullOutputView({ output }: { output: any }) {
  if (!output) return null

  const renderValue = (key: string, value: any, depth = 0): any => {
    if (value === null || value === undefined) return null

    if (key === 'analysis' && typeof value === 'string') {
      return (
        <div key={key} className="mb-6">
          <h3 className="text-sm font-bold text-slate-900 mb-2">🤖 AI Analysis</h3>
          <div className="p-4 rounded-xl bg-gradient-to-br from-slate-50 to-white border border-slate-200/60 prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap text-sm leading-relaxed">
            {value}
          </div>
        </div>
      )
    }

    if (typeof value === 'number') {
      return (
        <div key={key} className="p-3 rounded-lg bg-slate-50 border border-slate-100">
          <p className="text-xs text-slate-400 capitalize">{key.replace(/([A-Z])/g, ' $1')}</p>
          <p className="text-xl font-bold text-slate-900">{value % 1 === 0 ? value : value.toFixed(2)}</p>
        </div>
      )
    }

    if (typeof value === 'string') {
      return (
        <div key={key} className="p-3 rounded-lg bg-slate-50 border border-slate-100">
          <p className="text-xs text-slate-400 capitalize">{key.replace(/([A-Z])/g, ' $1')}</p>
          <p className="text-sm text-slate-700">{value}</p>
        </div>
      )
    }

    if (Array.isArray(value) && value.length > 0) {
      return (
        <div key={key} className="mb-4">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 capitalize">
            {key.replace(/([A-Z])/g, ' $1')} ({value.length})
          </h4>
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
            {value.slice(0, 20).map((item: any, i: number) => (
              <div key={i} className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <span className="text-slate-400 font-mono w-5">{i + 1}</span>
                <span className="flex-1 text-slate-700 truncate">
                  {typeof item === 'string' ? item :
                   item.name || item.domain || item.question || item.topic || item.promptText ||
                   JSON.stringify(item).substring(0, 120)}
                </span>
                {item.score && <span className="font-bold text-indigo-600">{item.score}</span>}
                {item.authorityScore && <span className="font-bold text-indigo-600">{item.authorityScore}</span>}
                {item.mentions && <span className="text-slate-400">{item.mentions} mentions</span>}
                {item.share && <span className="font-bold text-emerald-600">{item.share}%</span>}
                {item.threatLevel && (
                  <span className={cn('px-1.5 py-0.5 rounded font-medium',
                    item.threatLevel === 'high' ? 'bg-red-100 text-red-700' :
                    item.threatLevel === 'medium' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'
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
      const numericEntries = entries.filter(([_, v]) => typeof v === 'number')
      const otherEntries = entries.filter(([_, v]) => typeof v !== 'number')

      return (
        <div key={key} className="mb-4">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 capitalize">
            {key.replace(/([A-Z])/g, ' $1')}
          </h4>
          {numericEntries.length > 0 && (
            <div className="grid grid-cols-3 gap-2 mb-2">
              {numericEntries.map(([k, v]) => (
                <div key={k} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-center">
                  <p className="text-xs text-slate-400 capitalize">{k.replace(/([A-Z])/g, ' $1')}</p>
                  <p className="text-lg font-bold text-slate-900">{typeof v === 'number' ? (v % 1 === 0 ? v : (v as number).toFixed(1)) : String(v)}</p>
                </div>
              ))}
            </div>
          )}
          {otherEntries.map(([k, v]) => renderValue(k, v, depth + 1))}
        </div>
      )
    }

    return null
  }

  // Render score prominently if exists
  const hasScore = output.overallScore !== undefined || output.sentimentScore !== undefined

  return (
    <div>
      {output.overallScore !== undefined && (
        <div className="flex items-center justify-center mb-6 p-6 rounded-xl bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100">
          <div className="text-center">
            <p className="text-xs text-indigo-600 font-bold uppercase tracking-wider">AI Brand Score</p>
            <p className="text-6xl font-black text-indigo-900 mt-2">{output.overallScore}</p>
            <p className="text-sm text-indigo-400 mt-1">out of 100</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 mb-6">
        {Object.entries(output)
          .filter(([k, v]) => typeof v === 'number' && k !== 'overallScore' && k !== 'sentimentScore')
          .map(([k, v]) => renderValue(k, v))}
      </div>

      {Object.entries(output)
        .filter(([k, v]) => typeof v !== 'number' && k !== 'overallScore' && k !== 'sentimentScore')
        .map(([k, v]) => renderValue(k, v))}
    </div>
  )
}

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
