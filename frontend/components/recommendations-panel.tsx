'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import {
  Lightbulb,
  AlertTriangle,
  TrendingDown,
  Users,
  FileText,
  Globe,
  DollarSign,
  Star,
  RefreshCw,
  ChevronRight,
  CheckCircle,
  Clock,
  Zap,
  Loader2,
} from 'lucide-react'
import api from '@/lib/api'

interface Recommendation {
  id: string
  type: string
  priority: 'HIGH' | 'MEDIUM' | 'LOW'
  title: string
  whatIsWrong: string
  whyItHappens: string
  whatToFix: string
  whereToFix: string[]
  impact: string
  effort: 'LOW' | 'MEDIUM' | 'HIGH'
  data?: any
}

const PRIORITY_COLORS: Record<string, string> = {
  HIGH: 'bg-rose-100 text-rose-700 border-rose-200',
  MEDIUM: 'bg-amber-100 text-amber-700 border-amber-200',
  LOW: 'bg-blue-100 text-blue-700 border-blue-200',
}

const EFFORT_LABELS: Record<string, { label: string; color: string }> = {
  LOW: { label: 'Quick win', color: 'text-emerald-600' },
  MEDIUM: { label: 'Moderate effort', color: 'text-amber-600' },
  HIGH: { label: 'Major initiative', color: 'text-rose-600' },
}

const TYPE_ICONS: Record<string, any> = {
  LOW_VISIBILITY: TrendingDown,
  WEAK_SENTIMENT: AlertTriangle,
  COMPETITOR_DOMINANCE: Users,
  TOPIC_GAP: FileText,
  CITATION_GAP: Globe,
  PRICING_MISSING: DollarSign,
  REVIEWS_MISSING: Star,
}

export function RecommendationsPanel({ companyId }: { companyId: string }) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    loadRecommendations()
  }, [companyId])

  const loadRecommendations = async () => {
    try {
      const response = await api.get(`/recommendations/company/${companyId}`)
      setRecommendations(response.data)
    } catch (error) {
      console.error('Failed to load recommendations:', error)
    } finally {
      setLoading(false)
    }
  }

  const refreshRecommendations = async () => {
    setRefreshing(true)
    try {
      const response = await api.post(`/recommendations/company/${companyId}/refresh`)
      setRecommendations(response.data)
    } catch (error) {
      console.error('Failed to refresh recommendations:', error)
    } finally {
      setRefreshing(false)
    }
  }

  if (loading) {
    return (
      <Card className="border-slate-200/60 bg-white/90">
        <CardContent className="p-6 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
        </CardContent>
      </Card>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm">
        <CardContent className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-600">
                <Lightbulb className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">AI Visibility Recommendations</h3>
                <p className="text-sm text-slate-500">Actionable insights to improve your AI presence</p>
              </div>
            </div>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button
                variant="outline"
                size="sm"
                onClick={refreshRecommendations}
                disabled={refreshing}
                className="border-slate-200"
              >
                {refreshing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Refresh
              </Button>
            </motion.div>
          </div>

          {/* Summary stats */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-100">
              <div className="text-2xl font-bold text-rose-700">
                {recommendations.filter(r => r.priority === 'HIGH').length}
              </div>
              <div className="text-xs font-medium text-rose-600">High Priority</div>
            </div>
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-100">
              <div className="text-2xl font-bold text-amber-700">
                {recommendations.filter(r => r.priority === 'MEDIUM').length}
              </div>
              <div className="text-xs font-medium text-amber-600">Medium Priority</div>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100">
              <div className="text-2xl font-bold text-emerald-700">
                {recommendations.filter(r => r.effort === 'LOW').length}
              </div>
              <div className="text-xs font-medium text-emerald-600">Quick Wins</div>
            </div>
          </div>

          {/* Recommendations list */}
          {recommendations.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <Lightbulb className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <p className="font-medium">No recommendations yet</p>
              <p className="text-sm text-slate-400 mt-1">Run simulations to generate insights</p>
            </div>
          ) : (
            <div className="space-y-4">
              {recommendations.map((rec, index) => {
                const Icon = TYPE_ICONS[rec.type] || Lightbulb
                const isExpanded = expandedId === rec.id
                const effort = EFFORT_LABELS[rec.effort]

                return (
                  <motion.div
                    key={rec.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <div
                      className={`rounded-xl border transition-all cursor-pointer ${
                        isExpanded
                          ? 'border-slate-300 shadow-md bg-white'
                          : 'border-slate-200 hover:border-slate-300 bg-slate-50/50 hover:bg-white'
                      }`}
                      onClick={() => setExpandedId(isExpanded ? null : rec.id)}
                    >
                      {/* Collapsed view */}
                      <div className="p-4">
                        <div className="flex items-start gap-4">
                          <div className={`p-2 rounded-xl ${PRIORITY_COLORS[rec.priority]}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className={`px-2 py-0.5 text-xs font-semibold rounded-full ${PRIORITY_COLORS[rec.priority]}`}>
                                {rec.priority}
                              </span>
                              <span className={`text-xs font-medium ${effort.color}`}>
                                {effort.label}
                              </span>
                            </div>
                            <h4 className="font-semibold text-slate-900">{rec.title}</h4>
                            <p className="text-sm text-slate-500 mt-1 line-clamp-2">{rec.whatIsWrong}</p>
                          </div>
                          <motion.div
                            animate={{ rotate: isExpanded ? 90 : 0 }}
                            className="text-slate-400"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </motion.div>
                        </div>
                      </div>

                      {/* Expanded view */}
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          className="px-4 pb-4 border-t border-slate-100"
                        >
                          <div className="pt-4 space-y-4">
                            {/* Why it happens */}
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <AlertTriangle className="w-4 h-4 text-amber-500" />
                                <span className="text-sm font-semibold text-slate-700">Why this happens</span>
                              </div>
                              <p className="text-sm text-slate-600 pl-6">{rec.whyItHappens}</p>
                            </div>

                            {/* What to fix */}
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <Zap className="w-4 h-4 text-blue-500" />
                                <span className="text-sm font-semibold text-slate-700">How to fix it</span>
                              </div>
                              <p className="text-sm text-slate-600 pl-6">{rec.whatToFix}</p>
                            </div>

                            {/* Where to fix */}
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <CheckCircle className="w-4 h-4 text-emerald-500" />
                                <span className="text-sm font-semibold text-slate-700">Action items</span>
                              </div>
                              <ul className="pl-6 space-y-1">
                                {rec.whereToFix.map((item, i) => (
                                  <li key={i} className="text-sm text-slate-600 flex items-center gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* Impact */}
                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                              <div className="flex items-center gap-2 text-sm">
                                <Clock className="w-4 h-4 text-slate-400" />
                                <span className="text-slate-600">
                                  <strong>Expected impact:</strong> {rec.impact}
                                </span>
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  )
}
