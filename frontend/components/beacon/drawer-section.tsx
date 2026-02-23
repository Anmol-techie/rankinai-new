'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface DrawerSectionProps {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}

export function DrawerSection({ title, subtitle, action, children, className }: DrawerSectionProps) {
  return (
    <div className={cn('py-4 border-b border-slate-100 last:border-b-0', className)}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">{title}</h3>
          {subtitle && <p className="text-[10px] text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}
