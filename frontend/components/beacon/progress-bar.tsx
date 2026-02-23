'use client'

import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface ProgressBarProps {
  value: number
  max?: number
  label?: string
  showPercent?: boolean
  color?: string
  size?: 'sm' | 'md'
  className?: string
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showPercent = true,
  color = 'bg-blue-500',
  size = 'sm',
  className,
}: ProgressBarProps) {
  const percent = Math.min(Math.max((value / max) * 100, 0), 100)
  const barHeight = size === 'sm' ? 'h-1.5' : 'h-2.5'

  return (
    <div className={cn('w-full', className)}>
      {(label || showPercent) && (
        <div className="flex items-center justify-between mb-1.5">
          {label && <span className="text-xs text-slate-500">{label}</span>}
          {showPercent && (
            <span className="text-xs font-semibold text-slate-700">
              {percent.toFixed(0)}%
            </span>
          )}
        </div>
      )}
      <div className={cn('w-full rounded-full bg-slate-100 overflow-hidden', barHeight)}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className={cn('h-full rounded-full', color)}
        />
      </div>
    </div>
  )
}
