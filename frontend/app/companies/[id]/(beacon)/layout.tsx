'use client'

import { useParams } from 'next/navigation'
import { BeaconShell } from '@/components/layouts/beacon-shell'
import { BeaconHeader } from '@/components/layouts/beacon-header'

export default function BeaconLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const params = useParams<{ id: string }>()
  const companyId = params.id

  return (
    <BeaconShell companyId={companyId}>
      <BeaconHeader
        companyName="Company"
        lastRun="2 hrs ago"
      />
      <main className="max-w-[1400px] mx-auto px-6 py-8">
        {children}
      </main>
    </BeaconShell>
  )
}
