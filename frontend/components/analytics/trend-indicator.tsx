'use client'

import { ArrowUp, ArrowDown, Minus } from 'lucide-react'

export function TrendIndicator({
  delta,
  direction,
  label,
  className,
}: {
  delta: number | null
  direction: 'up' | 'down' | 'flat'
  label?: string
  className?: string
}) {
  if (delta === null) return null

  const Icon = direction === 'up' ? ArrowUp : direction === 'down' ? ArrowDown : Minus
  const colorClass = direction === 'up' ? 'text-emerald-400' : direction === 'down' ? 'text-rose-400' : 'text-slate-400'

  return (
    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${colorClass} ${className || ''}`}>
      <Icon className="w-3.5 h-3.5" />
      {delta > 0 ? '+' : ''}{delta.toFixed(1)}%
      {label && <span className="font-normal ml-1">{label}</span>}
    </span>
  )
}
