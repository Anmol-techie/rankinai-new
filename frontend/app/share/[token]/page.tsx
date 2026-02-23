'use client'

import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  Eye,
  Trophy,
  Hash,
  ShieldCheck,
  FileText,
  AlertCircle,
  Clock,
  Globe,
} from 'lucide-react'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

interface ShareData {
  company: {
    name: string
    websiteUrl: string
    industry: string | null
    logoUrl: string | null
  }
  kpis: {
    visibilityRate: number
    firstChoiceRate: number
    avgPosition: number | null
    sentimentScore: number
    citationCount: number
    totalSimulations: number
  }
  rankings: {
    name: string
    isYou: boolean
    visibilityRate: number
    firstChoiceRate: number
  }[]
  models: {
    label: string
    visibilityRate: number
    totalSimulations: number
  }[]
  expiresAt: string
}

export default function SharePage() {
  const params = useParams<{ token: string }>()
  const token = params.token

  const [data, setData] = useState<ShareData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchShare() {
      try {
        const res = await fetch(`${API_URL}/api/share/${token}`)
        if (res.status === 410) {
          setError('expired')
          return
        }
        if (!res.ok) {
          setError('not_found')
          return
        }
        const json = await res.json()
        setData(json)
      } catch {
        setError('network')
      } finally {
        setLoading(false)
      }
    }
    fetchShare()
  }, [token])

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-slate-300 border-t-blue-500 rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-8 max-w-md text-center">
          {error === 'expired' ? (
            <>
              <Clock className="w-10 h-10 text-amber-400 mx-auto mb-4" />
              <h2 className="text-lg font-bold text-slate-900 mb-2">Link Expired</h2>
              <p className="text-sm text-slate-500">
                This shared dashboard link has expired. Ask the dashboard owner to generate a new link.
              </p>
            </>
          ) : (
            <>
              <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-4" />
              <h2 className="text-lg font-bold text-slate-900 mb-2">Link Not Found</h2>
              <p className="text-sm text-slate-500">
                This share link doesn&apos;t exist or has been removed.
              </p>
            </>
          )}
        </div>
      </div>
    )
  }

  if (!data) return null

  const { company, kpis, rankings, models } = data

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50/30">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/50">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {company.logoUrl ? (
              <img
                src={company.logoUrl}
                alt={company.name}
                className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold">
                {company.name.substring(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-sm font-bold text-slate-900">{company.name}</h1>
              {company.industry && (
                <p className="text-[11px] text-slate-500">{company.industry}</p>
              )}
            </div>
          </div>
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Globe className="w-3 h-3" />
            AI Visibility Report — Last 30 days
          </span>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-5xl mx-auto px-6 py-8">
        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          <KpiTile icon={<Eye className="w-4 h-4" />} label="Visibility" value={`${kpis.visibilityRate}%`} />
          <KpiTile icon={<Trophy className="w-4 h-4" />} label="First Choice" value={`${kpis.firstChoiceRate}%`} />
          <KpiTile icon={<Hash className="w-4 h-4" />} label="Avg Position" value={kpis.avgPosition !== null ? `#${kpis.avgPosition}` : 'N/A'} />
          <KpiTile icon={<ShieldCheck className="w-4 h-4" />} label="Sentiment" value={`${kpis.sentimentScore}%`} />
          <KpiTile icon={<FileText className="w-4 h-4" />} label="Citations" value={String(kpis.citationCount)} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Competitor Leaderboard */}
          <div className="bg-white/60 backdrop-blur-xl border border-white/40 rounded-2xl shadow-lg shadow-slate-200/50 p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-4">Competitor Leaderboard</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Rank</th>
                    <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">Brand</th>
                    <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">SOV</th>
                    <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500">1st Choice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {rankings.map((r, i) => (
                    <tr key={r.name} className={r.isYou ? 'bg-blue-50/50' : ''}>
                      <td className="px-3 py-2 text-xs text-slate-500 font-mono">{i + 1}</td>
                      <td className="px-3 py-2 text-xs font-medium text-slate-900">
                        {r.name}
                        {r.isYou && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-600">
                            YOU
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-right font-semibold text-slate-700">{r.visibilityRate}%</td>
                      <td className="px-3 py-2 text-xs text-right font-semibold text-slate-700">{r.firstChoiceRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Model Snapshot */}
          <div className="bg-white/60 backdrop-blur-xl border border-white/40 rounded-2xl shadow-lg shadow-slate-200/50 p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-4">AI Model Snapshot</h2>
            <div className="space-y-3">
              {models.length === 0 && (
                <p className="text-xs text-slate-400">No simulation data available.</p>
              )}
              {models.map(m => (
                <div key={m.label} className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-800">{m.label}</p>
                    <p className="text-[11px] text-slate-400">{m.totalSimulations} simulations</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                        style={{ width: `${Math.min(m.visibilityRate, 100)}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-slate-700 w-12 text-right">{m.visibilityRate}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/50 mt-12">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-center">
          <p className="text-[11px] text-slate-400">
            Powered by <span className="font-semibold text-slate-600">RankInAI</span>
          </p>
        </div>
      </footer>
    </div>
  )
}

function KpiTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-white/60 backdrop-blur-xl border border-white/40 rounded-2xl shadow-lg shadow-slate-200/50 p-4">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-2">
        <span className="text-slate-400">{icon}</span>
        {label}
      </div>
      <p className="text-xl font-bold tracking-tight text-slate-900">{value}</p>
    </div>
  )
}
