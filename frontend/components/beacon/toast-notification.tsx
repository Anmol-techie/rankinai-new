'use client'

import { ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { CheckCircle, AlertTriangle, Info, X, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastVariant = 'success' | 'error' | 'warning' | 'info'

interface ToastNotificationProps {
  visible: boolean
  variant?: ToastVariant
  title: string
  description?: string
  onClose?: () => void
  action?: ReactNode
  className?: string
}

const variantConfig: Record<ToastVariant, { icon: typeof Info; bg: string; iconColor: string }> = {
  success: { icon: CheckCircle, bg: 'bg-white', iconColor: 'text-emerald-500' },
  error: { icon: AlertCircle, bg: 'bg-white', iconColor: 'text-red-500' },
  warning: { icon: AlertTriangle, bg: 'bg-white', iconColor: 'text-amber-500' },
  info: { icon: Info, bg: 'bg-white', iconColor: 'text-blue-500' },
}

export function ToastNotification({
  visible,
  variant = 'info',
  title,
  description,
  onClose,
  action,
  className,
}: ToastNotificationProps) {
  const config = variantConfig[variant]
  const Icon = config.icon

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className={cn(
            'fixed bottom-6 right-6 z-[100] max-w-sm rounded-xl border border-slate-200 shadow-xl p-4',
            config.bg,
            className
          )}
        >
          <div className="flex gap-3">
            <Icon className={cn('w-5 h-5 shrink-0', config.iconColor)} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900">{title}</p>
              {description && (
                <p className="text-xs text-slate-500 mt-0.5">{description}</p>
              )}
              {action && <div className="mt-2">{action}</div>}
            </div>
            {onClose && (
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-600 shrink-0"
                aria-label="Close notification"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
