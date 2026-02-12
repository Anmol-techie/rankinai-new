'use client'

import { useMemo, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Loader2 } from 'lucide-react'
import { PlatformIcon } from '@/components/platform-icon'
import { TopicBucket } from '@/components/analytics/topic-bucket'
import { computeTopicInsights, computeTopicRows } from '@/lib/analytics-utils'
import type { TopicMetric, RelevantPrompt } from '@/lib/analytics-types'

interface TopicsTabProps {
  companyId: string
  topicMetrics: TopicMetric[]
  topicsDraft: string[]
  setTopicsDraft: (topics: string[]) => void
  saveTopics: () => Promise<void>
  savingTopics: boolean
  relevantPrompts: RelevantPrompt[]
  loaded: boolean
  onExportCSV: () => void
}

export function TopicsTab({
  companyId,
  topicMetrics,
  topicsDraft,
  setTopicsDraft,
  saveTopics,
  savingTopics,
  relevantPrompts,
  loaded,
  onExportCSV,
}: TopicsTabProps) {
  const [newTopic, setNewTopic] = useState('')

  const topicInsights = useMemo(() => computeTopicInsights(topicMetrics, topicsDraft), [topicMetrics, topicsDraft])
  const topicRows = useMemo(() => computeTopicRows(topicMetrics, topicsDraft), [topicMetrics, topicsDraft])

  const addTopic = () => {
    const trimmed = newTopic.trim()
    if (!trimmed) return
    if (topicsDraft.some(t => t.toLowerCase() === trimmed.toLowerCase())) {
      setNewTopic('')
      return
    }
    setTopicsDraft([...topicsDraft, trimmed])
    setNewTopic('')
  }

  const removeTopic = (topic: string) => {
    setTopicsDraft(topicsDraft.filter(t => t !== topic))
  }

  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <section className="space-y-6">
      {/* Topic Intelligence */}
      <Card className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Topic intelligence</h2>
              <p className="text-sm text-slate-500">Where you lead, lag, and should monitor next.</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              onClick={() => document.getElementById('topic-settings')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Manage topics
            </Button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <TopicBucket title="Top drivers" tone="positive" items={topicInsights.drivers} badge="Driver" />
            <TopicBucket title="Blind spots" tone="negative" items={topicInsights.gaps} badge="Invisible" />
            <TopicBucket title="Topics to monitor" tone="neutral" items={topicInsights.monitor} badge="Monitor" />
          </div>
        </CardContent>
      </Card>

      {/* Topic Leaderboard */}
      <Card className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold">Topic leaderboard</h2>
              <p className="text-sm text-slate-500">Visibility ranking across core prompt clusters.</p>
            </div>
            <Button variant="outline" size="sm" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50" onClick={onExportCSV}>
              Export CSV
            </Button>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-[2fr_1fr_1fr_1fr] text-xs uppercase tracking-wide text-slate-400 pb-2 border-b border-slate-200">
                <span>Topic</span>
                <span>Visibility</span>
                <span>Mentions</span>
                <span>Avg. position</span>
              </div>
              <div className="divide-y divide-slate-100">
                {topicRows.slice(0, 6).map(row => (
                  <div key={row.topic} className="grid grid-cols-[2fr_1fr_1fr_1fr] items-center py-3 text-sm">
                    <span className="font-medium text-slate-700">{row.topic}</span>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-28 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${row.visibility}%` }} />
                      </div>
                      <span className="text-xs text-slate-500">{row.visibility}%</span>
                    </div>
                    <span className="text-slate-500">{row.mentions}</span>
                    <span className="text-slate-500">{row.position}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Brand-Relevant Prompts */}
      <Card className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Brand-relevant prompts</h2>
            <p className="text-sm text-slate-500">Prompts where you or competitors are mentioned.</p>
          </div>
          {relevantPrompts.length === 0 ? (
            <div className="text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg p-4">
              No relevant prompts captured yet.
            </div>
          ) : (
            <div className="space-y-3">
              {relevantPrompts.slice(0, 6).map(prompt => (
                <div key={prompt.id} className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <PlatformIcon platform={prompt.platform} />
                      <span>{prompt.platform}</span>
                    </div>
                    <span>{new Date(prompt.createdAt).toLocaleDateString()}</span>
                  </div>
                  <div className="mt-2 text-sm font-medium text-slate-800 line-clamp-2">
                    {prompt.promptText || 'Untitled prompt'}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <span className={`px-2 py-1 rounded-full ${
                      prompt.presenceQuality === 'PRIMARY' ? 'bg-emerald-100 text-emerald-700' :
                      prompt.presenceQuality === 'SECONDARY' ? 'bg-blue-100 text-blue-700' :
                      prompt.presenceQuality === 'MENTION' ? 'bg-amber-100 text-amber-700' :
                      'bg-slate-100 text-slate-500'
                    }`}>
                      {prompt.presenceQuality === 'PRIMARY' ? 'Top Pick' :
                       prompt.presenceQuality === 'SECONDARY' ? 'Recommended' :
                       prompt.presenceQuality === 'MENTION' ? 'Weak Mention' : 'Not Found'}
                    </span>
                    {Array.isArray(prompt.competitorMentions) && prompt.competitorMentions.length > 0 && (
                      <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-700">
                        Competitors: {prompt.competitorMentions.slice(0, 2).join(', ')}
                      </span>
                    )}
                    {prompt.topic && (
                      <span className="px-2 py-1 rounded-full bg-slate-100 text-slate-600">{prompt.topic}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Topic Cluster Settings */}
      <Card id="topic-settings" className="border-slate-200/80 bg-white/95">
        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Topic cluster settings</h2>
              <p className="text-sm text-slate-500">Tune the prompt clusters used in visibility tracking.</p>
            </div>
            <Button
              size="sm"
              className="bg-slate-900 text-white hover:bg-slate-800"
              onClick={saveTopics}
              disabled={savingTopics}
            >
              {savingTopics ? 'Saving...' : 'Save topics'}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {topicsDraft.length > 0 ? (
              topicsDraft.map(topic => (
                <span
                  key={topic}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-slate-600"
                >
                  {topic}
                  <button type="button" onClick={() => removeTopic(topic)} className="text-slate-400 hover:text-slate-700">
                    {'\u00d7'}
                  </button>
                </span>
              ))
            ) : (
              <p className="text-sm text-slate-400">No topics added yet. Add your first topic below.</p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              className="bg-white border-slate-200"
              placeholder="Add a topic cluster (e.g., Sustainable construction)"
              value={newTopic}
              onChange={e => setNewTopic(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTopic() } }}
            />
            <Button variant="outline" className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50" onClick={addTopic}>
              Add topic
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
