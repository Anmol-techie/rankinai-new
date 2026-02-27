'use client'

import { ReactNode } from 'react'
import { Quote, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/utils'

interface EvidenceBlockProps {
  quote: string
  source?: string
  sourceUrl?: string
  model?: string
  timestamp?: string
  highlight?: string
  icon?: ReactNode
  className?: string
}

export function EvidenceBlock({
  quote,
  source,
  sourceUrl,
  model,
  timestamp,
  highlight,
  icon,
  className,
}: EvidenceBlockProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200/60 bg-slate-50/50 p-4',
        className
      )}
    >
      <div className="flex gap-3">
        <div className="shrink-0 text-slate-300 mt-0.5">
          {icon || <Quote className="w-4 h-4" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-slate-700 leading-relaxed">
            {highlight ? (
              <span
                dangerouslySetInnerHTML={{
                  __html: quote.replace(
                    new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'),
                    '<mark class="bg-yellow-200/60 rounded px-0.5">$1</mark>'
                  ),
                }}
              />
            ) : (
              quote
            )}
          </p>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            {model && (
              <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                {model}
              </span>
            )}
            {source && (
              sourceUrl ? (
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-blue-500 hover:text-blue-700 hover:underline transition-colors"
                >
                  {source}
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                  {source}
                </span>
              )
            )}
            {timestamp && (
              <span className="text-[10px] text-slate-400">{timestamp}</span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
