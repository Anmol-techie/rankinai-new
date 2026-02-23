'use client'

import { useParams } from 'next/navigation'
import { BeaconShell } from '@/components/layouts/beacon-shell'
import { BeaconHeader } from '@/components/layouts/beacon-header'
import { ToastNotification } from '@/components/beacon/toast-notification'
import { useBeaconFilters, TIME_RANGES, MODEL_OPTIONS } from '@/stores/beacon-filters'
import { useToast } from '@/hooks/use-toast'
import { BeaconAnalyst } from '@/components/beacon/beacon-analyst'
import { ExportMenu } from '@/components/beacon/export-menu'

export default function BeaconLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const params = useParams<{ id: string }>()
  const companyId = params.id

  const { timeRange, model, setTimeRange, setModel } = useBeaconFilters()
  const { toast, dismissToast } = useToast()

  return (
    <BeaconShell companyId={companyId}>
      <BeaconHeader
        companyName="Company"
        location="V1 — Fixed Location"
        selectedModel={model}
        models={MODEL_OPTIONS as unknown as string[]}
        onModelChange={(m) => setModel(m as typeof model)}
        timeRange={timeRange}
        timeRanges={TIME_RANGES as unknown as string[]}
        onTimeRangeChange={(r) => setTimeRange(r as typeof timeRange)}
        lastRun="2 hrs ago"
        actions={<ExportMenu companyId={companyId} timeRange={timeRange} />}
      />
      <main className="max-w-[1400px] mx-auto px-6 py-8">
        {children}
      </main>

      {/* Global toast renderer */}
      <ToastNotification
        visible={!!toast}
        variant={toast?.variant}
        title={toast?.title ?? ''}
        description={toast?.description}
        onClose={dismissToast}
      />

      {/* Beacon Analyst chatbot widget */}
      <BeaconAnalyst />
    </BeaconShell>
  )
}
