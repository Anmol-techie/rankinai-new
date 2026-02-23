'use client'

import { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface DeepLinkCtaProps {
  href: string
  label: string
  icon?: ReactNode
  description?: string
  external?: boolean
  className?: string
}

export function DeepLinkCta({
  href,
  label,
  icon,
  description,
  external = false,
  className,
}: DeepLinkCtaProps) {
  const content = (
    <div
      className={cn(
        'group flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-200/60 bg-white/60 backdrop-blur-xl hover:bg-slate-50/80 transition-colors cursor-pointer',
        className
      )}
    >
      {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        {description && (
          <p className="text-[11px] text-slate-500 truncate">{description}</p>
        )}
      </div>
      <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all shrink-0" />
    </div>
  )

  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    )
  }

  return <Link href={href}>{content}</Link>
}
