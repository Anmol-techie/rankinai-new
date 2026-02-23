'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Lightbulb, ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface RecommendationTeaserProps {
  title: string
  description: string
  category?: string
  icon?: ReactNode
  onViewMore?: () => void
  className?: string
}

export function RecommendationTeaser({
  title,
  description,
  category,
  icon,
  onViewMore,
  className,
}: RecommendationTeaserProps) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      className={cn(
        'rounded-xl border border-blue-100 bg-gradient-to-br from-blue-50/50 to-indigo-50/30 p-4',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center text-blue-600">
          {icon || <Lightbulb className="w-4 h-4" />}
        </div>
        <div className="flex-1 min-w-0">
          {category && (
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500 mb-1 block">
              {category}
            </span>
          )}
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{description}</p>
          {onViewMore && (
            <button
              onClick={onViewMore}
              className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors"
            >
              View recommendation
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}
