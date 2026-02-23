'use client'

import { ReactNode, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  TrendingUp,
  Users,
  Globe,
  Zap,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface BeaconShellProps {
  children: ReactNode
  companyId: string
}

const navItems = [
  { key: 'overview', label: 'Overview', href: 'overview', icon: LayoutDashboard },
  { key: 'performance', label: 'Performance', href: 'performance', icon: TrendingUp },
  { key: 'competitors', label: 'Competitors', href: 'competitors', icon: Users },
  { key: 'sources', label: 'Sources', href: 'sources', icon: Globe },
  { key: 'actions', label: 'Actions', href: 'actions', icon: Zap },
  { key: 'settings', label: 'Settings', href: 'settings', icon: Settings },
]

export function BeaconShell({ children, companyId }: BeaconShellProps) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)

  const getActiveKey = () => {
    for (const item of navItems) {
      if (pathname.includes(`/${item.href}`)) return item.key
    }
    return 'overview'
  }

  const activeKey = getActiveKey()

  return (
    <div className="flex min-h-screen bg-[#FAFAFA]">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 h-full z-50 flex flex-col border-r border-slate-200/60 bg-white/90 backdrop-blur-xl transition-all duration-300',
          collapsed ? 'w-16' : 'w-56'
        )}
      >
        {/* Collapse Toggle */}
        <div className="flex items-center justify-end px-2 pt-3 pb-1">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2 py-2 space-y-1">
          {navItems.map((item) => {
            const isActive = activeKey === item.key
            return (
              <Link
                key={item.key}
                href={`/companies/${companyId}/${item.href}`}
                title={collapsed ? item.label : undefined}
              >
                <motion.div
                  whileHover={{ x: collapsed ? 0 : 2 }}
                  whileTap={{ scale: 0.97 }}
                  className={cn(
                    'flex items-center gap-3 rounded-xl text-sm font-semibold transition-all cursor-pointer',
                    collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5',
                    isActive
                      ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/10'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )}
                >
                  <item.icon className={cn('w-5 h-5 shrink-0', isActive ? 'text-white' : 'text-slate-400')} />
                  <AnimatePresence>
                    {!collapsed && (
                      <motion.span
                        initial={{ opacity: 0, width: 0 }}
                        animate={{ opacity: 1, width: 'auto' }}
                        exit={{ opacity: 0, width: 0 }}
                        className="overflow-hidden whitespace-nowrap"
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
              </Link>
            )
          })}
        </nav>
      </aside>

      {/* Main area offset by sidebar width */}
      <div
        className={cn(
          'flex-1 transition-all duration-300',
          collapsed ? 'ml-16' : 'ml-56'
        )}
      >
        {children}
      </div>
    </div>
  )
}
