'use client'

import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { TrendingUp } from 'lucide-react'

export default function BeaconPerformancePage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Performance</h2>
        <p className="text-sm text-slate-500 mt-1">
          Deep dive into visibility scores, citation rates, and sentiment trends.
        </p>
      </div>
      <BeaconEmptyState
        icon={<TrendingUp className="w-6 h-6" />}
        title="Performance analytics coming soon"
        description="Track your brand visibility, citation frequency, and sentiment across AI models over time."
      />
    </div>
  )
}
