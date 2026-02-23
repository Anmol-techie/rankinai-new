'use client'

import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { Users } from 'lucide-react'

export default function BeaconCompetitorsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Competitors</h2>
        <p className="text-sm text-slate-500 mt-1">
          Compare your AI brand presence against competitors across models.
        </p>
      </div>
      <BeaconEmptyState
        icon={<Users className="w-6 h-6" />}
        title="Competitor analysis coming soon"
        description="See how your brand stacks up against competitors in AI model responses, citations, and sentiment."
      />
    </div>
  )
}
