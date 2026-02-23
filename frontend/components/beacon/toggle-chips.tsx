'use client'

import { cn } from '@/lib/utils'

interface ToggleChipsProps {
  options: string[]
  selected: string[]
  onChange: (selected: string[]) => void
  multiple?: boolean
  className?: string
}

export function ToggleChips({
  options,
  selected,
  onChange,
  multiple = false,
  className,
}: ToggleChipsProps) {
  const toggle = (option: string) => {
    if (multiple) {
      const next = selected.includes(option)
        ? selected.filter((s) => s !== option)
        : [...selected, option]
      onChange(next)
    } else {
      onChange([option])
    }
  }

  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {options.map((option) => {
        const active = selected.includes(option)
        return (
          <button
            key={option}
            onClick={() => toggle(option)}
            className={cn(
              'px-3 py-1 rounded-full text-xs font-semibold transition-all',
              active
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            )}
          >
            {option}
          </button>
        )
      })}
    </div>
  )
}
