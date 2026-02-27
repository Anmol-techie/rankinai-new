'use client'

import { ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  Play,
  Clock,
  ChevronDown,
  CalendarDays,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { NotificationBell } from '@/components/beacon/notification-bell'
import { TIME_RANGE_LABELS, MODEL_LABELS } from '@/stores/beacon-filters'

interface BeaconHeaderProps {
  companyName: string
  companyLogoUrl?: string | null
  location?: string
  selectedModel?: string
  models?: string[]
  onModelChange?: (model: string) => void
  timeRange?: string
  timeRanges?: string[]
  onTimeRangeChange?: (range: string) => void
  lastRun?: string | null
  onRunNow?: () => void
  running?: boolean
  actions?: ReactNode
}

export function BeaconHeader({
  companyName,
  companyLogoUrl,
  location,
  selectedModel = 'all',
  models = ['all', 'openai', 'gemini', 'perplexity'],
  onModelChange,
  timeRange = '7',
  timeRanges = ['7', '30', '90', 'latest'],
  onTimeRangeChange,
  lastRun,
  onRunNow,
  running = false,
  actions,
}: BeaconHeaderProps) {
  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-slate-200/50">
      <div className="flex items-center justify-between h-14 px-6">
        {/* Left: Brand + Location */}
        <div className="flex items-center gap-3 min-w-0">
          {companyLogoUrl ? (
            <img
              src={companyLogoUrl}
              alt={companyName}
              className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none'
              }}
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-bold">
              {companyName.substring(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-900 truncate">{companyName}</h1>
            {location && (
              <p className="text-[11px] text-slate-500 truncate">{location}</p>
            )}
          </div>
        </div>

        {/* Center: Controls */}
        <div className="flex items-center gap-2">
          {/* Model Dropdown */}
          <div className="relative group">
            <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors">
              {MODEL_LABELS[selectedModel as keyof typeof MODEL_LABELS] ?? selectedModel}
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            <div className="absolute top-full mt-1 left-0 w-44 bg-white rounded-xl border border-slate-200 shadow-lg py-1 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
              {models.map((model) => (
                <button
                  key={model}
                  onClick={() => onModelChange?.(model)}
                  className={cn(
                    'w-full text-left px-3 py-1.5 text-xs font-medium transition-colors',
                    model === selectedModel
                      ? 'text-blue-600 bg-blue-50'
                      : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {MODEL_LABELS[model as keyof typeof MODEL_LABELS] ?? model}
                </button>
              ))}
            </div>
          </div>

          {/* Time Range */}
          <div className="flex items-center bg-slate-50 border border-slate-200 rounded-lg p-0.5">
            {timeRanges.map((range) => (
              <button
                key={range}
                onClick={() => onTimeRangeChange?.(range)}
                className={cn(
                  'px-2.5 py-1 text-[11px] font-semibold rounded-md transition-all',
                  range === timeRange
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                )}
              >
                {TIME_RANGE_LABELS[range as keyof typeof TIME_RANGE_LABELS] ?? range}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Last Run + Run Now + Actions */}
        <div className="flex items-center gap-3">
          {lastRun && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Clock className="w-3 h-3" />
              <span>Last run: {lastRun}</span>
            </div>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onRunNow}
            disabled={running}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all',
              running
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-slate-900 text-white hover:bg-slate-800 shadow-md shadow-slate-900/10'
            )}
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            {running ? 'Running…' : 'Run Now'}
          </motion.button>

          <NotificationBell />

          {actions}
        </div>
      </div>
    </header>
  )
}
