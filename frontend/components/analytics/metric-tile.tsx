'use client'

import { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'

export function MetricTile({
  label,
  value,
  icon,
  delta,
}: {
  label: string
  value: string | number
  icon?: ReactNode
  delta?: string | null
}) {
  return (
    <Card className="border-slate-200/60 bg-white shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-wide text-slate-400 font-medium">{label}</p>
          {icon && <span className="text-slate-400">{icon}</span>}
        </div>
        <p className="text-3xl font-bold text-slate-900 mt-2">{value}</p>
        {delta && (
          <p className={`text-xs mt-1 font-medium ${
            delta.startsWith('+') ? 'text-emerald-600' : delta.startsWith('-') ? 'text-rose-500' : 'text-slate-400'
          }`}>
            {delta} vs prior period
          </p>
        )}
      </CardContent>
    </Card>
  )
}
