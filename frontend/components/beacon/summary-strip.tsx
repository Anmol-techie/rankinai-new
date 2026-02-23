'use client'

import { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SummaryItem {
  label: string
  value: string | number
  icon?: ReactNode
  tooltip?: string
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
            <div className="flex items-center gap-1">
              <p className="text-[11px] text-slate-500 font-medium truncate">{item.label}</p>
              {item.tooltip && (
                <div className="group/tip relative">
                  <Info className="w-3 h-3 text-slate-300 cursor-help shrink-0" />
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] leading-relaxed opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 pointer-events-none z-50 shadow-lg">
                    {item.tooltip}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" />
                  </div>
                </div>
              )}
            </div>
            <p className="text-sm font-bold text-slate-900 truncate">{item.value}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
