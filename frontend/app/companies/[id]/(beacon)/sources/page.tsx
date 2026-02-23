'use client'

import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { Globe } from 'lucide-react'

export default function BeaconSourcesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Sources</h2>
        <p className="text-sm text-slate-500 mt-1">
          Explore which web sources AI models cite when discussing your brand.
        </p>
      </div>
      <BeaconEmptyState
        icon={<Globe className="w-6 h-6" />}
        title="Source analysis coming soon"
        description="Discover where AI models get their information about your brand, including citation domains and content types."
      />
    </div>
  )
}
