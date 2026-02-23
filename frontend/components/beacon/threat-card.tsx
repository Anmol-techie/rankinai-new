'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ThreatCardProps {
  title: string
  description: string
  severity: 'high' | 'medium' | 'low'
  source?: string
  detectedAt?: string
  action?: ReactNode
  onClick?: () => void
  className?: string
}

const severityStyles = {
  high: 'border-red-200/60 bg-red-50/50',
  medium: 'border-amber-200/60 bg-amber-50/50',
  low: 'border-slate-200/60 bg-slate-50/50',
}

const severityBadge = {
  high: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-slate-100 text-slate-600',
}

export function ThreatCard({
  title,
  description,
  severity,
  source,
  detectedAt,
  action,
  onClick,
  className,
}: ThreatCardProps) {
  return (
    <motion.div
      whileHover={onClick ? { y: -2 } : undefined}
      onClick={onClick}
      className={cn(
        'rounded-xl border p-4',
        severityStyles[severity],
        onClick && 'cursor-pointer',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className={cn('w-5 h-5 shrink-0 mt-0.5', severity === 'high' ? 'text-red-500' : severity === 'medium' ? 'text-amber-500' : 'text-slate-400')} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <p className="text-sm font-semibold text-slate-900 truncate">{title}</p>
            <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold uppercase', severityBadge[severity])}>
              {severity}
            </span>
          </div>
          <p className="text-xs text-slate-600 line-clamp-2">{description}</p>
          <div className="flex items-center gap-3 mt-2">
            {source && <span className="text-[10px] text-slate-400">Source: {source}</span>}
            {detectedAt && <span className="text-[10px] text-slate-400">{detectedAt}</span>}
          </div>
          {action && <div className="mt-2">{action}</div>}
        </div>
      </div>
    </motion.div>
  )
}
