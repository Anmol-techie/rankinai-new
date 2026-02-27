'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface FilterBarProps {
  children: ReactNode
  className?: string
}

export function FilterBar({ children, className }: FilterBarProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2.5 px-4 py-3 rounded-2xl',
        'bg-white/60 backdrop-blur-xl border border-slate-200/40',
        'shadow-sm shadow-slate-100/30',
        className
      )}
    >
      {children}
    </div>
  )
}
