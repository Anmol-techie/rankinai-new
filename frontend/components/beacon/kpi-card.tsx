'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Minus, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

interface KpiCardProps {
  label: string
  value: string | number
  previousValue?: string | number
  changePercent?: number
  trend?: 'up' | 'down' | 'flat'
  trendLabel?: string
  icon?: ReactNode
  sparkline?: ReactNode
  tooltip?: string
  className?: string
}

export function KpiCard({
  label,
  value,
  changePercent,
  trend,
  trendLabel,
  icon,
  sparkline,
  tooltip,
  className,
}: KpiCardProps) {
  const trendColor =
    trend === 'up'
      ? 'text-emerald-600 bg-emerald-50'
      : trend === 'down'
        ? 'text-red-600 bg-red-50'
        : 'text-slate-500 bg-slate-50'

  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative overflow-hidden rounded-2xl bg-white/60 backdrop-blur-xl border border-white/40 shadow-lg shadow-slate-200/50 p-5',
        className
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          {icon && <span className="text-slate-400">{icon}</span>}
          {label}
          {tooltip && (
            <div className="group/tip relative ml-0.5">
              <Info className="w-3 h-3 text-slate-300 cursor-help" />
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] leading-relaxed opacity-0 invisible group-hover/tip:opacity-100 group-hover/tip:visible transition-all duration-150 pointer-events-none z-50 shadow-lg">
                {tooltip}
                <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-2 h-2 bg-slate-900 rotate-45" />
              </div>
            </div>
          )}
        </div>
        {trend && changePercent !== undefined && (
          <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold', trendColor)}>
            <TrendIcon className="w-3 h-3" />
            {Math.abs(changePercent).toFixed(1)}%
          </span>
        )}
      </div>

      <div className="flex items-end justify-between">
        <div>
          <p className="text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          {trendLabel && (
            <p className="text-[11px] text-slate-400 mt-1">{trendLabel}</p>
          )}
        </div>
        {sparkline && <div className="w-24 h-10">{sparkline}</div>}
      </div>
    </motion.div>
  )
}
