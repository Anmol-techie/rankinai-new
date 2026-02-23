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
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/lib/api'
import { EvidenceBlock } from './evidence-block'
import { DeepLinkCta } from './deep-link-cta'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface Evidence {
  prompts: { id: string; text: string; category?: string | null }[]
  sources: { id: string; domain: string; url: string; citationCount: number }[]
  runs: { id: string; model: string; createdAt: string }[]
}

interface AnalystMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  evidence?: Evidence
  actions?: { label: string; link: string }[]
  loading?: boolean
  loadingText?: string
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

const LOADING_MESSAGES = [
  'Checking last runs...',
  'Comparing competitor changes...',
  'Building recommendation with evidence...',
]

const TABS = [
  { key: 'ask', label: 'Ask', icon: MessageCircle },
  { key: 'insights', label: 'Insights', icon: Lightbulb },
  { key: 'reports', label: 'Reports', icon: FileText },
] as const

type TabKey = (typeof TABS)[number]['key']

const INSIGHT_PROMPTS = [
  'What changed since last run?',
  'Why did visibility drop?',
  'Who is rising fastest?',
]

const REPORT_PROMPTS = [
  'Draft a weekly summary for my team',
  'Show top source gaps',
  'What are my top actions this week?',
]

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

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus()
    }
  }, [open])

  const sendQuestion = async (question: string) => {
    if (!question.trim() || isLoading) return

    const userMsg: AnalystMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: question.trim(),
    }

    // Add user message + loading placeholder
    const loadingId = crypto.randomUUID()
    setMessages(prev => [
      ...prev,
      userMsg,
      { id: loadingId, role: 'assistant', content: '', loading: true, loadingText: LOADING_MESSAGES[0] },
    ])
    setInput('')
    setIsLoading(true)

    // Cycle through loading messages
    let loadingIdx = 0
    const loadingInterval = setInterval(() => {
      loadingIdx = (loadingIdx + 1) % LOADING_MESSAGES.length
      setMessages(prev =>
        prev.map(m => m.id === loadingId ? { ...m, loadingText: LOADING_MESSAGES[loadingIdx] } : m)
      )
    }, 2000)

    try {
      const { data } = await api.post(`/beacon-analyst/${companyId}/ask`, {
        question: question.trim(),
        context: { timeRange: 30 },
      })

      clearInterval(loadingInterval)
      setMessages(prev =>
        prev.map(m =>
          m.id === loadingId
            ? {
                ...m,
                content: data.answer,
                evidence: data.evidence,
                actions: data.actions,
                loading: false,
                loadingText: undefined,
              }
            : m
        )
      )
    } catch {
      clearInterval(loadingInterval)
      setMessages(prev =>
        prev.map(m =>
          m.id === loadingId
            ? { ...m, content: 'Sorry, I had trouble fetching that data. Please try again.', loading: false, loadingText: undefined }
            : m
        )
      )
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendQuestion(input)
  }

  const handleChipClick = (prompt: string) => {
    sendQuestion(prompt)
  }

  // Evidence summary line
  const evidenceSummary = (ev: Evidence) => {
    const parts: string[] = []
    if (ev.prompts.length > 0) parts.push(`${ev.prompts.length} prompt${ev.prompts.length > 1 ? 's' : ''} analyzed`)
    if (ev.sources.length > 0) parts.push(`${ev.sources.length} source${ev.sources.length > 1 ? 's' : ''} found`)
    if (ev.runs.length > 0) parts.push(`${ev.runs.length} simulation${ev.runs.length > 1 ? 's' : ''} used`)
    return parts.join(' \u00b7 ')
  }

  const renderMessages = (msgs: AnalystMessage[]) => (
    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
      {msgs.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center py-8">
          <Sparkles className="w-8 h-8 text-slate-300 mb-3" />
          <p className="text-sm font-semibold text-slate-600">Ask me anything about your AI visibility</p>
          <p className="text-xs text-slate-400 mt-1">I&apos;ll ground every answer in your Beacon data</p>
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
              {msg.loading ? (
                <div className="flex items-center gap-2 px-3 py-2 rounded-2xl rounded-bl-md bg-slate-100 text-sm text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="animate-pulse">{msg.loadingText}</span>
                </div>
              ) : (
                <>
                  <div className="px-3 py-2 rounded-2xl rounded-bl-md bg-slate-100 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </div>

                  {/* Evidence summary */}
                  {msg.evidence && (msg.evidence.prompts.length > 0 || msg.evidence.sources.length > 0 || msg.evidence.runs.length > 0) && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider px-1">Evidence</p>
                      <EvidenceBlock
                        quote={evidenceSummary(msg.evidence)}
                        model={msg.evidence.runs[0]?.model}
                        timestamp={msg.evidence.runs[0]?.createdAt ? new Date(msg.evidence.runs[0].createdAt).toLocaleDateString() : undefined}
                        className="!p-3"
                      />
                      {/* Show source evidence if present */}
                      {msg.evidence.sources.slice(0, 3).map(src => (
                        <EvidenceBlock
                          key={src.id}
                          quote={`${src.domain} — cited ${src.citationCount} times`}
                          source={src.domain}
                          sourceUrl={src.url}
                          className="!p-3"
                        />
                      ))}
                    </div>
                  )}

                  {/* Deep-link CTAs */}
                  {msg.actions && msg.actions.length > 0 && (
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

            {activeTab === 'insights' && (
              <>
                {renderMessages(messages.filter(m => {
                  if (m.role === 'user') {
                    return INSIGHT_PROMPTS.some(p => m.content.toLowerCase() === p.toLowerCase())
                  }
                  return false
                }).length > 0 ? messages : [])}
                <div className="px-4 py-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Quick Insights</p>
                  {INSIGHT_PROMPTS.map(prompt => (
                    <button
                      key={prompt}
                      onClick={() => { setActiveTab('ask'); handleChipClick(prompt) }}
                      disabled={isLoading}
                      className="w-full text-left text-sm px-3 py-2.5 rounded-xl border border-slate-200/60 bg-white hover:bg-slate-50 text-slate-700 transition-colors disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </>
            )}

            {activeTab === 'reports' && (
              <div className="px-4 py-3 space-y-2 flex-1">
                <p className="text-xs font-semibold text-slate-500">Generate Reports</p>
                {REPORT_PROMPTS.map(prompt => (
                  <button
                    key={prompt}
                    onClick={() => { setActiveTab('ask'); handleChipClick(prompt) }}
                    disabled={isLoading}
                    className="w-full text-left text-sm px-3 py-2.5 rounded-xl border border-slate-200/60 bg-white hover:bg-slate-50 text-slate-700 transition-colors disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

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
