'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Calendar, Clock, Play, History, Settings, Zap, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import api from '@/lib/api'

interface ScheduleSettings {
  id: string
  name: string
  scheduleEnabled: boolean
  scheduleFrequency: 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'
  scheduleTimezone: string
  scheduleNextRunAt: string | null
  scheduleLastRunAt: string | null
  scheduleModels: string[]
  scheduleRunsPerPrompt: number
}

interface ScheduleLog {
  id: string
  scheduledAt: string
  startedAt: string | null
  completedAt: string | null
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED'
  totalPrompts: number
  completedPrompts: number
  failedPrompts: number
  errorMessage: string | null
  triggeredBy: string
}

const FREQUENCY_OPTIONS = [
  { value: 'DAILY', label: 'Daily', description: 'Run once every day' },
  { value: 'WEEKLY', label: 'Weekly', description: 'Run once every week' },
  { value: 'BIWEEKLY', label: 'Bi-weekly', description: 'Run every 2 weeks' },
  { value: 'MONTHLY', label: 'Monthly', description: 'Run once a month' },
]

const MODEL_OPTIONS = [
  { value: 'gpt-4.1-2025-04-14', label: 'GPT-4.1', provider: 'OpenAI' },
  { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', provider: 'OpenAI' },
  { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', provider: 'Google' },
  { value: 'sonar-pro', label: 'Sonar Pro', provider: 'Perplexity' },
]

export function SchedulerSettings({ companyId }: { companyId: string }) {
  const [settings, setSettings] = useState<ScheduleSettings | null>(null)
  const [history, setHistory] = useState<ScheduleLog[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [triggering, setTriggering] = useState(false)

  // Local form state
  const [enabled, setEnabled] = useState(false)
  const [frequency, setFrequency] = useState<string>('WEEKLY')
  const [models, setModels] = useState<string[]>(['gpt-4.1-2025-04-14'])
  const [runsPerPrompt, setRunsPerPrompt] = useState(3)

  useEffect(() => {
    loadSettings()
    loadHistory()
  }, [companyId])

  const loadSettings = async () => {
    try {
      const response = await api.get(`/scheduler/company/${companyId}`)
      const data = response.data
      setSettings(data)
      setEnabled(data.scheduleEnabled)
      setFrequency(data.scheduleFrequency)
      setModels(data.scheduleModels || ['gpt-4.1-2025-04-14'])
      setRunsPerPrompt(data.scheduleRunsPerPrompt || 3)
    } catch (error) {
      console.error('Failed to load schedule settings:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadHistory = async () => {
    try {
      const response = await api.get(`/scheduler/company/${companyId}/history`)
      setHistory(response.data)
    } catch (error) {
      console.error('Failed to load schedule history:', error)
    }
  }

  const saveSettings = async () => {
    setSaving(true)
    try {
      const response = await api.put(`/scheduler/company/${companyId}`, {
        enabled,
        frequency,
        models,
        runsPerPrompt,
      })
      setSettings(response.data)
    } catch (error) {
      console.error('Failed to save schedule settings:', error)
    } finally {
      setSaving(false)
    }
  }

  const triggerRun = async () => {
    setTriggering(true)
    try {
      await api.post(`/scheduler/company/${companyId}/trigger`)
      // Reload history after a short delay
      setTimeout(() => {
        loadHistory()
        setTriggering(false)
      }, 2000)
    } catch (error) {
      console.error('Failed to trigger run:', error)
      setTriggering(false)
    }
  }

  const toggleModel = (model: string) => {
    if (models.includes(model)) {
      setModels(models.filter(m => m !== model))
    } else {
      setModels([...models, model])
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <CheckCircle className="w-4 h-4 text-emerald-500" />
      case 'FAILED':
        return <XCircle className="w-4 h-4 text-rose-500" />
      case 'RUNNING':
        return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
      case 'SKIPPED':
        return <Clock className="w-4 h-4 text-amber-500" />
      default:
        return <Clock className="w-4 h-4 text-slate-400" />
    }
  }

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleString()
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
    <div className="space-y-6">
      {/* Schedule Settings */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm">
          <CardContent className="p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-600">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Automated Scheduling</h3>
                  <p className="text-sm text-slate-500">Run simulations automatically on a schedule</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Label className="text-sm font-medium text-slate-600">
                  {enabled ? 'Enabled' : 'Disabled'}
                </Label>
                <button
                  onClick={() => setEnabled(!enabled)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    enabled ? 'bg-blue-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {enabled && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="space-y-6 pt-4 border-t border-slate-100"
              >
                {/* Frequency Selection */}
                <div>
                  <Label className="text-sm font-medium text-slate-700 mb-3 block">Frequency</Label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {FREQUENCY_OPTIONS.map(option => (
                      <motion.button
                        key={option.value}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setFrequency(option.value)}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          frequency === option.value
                            ? 'border-blue-500 bg-blue-50 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="font-semibold text-slate-900">{option.label}</div>
                        <div className="text-xs text-slate-500 mt-1">{option.description}</div>
                      </motion.button>
                    ))}
                  </div>
                </div>

                {/* Model Selection */}
                <div>
                  <Label className="text-sm font-medium text-slate-700 mb-3 block">AI Models</Label>
                  <div className="grid grid-cols-2 gap-3">
                    {MODEL_OPTIONS.map(option => (
                      <motion.button
                        key={option.value}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => toggleModel(option.value)}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          models.includes(option.value)
                            ? 'border-blue-500 bg-blue-50 shadow-sm'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-semibold text-slate-900">{option.label}</div>
                            <div className="text-xs text-slate-500">{option.provider}</div>
                          </div>
                          {models.includes(option.value) && (
                            <CheckCircle className="w-5 h-5 text-blue-500" />
                          )}
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>

                {/* Runs per Prompt */}
                <div>
                  <Label className="text-sm font-medium text-slate-700 mb-3 block">
                    Runs per Prompt: {runsPerPrompt}
                  </Label>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    value={runsPerPrompt}
                    onChange={(e) => setRunsPerPrompt(parseInt(e.target.value))}
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-slate-400 mt-1">
                    <span>1 run</span>
                    <span>5 runs</span>
                  </div>
                </div>

                {/* Next Run Info */}
                {settings?.scheduleNextRunAt && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="flex items-center gap-2 text-sm">
                      <Clock className="w-4 h-4 text-slate-400" />
                      <span className="text-slate-600">Next scheduled run:</span>
                      <span className="font-semibold text-slate-900">
                        {formatDate(settings.scheduleNextRunAt)}
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-4 border-t border-slate-100">
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  onClick={saveSettings}
                  disabled={saving}
                  className="bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-lg shadow-blue-500/20"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Settings className="w-4 h-4 mr-2" />
                  )}
                  Save Settings
                </Button>
              </motion.div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  variant="outline"
                  onClick={triggerRun}
                  disabled={triggering}
                  className="border-slate-200"
                >
                  {triggering ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 mr-2" />
                  )}
                  Run Now
                </Button>
              </motion.div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Run History */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="border-slate-200/60 bg-white/90 backdrop-blur-sm">
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-600">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Run History</h3>
                <p className="text-sm text-slate-500">Recent automated and manual runs</p>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="text-center py-8 text-slate-500">
                <History className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p>No runs yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {getStatusIcon(log.status)}
                        <div>
                          <div className="font-medium text-slate-900">
                            {formatDate(log.scheduledAt)}
                          </div>
                          <div className="text-xs text-slate-500">
                            {log.triggeredBy === 'MANUAL' ? 'Manual trigger' : 'Scheduled'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-slate-900">
                          {log.completedPrompts}/{log.totalPrompts} prompts
                        </div>
                        {log.failedPrompts > 0 && (
                          <div className="text-xs text-rose-500">
                            {log.failedPrompts} failed
                          </div>
                        )}
                      </div>
                    </div>
                    {log.errorMessage && (
                      <div className="mt-2 p-2 rounded bg-rose-50 text-xs text-rose-600">
                        {log.errorMessage}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  )
}
