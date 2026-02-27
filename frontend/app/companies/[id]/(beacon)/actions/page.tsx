'use client'

import { useState, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Zap,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Search,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  Eye,
  RotateCcw,
  Sparkles,
  Target,
  BarChart3,
  Bot,
  Lightbulb,
  ClipboardList,
  ArrowRight,
} from 'lucide-react'
import api from '@/lib/api'
import { useBeaconFilters } from '@/stores/beacon-filters'
import { useToast } from '@/hooks/use-toast'
import { SummaryStrip } from '@/components/beacon/summary-strip'
import { FilterBar } from '@/components/beacon/filter-bar'
import { FilterDropdown } from '@/components/beacon/filter-dropdown'
import { RightDrawer } from '@/components/beacon/right-drawer'
import { DrawerSection } from '@/components/beacon/drawer-section'
import { EvidenceBlock } from '@/components/beacon/evidence-block'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { cn } from '@/lib/utils'

// ─── Types ──────────────────────────────────────────────────────────────
interface Action {
  id: string
  companyId: string
  priority: string
  title: string
  reason: string
  impactArea: string
  evidenceType: string
  metadata?: {
    affectedPrompts?: Array<{ id: string; text: string; detail?: string; lostModels?: string[]; lostTo?: string[] }>
    topThreat?: { name: string; promptCount: number; promptIds: string[] }
    models?: string[]
  } | null
  status: string
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

// ─── Constants ──────────────────────────────────────────────────────────
const PRIORITY_OPTIONS = ['All', 'HIGH', 'MEDIUM', 'LOW']
const STATUS_OPTIONS = ['All', 'open', 'completed', 'dismissed']
const IMPACT_AREA_OPTIONS = ['All', 'visibility', 'citations', 'sentiment', 'general']
const EVIDENCE_TYPE_OPTIONS = ['All', 'simulation', 'citation', 'leaderboard', 'manual']

const priorityConfig: Record<string, { label: string; color: string; bg: string; border: string; icon: typeof AlertTriangle }> = {
  HIGH: { label: 'High', color: 'text-red-700', bg: 'bg-red-50', border: 'border-l-red-500', icon: AlertTriangle },
  MEDIUM: { label: 'Medium', color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-l-amber-500', icon: Clock },
  LOW: { label: 'Low', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-l-blue-500', icon: Lightbulb },
}

const impactAreaIcons: Record<string, typeof Eye> = {
  visibility: Eye,
  citations: FileText,
  sentiment: BarChart3,
  general: Target,
}

const statusOptions = [
  { value: 'open', label: 'Open' },
  { value: 'completed', label: 'Completed' },
  { value: 'dismissed', label: 'Dismissed' },
]

// ─── Page ───────────────────────────────────────────────────────────────
export default function BeaconActionsPage() {
  const params = useParams<{ id: string }>()
  const companyId = params.id
  const queryClient = useQueryClient()
  const { timeRange, model } = useBeaconFilters()
  const { showToast } = useToast()

  // Build query params from shared filters
  const filterParams = new URLSearchParams()
  filterParams.set('timeRange', timeRange)
  filterParams.set('model', model)
  const qs = filterParams.toString() ? `?${filterParams}` : ''

  // Filters
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [impactFilter, setImpactFilter] = useState('All')
  const [evidenceFilter, setEvidenceFilter] = useState('All')
  const [search, setSearch] = useState('')

  // Drawer
  const [drawerAction, setDrawerAction] = useState<Action | null>(null)

  // Completed section
  const [completedExpanded, setCompletedExpanded] = useState(false)

  const [generating, setGenerating] = useState(false)

  // ── Queries ─────────────────────────────────────────────────────────
  const actionsQuery = useQuery<{ actions: Action[] }>({
    queryKey: ['beacon', companyId, 'actions', 'all', timeRange, model],
    queryFn: () => api.get(`/beacon/company/${companyId}/actions?status=all${qs ? '&' + filterParams.toString() : ''}`).then(r => r.data),
  })

  // ── Generate actions ────────────────────────────────────────────────
  const generateActions = async () => {
    try {
      setGenerating(true)
      await api.post(`/beacon/company/${companyId}/actions/generate`)
      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'actions'] })
      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'top-action'] })
      showToast('success', 'Actions Generated', 'New action items have been created based on your simulation data.')
    } catch (err: any) {
      showToast('error', 'Generation Failed', err.response?.data?.message || 'Could not generate actions.')
    } finally {
      setGenerating(false)
    }
  }

  // ── Mutations ───────────────────────────────────────────────────────
  const updateStatus = useMutation({
    mutationFn: ({ actionId, status }: { actionId: string; status: string }) =>
      api.patch(`/beacon/company/${companyId}/actions/${actionId}`, { status }).then(r => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'actions'] })
      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'top-action'] })
      showToast('success', 'Action Updated', 'Action status has been updated.')
    },
  })

  // ── Derived data ────────────────────────────────────────────────────
  const allActions = actionsQuery.data?.actions ?? []

  const filteredActions = useMemo(() => {
    return allActions.filter((a) => {
      if (priorityFilter !== 'All' && a.priority !== priorityFilter) return false
      if (statusFilter !== 'All' && a.status !== statusFilter) return false
      if (impactFilter !== 'All' && a.impactArea !== impactFilter) return false
      if (evidenceFilter !== 'All' && a.evidenceType !== evidenceFilter) return false
      if (search) {
        const q = search.toLowerCase()
        if (!a.title.toLowerCase().includes(q) && !a.reason.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [allActions, priorityFilter, statusFilter, impactFilter, evidenceFilter, search])

  const activeActions = filteredActions.filter(a => a.status === 'open').slice(0, 10)
  const completedActions = filteredActions.filter(a => a.status === 'completed')
  const dismissedActions = filteredActions.filter(a => a.status === 'dismissed')

  // Summary stats (from all, not filtered)
  const highPriorityCount = allActions.filter(a => a.priority === 'HIGH' && a.status === 'open').length
  const inProgressCount = allActions.filter(a => a.status === 'open').length
  const recentlyResolved = allActions.filter(a => {
    if (a.status !== 'completed' || !a.completedAt) return false
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
    return new Date(a.completedAt).getTime() > sevenDaysAgo
  }).length

  // Estimated visibility uplift (count of open actions in visibility/citations area)
  const visibilityActions = allActions.filter(a => a.status === 'open' && (a.impactArea === 'visibility' || a.impactArea === 'citations')).length
  const estimatedUplift = `+${Math.min(visibilityActions * 3, 25)}%`

  // ── Copy brief ──────────────────────────────────────────────────────
  function copyBrief(action: Action) {
    const brief = `[${action.priority}] ${action.title}\n\nWhy: ${action.reason}\nImpact Area: ${action.impactArea}\nEvidence: ${action.evidenceType}`
    navigator.clipboard.writeText(brief)
    showToast('success', 'Brief Copied', 'Action brief copied to clipboard.')
  }

  // ── Loading / Empty ─────────────────────────────────────────────────
  if (actionsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Actions</h2>
          <p className="text-sm text-slate-500 mt-1">
            Prioritized recommendations to improve your brand&apos;s AI presence.
          </p>
        </div>
        <LoadingSkeleton variant="kpi" count={4} />
        <LoadingSkeleton variant="card" count={4} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Actions</h2>
          <p className="text-sm text-slate-500 mt-1">
            Prioritized recommendations to improve your brand&apos;s AI presence.
          </p>
        </div>
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={generateActions}
          disabled={generating}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 text-white text-sm font-semibold shadow-lg shadow-slate-900/20 hover:from-slate-800 hover:to-slate-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all"
        >
          {generating ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
              Analyzing…
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate Actions
            </>
          )}
        </motion.button>
      </div>

      {/* ── 1. Summary Strip ──────────────────────────────────────────── */}
      <SummaryStrip
        items={[
          { label: 'High Priority Actions', value: highPriorityCount, icon: <AlertTriangle className="w-4 h-4 text-red-500" />, tooltip: 'The number of open actions marked as high priority based on potential visibility or trust impact.' },
          { label: 'Est. Visibility Uplift', value: estimatedUplift, icon: <TrendingUp className="w-4 h-4 text-emerald-500" />, tooltip: 'A projected improvement range based on the expected impact of completing recommended actions.' },
          { label: 'Actions In Progress', value: inProgressCount, icon: <Clock className="w-4 h-4 text-amber-500" />, tooltip: 'Actions that have been started but not yet completed or dismissed.' },
          { label: 'Recently Resolved', value: recentlyResolved, icon: <CheckCircle2 className="w-4 h-4 text-emerald-500" />, tooltip: 'Actions completed or dismissed within the selected time period.' },
        ]}
      />

      {/* ── 2. Filter Bar ─────────────────────────────────────────────── */}
      <FilterBar>
        <FilterDropdown label="Priority" options={PRIORITY_OPTIONS} value={priorityFilter} onChange={setPriorityFilter} />
        <FilterDropdown label="Status" options={STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
        <FilterDropdown label="Impact Area" options={IMPACT_AREA_OPTIONS} value={impactFilter} onChange={setImpactFilter} />
        <FilterDropdown label="Evidence" options={EVIDENCE_TYPE_OPTIONS} value={evidenceFilter} onChange={setEvidenceFilter} />
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search actions…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-300 transition-colors"
          />
        </div>
      </FilterBar>

      {/* ── 3. Priority Queue ─────────────────────────────────────────── */}
      <section>
        <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-1.5">
          <Zap className="w-4 h-4 text-amber-500" />
          Priority Queue
          <span className="text-xs font-normal text-slate-400 ml-1">
            Top {activeActions.length} active actions
          </span>
        </h3>

        {activeActions.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {activeActions.map((action, i) => (
              <ActionQueueCard
                key={action.id}
                action={action}
                index={i}
                onStatusChange={(status) => updateStatus.mutate({ actionId: action.id, status })}
                onCopyBrief={() => copyBrief(action)}
                onViewEvidence={() => setDrawerAction(action)}
              />
            ))}
          </div>
        ) : (
          <BeaconEmptyState
            icon={<Zap className="w-6 h-6" />}
            title={
              (search || priorityFilter !== 'All' || statusFilter !== 'All' || impactFilter !== 'All' || evidenceFilter !== 'All')
                ? 'No active actions'
                : allActions.length === 0
                  ? 'No actions generated yet'
                  : 'No high-priority actions right now'
            }
            description={
              (search || priorityFilter !== 'All' || statusFilter !== 'All' || impactFilter !== 'All' || evidenceFilter !== 'All')
                ? 'Try adjusting your filters to see more actions.'
                : allActions.length === 0
                  ? 'Click "Generate Actions" to analyze your simulation data and get recommendations.'
                  : 'You are in a strong position.'
            }
            action={
              allActions.length === 0 && !(search || priorityFilter !== 'All' || statusFilter !== 'All' || impactFilter !== 'All' || evidenceFilter !== 'All')
                ? (
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={generateActions}
                    disabled={generating}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 text-white text-sm font-semibold shadow-lg shadow-slate-900/20 hover:from-slate-800 hover:to-slate-700 disabled:opacity-60"
                  >
                    {generating ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white" />
                        Analyzing…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Generate Actions
                      </>
                    )}
                  </motion.button>
                )
                : undefined
            }
            className="py-12"
          />
        )}
      </section>

      {/* ── 4. Completed Actions (collapsed) ──────────────────────────── */}
      {completedActions.length > 0 && (
        <section>
          <button
            onClick={() => setCompletedExpanded(!completedExpanded)}
            className="flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors mb-3"
          >
            {completedExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            Completed Actions
            <span className="text-xs font-normal text-slate-400">({completedActions.length})</span>
          </button>

          <AnimatePresence>
            {completedExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="space-y-2">
                  {completedActions.map((action) => (
                    <CompletedActionRow
                      key={action.id}
                      action={action}
                      onReopen={() => updateStatus.mutate({ actionId: action.id, status: 'open' })}
                    />
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* ── Dismissed Actions (collapsed) ─────────────────────────────── */}
      {dismissedActions.length > 0 && (
        <DismissedSection
          actions={dismissedActions}
          onReopen={(id) => updateStatus.mutate({ actionId: id, status: 'open' })}
        />
      )}

      {/* ── Action Evidence Drawer ────────────────────────────────────── */}
      <RightDrawer
        open={!!drawerAction}
        onClose={() => setDrawerAction(null)}
        title={drawerAction?.title}
        subtitle={drawerAction ? `${priorityConfig[drawerAction.priority]?.label ?? drawerAction.priority} Priority · ${drawerAction.impactArea}` : undefined}
        width="w-[520px]"
      >
        {drawerAction && (
          <ActionDrawerContent
            action={drawerAction}
            onCopyBrief={() => copyBrief(drawerAction)}
            companyId={companyId}
          />
        )}
      </RightDrawer>
    </div>
  )
}

// ─── Action Queue Card ──────────────────────────────────────────────────
function ActionQueueCard({
  action,
  index,
  onStatusChange,
  onCopyBrief,
  onViewEvidence,
}: {
  action: Action
  index: number
  onStatusChange: (status: string) => void
  onCopyBrief: () => void
  onViewEvidence: () => void
}) {
  const config = priorityConfig[action.priority] ?? priorityConfig.MEDIUM
  const PriorityIcon = config.icon
  const ImpactIcon = impactAreaIcons[action.impactArea] ?? Target

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      whileHover={{ y: -2 }}
      className={cn(
        'rounded-xl border border-slate-200/60 bg-white/60 backdrop-blur-xl p-4 border-l-4 transition-shadow hover:shadow-md',
        config.border
      )}
    >
      {/* Header: priority badge + title */}
      <div className="flex items-start gap-3">
        <div className={cn('shrink-0 w-8 h-8 rounded-lg flex items-center justify-center', config.bg)}>
          <PriorityIcon className={cn('w-4 h-4', config.color)} />
        </div>
        <div className="flex-1 min-w-0">
          {/* Priority badge */}
          <div className="flex items-center gap-2 mb-1">
            <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded', config.bg, config.color)}>
              {config.label}
            </span>
          </div>

          {/* Verb-led title */}
          <p className="text-sm font-semibold text-slate-900 leading-snug">{action.title}</p>

          {/* Why this matters */}
          <p className="text-xs text-slate-500 mt-1 line-clamp-2">{action.reason}</p>

          {/* Impact chips */}
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
              <ImpactIcon className="w-2.5 h-2.5" />
              {action.impactArea}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-full">
              <Sparkles className="w-2.5 h-2.5" />
              {action.evidenceType}
            </span>
          </div>

          {/* Action row: status dropdown + buttons */}
          <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
            {/* Status control */}
            <select
              value={action.status}
              onChange={(e) => onStatusChange(e.target.value)}
              className="text-[11px] font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              {statusOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>

            <div className="flex-1" />

            {/* Copy Brief */}
            <button
              onClick={onCopyBrief}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
              title="Copy action brief"
            >
              <Copy className="w-3 h-3" />
              Copy Brief
            </button>

            {/* View Evidence */}
            <button
              onClick={onViewEvidence}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 transition-colors"
            >
              <FileText className="w-3 h-3" />
              View Evidence
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

// ─── Completed Action Row ───────────────────────────────────────────────
function CompletedActionRow({
  action,
  onReopen,
}: {
  action: Action
  onReopen: () => void
}) {
  const completedDate = action.completedAt
    ? new Date(action.completedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  return (
    <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/60 backdrop-blur-xl border border-white/40 hover:bg-white/80 transition-colors">
      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-slate-700 truncate">{action.title}</p>
        <div className="flex items-center gap-2 mt-0.5">
          {completedDate && (
            <span className="text-[10px] text-slate-400">Completed {completedDate}</span>
          )}
          <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
            {action.impactArea}
          </span>
        </div>
      </div>
      <button
        onClick={onReopen}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-blue-600 transition-colors shrink-0"
        title="Reopen action"
      >
        <RotateCcw className="w-3 h-3" />
        Reopen
      </button>
    </div>
  )
}

// ─── Dismissed Section ──────────────────────────────────────────────────
function DismissedSection({
  actions,
  onReopen,
}: {
  actions: Action[]
  onReopen: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-700 transition-colors mb-3"
      >
        {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        Dismissed
        <span className="text-xs font-normal text-slate-400">({actions.length})</span>
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="space-y-2">
              {actions.map((action) => (
                <div
                  key={action.id}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-50/60 border border-slate-100 opacity-60"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-500 truncate line-through">{action.title}</p>
                  </div>
                  <button
                    onClick={() => onReopen(action.id)}
                    className="text-[11px] font-medium text-slate-400 hover:text-blue-600 transition-colors"
                  >
                    Reopen
                  </button>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

// ─── Action Drawer Content ──────────────────────────────────────────────
function ActionDrawerContent({
  action,
  onCopyBrief,
  companyId,
}: {
  action: Action
  onCopyBrief: () => void
  companyId: string
}) {
  const config = priorityConfig[action.priority] ?? priorityConfig.MEDIUM
  const router = useRouter()

  // Fetch real prompt evidence based on action type
  const evidenceQuery = useQuery({
    queryKey: ['beacon', companyId, 'action-evidence', action.id, action.impactArea],
    queryFn: async () => {
      // Determine which bucket to query
      let bucket: string
      if (action.impactArea === 'sentiment') bucket = 'trust'
      else if (action.title.toLowerCase().includes('comparison') || action.title.toLowerCase().includes('losing head')) bucket = 'comparison'
      else bucket = 'discovery'

      const res = await api.get(`/beacon/company/${companyId}/${bucket}`)
      return { data: res.data, bucket }
    },
    staleTime: 60_000,
  })

  // Extract affected prompts — prefer metadata (has model-level accuracy), fallback to re-deriving from evidence
  const affectedPrompts: { id: string; text: string; category: string; detail: string }[] = useMemo(() => {
    const meta = action.metadata
    // If backend stored affected prompts in metadata, use them directly
    if (meta?.affectedPrompts?.length) {
      const isComparison = action.title.toLowerCase().includes('comparison') || action.title.toLowerCase().includes('losing head')
      const isTrust = action.impactArea === 'sentiment'
      const category = isTrust ? 'trust_validation' : isComparison ? 'comparison' : 'discovery'
      return meta.affectedPrompts.map((p: any) => ({
        id: p.id,
        text: p.text,
        category,
        detail: p.detail || (p.lostTo?.length ? `Lost to ${p.lostTo.join(', ')}` : p.lostModels?.length ? `Lost on ${p.lostModels.join(', ')}` : ''),
      }))
    }
    // Fallback: derive from evidence query (for old actions without metadata)
    if (!evidenceQuery.data) return []
    const { data, bucket } = evidenceQuery.data
    const prompts = data?.prompts ?? []

    if (action.impactArea === 'sentiment') {
      return prompts
        .filter((p: any) => p.sentiment === 'negative')
        .map((p: any) => ({ id: p.promptId, text: p.promptText, category: 'trust_validation', detail: `Sentiment: ${p.sentiment}` }))
    } else if (bucket === 'comparison') {
      // Show prompts where we lose on ANY model (not just overall)
      return prompts
        .filter((p: any) => {
          if (p.outcome === 'loss') return true
          // Also include ties/wins that have per-model losses
          const models = p.modelComparisons || []
          return models.some((m: any) => m.outcome === 'loss')
        })
        .map((p: any) => {
          const models = p.modelComparisons || []
          const lostModels = models.filter((m: any) => m.outcome === 'loss').map((m: any) => m.model)
          const detail = p.outcome === 'loss'
            ? `Lost to ${p.topCompetitor || 'competitor'}`
            : `Lost on ${lostModels.join(', ')} (overall: ${p.outcome})`
          return { id: p.promptId, text: p.promptText, category: 'comparison', detail }
        })
    } else {
      return prompts
        .filter((p: any) => p.visibilityRate === 0)
        .map((p: any) => ({ id: p.promptId, text: p.promptText, category: 'discovery', detail: 'Not mentioned' }))
    }
  }, [evidenceQuery.data, action])

  // Extract actual models used — prefer metadata
  const modelsUsed: string[] = useMemo(() => {
    const meta = action.metadata
    if (meta?.models?.length) return meta.models
    if (!evidenceQuery.data) return []
    const prompts = evidenceQuery.data.data?.prompts ?? []
    const models = new Set<string>()
    for (const p of prompts) {
      const comparisons = p.modelComparisons || p.modelResults || p.modelTrustOutputs || []
      for (const m of comparisons) {
        if (m.model) models.add(m.model)
      }
    }
    return Array.from(models)
  }, [evidenceQuery.data, action])

  return (
    <div className="space-y-0">
      {/* Action Summary */}
      <DrawerSection title="Action Summary" subtitle="What to do and why">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className={cn('text-[10px] font-bold uppercase px-1.5 py-0.5 rounded', config.bg, config.color)}>
              {config.label} Priority
            </span>
            <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
              {action.impactArea}
            </span>
          </div>
          <p className="text-sm font-semibold text-slate-900">{action.title}</p>
          <p className="text-sm text-slate-600 leading-relaxed">{action.reason}</p>
        </div>
      </DrawerSection>

      {/* Affected Prompts — real data, clickable */}
      <DrawerSection title={`Affected Prompts (${affectedPrompts.length})`} subtitle="Click to view in Performance">
        {evidenceQuery.isLoading ? (
          <div className="text-xs text-slate-400 animate-pulse">Loading prompt evidence...</div>
        ) : affectedPrompts.length > 0 ? (
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
            {affectedPrompts.map((p, i) => (
              <button
                key={p.id}
                onClick={() => {
                  const tab = p.category === 'comparison' ? 'comparison' : p.category === 'trust_validation' ? 'trust' : 'discovery'
                  router.push(`/companies/${companyId}/performance?tab=${tab}&highlight=${p.id}`)
                }}
                className="w-full flex items-start gap-3 p-3 rounded-xl border border-slate-200/50 bg-white hover:bg-indigo-50/40 hover:border-indigo-200/50 transition-all duration-200 text-left group"
              >
                <span className="shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center justify-center mt-0.5 group-hover:bg-indigo-100 group-hover:text-indigo-600">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-slate-800 group-hover:text-indigo-700 truncate">{p.text}</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{p.detail}</p>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-500 shrink-0 mt-1 transition-colors" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">No specific prompts matched this action.</p>
        )}
      </DrawerSection>

      {/* Model Evidence — real models */}
      <DrawerSection title="Model Evidence" subtitle="AI models where this gap was observed">
        {modelsUsed.length > 0 ? (
          <div className="flex items-center gap-2 flex-wrap">
            {modelsUsed.map((model) => (
              <span key={model} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100/80 px-2.5 py-1 rounded-full border border-slate-200/50">
                <Bot className="w-3 h-3" />
                {model}
              </span>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-400">Loading...</span>
          </div>
        )}
      </DrawerSection>

      {/* Suggested Execution Plan */}
      <DrawerSection title="Suggested Execution Plan" subtitle="Steps to implement this action">
        <div className="space-y-2">
          {generateExecutionSteps(action).map((step, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="shrink-0 w-5 h-5 rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold flex items-center justify-center mt-0.5">
                {i + 1}
              </span>
              <p className="text-xs text-slate-600 leading-relaxed">{step}</p>
            </div>
          ))}
        </div>
      </DrawerSection>

      {/* Copy Brief */}
      <div className="pt-4 border-t border-slate-100">
        <button
          onClick={onCopyBrief}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy Action Brief
        </button>
      </div>
    </div>
  )
}

// ─── Helpers ────────────────────────────────────────────────────────────
function generateExecutionSteps(action: Action): string[] {
  const steps: string[] = []

  if (action.impactArea === 'visibility') {
    steps.push('Audit current content that AI models reference when answering related queries.')
    steps.push('Create or update authoritative content addressing the identified gap.')
    steps.push('Ensure key claims are backed by structured data and citations.')
    steps.push('Re-run simulations to verify improved visibility.')
  } else if (action.impactArea === 'citations') {
    steps.push('Identify high-authority sources currently missing your brand mention.')
    steps.push('Develop outreach strategy for earned media placement.')
    steps.push('Strengthen existing citations with updated information.')
    steps.push('Monitor citation tracking for changes in AI model responses.')
  } else if (action.impactArea === 'sentiment') {
    steps.push('Review AI model responses that reflect negative or neutral sentiment.')
    steps.push('Address specific claims or misconceptions in your public content.')
    steps.push('Amplify positive customer stories and case studies.')
    steps.push('Track sentiment changes across model updates.')
  } else {
    steps.push('Review the evidence supporting this recommendation.')
    steps.push('Assess implementation effort and expected impact.')
    steps.push('Execute the recommended changes.')
    steps.push('Monitor results and iterate as needed.')
  }

  return steps
}
