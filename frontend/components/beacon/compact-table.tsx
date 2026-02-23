'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface CompactTableRow {
  label: string | ReactNode
  value: string | ReactNode
}

interface CompactTableProps {
  rows: CompactTableRow[]
  title?: string
  className?: string
}

export function CompactTable({ rows, title, className }: CompactTableProps) {
  return (
    <div className={cn('rounded-xl border border-slate-200/60 bg-white/60 backdrop-blur-xl overflow-hidden', className)}>
      {title && (
        <div className="px-4 py-2.5 border-b border-slate-100">
          <h4 className="text-xs font-semibold text-slate-700">{title}</h4>
        </div>
      )}
      <div className="divide-y divide-slate-50">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center justify-between px-4 py-2.5">
            <span className="text-xs text-slate-500">{row.label}</span>
            <span className="text-xs font-semibold text-slate-900">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
