'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ActionCardProps {
  icon?: ReactNode
  title: string
  description: string
  priority?: 'high' | 'medium' | 'low'
  impact?: string
  effort?: string
  onAction?: () => void
  actionLabel?: string
  className?: string
}

const priorityStyles = {
  high: 'border-l-red-500',
  medium: 'border-l-amber-500',
  low: 'border-l-blue-500',
}

export function ActionCard({
  icon,
  title,
  description,
  priority = 'medium',
  impact,
  effort,
  onAction,
  actionLabel = 'View Details',
  className,
}: ActionCardProps) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      className={cn(
        'rounded-xl border border-slate-200/60 bg-white/60 backdrop-blur-xl p-4 border-l-4',
        priorityStyles[priority],
        className
      )}
    >
      <div className="flex items-start gap-3">
        {icon && (
          <div className="shrink-0 w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
            {icon}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{description}</p>
          {(impact || effort) && (
            <div className="flex items-center gap-3 mt-2">
              {impact && (
                <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                  Impact: {impact}
                </span>
              )}
              {effort && (
                <span className="text-[10px] font-semibold text-slate-500 bg-slate-50 px-2 py-0.5 rounded-full">
                  Effort: {effort}
                </span>
              )}
            </div>
          )}
          {onAction && (
            <button
              onClick={onAction}
              className="inline-flex items-center gap-1 mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
            >
              {actionLabel}
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}
