'use client'

import { ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'

interface InlineWarningProps {
  message: string
  icon?: ReactNode
  className?: string
}

export function InlineWarning({ message, icon, className }: InlineWarningProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200/60 text-xs font-medium text-amber-700',
        className
      )}
    >
      {icon || <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
      {message}
    </div>
  )
}
