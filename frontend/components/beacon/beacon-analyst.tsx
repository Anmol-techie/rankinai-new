'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  MessageCircle,
  X,
  Send,
  Sparkles,
  Lightbulb,
  FileText,
  Loader2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Copy,
  Check,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { EvidenceBlock } from './evidence-block'
import { DeepLinkCta } from './deep-link-cta'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Evidence {
  prompts?: { id: string; text: string; category?: string | null }[]
  sources?: { id: string; domain: string; url: string; citationCount: number }[]
  runs?: { id: string; model: string; createdAt: string }[]
}

interface SuggestedLink {
  label: string
  path: string
}

interface AnalystMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  evidence?: Evidence
  actions?: { label: string; link: string }[]
  suggestedLinks?: SuggestedLink[]
  loading?: boolean
  loadingText?: string
  streaming?: boolean
}

interface Insight {
  title: string
  body: string
  link: string
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const SUGGESTED_PROMPTS = [
  'What changed since last run?',
  'Why did visibility drop?',
  'Who is rising fastest?',
  'Show top source gaps',
  'What are my top actions this week?',
  'Draft a weekly summary for my team',
]

const TABS = [
  { key: 'ask', label: 'Ask', icon: MessageCircle },
  { key: 'insights', label: 'Insights', icon: Lightbulb },
  { key: 'reports', label: 'Reports', icon: FileText },
] as const

type TabKey = (typeof TABS)[number]['key']

// ---------------------------------------------------------------------------
// SSE streaming helper
// ---------------------------------------------------------------------------
function connectSSE(
  url: string,
  token: string,
  onProgress: (msg: string) => void,
  onChunk: (content: string) => void,
  onDone: (data: { evidence?: Evidence; suggestedLinks?: SuggestedLink[] }) => void,
  onError: (msg: string) => void,
): () => void {
  const controller = new AbortController()

  fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: controller.signal,
  })
    .then(async (res) => {
      if (!res.ok || !res.body) {
        onError('Stream connection failed')
        return
      }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const event = JSON.parse(line.slice(6))
            switch (event.type) {
              case 'progress':
                onProgress(event.message)
                break
              case 'chunk':
                onChunk(event.content)
                break
              case 'done':
                onDone({ evidence: event.evidence, suggestedLinks: event.suggestedLinks })
                break
              case 'error':
                onError(event.message)
                break
            }
          } catch {
            // ignore malformed SSE lines
          }
        }
      }
    })
    .catch((err) => {
      if (err.name !== 'AbortError') {
        onError(err.message || 'Stream failed')
      }
    })

  return () => controller.abort()
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function BeaconAnalyst() {
  const params = useParams<{ id: string }>()
  const companyId = params.id

  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<TabKey>('ask')
  const [messages, setMessages] = useState<AnalystMessage[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<(() => void) | null>(null)

  // Insights tab state
  const [insights, setInsights] = useState<Insight[]>([])
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [insightsLoaded, setInsightsLoaded] = useState(false)

  // Reports tab state
  const [report, setReport] = useState<string | null>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportCopied, setReportCopied] = useState(false)

  // Evidence collapsible state
  const [expandedEvidence, setExpandedEvidence] = useState<Set<string>>(new Set())

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  useEffect(() => {
    if (open && inputRef.current && activeTab === 'ask') {
      inputRef.current.focus()
    }
  }, [open, activeTab])

  // Auto-load insights when Insights tab is opened
  useEffect(() => {
    if (open && activeTab === 'insights' && !insightsLoaded && !insightsLoading) {
      loadInsights()
    }
  }, [open, activeTab]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup SSE on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.()
    }
  }, [])

  const loadInsights = async () => {
    setInsightsLoading(true)
    try {
      const { data } = await api.post(`/beacon-analyst/${companyId}/insights`, { timeRange: 30 })
      setInsights(data.insights || [])
      setInsightsLoaded(true)
    } catch {
      setInsights([])
      setInsightsLoaded(true)
    } finally {
      setInsightsLoading(false)
    }
  }

  const loadReport = async () => {
    setReportLoading(true)
    try {
      const { data } = await api.post(`/beacon-analyst/${companyId}/report`, { timeRange: 7 })
      setReport(data.report || 'Unable to generate report.')
    } catch {
      setReport('Failed to generate report. Please try again.')
    } finally {
      setReportLoading(false)
    }
  }

  const copyReport = async () => {
    if (!report) return
    await navigator.clipboard.writeText(report)
    setReportCopied(true)
    setTimeout(() => setReportCopied(false), 2000)
  }

  // Streaming ask
  const sendQuestionStream = (question: string) => {
    if (!question.trim() || isLoading) return

    const userMsg: AnalystMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: question.trim(),
    }

    const assistantId = crypto.randomUUID()
    setMessages(prev => [
      ...prev,
      userMsg,
      { id: assistantId, role: 'assistant', content: '', loading: true, loadingText: 'Connecting...', streaming: true },
    ])
    setInput('')
    setIsLoading(true)

    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
    const token = localStorage.getItem('token') || ''
    const url = `${API_URL}/api/beacon-analyst/${companyId}/ask-stream?question=${encodeURIComponent(question.trim())}&timeRange=30`

    const abort = connectSSE(
      url,
      token,
      (progressMsg) => {
        setMessages(prev =>
          prev.map(m => m.id === assistantId ? { ...m, loadingText: progressMsg } : m)
        )
      },
      (chunk) => {
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? { ...m, content: m.content + chunk, loading: false, streaming: true }
              : m
          )
        )
      },
      (doneData) => {
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? {
                  ...m,
                  streaming: false,
                  loading: false,
                  evidence: doneData.evidence,
                  suggestedLinks: doneData.suggestedLinks,
                }
              : m
          )
        )
        setIsLoading(false)
        abortRef.current = null
      },
      (errMsg) => {
        setMessages(prev =>
          prev.map(m =>
            m.id === assistantId
              ? { ...m, content: m.content || `Sorry, something went wrong: ${errMsg}`, loading: false, streaming: false }
              : m
          )
        )
        setIsLoading(false)
        abortRef.current = null
      },
    )

    abortRef.current = abort
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendQuestionStream(input)
  }

  const handleChipClick = (prompt: string) => {
    sendQuestionStream(prompt)
  }

  const toggleEvidence = (msgId: string) => {
    setExpandedEvidence(prev => {
      const next = new Set(prev)
      if (next.has(msgId)) next.delete(msgId)
      else next.add(msgId)
      return next
    })
  }

  const hasEvidence = (ev?: Evidence) => {
    if (!ev) return false
    return (ev.prompts?.length || 0) > 0 || (ev.sources?.length || 0) > 0 || (ev.runs?.length || 0) > 0
  }

  // Evidence summary line
  const evidenceSummary = (ev: Evidence) => {
    const parts: string[] = []
    if (ev.prompts && ev.prompts.length > 0) parts.push(`${ev.prompts.length} prompt${ev.prompts.length > 1 ? 's' : ''} analyzed`)
    if (ev.sources && ev.sources.length > 0) parts.push(`${ev.sources.length} source${ev.sources.length > 1 ? 's' : ''} found`)
    if (ev.runs && ev.runs.length > 0) parts.push(`${ev.runs.length} simulation${ev.runs.length > 1 ? 's' : ''} used`)
    return parts.join(' \u00b7 ')
  }

  const renderMessages = (msgs: AnalystMessage[]) => (
    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
      {msgs.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center py-8">
          <Sparkles className="w-8 h-8 text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-600">Ask me anything about your AI visibility</p>
          <p className="text-xs text-slate-400 mt-1">Powered by AI with your Beacon data</p>
        </div>
      )}

      {msgs.map(msg => (
        <div key={msg.id} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
          {msg.role === 'user' ? (
            <div className="max-w-[85%] px-3 py-2 rounded-2xl rounded-br-md bg-slate-900 text-white text-sm">
              {msg.content}
            </div>
          ) : (
            <div className="max-w-[95%] space-y-2">
              {msg.loading && !msg.content ? (
                <div className="flex items-center gap-2 px-3 py-2 rounded-2xl rounded-bl-md bg-slate-100 text-sm text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="animate-pulse">{msg.loadingText}</span>
                </div>
              ) : (
                <>
                  {/* Answer card */}
                  <div className="px-3 py-2 rounded-2xl rounded-bl-md bg-slate-100 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                    {msg.streaming && (
                      <span className="inline-block w-1.5 h-4 bg-slate-400 animate-pulse ml-0.5 align-text-bottom rounded-sm" />
                    )}
                  </div>

                  {/* Evidence collapsible */}
                  {!msg.streaming && hasEvidence(msg.evidence) && (
                    <div className="space-y-1.5">
                      <button
                        onClick={() => toggleEvidence(msg.id)}
                        className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1 hover:text-slate-600 transition-colors"
                      >
                        Evidence
                        {expandedEvidence.has(msg.id) ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                      {expandedEvidence.has(msg.id) && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="space-y-1.5 overflow-hidden"
                        >
                          <EvidenceBlock
                            quote={evidenceSummary(msg.evidence!)}
                            model={msg.evidence!.runs?.[0]?.model}
                            timestamp={msg.evidence!.runs?.[0]?.createdAt ? new Date(msg.evidence!.runs[0].createdAt).toLocaleDateString() : undefined}
                            className="!p-3"
                          />
                          {msg.evidence!.sources?.slice(0, 3).map(src => (
                            <EvidenceBlock
                              key={src.id}
                              quote={`${src.domain} — cited ${src.citationCount} times`}
                              source={src.domain}
                              sourceUrl={src.url}
                              className="!p-3"
                            />
                          ))}
                        </motion.div>
                      )}
                    </div>
                  )}

                  {/* Suggested action links */}
                  {!msg.streaming && msg.suggestedLinks && msg.suggestedLinks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.suggestedLinks.map(link => (
                        <DeepLinkCta
                          key={link.path}
                          href={`/companies/${companyId}/${link.path}`}
                          label={link.label}
                          className="!py-2 !px-3 text-xs"
                        />
                      ))}
                    </div>
                  )}

                  {/* Legacy actions support */}
                  {!msg.streaming && msg.actions && msg.actions.length > 0 && !msg.suggestedLinks && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.actions.map(action => (
                        <DeepLinkCta
                          key={action.link}
                          href={`/companies/${companyId}/${action.link}`}
                          label={action.label}
                          className="!py-2 !px-3 text-xs"
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ))}
      <div ref={messagesEndRef} />
    </div>
  )

  const renderChips = (prompts: string[]) => (
    <div className="flex flex-wrap gap-1.5 px-4 py-2">
      {prompts.map(prompt => (
        <button
          key={prompt}
          onClick={() => handleChipClick(prompt)}
          disabled={isLoading}
          className="text-xs px-3 py-1.5 rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-colors disabled:opacity-50"
        >
          {prompt}
        </button>
      ))}
    </div>
  )

  // ---------------------------------------------------------------------------
  // Insights tab
  // ---------------------------------------------------------------------------
  const renderInsights = () => (
    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
      {insightsLoading && (
        <div className="flex flex-col items-center justify-center h-full py-8">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400 mb-3" />
          <p className="text-sm text-slate-500">Generating insights from your data...</p>
        </div>
      )}

      {!insightsLoading && insights.length === 0 && insightsLoaded && (
        <div className="flex flex-col items-center justify-center h-full text-center py-8">
          <Lightbulb className="w-8 h-8 text-slate-300 mb-3" />
          <p className="text-sm text-slate-500">No insights available yet.</p>
          <p className="text-xs text-slate-400 mt-1">Run more simulations to generate insights.</p>
          <button
            onClick={loadInsights}
            className="mt-3 text-xs px-3 py-1.5 rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {!insightsLoading && insights.length > 0 && (
        <>
          <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
            AI-Generated Insights
          </p>
          {insights.map((insight, i) => (
            <div
              key={i}
              className="rounded-xl border border-slate-200/60 bg-white p-3 space-y-2"
            >
              <div className="flex items-start gap-2">
                <div className="w-5 h-5 rounded-full bg-slate-900 text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{insight.title}</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{insight.body}</p>
                </div>
              </div>
              <DeepLinkCta
                href={`/companies/${companyId}/${insight.link}`}
                label="View details"
                className="!py-1.5 !px-3 text-xs"
              />
            </div>
          ))}
          <button
            onClick={() => { setInsightsLoaded(false); loadInsights() }}
            disabled={insightsLoading}
            className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Refresh Insights
          </button>
        </>
      )}
    </div>
  )

  // ---------------------------------------------------------------------------
  // Reports tab
  // ---------------------------------------------------------------------------
  const renderReports = () => (
    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
      {!report && !reportLoading && (
        <div className="flex flex-col items-center justify-center h-full text-center py-8">
          <FileText className="w-8 h-8 text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-600">Weekly Summary Report</p>
          <p className="text-xs text-slate-400 mt-1">Generate an AI-powered summary to share with your team</p>
          <button
            onClick={loadReport}
            className="mt-4 flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Generate Weekly Summary
          </button>
        </div>
      )}

      {reportLoading && (
        <div className="flex flex-col items-center justify-center h-full py-8">
          <Loader2 className="w-6 h-6 animate-spin text-slate-400 mb-3" />
          <p className="text-sm text-slate-500">Writing your report...</p>
        </div>
      )}

      {report && !reportLoading && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Weekly Report</p>
            <button
              onClick={copyReport}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-600 transition-colors"
            >
              {reportCopied ? (
                <>
                  <Check className="w-3 h-3" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy
                </>
              )}
            </button>
          </div>
          <div className="rounded-xl border border-slate-200/60 bg-white p-4 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {report}
          </div>
          <button
            onClick={() => { setReport(null); loadReport() }}
            className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 transition-colors"
          >
            Regenerate Report
          </button>
        </div>
      )}
    </div>
  )

  return (
    <>
      {/* Collapsed FAB */}
      <AnimatePresence>
        {!open && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setOpen(true)}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-full bg-slate-900 text-white shadow-lg shadow-slate-900/20 hover:bg-slate-800 transition-colors"
          >
            <div className="relative">
              <Sparkles className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <span className="text-sm font-semibold">Beacon Analyst</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Open Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed bottom-6 right-6 z-50 w-[400px] h-[560px] flex flex-col rounded-2xl border border-slate-200/60 bg-white shadow-2xl shadow-slate-900/10 overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-bold text-slate-900">Beacon Analyst</h3>
                <span className="text-[9px] font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">AI</span>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                aria-label="Close analyst"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-slate-100">
              {TABS.map(tab => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors',
                    activeTab === tab.key
                      ? 'text-slate-900 border-b-2 border-slate-900'
                      : 'text-slate-400 hover:text-slate-600'
                  )}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            {activeTab === 'ask' && (
              <>
                {renderMessages(messages)}
                {messages.length === 0 && renderChips(SUGGESTED_PROMPTS)}
              </>
            )}

            {activeTab === 'insights' && renderInsights()}

            {activeTab === 'reports' && renderReports()}

            {/* Input area (always visible) */}
            <form onSubmit={handleSubmit} className="flex items-center gap-2 px-4 py-3 border-t border-slate-100 bg-white">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Ask about your AI visibility..."
                disabled={isLoading}
                className="flex-1 text-sm bg-slate-50 rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:border-slate-400 focus:ring-1 focus:ring-slate-400/20 disabled:opacity-50 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="p-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
