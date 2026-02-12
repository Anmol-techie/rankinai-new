'use client'

import { ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  Zap,
  LayoutDashboard,
  Database,
  Search,
  FileText,
  Link2,
  Users,
  BarChart3,
  Plus,
  Play,
  Command,
} from 'lucide-react'
import { AlertsPanel } from '@/components/alerts-panel'

interface AppShellProps {
  children: ReactNode
  companyId?: string
  companyName?: string
  companyLogoUrl?: string | null
  onRunSimulations?: () => void
  runningSimulation?: { completedTasks: number; totalTasks: number } | null
}

export function AppShell({
  children,
  companyId,
  companyName,
  companyLogoUrl,
  onRunSimulations,
  runningSimulation,
}: AppShellProps) {
  const pathname = usePathname()

  const getActiveTab = () => {
    if (pathname === '/dashboard') return 'dashboard'
    if (pathname.includes('/brand-hub')) return 'brand-hub'
    if (pathname.includes('/analytics')) return 'visibility'
    if (pathname.includes('/prompts')) return 'prompts'
    if (pathname.includes('/citations')) return 'citations'
    if (pathname.includes('/competitors')) return 'competitors'
    if (pathname.includes('/leaderboard')) return 'leaderboard'
    return 'dashboard'
  }

  const activeTab = getActiveTab()

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { key: 'brand-hub', label: 'Brand Hub', href: companyId ? `/companies/${companyId}/brand-hub` : '#', icon: Database },
    { key: 'visibility', label: 'Visibility', href: companyId ? `/companies/${companyId}/analytics` : '#', icon: Search },
    { key: 'prompts', label: 'Prompts', href: companyId ? `/companies/${companyId}/prompts` : '#', icon: FileText },
    { key: 'citations', label: 'Citations', href: companyId ? `/companies/${companyId}/citations` : '#', icon: Link2 },
    { key: 'competitors', label: 'Competitors', href: companyId ? `/companies/${companyId}/competitors` : '#', icon: Users },
    { key: 'leaderboard', label: 'Leaderboard', href: companyId ? `/companies/${companyId}/leaderboard` : '#', icon: BarChart3 },
  ]

  return (
    <div className="min-h-screen w-full bg-[#FAFAFA] text-slate-900 font-sans antialiased selection:bg-blue-500/20 selection:text-blue-900 overflow-x-hidden flex">
      {/* Ambient Background Mesh */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-purple-200/30 rounded-full blur-[120px] mix-blend-multiply animate-pulse" />
        <div className="absolute top-[-20%] right-[-10%] w-[600px] h-[600px] bg-blue-200/30 rounded-full blur-[100px] mix-blend-multiply" />
        <div className="absolute bottom-[-20%] left-[20%] w-[600px] h-[600px] bg-pink-200/30 rounded-full blur-[100px] mix-blend-multiply" />
      </div>

      {/* Vertical Sidebar Navigation */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-white/80 backdrop-blur-xl border-r border-slate-200/50 z-50 flex flex-col">
        {/* Logo */}
        <div className="h-16 flex items-center px-5 border-b border-slate-100">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-gradient-to-br from-slate-900 to-slate-700 rounded-xl flex items-center justify-center text-white shadow-lg shadow-slate-900/10">
              <Zap className="w-4 h-4 fill-current" />
            </div>
            <span className="font-bold text-slate-900 text-base tracking-tight">RankInAI</span>
          </Link>
        </div>

        {/* Company Info */}
        {companyName && (
          <div className="px-4 py-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              {companyLogoUrl ? (
                <img
                  src={companyLogoUrl}
                  alt={companyName}
                  className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-200 p-1"
                  onError={(e) => {
                    const img = e.target as HTMLImageElement
                    img.style.display = 'none'
                    const fallback = img.nextElementSibling as HTMLElement
                    if (fallback) fallback.style.display = 'flex'
                  }}
                />
              ) : null}
              <div
                className={`w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 items-center justify-center text-white font-bold text-sm ${companyLogoUrl ? 'hidden' : 'flex'}`}
              >
                {companyName.substring(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{companyName}</p>
                <p className="text-xs text-slate-500">Current company</p>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <SidebarNavItem
              key={item.key}
              href={item.href}
              active={activeTab === item.key}
              icon={<item.icon className="w-5 h-5" />}
            >
              {item.label}
            </SidebarNavItem>
          ))}
        </nav>

        {/* Bottom Actions */}
        <div className="px-3 py-4 border-t border-slate-100 space-y-2">
          <Link href="/companies/new">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
            >
              <Plus className="w-5 h-5" />
              Add Company
            </motion.button>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 ml-64">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-40 h-16 bg-white/80 backdrop-blur-xl border-b border-slate-200/50 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-bold text-slate-900">
              {navItems.find(n => n.key === activeTab)?.label || 'Dashboard'}
            </h1>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100/50 border border-slate-200/50 text-xs font-medium text-slate-500">
              <Command className="w-3 h-3" />
              <span>K</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Alerts Panel */}
            {companyId && <AlertsPanel companyId={companyId} />}

            {onRunSimulations && (
              runningSimulation ? (
                <div className="flex items-center gap-3 px-4 py-2 bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl shadow-lg shadow-slate-900/20">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
                  />
                  <span className="text-xs font-bold text-white">
                    {runningSimulation.completedTasks}/{runningSimulation.totalTasks}
                  </span>
                </div>
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02, boxShadow: '0 10px 20px -5px rgba(59, 130, 246, 0.4)' }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onRunSimulations}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl hover:from-slate-800 hover:to-slate-700 transition-all shadow-lg shadow-slate-900/20"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Run Simulations
                </motion.button>
              )
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-[1400px] mx-auto px-6 py-10 relative z-10">
          {children}
        </main>
      </div>
    </div>
  )
}

// Sidebar Navigation Item
function SidebarNavItem({
  children,
  active = false,
  icon,
  href,
}: {
  children: ReactNode
  active?: boolean
  icon?: ReactNode
  href: string
}) {
  return (
    <Link href={href}>
      <motion.div
        whileHover={{ x: 2 }}
        whileTap={{ scale: 0.98 }}
        className={`
          flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer
          ${active
            ? 'bg-slate-900 text-white shadow-lg shadow-slate-900/10'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }
        `}
      >
        <span className={active ? 'text-white' : 'text-slate-400'}>{icon}</span>
        {children}
      </motion.div>
    </Link>
  )
}

// Page Header Component
export function PageHeader({
  badge,
  title,
  subtitle,
  actions,
  logoUrl,
}: {
  badge?: string
  title: string
  subtitle?: string
  actions?: ReactNode
  logoUrl?: string | null
}) {
  return (
    <div className="mb-10 relative z-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className="relative"
      >
        <div className="absolute -top-10 -left-10 w-32 h-32 bg-blue-400/20 rounded-full blur-3xl" />

        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            {badge && (
              <div className="flex items-center gap-2 mb-3">
                <span className="px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-600 text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm">
                  {badge}
                </span>
              </div>
            )}

            <div className="flex items-center gap-4 mb-2">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt=""
                  className="w-12 h-12 md:w-14 md:h-14 rounded-2xl object-contain bg-white border border-slate-200 p-1.5 shadow-lg"
                  onError={(e) => {
                    const img = e.target as HTMLImageElement
                    img.style.display = 'none'
                  }}
                />
              )}
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-slate-900 via-slate-800 to-slate-600 drop-shadow-sm">
                {title}
              </h1>
            </div>

            {subtitle && (
              <p className="text-base text-slate-500 font-medium">
                {subtitle}
              </p>
            )}
          </div>

          {actions && (
            <div className="flex items-center gap-3">
              {actions}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}

// Section Header Component
export function SectionHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="flex items-center justify-between mb-6">
      <div className="flex items-center gap-3">
        {icon && (
          <div className="p-2 rounded-xl bg-slate-100 text-slate-600">
            {icon}
          </div>
        )}
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
          {subtitle && (
            <p className="text-sm text-slate-500 font-medium">{subtitle}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  )
}

// Loading State
export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="text-center space-y-4">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 mx-auto"
        >
          <div className="w-full h-full rounded-full border-2 border-slate-200 border-t-blue-500" />
        </motion.div>
        <p className="text-sm text-slate-500 font-medium">{message}</p>
      </div>
    </div>
  )
}

// Empty State
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border-2 border-dashed border-slate-200 bg-white/50 backdrop-blur-sm p-12 text-center"
    >
      {icon && (
        <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-semibold text-slate-900 mb-2">{title}</h3>
      {description && (
        <p className="text-sm text-slate-500 mb-6 max-w-md mx-auto">{description}</p>
      )}
      {action}
    </motion.div>
  )
}
