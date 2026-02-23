'use client'

import { cn } from '@/lib/utils'

interface TypeBadgeProps {
  label: string
  color?: string
  className?: string
}

const colorMap: Record<string, string> = {
  brand: 'bg-blue-50 text-blue-700',
  competitor: 'bg-purple-50 text-purple-700',
  topic: 'bg-emerald-50 text-emerald-700',
  prompt: 'bg-amber-50 text-amber-700',
  citation: 'bg-pink-50 text-pink-700',
  source: 'bg-cyan-50 text-cyan-700',
}

export function TypeBadge({ label, color, className }: TypeBadgeProps) {
  const colorClasses = color
    ? color
    : colorMap[label.toLowerCase()] || 'bg-slate-50 text-slate-600'

  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold',
        colorClasses,
        className
      )}
    >
      {label}
    </span>
  )
}
