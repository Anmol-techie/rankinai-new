'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

interface TooltipProps {
  content: string
  children: React.ReactNode
  className?: string
  side?: 'top' | 'bottom'
}

export function Tooltip({ content, children, className, side = 'bottom' }: TooltipProps) {
  return (
    <div className={cn('relative group/tip inline-flex', className)}>
      {children}
      <div
        className={cn(
          'pointer-events-none absolute left-1/2 -translate-x-1/2 z-50',
          'w-max max-w-[260px] px-3 py-2 rounded-lg',
          'bg-slate-900 text-white text-xs leading-relaxed font-normal normal-case tracking-normal',
          'opacity-0 scale-95 group-hover/tip:opacity-100 group-hover/tip:scale-100',
          'transition-all duration-150',
          side === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2',
        )}
      >
        {content}
        <div
          className={cn(
            'absolute left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45',
            side === 'bottom' ? '-top-1' : '-bottom-1',
          )}
        />
      </div>
    </div>
  )
}
