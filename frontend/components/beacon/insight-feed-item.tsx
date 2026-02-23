'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface InsightFeedItemProps {
  icon?: ReactNode
  title: string
  description: string
  timestamp?: string
  badge?: ReactNode
  onClick?: () => void
  className?: string
}

export function InsightFeedItem({
  icon,
  title,
  description,
  timestamp,
  badge,
  onClick,
  className,
}: InsightFeedItemProps) {
  return (
    <motion.div
      whileHover={onClick ? { x: 2 } : undefined}
      onClick={onClick}
      className={cn(
        'flex gap-3 p-3 rounded-xl border border-slate-100 bg-white/60 transition-colors',
        onClick && 'cursor-pointer hover:bg-slate-50/80',
        className
      )}
    >
      {icon && (
        <div className="shrink-0 w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500">
          {icon}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900 truncate">{title}</p>
          {badge}
        </div>
        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{description}</p>
        {timestamp && (
          <p className="text-[10px] text-slate-400 mt-1">{timestamp}</p>
        )}
      </div>
    </motion.div>
  )
}
