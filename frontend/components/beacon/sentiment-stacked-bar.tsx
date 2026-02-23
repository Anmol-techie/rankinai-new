'use client'

import { cn } from '@/lib/utils'

interface SentimentSegment {
  label: string
  value: number
  color: string
}

interface SentimentStackedBarProps {
  segments: SentimentSegment[]
  height?: string
  showLabels?: boolean
  className?: string
}

export function SentimentStackedBar({
  segments,
  height = 'h-2.5',
  showLabels = true,
  className,
}: SentimentStackedBarProps) {
  const total = segments.reduce((sum, s) => sum + s.value, 0)

  return (
    <div className={cn('w-full', className)}>
      <div className={cn('w-full flex rounded-full overflow-hidden', height)}>
        {segments.map((segment, i) => {
          const percent = total > 0 ? (segment.value / total) * 100 : 0
          if (percent === 0) return null
          return (
            <div
              key={i}
              className={cn(segment.color, 'transition-all')}
              style={{ width: `${percent}%` }}
              title={`${segment.label}: ${percent.toFixed(1)}%`}
            />
          )
        })}
      </div>
      {showLabels && (
        <div className="flex items-center gap-3 mt-2">
          {segments.map((segment, i) => {
            const percent = total > 0 ? (segment.value / total) * 100 : 0
            return (
              <div key={i} className="flex items-center gap-1.5">
                <span className={cn('w-2 h-2 rounded-full', segment.color)} />
                <span className="text-[10px] text-slate-500">
                  {segment.label} {percent.toFixed(0)}%
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
