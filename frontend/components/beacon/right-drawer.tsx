'use client'

import { ReactNode, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface RightDrawerProps {
  open: boolean
  onClose: () => void
  title?: string
  subtitle?: string
  children: ReactNode
  width?: string
}

export function RightDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  width = 'w-[520px]',
}: RightDrawerProps) {
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    },
    [onClose]
  )

  useEffect(() => {
    if (open) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [open, handleKeyDown])

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-900/20 backdrop-blur-[2px]"
          />

          {/* Drawer Panel */}
          <motion.div
            initial={{ x: '100%', opacity: 0.8 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.8 }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className={cn(
              'fixed right-0 top-0 h-full z-50 flex flex-col',
              'bg-white/95 backdrop-blur-xl border-l border-slate-200/60',
              'shadow-[-8px_0_30px_-10px_rgba(0,0,0,0.1)]',
              width
            )}
          >
            {/* Header — frosted glass */}
            {(title || subtitle) && (
              <div className="flex items-start justify-between px-6 py-5 border-b border-slate-100/80 bg-white/80 backdrop-blur-md sticky top-0 z-10">
                <div className="min-w-0 flex-1 pr-4">
                  {title && (
                    <h2 className="text-[15px] font-bold text-slate-900 leading-snug line-clamp-2">{title}</h2>
                  )}
                  {subtitle && (
                    <p className="text-[11px] text-slate-400 mt-1 font-medium uppercase tracking-wider">{subtitle}</p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100/80 transition-all duration-200 shrink-0"
                  aria-label="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5">
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
