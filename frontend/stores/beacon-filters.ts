'use client'

import { create } from 'zustand'

// API-compatible values
type TimeRange = '7' | '30' | '90' | 'latest'
type ModelFilter = 'all' | 'openai' | 'gemini' | 'perplexity'

interface BeaconFiltersState {
  timeRange: TimeRange
  model: ModelFilter
  setTimeRange: (range: TimeRange) => void
  setModel: (model: ModelFilter) => void
}

export const TIME_RANGES: TimeRange[] = ['7', '30', '90', 'latest']
export const MODEL_OPTIONS: ModelFilter[] = ['all', 'openai', 'gemini', 'perplexity']

// Display labels for UI
export const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  '7': '7 days',
  '30': '30 days',
  '90': '90 days',
  'latest': 'Latest',
}

export const MODEL_LABELS: Record<ModelFilter, string> = {
  'all': 'All Models',
  'openai': 'GPT-4o',
  'gemini': 'Gemini Pro',
  'perplexity': 'Perplexity',
}

export const useBeaconFilters = create<BeaconFiltersState>((set) => ({
  timeRange: '7',
  model: 'all',
  setTimeRange: (timeRange) => set({ timeRange }),
  setModel: (model) => set({ model }),
}))
