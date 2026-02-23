'use client'

import { create } from 'zustand'

type TimeRange = '24h' | '7d' | '30d' | '90d'
type ModelFilter = 'All Models' | 'GPT-4o' | 'Claude 3.5' | 'Gemini Pro' | 'Perplexity'

interface BeaconFiltersState {
  timeRange: TimeRange
  model: ModelFilter
  setTimeRange: (range: TimeRange) => void
  setModel: (model: ModelFilter) => void
}

export const TIME_RANGES: TimeRange[] = ['24h', '7d', '30d', '90d']
export const MODEL_OPTIONS: ModelFilter[] = ['All Models', 'GPT-4o', 'Claude 3.5', 'Gemini Pro', 'Perplexity']

export const useBeaconFilters = create<BeaconFiltersState>((set) => ({
  timeRange: '7d',
  model: 'All Models',
  setTimeRange: (timeRange) => set({ timeRange }),
  setModel: (model) => set({ model }),
}))
