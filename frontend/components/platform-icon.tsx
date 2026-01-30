'use client'

import { cn } from '@/lib/utils'

const PLATFORM_STYLES: Record<string, { bg: string; text: string; gradient?: string }> = {
  ChatGPT: {
    bg: 'bg-emerald-500',
    text: 'text-white',
    gradient: 'bg-gradient-to-br from-emerald-400 to-emerald-600'
  },
  Gemini: {
    bg: 'bg-sky-500',
    text: 'text-white',
    gradient: 'bg-gradient-to-br from-sky-400 via-indigo-500 to-fuchsia-500'
  },
  Claude: {
    bg: 'bg-orange-500',
    text: 'text-white',
    gradient: 'bg-gradient-to-br from-orange-400 to-orange-600'
  },
  Perplexity: {
    bg: 'bg-violet-500',
    text: 'text-white',
    gradient: 'bg-gradient-to-br from-violet-400 to-violet-600'
  },
  Mistral: {
    bg: 'bg-rose-500',
    text: 'text-white',
    gradient: 'bg-gradient-to-br from-rose-400 to-rose-600'
  },
  Unknown: {
    bg: 'bg-slate-400',
    text: 'text-white',
    gradient: 'bg-gradient-to-br from-slate-300 to-slate-500'
  },
}

export function getPlatformLabel(platform?: string | null): string {
  const value = (platform || '').toLowerCase()
  if (value.includes('gpt') || value.includes('openai') || value.includes('chatgpt')) {
    return 'ChatGPT'
  }
  if (value.includes('gemini') || value.includes('google')) {
    return 'Gemini'
  }
  if (value.includes('claude') || value.includes('anthropic')) {
    return 'Claude'
  }
  if (value.includes('perplexity') || value.includes('sonar')) {
    return 'Perplexity'
  }
  if (value.includes('mistral')) {
    return 'Mistral'
  }
  return platform || 'Unknown'
}

export function PlatformIcon({
  platform,
  className,
  useGradient = false,
}: {
  platform?: string | null
  className?: string
  useGradient?: boolean
}) {
  const label = getPlatformLabel(platform)
  const style = PLATFORM_STYLES[label] || PLATFORM_STYLES.Unknown
  const bgStyle = useGradient && style.gradient ? style.gradient : style.bg

  return (
    <span
      className={cn(
        'h-6 w-6 rounded-full inline-flex items-center justify-center shadow-sm transition-transform duration-200 hover:scale-105',
        bgStyle,
        style.text,
        className
      )}
      title={label}
    >
      {label === 'ChatGPT' ? (
        <ChatGPTMark />
      ) : label === 'Gemini' ? (
        <GeminiMark />
      ) : label === 'Claude' ? (
        <ClaudeMark />
      ) : label === 'Perplexity' ? (
        <PerplexityMark />
      ) : (
        <span className="text-[10px] font-semibold">{label[0] || '?'}</span>
      )}
    </span>
  )
}

function ChatGPTMark() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
      <g fill="currentColor">
        <rect x="10.5" y="2.2" width="3" height="7.6" rx="1.5" transform="rotate(0 12 12)" />
        <rect x="10.5" y="2.2" width="3" height="7.6" rx="1.5" transform="rotate(60 12 12)" />
        <rect x="10.5" y="2.2" width="3" height="7.6" rx="1.5" transform="rotate(120 12 12)" />
        <rect x="10.5" y="2.2" width="3" height="7.6" rx="1.5" transform="rotate(180 12 12)" />
        <rect x="10.5" y="2.2" width="3" height="7.6" rx="1.5" transform="rotate(240 12 12)" />
        <rect x="10.5" y="2.2" width="3" height="7.6" rx="1.5" transform="rotate(300 12 12)" />
      </g>
    </svg>
  )
}

function GeminiMark() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 3l2.6 6.1L21 12l-6.4 2.9L12 21l-2.6-6.1L3 12l6.4-2.9L12 3z"
      />
    </svg>
  )
}

function ClaudeMark() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8" fill="currentColor" />
      <circle cx="12" cy="12" r="4" fill="currentColor" opacity="0.5" />
    </svg>
  )
}

function PerplexityMark() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 2L4 6v12l8 4 8-4V6l-8-4zm0 2.5L17.5 7 12 9.5 6.5 7 12 4.5zM6 8.5l5 2.5v7l-5-2.5v-7zm12 0v7l-5 2.5v-7l5-2.5z"
      />
    </svg>
  )
}

// Badge variant for inline use
export function PlatformBadge({
  platform,
  className,
}: {
  platform?: string | null
  className?: string
}) {
  const label = getPlatformLabel(platform)

  const badgeStyles: Record<string, string> = {
    ChatGPT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Gemini: 'bg-sky-50 text-sky-700 border-sky-200',
    Claude: 'bg-orange-50 text-orange-700 border-orange-200',
    Perplexity: 'bg-violet-50 text-violet-700 border-violet-200',
    Mistral: 'bg-rose-50 text-rose-700 border-rose-200',
    Unknown: 'bg-slate-50 text-slate-700 border-slate-200',
  }

  const badgeStyle = badgeStyles[label] || badgeStyles.Unknown

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-200 hover:shadow-sm',
        badgeStyle,
        className
      )}
    >
      <PlatformIcon platform={platform} className="h-3.5 w-3.5" />
      {label}
    </span>
  )
}
