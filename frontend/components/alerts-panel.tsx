'use client'

import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, AlertTriangle, TrendingUp, TrendingDown, Users, X, Check, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import api from '@/lib/api'

interface Alert {
  id: string
  type: string
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  title: string
  message: string
  data: any
  isRead: boolean
  createdAt: string
}

const ALERT_ICONS: Record<string, any> = {
  NEW_STRONG_COMPETITOR: Users,
  VISIBILITY_DROP: TrendingDown,
  RANK_CHANGE: TrendingUp,
  SOV_MILESTONE: TrendingUp,
  COMPETITOR_SURGE: AlertTriangle,
  CITATION_SPIKE: Bell,
}

const SEVERITY_COLORS: Record<string, string> = {
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  MEDIUM: 'bg-amber-100 text-amber-700 border-amber-200',
  HIGH: 'bg-orange-100 text-orange-700 border-orange-200',
  CRITICAL: 'bg-rose-100 text-rose-700 border-rose-200',
}

const SEVERITY_DOT_COLORS: Record<string, string> = {
  LOW: 'bg-slate-400',
  MEDIUM: 'bg-amber-500',
  HIGH: 'bg-orange-500',
  CRITICAL: 'bg-rose-500',
}

export function AlertsPanel({ companyId }: { companyId: string }) {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isOpen, setIsOpen] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadAlerts()
    // Poll for new alerts every 30 seconds
    const interval = setInterval(loadAlerts, 30000)
    return () => clearInterval(interval)
  }, [companyId])

  const loadAlerts = async () => {
    try {
      const response = await api.get(`/alerts/company/${companyId}/unread`)
      setAlerts(response.data.alerts)
      setUnreadCount(response.data.count)
    } catch (error) {
      console.error('Failed to load alerts:', error)
    } finally {
      setLoading(false)
    }
  }

  const markAsRead = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/read`)
      setAlerts(alerts.map(a => a.id === alertId ? { ...a, isRead: true } : a))
      setUnreadCount(Math.max(0, unreadCount - 1))
    } catch (error) {
      console.error('Failed to mark alert as read:', error)
    }
  }

  const dismissAlert = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/dismiss`)
      setAlerts(alerts.filter(a => a.id !== alertId))
      setUnreadCount(Math.max(0, unreadCount - 1))
    } catch (error) {
      console.error('Failed to dismiss alert:', error)
    }
  }

  const markAllAsRead = async () => {
    try {
      await api.post(`/alerts/company/${companyId}/read-all`)
      setAlerts(alerts.map(a => ({ ...a, isRead: true })))
      setUnreadCount(0)
    } catch (error) {
      console.error('Failed to mark all as read:', error)
    }
  }

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`
    return date.toLocaleDateString()
  }

  return (
    <div className="relative">
      {/* Bell button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl bg-white/80 border border-slate-200 hover:bg-slate-50 transition-colors"
      >
        <Bell className="w-5 h-5 text-slate-600" />
        {unreadCount > 0 && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-xs font-bold rounded-full flex items-center justify-center"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </motion.span>
        )}
      </motion.button>

      {/* Dropdown */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            />

            {/* Panel */}
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute right-0 mt-2 w-96 max-h-[500px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50"
            >
              {/* Header */}
              <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-5 h-5 text-slate-600" />
                    <h3 className="font-semibold text-slate-900">Alerts</h3>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 text-xs font-medium bg-rose-100 text-rose-700 rounded-full">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  {unreadCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs text-slate-500 hover:text-slate-700"
                      onClick={markAllAsRead}
                    >
                      <Check className="w-3 h-3 mr-1" />
                      Mark all read
                    </Button>
                  )}
                </div>
              </div>

              {/* Alert list */}
              <div className="overflow-y-auto max-h-[400px]">
                {alerts.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">
                    <Bell className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                    <p className="font-medium">All caught up!</p>
                    <p className="text-sm text-slate-400 mt-1">No new alerts</p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {alerts.map((alert) => {
                      const Icon = ALERT_ICONS[alert.type] || Bell
                      return (
                        <motion.div
                          key={alert.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, height: 0 }}
                          className={`p-4 hover:bg-slate-50 transition-colors ${!alert.isRead ? 'bg-blue-50/30' : ''}`}
                        >
                          <div className="flex gap-3">
                            <div className={`p-2 rounded-xl ${SEVERITY_COLORS[alert.severity]}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <h4 className="font-semibold text-sm text-slate-900 line-clamp-1">
                                    {alert.title}
                                  </h4>
                                  {!alert.isRead && (
                                    <span className={`w-2 h-2 rounded-full ${SEVERITY_DOT_COLORS[alert.severity]}`} />
                                  )}
                                </div>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    dismissAlert(alert.id)
                                  }}
                                  className="p-1 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-600"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                              <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                                {alert.message}
                              </p>
                              <div className="flex items-center justify-between mt-2">
                                <span className="text-xs text-slate-400">
                                  {formatDate(alert.createdAt)}
                                </span>
                                {!alert.isRead && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      markAsRead(alert.id)
                                    }}
                                    className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                                  >
                                    Mark as read
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Footer */}
              {alerts.length > 0 && (
                <div className="p-3 border-t border-slate-100 bg-slate-50/50">
                  <a
                    href={`/companies/${companyId}/settings`}
                    className="flex items-center justify-center gap-1 text-sm text-slate-600 hover:text-slate-900"
                  >
                    View all alerts
                    <ChevronRight className="w-4 h-4" />
                  </a>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
