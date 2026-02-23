'use client'

import { cn } from '@/lib/utils'

interface LoadingSkeletonProps {
  variant?: 'card' | 'row' | 'text' | 'circle' | 'kpi'
  count?: number
  className?: string
}

function SkeletonPulse({ className }: { className?: string }) {
  return (
    <div className={cn('animate-pulse rounded-lg bg-slate-200/60', className)} />
  )
}

export function LoadingSkeleton({ variant = 'card', count = 1, className }: LoadingSkeletonProps) {
  const items = Array.from({ length: count }, (_, i) => i)

  if (variant === 'kpi') {
    return (
      <div className={cn('grid grid-cols-4 gap-4', className)}>
        {items.map((i) => (
          <div key={i} className="rounded-2xl bg-white/60 border border-white/40 p-5 space-y-3">
            <SkeletonPulse className="h-3 w-20" />
            <SkeletonPulse className="h-7 w-24" />
            <SkeletonPulse className="h-3 w-16" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'row') {
    return (
      <div className={cn('space-y-2', className)}>
        {items.map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/60 border border-white/40">
            <SkeletonPulse className="h-8 w-8 rounded-lg" />
            <div className="flex-1 space-y-2">
              <SkeletonPulse className="h-3 w-1/3" />
              <SkeletonPulse className="h-2.5 w-1/2" />
            </div>
            <SkeletonPulse className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === 'text') {
    return (
      <div className={cn('space-y-2', className)}>
        {items.map((i) => (
          <SkeletonPulse key={i} className="h-3 w-full" />
        ))}
      </div>
    )
  }

  if (variant === 'circle') {
    return (
      <div className={cn('flex gap-3', className)}>
        {items.map((i) => (
          <SkeletonPulse key={i} className="h-10 w-10 rounded-full" />
        ))}
      </div>
    )
  }

  // card variant (default)
  return (
    <div className={cn('grid grid-cols-2 gap-4', className)}>
      {items.map((i) => (
        <div key={i} className="rounded-2xl bg-white/60 border border-white/40 p-5 space-y-4">
          <SkeletonPulse className="h-4 w-2/3" />
          <SkeletonPulse className="h-3 w-full" />
          <SkeletonPulse className="h-3 w-4/5" />
        </div>
      ))}
    </div>
  )
}
