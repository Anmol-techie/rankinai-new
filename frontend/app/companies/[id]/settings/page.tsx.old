'use client'

import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { AppShell, PageHeader, LoadingState } from '@/components/layouts/app-shell'
import { SchedulerSettings } from '@/components/scheduler-settings'
import api from '@/lib/api'

export default function SettingsPage() {
  const params = useParams()
  const companyId = params.id as string

  const [company, setCompany] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadCompany = async () => {
      try {
        const response = await api.get(`/companies/${companyId}`)
        setCompany(response.data)
      } catch (error) {
        console.error('Failed to load company:', error)
      } finally {
        setLoading(false)
      }
    }
    loadCompany()
  }, [companyId])

  if (loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading settings..." />
      </AppShell>
    )
  }

  return (
    <AppShell companyId={companyId} companyName={company?.name} companyLogoUrl={company?.logoUrl}>
      <PageHeader
        badge="Settings"
        title="Company Settings"
        subtitle="Configure scheduling, notifications, and preferences"
        logoUrl={company?.logoUrl}
      />
      <div className="space-y-8">
        <SchedulerSettings companyId={companyId} />
      </div>
    </AppShell>
  )
}
