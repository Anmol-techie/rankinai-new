'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface SummaryItem {
  label: string
  value: string | number
  icon?: ReactNode
}

interface SummaryStripProps {
  items: SummaryItem[]
  className?: string
}

export function SummaryStrip({ items, className }: SummaryStripProps) {
  return (
    <div
      className={cn(
        'flex items-center divide-x divide-slate-200 rounded-xl bg-white/60 backdrop-blur-xl border border-white/40 shadow-sm overflow-x-auto',
        className
      )}
    >
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-2 px-5 py-3 min-w-0">
          {item.icon && <span className="text-slate-400 shrink-0">{item.icon}</span>}
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 font-medium truncate">{item.label}</p>
            <p className="text-sm font-bold text-slate-900 truncate">{item.value}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
