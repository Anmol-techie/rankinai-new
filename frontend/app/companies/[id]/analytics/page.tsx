'use client'

import { useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { PromptDetailPanel } from '@/components/prompt-detail-panel'
import { useAnalyticsData } from '@/hooks/use-analytics-data'
import {
  computeMarketPlatforms,
  computeMarketCompanies,
  computeMarketCellMap,
  computeTopicRows,
  exportVisibilityCSV,
} from '@/lib/analytics-utils'
import type { AnalyticsTab } from '@/lib/analytics-types'
import { AnalyticsTabs } from './_components/analytics-tabs'
import { OverviewTab } from './_components/overview-tab'
import { CompetitorsTab } from './_components/competitors-tab'
import { PlatformsTab } from './_components/platforms-tab'
import { TopicsTab } from './_components/topics-tab'
import { CitationsTab } from './_components/citations-tab'

export default function AnalyticsPage() {
  const params = useParams()
  const companyId = params.id as string
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview')
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null)

  const data = useAnalyticsData(companyId)

  const handleTabChange = (tab: AnalyticsTab) => {
    setActiveTab(tab)
    data.loadTab(tab)
  }

  const handleExportCSV = () => {
    const marketPlatforms = computeMarketPlatforms(data.marketView)
    const marketCompanies = computeMarketCompanies(data.marketView)
    const marketCellMap = computeMarketCellMap(data.marketView)
    const topicRows = computeTopicRows(data.topicMetrics, data.topicsDraft)

    exportVisibilityCSV({
      companyName: data.company?.name || '',
      sovMetrics: data.sovMetrics,
      competitorRows: data.competitorComparison,
      marketPlatforms,
      marketCompanies,
      marketCellMap,
      platformTrends: data.platformTrends,
      topicRows,
    })
  }

  if (data.loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading visibility analytics..." />
      </AppShell>
    )
  }

  return (
    <AppShell companyId={companyId} companyName={data.company?.name} companyLogoUrl={data.company?.logoUrl}>
      <PageHeader
        badge="Visibility"
        title={`${data.company?.name || 'Brand'} visibility`}
        subtitle={data.company?.websiteUrl || 'AI visibility across answer engines.'}
        logoUrl={data.company?.logoUrl}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-2">
              {['Last 30 days', 'Global', 'All platforms'].map(label => (
                <span key={label} className="px-4 py-2 rounded-full border border-slate-200 bg-white/80 text-xs font-semibold text-slate-600 shadow-sm">
                  {label}
                </span>
              ))}
            </div>
            <Button size="sm" className="bg-slate-900 text-white hover:bg-slate-800" onClick={handleExportCSV}>
              Export CSV
            </Button>
          </div>
        }
      />

      <div className="space-y-8">
        {data.company?.analysisStatus !== 'COMPLETED' && (
          <Card className="border-amber-200 bg-amber-50/80">
            <CardContent className="p-4 text-sm text-amber-700">
              {data.company?.analysisStatus === 'PROCESSING'
                ? 'Analysis is still running. Visibility metrics will update once processing completes.'
                : 'Analysis is incomplete. Re-analyze the company to refresh visibility data.'}
            </CardContent>
          </Card>
        )}

        <AnalyticsTabs activeTab={activeTab} onTabChange={handleTabChange} />

        {activeTab === 'overview' && (
          <OverviewTab
            companyId={companyId}
            summaryData={data.summaryData}
            sovHistory={data.sovHistory}
            alerts={data.alerts}
            onSelectPrompt={setSelectedPromptId}
          />
        )}

        {activeTab === 'competitors' && (
          <CompetitorsTab
            companyId={companyId}
            companyName={data.company?.name}
            competitorComparison={data.competitorComparison}
            marketView={data.marketView}
            sovMetrics={data.sovMetrics}
            topicMetrics={data.topicMetrics}
            loaded={data.tabsLoaded.competitors}
          />
        )}

        {activeTab === 'platforms' && (
          <PlatformsTab
            companyName={data.company?.name}
            engineSnapshots={data.engineSnapshots}
            platformTrends={data.platformTrends}
            marketView={data.marketView}
            loaded={data.tabsLoaded.platforms}
          />
        )}

        {activeTab === 'topics' && (
          <TopicsTab
            companyId={companyId}
            topicMetrics={data.topicMetrics}
            topicsDraft={data.topicsDraft}
            setTopicsDraft={data.setTopicsDraft}
            saveTopics={data.saveTopics}
            savingTopics={data.savingTopics}
            relevantPrompts={data.relevantPrompts}
            loaded={data.tabsLoaded.topics}
            onExportCSV={handleExportCSV}
          />
        )}

        {activeTab === 'citations' && (
          <CitationsTab
            companyId={companyId}
            citationOverlap={data.citationOverlap}
            loaded={data.tabsLoaded.citations}
          />
        )}
      </div>

      {selectedPromptId && (
        <PromptDetailPanel
          companyId={companyId}
          promptId={selectedPromptId}
          onClose={() => setSelectedPromptId(null)}
        />
      )}
    </AppShell>
  )
}
