'use client'

import { cn } from '@/lib/utils'

interface ModelSegment {
  model: string
  percentage: number
  color: string
}

interface ModelMixIndicatorProps {
  segments: ModelSegment[]
  showLegend?: boolean
  className?: string
}

const defaultColors: Record<string, string> = {
  'GPT-4o': 'bg-emerald-500',
  'Claude 3.5': 'bg-orange-500',
  'Gemini Pro': 'bg-blue-500',
  'Perplexity': 'bg-violet-500',
}

export function ModelMixIndicator({
  segments,
  showLegend = true,
  className,
}: ModelMixIndicatorProps) {
  return (
    <div className={cn('w-full', className)}>
      <div className="w-full flex h-2 rounded-full overflow-hidden bg-slate-100">
        {segments.map((segment, i) => (
          <div
            key={i}
            className={cn(segment.color || defaultColors[segment.model] || 'bg-slate-400', 'transition-all')}
            style={{ width: `${segment.percentage}%` }}
            title={`${segment.model}: ${segment.percentage}%`}
          />
        ))}
      </div>
      {showLegend && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
          {segments.map((segment, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className={cn('w-2 h-2 rounded-full', segment.color || defaultColors[segment.model] || 'bg-slate-400')} />
              <span className="text-[10px] text-slate-500">
                {segment.model} ({segment.percentage}%)
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
