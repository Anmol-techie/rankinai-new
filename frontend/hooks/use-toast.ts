'use client'

import { create } from 'zustand'

type ToastVariant = 'success' | 'error' | 'warning' | 'info'

interface Toast {
  id: string
  variant: ToastVariant
  title: string
  description?: string
}

interface ToastState {
  toast: Toast | null
  showToast: (variant: ToastVariant, title: string, description?: string) => void
  dismissToast: () => void
}

export const useToast = create<ToastState>((set) => ({
  toast: null,
  showToast: (variant, title, description) => {
    const id = Math.random().toString(36).slice(2)
    set({ toast: { id, variant, title, description } })
    // Auto-dismiss after 3 seconds
    setTimeout(() => {
      set((state) => (state.toast?.id === id ? { toast: null } : state))
    }, 3000)
  },
  dismissToast: () => set({ toast: null }),
}))
