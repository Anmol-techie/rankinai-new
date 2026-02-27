'use client'

import { ReactNode, useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Info, Activity } from 'lucide-react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface SummaryItem {
  label: string
  value: string | number
  icon?: ReactNode
  tooltip?: string
  gradient?: string
  iconBg?: string
  iconColor?: string
}

interface SummaryStripProps {
  items: SummaryItem[]
  className?: string
}

function PortalTooltip({ text, btnRef, show, setShow }: { text: string; btnRef: React.RefObject<HTMLButtonElement | null>; show: boolean; setShow: (v: boolean) => void }) {
  const [pos, setPos] = useState({ top: 0, left: 0 })

  useEffect(() => {
    if (show && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect()
      setPos({
        top: rect.bottom + 8,
        left: Math.max(12, Math.min(rect.left + rect.width / 2 - 128, window.innerWidth - 276)),
      })
    }
  }, [show, btnRef])

  if (!show || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="fixed w-64 p-3.5 rounded-xl bg-white/95 backdrop-blur-md text-slate-600 text-xs leading-relaxed shadow-xl shadow-slate-200/50 border border-slate-200/80 ring-1 ring-slate-100/50"
      style={{ top: pos.top, left: pos.left, zIndex: 99999 }}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {text}
    </div>,
    document.body,
  )
}

function SummaryCell({ item, index }: { item: SummaryItem; index: number }) {
  const [showTip, setShowTip] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const hasGradient = !!item.gradient

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{
        delay: 0.05 + index * 0.06,
        type: 'spring',
        stiffness: 200,
        damping: 20,
      }}
      className="group flex items-center gap-3.5 px-6 py-5 min-w-0 relative"
    >
      {item.icon && (
        <motion.div
          whileHover={{ scale: 1.1, rotate: 5 }}
          transition={{ type: 'spring', stiffness: 400 }}
          className={cn(
            'shrink-0 w-10 h-10 rounded-xl flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow',
            item.iconBg || 'bg-slate-100',
          )}
        >
          <span className={item.iconColor || 'text-slate-500'}>{item.icon}</span>
        </motion.div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 group-hover:text-slate-500 transition-colors truncate">
            {item.label}
          </p>
          {item.tooltip && (
            <>
              <button
                ref={btnRef}
                type="button"
                className="p-0.5 rounded-full hover:bg-slate-200/50 transition-colors"
                onMouseEnter={() => setShowTip(true)}
                onMouseLeave={() => setShowTip(false)}
                onClick={() => setShowTip(!showTip)}
              >
                <Info className="w-3.5 h-3.5 text-slate-400 hover:text-slate-600 transition-colors" />
              </button>
              <PortalTooltip text={item.tooltip} btnRef={btnRef} show={showTip} setShow={setShowTip} />
            </>
          )}
        </div>
        {hasGradient ? (
          <motion.p
            className="text-2xl font-black tracking-tight mt-0.5 truncate"
            whileHover={{ scale: 1.05 }}
            transition={{ type: 'spring', stiffness: 400 }}
          >
            <span className={`bg-clip-text text-transparent bg-gradient-to-r ${item.gradient} drop-shadow-sm`}>
              {item.value}
            </span>
          </motion.p>
        ) : (
          <p className="text-2xl font-black text-slate-900 mt-0.5 truncate">{item.value}</p>
        )}
      </div>
      <div className="absolute top-3 right-3 flex items-center gap-1">
        <Activity className="w-3 h-3 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
        <div className="w-1.5 h-1.5 rounded-full bg-slate-200 group-hover:bg-emerald-400 transition-all duration-500 group-hover:shadow-lg group-hover:shadow-emerald-400/50" />
      </div>
    </motion.div>
  )
}

export function SummaryStrip({ items, className }: SummaryStripProps) {
  const hasGradients = items.some(i => i.gradient)

  return (
    <div
      className={cn(
        'grid auto-cols-fr grid-flow-col rounded-2xl overflow-visible',
        hasGradients
          ? 'bg-white/70 backdrop-blur-xl border border-white/50 shadow-lg shadow-slate-200/40 divide-x divide-slate-100/50'
          : 'bg-white border border-slate-200/80 shadow-sm divide-x divide-slate-100',
        className
      )}
    >
      {items.map((item, i) => (
        <SummaryCell key={i} item={item} index={i} />
      ))}
    </div>
  )
}
