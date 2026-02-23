'use client'

import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { LayoutDashboard } from 'lucide-react'

export default function BeaconOverviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Overview</h2>
        <p className="text-sm text-slate-500 mt-1">
          High-level snapshot of your AI brand visibility and performance.
        </p>
      </div>
      <BeaconEmptyState
        icon={<LayoutDashboard className="w-6 h-6" />}
        title="Overview coming soon"
        description="This page will display KPI cards, trend charts, and an AI-generated summary of your brand's presence across models."
      />
    </div>
  )
}
