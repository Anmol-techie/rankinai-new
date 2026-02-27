'use client'

import { cn } from '@/lib/utils'

type StatusVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral'

interface StatusBadgeProps {
  label: string
  variant?: StatusVariant
  dot?: boolean
  className?: string
}

const variantStyles: Record<StatusVariant, string> = {
  success: 'bg-emerald-50/80 text-emerald-700 border-emerald-200/50 shadow-[inset_0_1px_0_rgba(16,185,129,0.1)]',
  warning: 'bg-amber-50/80 text-amber-700 border-amber-200/50 shadow-[inset_0_1px_0_rgba(245,158,11,0.1)]',
  error: 'bg-red-50/80 text-red-700 border-red-200/50 shadow-[inset_0_1px_0_rgba(239,68,68,0.1)]',
  info: 'bg-blue-50/80 text-blue-700 border-blue-200/50 shadow-[inset_0_1px_0_rgba(59,130,246,0.1)]',
  neutral: 'bg-slate-50/80 text-slate-600 border-slate-200/50 shadow-[inset_0_1px_0_rgba(100,116,139,0.06)]',
}

const dotStyles: Record<StatusVariant, string> = {
  success: 'bg-emerald-500 shadow-[0_0_4px_rgba(16,185,129,0.4)]',
  warning: 'bg-amber-500 shadow-[0_0_4px_rgba(245,158,11,0.4)]',
  error: 'bg-red-500 shadow-[0_0_4px_rgba(239,68,68,0.4)]',
  info: 'bg-blue-500 shadow-[0_0_4px_rgba(59,130,246,0.4)]',
  neutral: 'bg-slate-400',
}

export function StatusBadge({ label, variant = 'neutral', dot = true, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border backdrop-blur-sm transition-colors duration-200',
        variantStyles[variant],
        className
      )}
    >
      {dot && <span className={cn('w-1.5 h-1.5 rounded-full', dotStyles[variant])} />}
      {label}
    </span>
  )
}
