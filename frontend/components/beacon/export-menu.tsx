'use client'

import { useState, useRef, useEffect } from 'react'
import {
  Download,
  FileText,
  Table2,
  Share2,
  Check,
  Loader2,
  ChevronRight,
  Link2,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/lib/api'

interface ExportMenuProps {
  companyId: string
  timeRange?: string
}

const CSV_OPTIONS = [
  { key: 'performance', label: 'All Data' },
  { key: 'prompts', label: 'Prompts' },
  { key: 'sources', label: 'Sources' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'actions', label: 'Actions' },
] as const

function timeRangeToDays(range: string): number {
  switch (range) {
    case '7': return 7
    case '30': return 30
    case '90': return 90
    case 'latest': return 30
    default: return 30
  }
}

export function ExportMenu({ companyId, timeRange = '30' }: ExportMenuProps) {
  const [open, setOpen] = useState(false)
  const [csvOpen, setCsvOpen] = useState(false)
  const [loading, setLoading] = useState<string | null>(null)
  const [shareModal, setShareModal] = useState(false)
  const [shareUrl, setShareUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const days = timeRangeToDays(timeRange)

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
        setCsvOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  async function handlePdfDownload() {
    setLoading('pdf')
    try {
      const res = await api.get(`/export/${companyId}/pdf?timeRange=${days}`, {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `beacon-report-${days}d.pdf`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch {
      // silently fail
    } finally {
      setLoading(null)
      setOpen(false)
    }
  }

  async function handleCsvDownload(dataType: string) {
    setLoading(`csv-${dataType}`)
    try {
      const res = await api.get(`/export/${companyId}/csv/${dataType}?timeRange=${days}`, {
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = `beacon-${dataType}-${days}d.csv`
      a.click()
      window.URL.revokeObjectURL(url)
    } catch {
      // silently fail
    } finally {
      setLoading(null)
      setOpen(false)
      setCsvOpen(false)
    }
  }

  async function handleShare() {
    setLoading('share')
    try {
      const res = await api.post(`/share/${companyId}`)
      const token = res.data.token
      const baseUrl = window.location.origin
      setShareUrl(`${baseUrl}/share/${token}`)
      setShareModal(true)
    } catch {
      // silently fail
    } finally {
      setLoading(null)
      setOpen(false)
    }
  }

  function handleCopy() {
    if (!shareUrl) return
    navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <>
      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          Export
        </button>

        {open && (
          <div className="absolute right-0 top-full mt-1 w-52 bg-white rounded-xl border border-slate-200 shadow-xl py-1 z-50">
            {/* PDF */}
            <button
              onClick={handlePdfDownload}
              disabled={loading === 'pdf'}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {loading === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-red-500" />
              )}
              Download PDF Report
            </button>

            {/* CSV sub-menu */}
            <div
              className="relative"
              onMouseEnter={() => setCsvOpen(true)}
              onMouseLeave={() => setCsvOpen(false)}
            >
              <button className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors">
                <span className="flex items-center gap-2.5">
                  <Table2 className="w-3.5 h-3.5 text-emerald-500" />
                  Export CSV
                </span>
                <ChevronRight className="w-3 h-3 text-slate-400" />
              </button>

              {csvOpen && (
                <div className="absolute left-full top-0 ml-1 w-40 bg-white rounded-xl border border-slate-200 shadow-xl py-1 z-50">
                  {CSV_OPTIONS.map(opt => (
                    <button
                      key={opt.key}
                      onClick={() => handleCsvDownload(opt.key)}
                      disabled={loading === `csv-${opt.key}`}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                    >
                      {loading === `csv-${opt.key}` ? (
                        <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
                      ) : (
                        <span className="w-3 h-3" />
                      )}
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Divider */}
            <div className="my-1 border-t border-slate-100" />

            {/* Share */}
            <button
              onClick={handleShare}
              disabled={loading === 'share'}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {loading === 'share' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
              ) : (
                <Share2 className="w-3.5 h-3.5 text-blue-500" />
              )}
              Share Dashboard
            </button>
          </div>
        )}
      </div>

      {/* Share modal */}
      {shareModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/30 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 w-[420px] max-w-[90vw]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-blue-500" />
                Share Dashboard
              </h3>
              <button
                onClick={() => { setShareModal(false); setShareUrl(null); setCopied(false) }}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-3">
              Anyone with this link can view a read-only snapshot of your dashboard. The link expires in 7 days.
            </p>

            <div className="flex items-center gap-2">
              <input
                readOnly
                value={shareUrl ?? ''}
                className="flex-1 px-3 py-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg truncate"
              />
              <button
                onClick={handleCopy}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-all',
                  copied
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                )}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : null}
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
