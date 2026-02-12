'use client'

import type { AnalyticsTab } from '@/lib/analytics-types'

const TABS: { key: AnalyticsTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'platforms', label: 'Platforms' },
  { key: 'topics', label: 'Topics' },
  { key: 'citations', label: 'Citations' },
]

export function AnalyticsTabs({
  activeTab,
  onTabChange,
}: {
  activeTab: AnalyticsTab
  onTabChange: (tab: AnalyticsTab) => void
}) {
  return (
    <div className="flex flex-wrap gap-2 rounded-2xl bg-white/70 border border-slate-200/70 p-2 shadow-sm">
      {TABS.map(tab => (
        <button
          key={tab.key}
          onClick={() => onTabChange(tab.key)}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeTab === tab.key
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-700 hover:bg-white'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
