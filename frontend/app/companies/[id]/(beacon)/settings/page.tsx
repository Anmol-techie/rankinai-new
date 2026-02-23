'use client'

import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { Settings } from 'lucide-react'

export default function BeaconSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Settings</h2>
        <p className="text-sm text-slate-500 mt-1">
          Configure your Beacon monitoring preferences and alert thresholds.
        </p>
      </div>
      <BeaconEmptyState
        icon={<Settings className="w-6 h-6" />}
        title="Settings coming soon"
        description="Configure monitoring frequency, alert thresholds, competitor tracking, and notification preferences."
      />
    </div>
  )
}
