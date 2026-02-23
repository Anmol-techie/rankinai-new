'use client'

import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { Zap } from 'lucide-react'

export default function BeaconActionsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Actions</h2>
        <p className="text-sm text-slate-500 mt-1">
          Prioritized recommendations to improve your brand's AI presence.
        </p>
      </div>
      <BeaconEmptyState
        icon={<Zap className="w-6 h-6" />}
        title="Action items coming soon"
        description="Get AI-powered recommendations for improving your brand visibility, addressing threats, and capitalizing on opportunities."
      />
    </div>
  )
}
