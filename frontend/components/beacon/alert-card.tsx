'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { AlertTriangle, Info, AlertCircle, CheckCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

type AlertSeverity = 'critical' | 'warning' | 'info' | 'success'

interface AlertCardProps {
  severity: AlertSeverity
  title: string
  description: string
  action?: ReactNode
  timestamp?: string
  onDismiss?: () => void
  className?: string
}

const severityConfig: Record<AlertSeverity, { icon: typeof AlertTriangle; bg: string; border: string; iconColor: string }> = {
  critical: { icon: AlertCircle, bg: 'bg-red-50', border: 'border-red-200/60', iconColor: 'text-red-500' },
  warning: { icon: AlertTriangle, bg: 'bg-amber-50', border: 'border-amber-200/60', iconColor: 'text-amber-500' },
  info: { icon: Info, bg: 'bg-blue-50', border: 'border-blue-200/60', iconColor: 'text-blue-500' },
  success: { icon: CheckCircle, bg: 'bg-emerald-50', border: 'border-emerald-200/60', iconColor: 'text-emerald-500' },
}

export function AlertCard({
  severity,
  title,
  description,
  action,
  timestamp,
  onDismiss,
  className,
}: AlertCardProps) {
  const config = severityConfig[severity]
  const Icon = config.icon

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'rounded-xl border p-4',
        config.bg,
        config.border,
        className
      )}
    >
      <div className="flex gap-3">
        <Icon className={cn('w-5 h-5 shrink-0 mt-0.5', config.iconColor)} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-600 mt-0.5">{description}</p>
          <div className="flex items-center gap-3 mt-2">
            {action}
            {timestamp && <span className="text-[10px] text-slate-400">{timestamp}</span>}
          </div>
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="text-slate-400 hover:text-slate-600 text-xs shrink-0"
            aria-label="Dismiss"
          >
            &times;
          </button>
        )}
      </div>
    </motion.div>
  )
}
