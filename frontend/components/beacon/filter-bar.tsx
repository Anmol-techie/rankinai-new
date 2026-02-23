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
        'flex flex-wrap items-center gap-2 px-4 py-3 rounded-xl bg-white/60 backdrop-blur-xl border border-white/40 shadow-sm',
        className
      )}
    >
      {children}
    </div>
  )
}
