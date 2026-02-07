'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PlatformIcon } from '@/components/platform-icon'
import api from '@/lib/api'

interface PromptDetailPanelProps {
  companyId: string
  promptId: string
  onClose: () => void
}

interface PromptDetail {
  prompt: {
    id: string
    promptText: string
    topic: string | null
    category: string | null
    intent: string | null
    targetPersona: string | null
    tags: string[]
  }
  periodDays: number
  totalRuns: number
  weightedVisibilityScore: number
  presenceBreakdown: {
    primary: number
    secondary: number
    mention: number
    absent: number
  }
  platformBreakdown: Array<{
    platform: string
    runs: number
    mentions: number
    mentionRate: number
    presenceScore: number
  }>
  topCompetitorMentions: Array<{
    name: string
    count: number
  }>
  recentSimulations: Array<{
    id: string
    createdAt: string
    aiModel: string
    aiProvider: string
    platform: string
    mentionsCompany: boolean
    recommendationPosition: number | null
    presenceQuality: string | null
    presenceWeight: number | null
    sentiment: string | null
    responseText: string | null
    citations: string[]
  }>
}

export function PromptDetailPanel({ companyId, promptId, onClose }: PromptDetailPanelProps) {
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<PromptDetail | null>(null)
  const [expandedSimId, setExpandedSimId] = useState<string | null>(null)

  useEffect(() => {
    loadDetail()
  }, [companyId, promptId])

  const loadDetail = async () => {
    try {
      setLoading(true)
      const res = await api.get(`/analytics/company/${companyId}/prompts/${promptId}/detail?days=30`)
      setDetail(res.data)
    } catch (err) {
      console.error('Failed to load prompt detail:', err)
    } finally {
      setLoading(false)
    }
  }

  const getPresenceQualityBadge = (quality: string | null) => {
    switch (quality) {
      case 'PRIMARY':
        return <span className="px-2 py-0.5 text-xs bg-emerald-100 text-emerald-700 rounded-full font-medium">Top Pick</span>
      case 'SECONDARY':
        return <span className="px-2 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full font-medium">Recommended</span>
      case 'MENTION':
        return <span className="px-2 py-0.5 text-xs bg-amber-100 text-amber-700 rounded-full font-medium">Weak Mention</span>
      case 'ABSENT':
        return <span className="px-2 py-0.5 text-xs bg-slate-100 text-slate-500 rounded-full font-medium">Not Found</span>
      default:
        return <span className="px-2 py-0.5 text-xs bg-slate-100 text-slate-500 rounded-full font-medium">Not Found</span>
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className="relative h-full w-full max-w-lg bg-white shadow-2xl overflow-y-auto">
        {/* Header */}
        <div className="p-6 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Prompt Details</h3>
              <p className="text-sm text-slate-500">Performance insights</p>
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </Button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
            </div>
          ) : !detail ? (
            <div className="text-sm text-slate-500 text-center py-12">
              Failed to load prompt details.
            </div>
          ) : (
            <>
              {/* Prompt Text */}
              <div>
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Prompt</h4>
                <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200">
                  {detail.prompt.promptText}
                </p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {detail.prompt.topic && (
                    <span className="px-2 py-0.5 text-xs bg-slate-100 text-slate-600 rounded-full">
                      {detail.prompt.topic}
                    </span>
                  )}
                  {detail.prompt.intent && (
                    <span className="px-2 py-0.5 text-xs bg-slate-100 text-slate-600 rounded-full">
                      {detail.prompt.intent}
                    </span>
                  )}
                  {detail.prompt.category && (
                    <span className="px-2 py-0.5 text-xs bg-slate-100 text-slate-600 rounded-full">
                      {detail.prompt.category}
                    </span>
                  )}
                </div>
              </div>

              {/* Weighted Visibility Score */}
              <Card className="border-slate-200 bg-gradient-to-r from-emerald-50 to-teal-50">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-500">Weighted Visibility</p>
                      <p className="text-3xl font-bold text-slate-900">{detail.weightedVisibilityScore}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Total Runs</p>
                      <p className="text-lg font-semibold text-slate-700">{detail.totalRuns}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Presence Breakdown */}
              <div>
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">Presence Breakdown</h4>
                <div className="grid grid-cols-4 gap-2">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-center">
                    <p className="text-xl font-bold text-emerald-700">{detail.presenceBreakdown.primary}</p>
                    <p className="text-xs text-emerald-600">Primary</p>
                  </div>
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-center">
                    <p className="text-xl font-bold text-sky-700">{detail.presenceBreakdown.secondary}</p>
                    <p className="text-xs text-sky-600">Secondary</p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-center">
                    <p className="text-xl font-bold text-amber-700">{detail.presenceBreakdown.mention}</p>
                    <p className="text-xs text-amber-600">Mention</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                    <p className="text-xl font-bold text-slate-600">{detail.presenceBreakdown.absent}</p>
                    <p className="text-xs text-slate-500">Absent</p>
                  </div>
                </div>
              </div>

              {/* Platform Performance */}
              <div>
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">Platform Performance</h4>
                {detail.platformBreakdown.length === 0 ? (
                  <p className="text-sm text-slate-400">No platform data yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.platformBreakdown.map(platform => (
                      <div key={platform.platform} className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <div className="flex items-center gap-2">
                          <PlatformIcon platform={platform.platform} className="h-5 w-5" />
                          <span className="text-sm text-slate-700">{platform.platform}</span>
                        </div>
                        <div className="flex items-center gap-4 text-sm">
                          <span className="text-slate-500">{platform.runs} runs</span>
                          <span className="font-medium text-slate-700">{platform.presenceScore} score</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Competitors */}
              <div>
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">Top Competitors Mentioned</h4>
                {detail.topCompetitorMentions.length === 0 ? (
                  <p className="text-sm text-slate-400">No competitors mentioned.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.topCompetitorMentions.map((comp, idx) => (
                      <div key={comp.name} className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400">#{idx + 1}</span>
                          <span className="text-sm text-slate-700">{comp.name}</span>
                        </div>
                        <span className="text-sm text-slate-500">{comp.count} mentions</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Simulations */}
              <div>
                <h4 className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-3">Recent Simulations</h4>
                {detail.recentSimulations.length === 0 ? (
                  <p className="text-sm text-slate-400">No simulations yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.recentSimulations.map(sim => (
                      <div key={sim.id} className="border border-slate-200 rounded-lg overflow-hidden">
                        <div
                          className="flex items-center justify-between p-3 bg-slate-50 cursor-pointer hover:bg-slate-100"
                          onClick={() => setExpandedSimId(expandedSimId === sim.id ? null : sim.id)}
                        >
                          <div className="flex items-center gap-2">
                            <PlatformIcon platform={sim.platform} className="h-4 w-4" />
                            <span className="text-sm text-slate-700">{sim.platform}</span>
                            {getPresenceQualityBadge(sim.presenceQuality)}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400">
                              {new Date(sim.createdAt).toLocaleDateString()}
                            </span>
                            <svg
                              className={`w-4 h-4 text-slate-400 transition-transform ${expandedSimId === sim.id ? 'rotate-180' : ''}`}
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                        {expandedSimId === sim.id && (
                          <div className="p-3 border-t border-slate-200 bg-white">
                            <div className="flex flex-wrap gap-2 mb-2">
                              {sim.recommendationPosition && (
                                <span className="px-2 py-0.5 text-xs bg-purple-100 text-purple-700 rounded-full">
                                  Position #{sim.recommendationPosition}
                                </span>
                              )}
                              {sim.sentiment && (
                                <span className={`px-2 py-0.5 text-xs rounded-full ${
                                  sim.sentiment === 'positive' ? 'bg-emerald-100 text-emerald-700' :
                                  sim.sentiment === 'negative' ? 'bg-red-100 text-red-700' :
                                  'bg-slate-100 text-slate-600'
                                }`}>
                                  {sim.sentiment}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-slate-600 whitespace-pre-wrap max-h-40 overflow-y-auto">
                              {sim.responseText || 'No response text'}
                            </p>
                            {sim.citations && sim.citations.length > 0 && (
                              <div className="mt-2 pt-2 border-t border-slate-100">
                                <p className="text-xs text-slate-500 mb-1">Citations ({sim.citations.length})</p>
                                <div className="space-y-1">
                                  {sim.citations.slice(0, 3).map((url, idx) => (
                                    <a
                                      key={idx}
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs text-sky-600 hover:underline block truncate"
                                    >
                                      {url}
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
