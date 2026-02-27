'use client'

import { ReactNode, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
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
  const [showTip, setShowTip] = useState(false)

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
        'relative rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow p-5',
        className
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          {icon && <span className="text-slate-400">{icon}</span>}
          {label}
          {tooltip && (
            <div className="relative">
              <button
                type="button"
                className="p-0.5 rounded-full hover:bg-slate-100 transition-colors"
                onMouseEnter={() => setShowTip(true)}
                onMouseLeave={() => setShowTip(false)}
                onClick={() => setShowTip(!showTip)}
              >
                <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600" />
              </button>
              <AnimatePresence>
                {showTip && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-64 p-3 rounded-xl bg-slate-900 text-white text-xs leading-relaxed z-[100] shadow-xl"
                  >
                    {tooltip}
                    <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 rotate-45" />
                  </motion.div>
                )}
              </AnimatePresence>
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
          <p className="text-3xl font-extrabold tracking-tight text-slate-900">{value}</p>
          {trendLabel && (
            <p className="text-xs text-slate-400 mt-1.5">{trendLabel}</p>
          )}
        </div>
        {sparkline && <div className="w-24 h-10">{sparkline}</div>}
      </div>
    </motion.div>
  )
}
