'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Globe,
  MapPin,
  Users,
  UserCircle,
  FileText,
  Calendar,
  Bot,
  RefreshCw,
  Plus,
  Trash2,
  Star,
  ChevronDown,
  ChevronRight,
  Check,
  X,
  Loader2,
  AlertTriangle,
  Sparkles,
  EyeOff,
  Clock,
  Bell,
} from 'lucide-react'
import api from '@/lib/api'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import { ConfirmationModal } from '@/components/beacon/confirmation-modal'
import { InlineWarning } from '@/components/beacon/inline-warning'
import { ProgressBar } from '@/components/beacon/progress-bar'
import { ToggleChips } from '@/components/beacon/toggle-chips'
import { LoadingSkeleton } from '@/components/beacon/loading-skeleton'
import { BeaconEmptyState } from '@/components/beacon/empty-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// ─── Types ──────────────────────────────────────────────────────────────
interface BrandHub {
  about: string
  valueProps: string[]
  productLines: string[]
  targetCustomers: string[]
  competitors: string[]
  keywords: string[]
  brandTerms: { preferred: string[]; banned: string[] }
  topics: { name: string; keywords: string[] }[]
  locationSettings: {
    isLocationBased: boolean
    primaryLocations: string[]
    serviceAreas: string[]
  }
  customerPersonas: { name: string; description: string; painPoints?: string[] }[]
  updatedAt: string
}

interface Competitor {
  id: string
  name: string
  websiteUrl?: string | null
  source: string
  confidenceScore: number
}

interface Persona {
  id: string
  name: string
  description: string | null
  country: string
  isArchived: boolean
}

interface Company {
  id: string
  name: string
  websiteUrl: string
  overview: string | null
  analysisStatus: string
  lastAnalyzedAt: string | null
  prompts: { id: string; promptText: string; category: string | null; starred: boolean; isActive: boolean }[]
}

interface ScheduleSettings {
  scheduleEnabled: boolean
  scheduleFrequency: string
  scheduleTimezone: string
  scheduleNextRunAt: string | null
  scheduleLastRunAt: string | null
  scheduleModels: string[]
}

interface ModelSnapshot {
  label: string
  model: string
  provider: string
  visibilityRate: number
  firstChoiceRate: number
  totalSimulations: number
}

// ─── Constants ──────────────────────────────────────────────────────────
const SECTIONS = [
  { key: 'brand', label: 'Brand Profile', icon: Globe },
  { key: 'market', label: 'Market & Location', icon: MapPin },
  { key: 'competitors', label: 'Competitors', icon: Users },
  { key: 'personas', label: 'Personas', icon: UserCircle },
  { key: 'prompts', label: 'Prompt Library', icon: FileText },
  { key: 'schedule', label: 'Run Schedule', icon: Calendar },
  { key: 'models', label: 'Models & Providers', icon: Bot },
] as const

type SectionKey = (typeof SECTIONS)[number]['key']

const FREQUENCY_OPTIONS = [
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'BIWEEKLY', label: 'Bi-weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
]

const TIMEZONE_OPTIONS = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
]

const SCOPE_OPTIONS = ['Global', 'Regional', 'Local']
const LANGUAGE_OPTIONS = ['English', 'Arabic', 'Spanish', 'French', 'German', 'Chinese', 'Japanese', 'Hindi']

const MODEL_OPTIONS = [
  { value: 'gpt-4.1-2025-04-14', label: 'GPT-4.1', provider: 'OpenAI' },
  { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini', provider: 'OpenAI' },
  { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', provider: 'Google' },
  { value: 'sonar-pro', label: 'Sonar Pro', provider: 'Perplexity' },
]

const SAMPLING_MODES = ['balanced', 'aggressive', 'conservative']

// ─── Shared Components ──────────────────────────────────────────────────
function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => !disabled && onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 items-center rounded-full transition-colors',
        checked ? 'bg-blue-600' : 'bg-slate-200',
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 transform rounded-full bg-white transition-transform',
          checked ? 'translate-x-6' : 'translate-x-1'
        )}
      />
    </button>
  )
}

function SectionCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-2xl bg-white/80 backdrop-blur-sm border border-slate-200/60 shadow-sm p-6', className)}>
      {children}
    </div>
  )
}

function FormActions({ onSave, onCancel, saving }: { onSave: () => void; onCancel: () => void; saving: boolean }) {
  return (
    <div className="flex items-center gap-2 pt-4 border-t border-slate-100 mt-6">
      <Button onClick={onSave} disabled={saving} className="bg-slate-900 text-white hover:bg-slate-800 text-sm font-semibold rounded-lg" size="sm">
        {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}
        Save changes
      </Button>
      <Button onClick={onCancel} variant="ghost" size="sm" className="text-sm font-medium text-slate-500">
        Cancel
      </Button>
    </div>
  )
}

function Collapsible({ label, children, defaultOpen = false }: { label: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border border-slate-100 rounded-xl overflow-hidden mt-4">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
      >
        {label}
        {open ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function addToList(list: string[], setList: (v: string[]) => void, val: string, setVal: (v: string) => void) {
  const trimmed = val.trim()
  if (trimmed && !list.includes(trimmed)) {
    setList([...list, trimmed])
    setVal('')
  }
}

function TagList({
  items,
  onRemove,
  color = 'blue',
}: {
  items: string[]
  onRemove: (i: number) => void
  color?: 'blue' | 'purple' | 'emerald' | 'red'
}) {
  const colors = {
    blue: 'bg-blue-50 text-blue-700 [&_button]:text-blue-400 [&_button:hover]:text-blue-600',
    purple: 'bg-purple-50 text-purple-700 [&_button]:text-purple-400 [&_button:hover]:text-purple-600',
    emerald: 'bg-emerald-50 text-emerald-700 [&_button]:text-emerald-400 [&_button:hover]:text-emerald-600',
    red: 'bg-red-50 text-red-700 [&_button]:text-red-400 [&_button:hover]:text-red-600',
  }
  if (items.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1.5 mb-2">
      {items.map((item, i) => (
        <span key={i} className={cn('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium', colors[color])}>
          {item}
          <button onClick={() => onRemove(i)}><X className="w-3 h-3" /></button>
        </span>
      ))}
    </div>
  )
}

function TagInput({
  value,
  onChange,
  onAdd,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  onAdd: () => void
  placeholder: string
}) {
  return (
    <div className="flex gap-2">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onAdd() } }}
        placeholder={placeholder}
        className="text-sm h-8"
      />
      <Button size="sm" variant="outline" className="h-8 shrink-0" onClick={onAdd}>
        <Plus className="w-3.5 h-3.5" />
      </Button>
    </div>
  )
}

// ─── Page ───────────────────────────────────────────────────────────────
export default function BeaconSettingsPage() {
  const params = useParams<{ id: string }>()
  const companyId = params.id
  const queryClient = useQueryClient()
  const [activeSection, setActiveSection] = useState<SectionKey>('brand')

  const companyQ = useQuery<{ company: Company }>({
    queryKey: ['company', companyId],
    queryFn: () => api.get(`/companies/${companyId}`).then(r => r.data),
  })

  const brandHubQ = useQuery<BrandHub>({
    queryKey: ['brand-hub', companyId],
    queryFn: () => api.get(`/companies/${companyId}/brand-hub`).then(r => r.data),
  })

  const competitorsQ = useQuery<{ competitors: Competitor[] }>({
    queryKey: ['competitors', companyId],
    queryFn: () => api.get(`/companies/${companyId}/competitors`).then(r => r.data),
  })

  const personasQ = useQuery<{ personas: Persona[] }>({
    queryKey: ['personas', companyId],
    queryFn: () => api.get(`/companies/${companyId}/personas`).then(r => r.data),
  })

  const scheduleQ = useQuery<ScheduleSettings>({
    queryKey: ['schedule', companyId],
    queryFn: () => api.get(`/scheduler/company/${companyId}`).then(r => r.data),
  })

  const modelsQ = useQuery<{ models: ModelSnapshot[] }>({
    queryKey: ['beacon', companyId, 'model-snapshot'],
    queryFn: () => api.get(`/beacon/company/${companyId}/model-snapshot`).then(r => r.data),
  })

  if (companyQ.isLoading || brandHubQ.isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Settings</h2>
          <p className="text-sm text-slate-500 mt-1">Configure your Beacon monitoring preferences.</p>
        </div>
        <div className="flex gap-6">
          <div className="w-48 shrink-0 space-y-1">
            <LoadingSkeleton variant="row" count={7} />
          </div>
          <div className="flex-1">
            <LoadingSkeleton variant="card" count={1} className="grid-cols-1" />
            <div className="mt-4">
              <LoadingSkeleton variant="text" count={3} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Settings</h2>
        <p className="text-sm text-slate-500 mt-1">Configure your Beacon monitoring preferences and brand profile.</p>
      </div>

      <div className="flex gap-6">
        {/* Side Nav */}
        <nav className="w-48 shrink-0 sticky top-24 self-start space-y-0.5">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              onClick={() => setActiveSection(s.key)}
              className={cn(
                'flex items-center gap-2 w-full px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left',
                activeSection === s.key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <s.icon className={cn('w-4 h-4 shrink-0', activeSection === s.key ? 'text-white' : 'text-slate-400')} />
              {s.label}
            </button>
          ))}
        </nav>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSection}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15 }}
            >
              {activeSection === 'brand' && <BrandProfileSection companyId={companyId} company={companyQ.data?.company} brandHub={brandHubQ.data} queryClient={queryClient} />}
              {activeSection === 'market' && <MarketLocationSection companyId={companyId} brandHub={brandHubQ.data} queryClient={queryClient} />}
              {activeSection === 'competitors' && <CompetitorsSection companyId={companyId} competitors={competitorsQ.data?.competitors ?? []} queryClient={queryClient} />}
              {activeSection === 'personas' && <PersonasSection companyId={companyId} personas={personasQ.data?.personas ?? []} queryClient={queryClient} />}
              {activeSection === 'prompts' && <PromptLibrarySection companyId={companyId} company={companyQ.data?.company} queryClient={queryClient} />}
              {activeSection === 'schedule' && <RunScheduleSection companyId={companyId} schedule={scheduleQ.data} queryClient={queryClient} />}
              {activeSection === 'models' && <ModelsProvidersSection companyId={companyId} models={modelsQ.data?.models ?? []} schedule={scheduleQ.data} queryClient={queryClient} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G1. Brand Profile
// ═══════════════════════════════════════════════════════════════════════════
function BrandProfileSection({
  companyId,
  company,
  brandHub,
  queryClient,
}: {
  companyId: string
  company?: Company
  brandHub?: BrandHub
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const { showToast } = useToast()
  const [about, setAbout] = useState(brandHub?.about ?? '')
  const [valueProps, setValueProps] = useState<string[]>(brandHub?.valueProps ?? [])
  const [productLines, setProductLines] = useState<string[]>(brandHub?.productLines ?? [])
  const [preferredTerms, setPreferredTerms] = useState<string[]>(brandHub?.brandTerms?.preferred ?? [])
  const [bannedTerms, setBannedTerms] = useState<string[]>(brandHub?.brandTerms?.banned ?? [])
  const [newValueProp, setNewValueProp] = useState('')
  const [newProduct, setNewProduct] = useState('')
  const [newPreferred, setNewPreferred] = useState('')
  const [newBanned, setNewBanned] = useState('')
  const [saving, setSaving] = useState(false)
  const [recrawling, setRecrawling] = useState(false)

  const dirty =
    about !== (brandHub?.about ?? '') ||
    JSON.stringify(valueProps) !== JSON.stringify(brandHub?.valueProps ?? []) ||
    JSON.stringify(productLines) !== JSON.stringify(brandHub?.productLines ?? []) ||
    JSON.stringify(preferredTerms) !== JSON.stringify(brandHub?.brandTerms?.preferred ?? []) ||
    JSON.stringify(bannedTerms) !== JSON.stringify(brandHub?.brandTerms?.banned ?? [])

  const reset = () => {
    setAbout(brandHub?.about ?? '')
    setValueProps(brandHub?.valueProps ?? [])
    setProductLines(brandHub?.productLines ?? [])
    setPreferredTerms(brandHub?.brandTerms?.preferred ?? [])
    setBannedTerms(brandHub?.brandTerms?.banned ?? [])
  }

  const save = async () => {
    setSaving(true)
    try {
      await api.put(`/companies/${companyId}/brand-hub`, {
        about,
        valueProps,
        productLines,
        brandTerms: { preferred: preferredTerms, banned: bannedTerms },
      })
      queryClient.invalidateQueries({ queryKey: ['brand-hub', companyId] })
      showToast('success', 'Changes Saved', 'Brand profile has been updated.')
    } catch (e) {
      console.error('Save failed:', e)
    } finally {
      setSaving(false)
    }
  }

  const reCrawl = async () => {
    setRecrawling(true)
    try {
      await api.post(`/companies`, { websiteUrl: company?.websiteUrl, name: company?.name })
      queryClient.invalidateQueries({ queryKey: ['company', companyId] })
    } catch (e) {
      console.error('Re-crawl failed:', e)
    } finally {
      setRecrawling(false)
    }
  }

  const crawlStatus = company?.analysisStatus ?? 'UNKNOWN'
  const lastCrawl = company?.lastAnalyzedAt ? new Date(company.lastAnalyzedAt).toLocaleString() : 'Never'

  return (
    <SectionCard>
      <h3 className="text-lg font-bold text-slate-900 mb-1">Brand Profile</h3>
      <p className="text-sm text-slate-500 mb-6">Your brand identity and AI summary fields used for prompt generation.</p>

      {/* Website + Crawl Status */}
      <div className="mb-6">
        <Label className="text-sm font-medium text-slate-700 mb-1.5 block">Website URL</Label>
        <div className="flex items-center gap-3">
          <div className="flex-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700 truncate">
            {company?.websiteUrl ?? '—'}
          </div>
          <Button onClick={reCrawl} disabled={recrawling} variant="outline" size="sm" className="shrink-0 text-xs">
            {recrawling ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
            Re-crawl
          </Button>
        </div>
        <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
          <span className="flex items-center gap-1">
            Status:{' '}
            <span className={cn('font-semibold', crawlStatus === 'COMPLETED' ? 'text-emerald-600' : crawlStatus === 'PROCESSING' ? 'text-blue-600' : 'text-amber-600')}>
              {crawlStatus}
            </span>
          </span>
          <span>Last crawl: {lastCrawl}</span>
        </div>
      </div>

      {/* Brand Summary */}
      <div className="space-y-4">
        <div>
          <Label className="text-sm font-medium text-slate-700 mb-1.5 block">Brand Summary</Label>
          <textarea
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 resize-none"
            placeholder="AI-generated summary of your brand..."
          />
        </div>

        {/* Value Props */}
        <div>
          <Label className="text-sm font-medium text-slate-700 mb-1.5 block">Value Propositions</Label>
          <TagList items={valueProps} onRemove={(i) => setValueProps(valueProps.filter((_, idx) => idx !== i))} color="blue" />
          <TagInput value={newValueProp} onChange={setNewValueProp} onAdd={() => addToList(valueProps, setValueProps, newValueProp, setNewValueProp)} placeholder="Add value proposition" />
        </div>

        {/* Product Lines */}
        <div>
          <Label className="text-sm font-medium text-slate-700 mb-1.5 block">Product Lines</Label>
          <TagList items={productLines} onRemove={(i) => setProductLines(productLines.filter((_, idx) => idx !== i))} color="purple" />
          <TagInput value={newProduct} onChange={setNewProduct} onAdd={() => addToList(productLines, setProductLines, newProduct, setNewProduct)} placeholder="Add product line" />
        </div>
      </div>

      {/* Brand Terms */}
      <Collapsible label="Brand Terms & Exclusions">
        <div className="space-y-4">
          <div>
            <Label className="text-xs font-medium text-slate-600 mb-1.5 block">Preferred Terms</Label>
            <TagList items={preferredTerms} onRemove={(i) => setPreferredTerms(preferredTerms.filter((_, idx) => idx !== i))} color="emerald" />
            <TagInput value={newPreferred} onChange={setNewPreferred} onAdd={() => addToList(preferredTerms, setPreferredTerms, newPreferred, setNewPreferred)} placeholder="Add preferred term" />
          </div>
          <div>
            <Label className="text-xs font-medium text-slate-600 mb-1.5 block">Excluded / Banned Terms</Label>
            <TagList items={bannedTerms} onRemove={(i) => setBannedTerms(bannedTerms.filter((_, idx) => idx !== i))} color="red" />
            <TagInput value={newBanned} onChange={setNewBanned} onAdd={() => addToList(bannedTerms, setBannedTerms, newBanned, setNewBanned)} placeholder="Add excluded term" />
          </div>
        </div>
      </Collapsible>

      {dirty && <FormActions onSave={save} onCancel={reset} saving={saving} />}
    </SectionCard>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G2. Market & Location
// ═══════════════════════════════════════════════════════════════════════════
function MarketLocationSection({
  companyId,
  brandHub,
  queryClient,
}: {
  companyId: string
  brandHub?: BrandHub
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const { showToast } = useToast()
  const loc = brandHub?.locationSettings
  const [scope, setScope] = useState(loc?.isLocationBased ? 'Local' : 'Global')
  const [country, setCountry] = useState(loc?.serviceAreas?.[0] ?? '')
  const [city, setCity] = useState(loc?.primaryLocations?.join(', ') ?? '')
  const [language, setLanguage] = useState('English')
  const [saving, setSaving] = useState(false)
  const [showWarning, setShowWarning] = useState(false)

  const originalScope = loc?.isLocationBased ? 'Local' : 'Global'
  const dirty = scope !== originalScope || country !== (loc?.serviceAreas?.[0] ?? '') || city !== (loc?.primaryLocations?.join(', ') ?? '')

  const save = async () => {
    setSaving(true)
    try {
      await api.put(`/companies/${companyId}/brand-hub`, {
        locationSettings: {
          isLocationBased: scope !== 'Global',
          primaryLocations: city.split(',').map(s => s.trim()).filter(Boolean),
          serviceAreas: country ? [country] : [],
        },
      })
      queryClient.invalidateQueries({ queryKey: ['brand-hub', companyId] })
      showToast('success', 'Changes Saved', 'Market & location settings updated.')
      setShowWarning(true)
    } catch (e) {
      console.error('Save failed:', e)
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    setScope(originalScope)
    setCountry(loc?.serviceAreas?.[0] ?? '')
    setCity(loc?.primaryLocations?.join(', ') ?? '')
    setShowWarning(false)
  }

  return (
    <SectionCard>
      <h3 className="text-lg font-bold text-slate-900 mb-1">Market & Location</h3>
      <p className="text-sm text-slate-500 mb-6">Define the geographic and market scope for your AI visibility tracking.</p>

      <div className="space-y-4">
        <div>
          <Label className="text-sm font-medium text-slate-700 mb-2 block">Market Scope</Label>
          <ToggleChips options={SCOPE_OPTIONS} selected={[scope]} onChange={(v) => setScope(v[0] || 'Global')} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-sm font-medium text-slate-700 mb-1.5 block">Country / Region</Label>
            <Input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="e.g. UAE, United States" className="text-sm" />
          </div>
          <div>
            <Label className="text-sm font-medium text-slate-700 mb-1.5 block">City / Area</Label>
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Dubai, Dubai Marina" className="text-sm" />
          </div>
        </div>

        <div>
          <Label className="text-sm font-medium text-slate-700 mb-2 block">Primary Language</Label>
          <ToggleChips options={LANGUAGE_OPTIONS} selected={[language]} onChange={(v) => setLanguage(v[0] || 'English')} />
        </div>

        {showWarning && (
          <InlineWarning message="This change may affect trend comparability. Historical data was collected with previous settings." />
        )}
      </div>

      {dirty && <FormActions onSave={save} onCancel={reset} saving={saving} />}
    </SectionCard>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G3. Competitors
// ═══════════════════════════════════════════════════════════════════════════
function CompetitorsSection({
  companyId,
  competitors,
  queryClient,
}: {
  companyId: string
  competitors: Competitor[]
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [deleteModal, setDeleteModal] = useState<string | null>(null)

  const addCompetitor = async () => {
    if (!newName.trim()) return
    setAdding(true)
    try {
      await api.post(`/companies/${companyId}/competitors`, {
        name: newName.trim(),
        ...(newUrl.trim() ? { websiteUrl: newUrl.trim() } : {}),
      })
      setNewName('')
      setNewUrl('')
      queryClient.invalidateQueries({ queryKey: ['competitors', companyId] })
    } catch (e) {
      console.error('Add failed:', e)
    } finally {
      setAdding(false)
    }
  }

  const removeCompetitor = async (id: string) => {
    try {
      await api.delete(`/companies/${companyId}/competitors/${id}`)
      queryClient.invalidateQueries({ queryKey: ['competitors', companyId] })
    } catch (e) {
      console.error('Delete failed:', e)
    }
    setDeleteModal(null)
  }

  const refreshAI = async () => {
    setRefreshing(true)
    try {
      await api.post(`/companies/${companyId}/competitors/refresh`)
      queryClient.invalidateQueries({ queryKey: ['competitors', companyId] })
    } catch (e) {
      console.error('Refresh failed:', e)
    } finally {
      setRefreshing(false)
    }
  }

  const manualComps = competitors.filter(c => c.source === 'MANUAL')
  const aiComps = competitors.filter(c => c.source !== 'MANUAL')

  return (
    <>
      <SectionCard>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">Competitors</h3>
            <p className="text-sm text-slate-500">Manage competitors to track in AI responses.</p>
          </div>
          <Button onClick={refreshAI} disabled={refreshing} variant="outline" size="sm" className="text-xs">
            {refreshing ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 mr-1.5" />}
            Discover with AI
          </Button>
        </div>

        {/* Manual competitors */}
        <div className="mb-6">
          <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">Manual ({manualComps.length})</Label>
          {manualComps.length > 0 ? (
            <div className="space-y-1.5">
              {manualComps.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-medium text-slate-800">{c.name}</span>
                    {c.websiteUrl && <span className="text-xs text-slate-400 truncate max-w-[200px]">{c.websiteUrl}</span>}
                  </div>
                  <button onClick={() => setDeleteModal(c.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-3">No manual competitors added yet.</p>
          )}
        </div>

        {/* Add form */}
        <div className="flex gap-2 mb-6">
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCompetitor()} placeholder="Competitor name" className="text-sm h-9" />
          <Input value={newUrl} onChange={(e) => setNewUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCompetitor()} placeholder="Website URL (optional)" className="text-sm h-9" />
          <Button onClick={addCompetitor} disabled={adding || !newName.trim()} size="sm" className="h-9 shrink-0 bg-slate-900 text-white hover:bg-slate-800">
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          </Button>
        </div>

        {/* AI-discovered */}
        {aiComps.length > 0 && (
          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">AI-Discovered ({aiComps.length})</Label>
            <div className="space-y-1.5">
              {aiComps.map((c) => (
                <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50/50 border border-amber-100">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-sm font-medium text-slate-800">{c.name}</span>
                    <span className="text-[10px] font-medium text-amber-600 bg-amber-100 px-1.5 py-0.5 rounded">
                      {(c.confidenceScore * 100).toFixed(0)}% match
                    </span>
                  </div>
                  <button onClick={() => setDeleteModal(c.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      <ConfirmationModal
        open={!!deleteModal}
        onClose={() => setDeleteModal(null)}
        onConfirm={() => deleteModal && removeCompetitor(deleteModal)}
        title="Remove competitor"
        description="This competitor will no longer be tracked in AI responses. This action cannot be undone."
        confirmLabel="Remove"
        variant="danger"
      />
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G4. Personas
// ═══════════════════════════════════════════════════════════════════════════
function PersonasSection({
  companyId,
  personas,
  queryClient,
}: {
  companyId: string
  personas: Persona[]
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [adding, setAdding] = useState(false)
  const [showForm, setShowForm] = useState(false)

  const activePersonas = personas.filter(p => !p.isArchived)
  const archivedPersonas = personas.filter(p => p.isArchived)

  const addPersona = async () => {
    if (!newName.trim()) return
    setAdding(true)
    try {
      await api.post(`/companies/${companyId}/personas`, {
        name: newName.trim(),
        description: newDesc.trim() || undefined,
      })
      setNewName('')
      setNewDesc('')
      setShowForm(false)
      queryClient.invalidateQueries({ queryKey: ['personas', companyId] })
    } catch (e) {
      console.error('Add failed:', e)
    } finally {
      setAdding(false)
    }
  }

  const toggleArchive = async (persona: Persona) => {
    try {
      await api.put(`/companies/${companyId}/personas/${persona.id}`, { isArchived: !persona.isArchived })
      queryClient.invalidateQueries({ queryKey: ['personas', companyId] })
    } catch (e) {
      console.error('Toggle failed:', e)
    }
  }

  const deletePersona = async (id: string) => {
    try {
      await api.delete(`/companies/${companyId}/personas/${id}`)
      queryClient.invalidateQueries({ queryKey: ['personas', companyId] })
    } catch (e) {
      console.error('Delete failed:', e)
    }
  }

  return (
    <SectionCard>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-900 mb-1">Personas</h3>
          <p className="text-sm text-slate-500">AI-generated customer personas used for prompt targeting.</p>
        </div>
        <Button onClick={() => setShowForm(!showForm)} variant="outline" size="sm" className="text-xs">
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          Add persona
        </Button>
      </div>

      {/* Add custom persona form */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden mb-4">
            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-100 space-y-3">
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Persona name (e.g. Budget-Conscious Shopper)" className="text-sm bg-white" />
              <textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description (optional)"
                rows={2}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 resize-none"
              />
              <div className="flex gap-2">
                <Button onClick={addPersona} disabled={adding || !newName.trim()} size="sm" className="bg-slate-900 text-white hover:bg-slate-800 text-xs">
                  {adding ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1" />}
                  Create
                </Button>
                <Button onClick={() => setShowForm(false)} variant="ghost" size="sm" className="text-xs text-slate-500">Cancel</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active persona cards */}
      {activePersonas.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          {activePersonas.map((p) => (
            <div key={p.id} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <UserCircle className="w-5 h-5 text-slate-400" />
                  <span className="text-sm font-semibold text-slate-800">{p.name}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => toggleArchive(p)} title="Exclude persona" className="p-1 rounded text-slate-400 hover:text-amber-500 hover:bg-amber-50 transition-colors">
                    <EyeOff className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => deletePersona(p.id)} className="p-1 rounded text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {p.description && <p className="text-xs text-slate-500 line-clamp-2">{p.description}</p>}
              {p.country && p.country !== 'all' && (
                <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{p.country}</span>
              )}
            </div>
          ))}
        </div>
      ) : (
        <BeaconEmptyState
          icon={<UserCircle className="w-5 h-5" />}
          title="No custom personas added yet"
          description="Auto-generated personas are active."
          className="py-10 mb-4"
        />
      )}

      {/* Archived */}
      {archivedPersonas.length > 0 && (
        <Collapsible label={`Excluded Personas (${archivedPersonas.length})`}>
          <div className="space-y-1.5">
            {archivedPersonas.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50/50 border border-slate-100 opacity-60">
                <span className="text-sm text-slate-600">{p.name}</span>
                <button onClick={() => toggleArchive(p)} className="text-xs text-blue-600 hover:text-blue-700 font-medium">
                  Re-include
                </button>
              </div>
            ))}
          </div>
        </Collapsible>
      )}
    </SectionCard>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G5. Prompt Library
// ═══════════════════════════════════════════════════════════════════════════
function PromptLibrarySection({
  companyId,
  company,
  queryClient,
}: {
  companyId: string
  company?: Company
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const { showToast } = useToast()
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const [regenerating, setRegenerating] = useState(false)

  const prompts = company?.prompts ?? []
  const activePrompts = prompts.filter(p => p.isActive)
  const starredPrompts = prompts.filter(p => p.starred)

  const buckets: Record<string, number> = {}
  for (const p of activePrompts) {
    const cat = p.category || 'uncategorized'
    buckets[cat] = (buckets[cat] || 0) + 1
  }

  const planLimit = 200
  const selectedCount = activePrompts.length

  const toggleStar = async (promptId: string, starred: boolean) => {
    try {
      await api.patch(`/beacon/prompts/${promptId}/star`, { starred: !starred })
      queryClient.invalidateQueries({ queryKey: ['company', companyId] })
      showToast('success', starred ? 'Prompt Unstarred' : 'Prompt Starred', starred ? 'Prompt removed from starred list.' : 'Prompt added to starred list.')
    } catch (e) {
      console.error('Star toggle failed:', e)
    }
  }

  const regeneratePrompts = async () => {
    setRegenerating(true)
    setConfirmRegenerate(false)
    try {
      await api.post(`/companies/${companyId}/finalize-onboarding`, { personas: [] })
      queryClient.invalidateQueries({ queryKey: ['company', companyId] })
    } catch (e) {
      console.error('Regenerate failed:', e)
    } finally {
      setRegenerating(false)
    }
  }

  return (
    <>
      <SectionCard>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">Prompt Library</h3>
            <p className="text-sm text-slate-500">Manage prompts used for AI visibility simulations.</p>
          </div>
          <Button onClick={() => setConfirmRegenerate(true)} disabled={regenerating} variant="outline" size="sm" className="text-xs">
            {regenerating ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 mr-1.5" />}
            Regenerate
          </Button>
        </div>

        {/* Usage bar */}
        <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-700">Prompt Usage</span>
            <span className="text-xs font-semibold text-slate-600">{selectedCount} / {planLimit} prompts</span>
          </div>
          <ProgressBar
            value={selectedCount}
            max={planLimit}
            showPercent={false}
            color={selectedCount > planLimit * 0.9 ? 'bg-amber-500' : 'bg-blue-500'}
            size="md"
          />
        </div>

        {/* Counts by bucket */}
        {Object.keys(buckets).length > 0 && (
          <div className="mb-6">
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">By Category</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(buckets).map(([cat, count]) => (
                <div key={cat} className="px-3 py-2 rounded-lg bg-white border border-slate-100 flex items-center justify-between">
                  <span className="text-sm text-slate-700 capitalize">{cat.replace('_', ' ')}</span>
                  <span className="text-sm font-bold text-slate-900">{count}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Starred prompts */}
        <div>
          <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">Starred ({starredPrompts.length})</Label>
          {starredPrompts.length > 0 ? (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {starredPrompts.slice(0, 20).map((p) => (
                <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-amber-50/50 border border-amber-100">
                  <span className="text-sm text-slate-700 truncate mr-3">{p.promptText}</span>
                  <button onClick={() => toggleStar(p.id, p.starred)} className="p-1 shrink-0">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-3">Add custom prompts to track brand-specific searches.</p>
          )}
        </div>

        {/* All active prompts */}
        <Collapsible label={`All Active Prompts (${activePrompts.length})`}>
          <div className="space-y-1 max-h-80 overflow-y-auto">
            {activePrompts.slice(0, 50).map((p) => (
              <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm text-slate-700 truncate">{p.promptText}</span>
                  {p.category && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-500 shrink-0">{p.category}</span>
                  )}
                </div>
                <button onClick={() => toggleStar(p.id, p.starred)} className="p-1 shrink-0">
                  <Star className={cn('w-3.5 h-3.5', p.starred ? 'text-amber-400 fill-amber-400' : 'text-slate-300')} />
                </button>
              </div>
            ))}
            {activePrompts.length > 50 && (
              <p className="text-xs text-slate-400 text-center py-2">+{activePrompts.length - 50} more</p>
            )}
          </div>
        </Collapsible>
      </SectionCard>

      <ConfirmationModal
        open={confirmRegenerate}
        onClose={() => setConfirmRegenerate(false)}
        onConfirm={regeneratePrompts}
        title="Regenerate all prompts?"
        description="This will replace your current prompt library with freshly generated prompts based on your brand profile and personas. Existing simulation data will be preserved."
        confirmLabel="Regenerate"
        variant="danger"
        icon={<RefreshCw className="w-5 h-5" />}
      />
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G6. Run Schedule
// ═══════════════════════════════════════════════════════════════════════════
function RunScheduleSection({
  companyId,
  schedule,
  queryClient,
}: {
  companyId: string
  schedule?: ScheduleSettings
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const { showToast } = useToast()
  const [enabled, setEnabled] = useState(schedule?.scheduleEnabled ?? false)
  const [frequency, setFrequency] = useState(schedule?.scheduleFrequency ?? 'WEEKLY')
  const [timezone, setTimezone] = useState(schedule?.scheduleTimezone ?? 'UTC')
  const [models, setModels] = useState<string[]>(schedule?.scheduleModels ?? ['gpt-4.1-2025-04-14'])
  const [notifyOnComplete, setNotifyOnComplete] = useState(true)
  const [notifyOnFailure, setNotifyOnFailure] = useState(true)
  const [saving, setSaving] = useState(false)

  const dirty =
    enabled !== (schedule?.scheduleEnabled ?? false) ||
    frequency !== (schedule?.scheduleFrequency ?? 'WEEKLY') ||
    JSON.stringify(models) !== JSON.stringify(schedule?.scheduleModels ?? ['gpt-4.1-2025-04-14'])

  const save = async () => {
    setSaving(true)
    try {
      await api.put(`/scheduler/company/${companyId}`, { enabled, frequency, models })
      queryClient.invalidateQueries({ queryKey: ['schedule', companyId] })
      showToast('success', 'Changes Saved', 'Schedule settings updated.')
    } catch (e) {
      console.error('Save failed:', e)
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    setEnabled(schedule?.scheduleEnabled ?? false)
    setFrequency(schedule?.scheduleFrequency ?? 'WEEKLY')
    setModels(schedule?.scheduleModels ?? ['gpt-4.1-2025-04-14'])
  }

  const toggleModel = (model: string) => {
    setModels(prev => prev.includes(model) ? prev.filter(m => m !== model) : [...prev, model])
  }

  const nextRun = schedule?.scheduleNextRunAt ? new Date(schedule.scheduleNextRunAt).toLocaleString() : null
  const lastRun = schedule?.scheduleLastRunAt ? new Date(schedule.scheduleLastRunAt).toLocaleString() : null

  return (
    <SectionCard>
      <h3 className="text-lg font-bold text-slate-900 mb-1">Run Schedule</h3>
      <p className="text-sm text-slate-500 mb-6">Configure automated simulation runs.</p>

      <div className="space-y-6">
        {/* Auto-run toggle */}
        <div className="flex items-center justify-between">
          <div>
            <Label className="text-sm font-medium text-slate-700">Auto-Run</Label>
            <p className="text-xs text-slate-500">Automatically run simulations on a schedule</p>
          </div>
          <Toggle checked={enabled} onChange={setEnabled} />
        </div>

        {enabled && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-4 pt-4 border-t border-slate-100">
            {/* Frequency */}
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">Frequency</Label>
              <div className="grid grid-cols-4 gap-2">
                {FREQUENCY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setFrequency(opt.value)}
                    className={cn(
                      'px-3 py-2 rounded-lg border-2 text-sm font-medium transition-all text-center',
                      frequency === opt.value ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 hover:border-slate-300 text-slate-600'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Timezone */}
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-1.5 block">Timezone</Label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {TIMEZONE_OPTIONS.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
              </select>
            </div>

            {/* Model selection */}
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">Models for Scheduled Runs</Label>
              <div className="grid grid-cols-2 gap-2">
                {MODEL_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => toggleModel(opt.value)}
                    className={cn(
                      'flex items-center justify-between px-3 py-2.5 rounded-lg border-2 text-left transition-all',
                      models.includes(opt.value) ? 'border-blue-500 bg-blue-50' : 'border-slate-200 hover:border-slate-300'
                    )}
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-800">{opt.label}</div>
                      <div className="text-[10px] text-slate-500">{opt.provider}</div>
                    </div>
                    {models.includes(opt.value) && <Check className="w-4 h-4 text-blue-500" />}
                  </button>
                ))}
              </div>
            </div>

            {/* Schedule info */}
            {(nextRun || lastRun) && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100 space-y-1.5">
                {nextRun && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Next run: <span className="font-semibold text-slate-800">{nextRun}</span>
                  </div>
                )}
                {lastRun && (
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Last run: <span className="font-semibold text-slate-800">{lastRun}</span>
                  </div>
                )}
              </div>
            )}

            {/* Notifications */}
            <Collapsible label="Notification Preferences">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-slate-400" />
                    <span className="text-sm text-slate-700">Notify on completion</span>
                  </div>
                  <Toggle checked={notifyOnComplete} onChange={setNotifyOnComplete} />
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-slate-400" />
                    <span className="text-sm text-slate-700">Notify on failure</span>
                  </div>
                  <Toggle checked={notifyOnFailure} onChange={setNotifyOnFailure} />
                </div>
              </div>
            </Collapsible>
          </motion.div>
        )}
      </div>

      {dirty && <FormActions onSave={save} onCancel={reset} saving={saving} />}
    </SectionCard>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// G7. Models & Providers
// ═══════════════════════════════════════════════════════════════════════════
function ModelsProvidersSection({
  companyId,
  models,
  schedule,
  queryClient,
}: {
  companyId: string
  models: ModelSnapshot[]
  schedule?: ScheduleSettings
  queryClient: ReturnType<typeof useQueryClient>
}) {
  const { showToast } = useToast()
  const [enabledModels, setEnabledModels] = useState<string[]>(schedule?.scheduleModels ?? ['gpt-4.1-2025-04-14'])
  const [samplingMode, setSamplingMode] = useState('balanced')
  const [saving, setSaving] = useState(false)

  const toggleModel = (model: string) => {
    setEnabledModels(prev => prev.includes(model) ? prev.filter(m => m !== model) : [...prev, model])
  }

  const dirty = JSON.stringify(enabledModels) !== JSON.stringify(schedule?.scheduleModels ?? ['gpt-4.1-2025-04-14'])

  const save = async () => {
    setSaving(true)
    try {
      await api.put(`/scheduler/company/${companyId}`, {
        enabled: schedule?.scheduleEnabled ?? false,
        frequency: schedule?.scheduleFrequency ?? 'WEEKLY',
        models: enabledModels,
      })
      queryClient.invalidateQueries({ queryKey: ['schedule', companyId] })
      queryClient.invalidateQueries({ queryKey: ['beacon', companyId, 'model-snapshot'] })
      showToast('success', 'Changes Saved', 'Model configuration updated.')
    } catch (e) {
      console.error('Save failed:', e)
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    setEnabledModels(schedule?.scheduleModels ?? ['gpt-4.1-2025-04-14'])
  }

  return (
    <SectionCard>
      <h3 className="text-lg font-bold text-slate-900 mb-1">Models & Providers</h3>
      <p className="text-sm text-slate-500 mb-6">Configure which AI models to use and monitor their status.</p>

      {/* Model toggles */}
      <div className="space-y-2 mb-6">
        {MODEL_OPTIONS.map((opt) => {
          const snapshot = models.find(m => m.model === opt.value)
          const isEnabled = enabledModels.includes(opt.value)
          return (
            <div
              key={opt.value}
              className={cn(
                'flex items-center justify-between p-4 rounded-xl border-2 transition-all',
                isEnabled ? 'border-blue-200 bg-blue-50/50' : 'border-slate-100 bg-white'
              )}
            >
              <div className="flex items-center gap-3">
                <div className={cn('w-2 h-2 rounded-full', snapshot ? 'bg-emerald-500' : 'bg-slate-300')} />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{opt.label}</span>
                    <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{opt.provider}</span>
                  </div>
                  {snapshot ? (
                    <div className="flex items-center gap-3 mt-0.5">
                      <span className="text-xs text-slate-500">Visibility: <span className="font-semibold text-slate-700">{snapshot.visibilityRate}%</span></span>
                      <span className="text-xs text-slate-500">#1 rate: <span className="font-semibold text-slate-700">{snapshot.firstChoiceRate}%</span></span>
                      <span className="text-xs text-slate-500">{snapshot.totalSimulations} sims</span>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 mt-0.5 block">No simulation data yet</span>
                  )}
                </div>
              </div>
              <Toggle checked={isEnabled} onChange={() => toggleModel(opt.value)} />
            </div>
          )
        })}
      </div>

      {/* Advanced options */}
      <Collapsible label="Advanced Options">
        <div className="space-y-4">
          <div>
            <Label className="text-sm font-medium text-slate-700 mb-2 block">Sampling Mode</Label>
            <ToggleChips options={SAMPLING_MODES} selected={[samplingMode]} onChange={(v) => setSamplingMode(v[0] || 'balanced')} />
            <p className="text-xs text-slate-400 mt-1.5">
              {samplingMode === 'balanced' && 'Even distribution across all enabled models.'}
              {samplingMode === 'aggressive' && 'Focus on models with highest visibility impact.'}
              {samplingMode === 'conservative' && 'Minimize API usage by sampling fewer runs.'}
            </p>
          </div>

          <div>
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">Provider Status</Label>
            <div className="space-y-1.5">
              {MODEL_OPTIONS.map((opt) => {
                const snapshot = models.find(m => m.model === opt.value)
                return (
                  <div key={opt.value} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-sm text-slate-700">{opt.provider} - {opt.label}</span>
                    <div className="flex items-center gap-2">
                      <span className={cn('w-1.5 h-1.5 rounded-full', snapshot ? 'bg-emerald-500' : 'bg-slate-300')} />
                      <span className="text-xs text-slate-500">{snapshot ? 'Active' : 'No data'}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </Collapsible>

      {dirty && <FormActions onSave={save} onCancel={reset} saving={saving} />}
    </SectionCard>
  )
}
