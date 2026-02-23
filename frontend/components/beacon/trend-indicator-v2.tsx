'use client'

import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface TrendIndicatorV2Props {
  value: number
  suffix?: string
  inverted?: boolean
  size?: 'sm' | 'md'
  className?: string
}

export function TrendIndicatorV2({
  value,
  suffix = '%',
  inverted = false,
  size = 'sm',
  className,
}: TrendIndicatorV2Props) {
  const isPositive = inverted ? value < 0 : value > 0
  const isNegative = inverted ? value > 0 : value < 0
  const isFlat = value === 0

  const color = isPositive
    ? 'text-emerald-600'
    : isNegative
      ? 'text-red-600'
      : 'text-slate-400'

  const Icon = isPositive ? TrendingUp : isNegative ? TrendingDown : Minus
  const iconSize = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'
  const textSize = size === 'sm' ? 'text-[11px]' : 'text-xs'

  return (
    <span className={cn('inline-flex items-center gap-1 font-semibold', color, textSize, className)}>
      <Icon className={iconSize} />
      {value > 0 ? '+' : ''}
      {value.toFixed(1)}{suffix}
    </span>
  )
}
