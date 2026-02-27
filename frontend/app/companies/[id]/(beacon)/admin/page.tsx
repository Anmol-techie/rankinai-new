'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { BarChart3, Coins, Cpu, Globe, Zap, RefreshCw } from 'lucide-react'

function fmt(n: number | null | undefined): string {
  if (!n) return '0'
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return n.toLocaleString()
}

function cost(n: number | null | undefined): string {
  if (!n) return '$0.00'
  return '$' + n.toFixed(4)
}

export default function TokenUsagePage() {
  const params = useParams<{ id: string }>()
  const companyId = params.id
  const [days, setDays] = useState(30)

  const summary = useQuery({
    queryKey: ['admin', 'token-usage', 'summary', companyId, days],
    queryFn: () => api.get(`/admin/token-usage/summary?companyId=${companyId}&days=${days}`).then(r => r.data),
  })

  const byPrompt = useQuery({
    queryKey: ['admin', 'token-usage', 'by-prompt', companyId, days],
    queryFn: () => api.get(`/admin/token-usage/by-prompt?companyId=${companyId}&days=${days}`).then(r => r.data),
  })

  const users = useQuery({
    queryKey: ['admin', 'token-usage', 'users', days],
    queryFn: () => api.get(`/admin/token-usage/users?days=${days}`).then(r => r.data),
  })

  const daily = useQuery({
    queryKey: ['admin', 'token-usage', 'daily', companyId, days],
    queryFn: () => api.get(`/admin/token-usage/daily?companyId=${companyId}&days=${days}`).then(r => r.data),
  })

  const s = summary.data
  const totals = s?.totals

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Cpu className="w-6 h-6 text-blue-600" />
            Token Usage
          </h2>
          <p className="text-sm text-slate-500 mt-1">AI API token consumption per prompt, model, and region</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button
            onClick={() => { summary.refetch(); byPrompt.refetch(); users.refetch(); daily.refetch() }}
            className="p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Totals KPIs */}
      <div className="grid grid-cols-5 gap-4">
        {[
          { label: 'Total API Calls', value: fmt(totals?._count), icon: <Zap className="w-5 h-5 text-amber-500" />, bg: 'bg-amber-50' },
          { label: 'Input Tokens', value: fmt(totals?._sum?.inputTokens), icon: <BarChart3 className="w-5 h-5 text-blue-500" />, bg: 'bg-blue-50' },
          { label: 'Output Tokens', value: fmt(totals?._sum?.outputTokens), icon: <BarChart3 className="w-5 h-5 text-indigo-500" />, bg: 'bg-indigo-50' },
          { label: 'Total Tokens', value: fmt(totals?._sum?.totalTokens), icon: <Cpu className="w-5 h-5 text-emerald-500" />, bg: 'bg-emerald-50' },
          { label: 'Est. Cost', value: cost(totals?._sum?.costUsd), icon: <Coins className="w-5 h-5 text-rose-500" />, bg: 'bg-rose-50' },
        ].map((kpi) => (
          <div key={kpi.label} className={`${kpi.bg} rounded-xl p-4 border border-slate-100`}>
            <div className="flex items-center gap-2 mb-1">{kpi.icon}<span className="text-xs font-medium text-slate-500">{kpi.label}</span></div>
            <p className="text-2xl font-bold text-slate-900">{summary.isLoading ? '...' : kpi.value}</p>
          </div>
        ))}
      </div>

      {/* By Provider + By Model */}
      <div className="grid grid-cols-2 gap-6">
        <Section title="By Provider" icon={<Cpu className="w-4 h-4" />}>
          {s?.byProvider?.length > 0 ? (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-400 text-xs">
                <th className="pb-2">Provider</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Input</th><th className="pb-2 text-right">Output</th><th className="pb-2 text-right">Cost</th>
              </tr></thead>
              <tbody>
                {s.byProvider.map((r: any) => (
                  <tr key={r.aiProvider} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{r.aiProvider}</td>
                    <td className="py-2 text-right">{r._count}</td>
                    <td className="py-2 text-right">{fmt(r._sum.inputTokens)}</td>
                    <td className="py-2 text-right">{fmt(r._sum.outputTokens)}</td>
                    <td className="py-2 text-right text-rose-600 font-medium">{cost(r._sum.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />}
        </Section>

        <Section title="By Model" icon={<BarChart3 className="w-4 h-4" />}>
          {s?.byModel?.length > 0 ? (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-400 text-xs">
                <th className="pb-2">Model</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Tokens</th><th className="pb-2 text-right">Cost</th>
              </tr></thead>
              <tbody>
                {s.byModel.map((r: any) => (
                  <tr key={r.aiModel} className="border-t border-slate-100">
                    <td className="py-2 font-medium font-mono text-xs">{r.aiModel}</td>
                    <td className="py-2 text-right">{r._count}</td>
                    <td className="py-2 text-right">{fmt(r._sum.totalTokens)}</td>
                    <td className="py-2 text-right text-rose-600 font-medium">{cost(r._sum.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />}
        </Section>
      </div>

      {/* 3-Bucket Breakdown: Provider × CallType */}
      <Section title="Cost Breakdown — Provider × Bucket" icon={<Coins className="w-4 h-4" />}>
        {s?.byProviderCallType?.length > 0 ? (() => {
          // Group by provider
          const providers = ['openai', 'gemini', 'perplexity']
          const buckets = ['onboarding', 'simulation', 'citation']
          const bucketLabels: Record<string, string> = { onboarding: '🏗️ Onboarding', simulation: '🤖 Simulation', citation: '🔍 Citations / Search' }
          const providerData = new Map<string, any[]>()
          for (const r of s.byProviderCallType) {
            if (!providerData.has(r.aiProvider)) providerData.set(r.aiProvider, [])
            providerData.get(r.aiProvider)!.push(r)
          }
          return (
            <div className="space-y-6">
              {providers.filter(p => providerData.has(p)).map(provider => {
                const rows = providerData.get(provider)!
                const providerTotal = rows.reduce((acc: number, r: any) => acc + (r._sum.costUsd || 0), 0)
                return (
                  <div key={provider}>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-bold text-slate-800 uppercase">{provider}</h4>
                      <span className="text-sm font-bold text-rose-600">{cost(providerTotal)} total</span>
                    </div>
                    <table className="w-full text-sm">
                      <thead><tr className="text-left text-slate-400 text-xs">
                        <th className="pb-2">Bucket</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Input Tokens</th><th className="pb-2 text-right">Output Tokens</th><th className="pb-2 text-right">Search Queries</th><th className="pb-2 text-right">Cost</th>
                      </tr></thead>
                      <tbody>
                        {buckets.map(bucket => {
                          const r = rows.find((x: any) => x.callType === bucket)
                          if (!r) return (
                            <tr key={bucket} className="border-t border-slate-50">
                              <td className="py-2 text-slate-400">{bucketLabels[bucket]}</td>
                              <td className="py-2 text-right text-slate-300">—</td>
                              <td className="py-2 text-right text-slate-300">—</td>
                              <td className="py-2 text-right text-slate-300">—</td>
                              <td className="py-2 text-right text-slate-300">—</td>
                              <td className="py-2 text-right text-slate-300">—</td>
                            </tr>
                          )
                          return (
                            <tr key={bucket} className="border-t border-slate-100">
                              <td className="py-2 font-medium">{bucketLabels[bucket]}</td>
                              <td className="py-2 text-right">{r._count}</td>
                              <td className="py-2 text-right">{fmt(r._sum.inputTokens)}</td>
                              <td className="py-2 text-right">{fmt(r._sum.outputTokens)}</td>
                              <td className="py-2 text-right">{r._sum.searchQueries || 0}</td>
                              <td className="py-2 text-right text-rose-600 font-medium">{cost(r._sum.costUsd)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              })}
            </div>
          )
        })() : <Empty />}
      </Section>

      {/* By Region + By Call Type */}
      <div className="grid grid-cols-2 gap-6">
        <Section title="By Region" icon={<Globe className="w-4 h-4" />}>
          {s?.byRegion?.length > 0 ? (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-400 text-xs">
                <th className="pb-2">Region</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Tokens</th><th className="pb-2 text-right">Cost</th>
              </tr></thead>
              <tbody>
                {s.byRegion.map((r: any) => (
                  <tr key={r.region} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{r.region}</td>
                    <td className="py-2 text-right">{r._count}</td>
                    <td className="py-2 text-right">{fmt(r._sum.totalTokens)}</td>
                    <td className="py-2 text-right text-rose-600 font-medium">{cost(r._sum.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />}
        </Section>

        <Section title="By Call Type" icon={<Zap className="w-4 h-4" />}>
          {s?.byCallType?.length > 0 ? (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-400 text-xs">
                <th className="pb-2">Type</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Tokens</th><th className="pb-2 text-right">Queries</th><th className="pb-2 text-right">Cost</th>
              </tr></thead>
              <tbody>
                {s.byCallType.map((r: any) => (
                  <tr key={r.callType} className="border-t border-slate-100">
                    <td className="py-2 font-medium">{r.callType}</td>
                    <td className="py-2 text-right">{r._count}</td>
                    <td className="py-2 text-right">{fmt(r._sum.totalTokens)}</td>
                    <td className="py-2 text-right">{r._sum.searchQueries || 0}</td>
                    <td className="py-2 text-right text-rose-600 font-medium">{cost(r._sum.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty />}
        </Section>
      </div>

      {/* Users */}
      <Section title="Usage by User" icon={<Cpu className="w-4 h-4" />}>
        {users.data?.rows?.length > 0 ? (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400 text-xs">
              <th className="pb-2">User</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Input</th><th className="pb-2 text-right">Output</th><th className="pb-2 text-right">Cost</th>
            </tr></thead>
            <tbody>
              {users.data.rows.map((r: any) => (
                <tr key={r.userId} className="border-t border-slate-100">
                  <td className="py-2"><span className="font-medium">{r.email}</span>{r.name && <span className="text-slate-400 ml-2">({r.name})</span>}</td>
                  <td className="py-2 text-right">{r.calls}</td>
                  <td className="py-2 text-right">{fmt(r.inputTokens)}</td>
                  <td className="py-2 text-right">{fmt(r.outputTokens)}</td>
                  <td className="py-2 text-right text-rose-600 font-medium">{cost(r.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty />}
      </Section>

      {/* Per-Prompt Breakdown */}
      <Section title="Per-Prompt Token Breakdown" icon={<BarChart3 className="w-4 h-4" />}>
        {byPrompt.data?.rows?.length > 0 ? (
          <div className="max-h-[500px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white"><tr className="text-left text-slate-400 text-xs">
                <th className="pb-2">Prompt</th><th className="pb-2">Provider</th><th className="pb-2">Region</th><th className="pb-2 text-right">Calls</th><th className="pb-2 text-right">Input</th><th className="pb-2 text-right">Output</th><th className="pb-2 text-right">Cost</th>
              </tr></thead>
              <tbody>
                {byPrompt.data.rows
                  .sort((a: any, b: any) => (b.totalTokens || 0) - (a.totalTokens || 0))
                  .map((r: any, i: number) => (
                  <tr key={`${r.promptId}-${r.aiProvider}-${i}`} className="border-t border-slate-100">
                    <td className="py-2 max-w-[300px] truncate" title={r.promptText}>{r.promptText}</td>
                    <td className="py-2"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${r.aiProvider === 'openai' ? 'bg-green-100 text-green-700' : r.aiProvider === 'gemini' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>{r.aiProvider}</span></td>
                    <td className="py-2 text-xs text-slate-500">{r.region}</td>
                    <td className="py-2 text-right">{r.calls}</td>
                    <td className="py-2 text-right">{fmt(r.inputTokens)}</td>
                    <td className="py-2 text-right">{fmt(r.outputTokens)}</td>
                    <td className="py-2 text-right text-rose-600 font-medium">{cost(r.costUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty />}
      </Section>

      {/* Daily Trend */}
      <Section title="Daily Token Usage" icon={<BarChart3 className="w-4 h-4" />}>
        {daily.data?.daily?.length > 0 ? (
          <div className="space-y-1">
            {daily.data.daily.map((d: any) => {
              const maxTokens = Math.max(...daily.data.daily.map((x: any) => x.totalTokens || 1))
              const pct = Math.round(((d.totalTokens || 0) / maxTokens) * 100)
              return (
                <div key={d.date} className="flex items-center gap-3 text-sm">
                  <span className="w-24 text-xs text-slate-500 shrink-0">{d.date}</span>
                  <div className="flex-1 h-6 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-20 text-right text-xs font-medium">{fmt(d.totalTokens)}</span>
                  <span className="w-16 text-right text-xs text-rose-500">{cost(d.costUsd)}</span>
                </div>
              )
            })}
          </div>
        ) : <Empty />}
      </Section>
    </div>
  )
}

function Section({ title, icon, children, className }: { title: string; icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-xl border border-slate-200 p-5 ${className || ''}`}>
      <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-4">{icon}{title}</h3>
      {children}
    </div>
  )
}

function Empty() {
  return <p className="text-sm text-slate-400 py-6 text-center">No data yet — run a simulation to start tracking tokens.</p>
}
