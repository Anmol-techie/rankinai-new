'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  Save,
  Plus,
  X,
  ChevronRight,
  Building2,
  Target,
  Users,
  Swords,
  Tag,
  MapPin,
  Clock,
  Sparkles,
} from 'lucide-react'
import { AppShell, PageHeader, LoadingState, EmptyState } from '@/components/layouts/app-shell'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import api from '@/lib/api'

type Persona = {
  id: string
  name: string
  description?: string | null
  country?: string | null
  isArchived: boolean
  createdAt: string
}

type BrandHubPayload = {
  about: string
  valueProps: string[]
  productLines: string[]
  targetCustomers: string[]
  competitors: string[]
  keywords: string[]
  brandTerms: { preferred: string[]; banned: string[] }
  topics: Array<{ name: string; keywords: string[] }>
  locationSettings?: {
    isLocationBased: boolean
    primaryLocations: string[]
    serviceAreas: string[]
  }
  updatedAt?: string
  history?: Array<{ updatedAt: string; updatedBy: string }>
}

const COUNTRIES = [
  { code: 'all', name: 'All countries' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'IN', name: 'India' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'AU', name: 'Australia' },
  { code: 'CA', name: 'Canada' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
]

const splitLines = (value: string) =>
  value.split('\n').map(line => line.trim()).filter(Boolean)

const joinLines = (values: string[]) => values.join('\n')

const parseTopics = (value: string) =>
  value
    .split('\n')
    .map(line => {
      const [namePart, keywordsPart] = line.split(':')
      const name = (namePart || '').trim()
      if (!name) return null
      const keywords = keywordsPart
        ? keywordsPart.split(',').map(item => item.trim()).filter(Boolean)
        : []
      return { name, keywords }
    })
    .filter(Boolean) as Array<{ name: string; keywords: string[] }>

const formatTopics = (topics: Array<{ name: string; keywords: string[] }>) =>
  topics
    .map(topic => (topic.keywords?.length ? `${topic.name}: ${topic.keywords.join(', ')}` : topic.name))
    .join('\n')

export default function BrandHubPage() {
  const params = useParams()
  const router = useRouter()
  const companyId = params.id as string

  const [company, setCompany] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [about, setAbout] = useState('')
  const [valueProps, setValueProps] = useState('')
  const [productLines, setProductLines] = useState('')
  const [targetCustomers, setTargetCustomers] = useState('')
  const [competitors, setCompetitors] = useState('')
  const [keywords, setKeywords] = useState('')
  const [preferredTerms, setPreferredTerms] = useState('')
  const [bannedTerms, setBannedTerms] = useState('')
  const [topics, setTopics] = useState('')
  const [isLocationBased, setIsLocationBased] = useState(false)
  const [primaryLocations, setPrimaryLocations] = useState('')
  const [serviceAreas, setServiceAreas] = useState('')
  const [personas, setPersonas] = useState<Persona[]>([])
  const [personaModalOpen, setPersonaModalOpen] = useState(false)
  const [editingPersona, setEditingPersona] = useState<Persona | null>(null)
  const [personaForm, setPersonaForm] = useState({ name: '', description: '', country: 'all' })
  const [savingPersona, setSavingPersona] = useState(false)
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null)
  const [history, setHistory] = useState<Array<{ updatedAt: string; updatedBy: string }>>([])

  useEffect(() => {
    loadData()
  }, [companyId])

  const loadData = async () => {
    try {
      const [companyRes, brandHubRes, personasRes] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/companies/${companyId}/brand-hub`),
        api.get(`/companies/${companyId}/personas`),
      ])
      const hub: BrandHubPayload = brandHubRes.data
      setCompany(companyRes.data.company)
      setAbout(hub.about || '')
      setValueProps(joinLines(hub.valueProps || []))
      setProductLines(joinLines(hub.productLines || []))
      setTargetCustomers(joinLines(hub.targetCustomers || []))
      setCompetitors(joinLines(hub.competitors || []))
      setKeywords(joinLines(hub.keywords || []))
      setPreferredTerms(joinLines(hub.brandTerms?.preferred || []))
      setBannedTerms(joinLines(hub.brandTerms?.banned || []))
      setTopics(formatTopics(hub.topics || []))
      setIsLocationBased(hub.locationSettings?.isLocationBased || false)
      setPrimaryLocations(joinLines(hub.locationSettings?.primaryLocations || []))
      setServiceAreas(joinLines(hub.locationSettings?.serviceAreas || []))
      setPersonas(personasRes.data.personas || [])
      setLastUpdatedAt(hub.updatedAt || null)
      setHistory(hub.history || [])
    } catch (err) {
      console.error('Failed to load brand hub:', err)
    } finally {
      setLoading(false)
    }
  }

  const saveBrandHub = async () => {
    try {
      setSaving(true)
      const payload = {
        about,
        valueProps: splitLines(valueProps),
        productLines: splitLines(productLines),
        targetCustomers: splitLines(targetCustomers),
        competitors: splitLines(competitors),
        keywords: splitLines(keywords),
        brandTerms: { preferred: splitLines(preferredTerms), banned: splitLines(bannedTerms) },
        topics: parseTopics(topics),
        locationSettings: { isLocationBased, primaryLocations: splitLines(primaryLocations), serviceAreas: splitLines(serviceAreas) },
      }
      const response = await api.put(`/companies/${companyId}/brand-hub`, payload)
      setLastUpdatedAt(response.data.brandHub?.updatedAt || new Date().toISOString())
      setHistory(response.data.brandHub?.history || [])
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save Brand Hub')
    } finally {
      setSaving(false)
    }
  }

  const openPersonaModal = (persona?: Persona) => {
    if (persona) {
      setEditingPersona(persona)
      setPersonaForm({ name: persona.name, description: persona.description || '', country: persona.country || 'all' })
    } else {
      setEditingPersona(null)
      setPersonaForm({ name: '', description: '', country: 'all' })
    }
    setPersonaModalOpen(true)
  }

  const closePersonaModal = () => {
    setPersonaModalOpen(false)
    setEditingPersona(null)
    setPersonaForm({ name: '', description: '', country: 'all' })
  }

  const savePersona = async () => {
    if (!personaForm.name.trim()) { alert('Persona name is required'); return }
    try {
      setSavingPersona(true)
      if (editingPersona) {
        const res = await api.put(`/companies/${companyId}/personas/${editingPersona.id}`, personaForm)
        setPersonas(prev => prev.map(p => p.id === editingPersona.id ? res.data.persona : p))
      } else {
        const res = await api.post(`/companies/${companyId}/personas`, personaForm)
        setPersonas(prev => [res.data.persona, ...prev])
      }
      closePersonaModal()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save persona')
    } finally {
      setSavingPersona(false)
    }
  }

  const archivePersona = async (personaId: string) => {
    if (!confirm('Archive this persona?')) return
    try {
      await api.post(`/companies/${companyId}/personas/${personaId}/archive`)
      setPersonas(prev => prev.filter(p => p.id !== personaId))
      closePersonaModal()
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to archive persona')
    }
  }

  const historyRows = useMemo(() => history.slice(-5).reverse(), [history])

  if (loading) {
    return (
      <AppShell companyId={companyId}>
        <LoadingState message="Loading brand hub..." />
      </AppShell>
    )
  }

  return (
    <AppShell companyId={companyId} companyName={company?.name} companyLogoUrl={company?.logoUrl}>
      <PageHeader
        badge="Brand Hub"
        title={`${company?.name} Profile`}
        subtitle="Keep your brand context, competitors, and topics aligned."
        logoUrl={company?.logoUrl}
        actions={
          <div className="flex items-center gap-3">
            {lastUpdatedAt && (
              <span className="text-sm text-slate-500 flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Last saved {new Date(lastUpdatedAt).toLocaleDateString()}
              </span>
            )}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={saveBrandHub}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl hover:from-slate-800 hover:to-slate-700 transition-all shadow-lg shadow-slate-900/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </motion.button>
          </div>
        }
      />

      <div className="space-y-8">
        {/* Brand Identity Section */}
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card hover gradientBorder>
            <div className="space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-xl bg-blue-500/10">
                  <Building2 className="w-5 h-5 text-blue-600" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">Brand Identity</h2>
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">About the brand</Label>
                <textarea
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={4}
                  value={about}
                  onChange={(e) => setAbout(e.target.value)}
                  placeholder="Short description of your brand and value proposition."
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="text-slate-700 font-semibold">Value propositions</Label>
                  <p className="text-xs text-slate-500 mb-2">One per line</p>
                  <textarea
                    className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                    rows={4}
                    value={valueProps}
                    onChange={(e) => setValueProps(e.target.value)}
                    placeholder="Fast implementation&#10;Accurate tracking"
                  />
                </div>
                <div>
                  <Label className="text-slate-700 font-semibold">Product lines</Label>
                  <p className="text-xs text-slate-500 mb-2">One per line</p>
                  <textarea
                    className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                    rows={4}
                    value={productLines}
                    onChange={(e) => setProductLines(e.target.value)}
                    placeholder="Core platform&#10;Analytics suite"
                  />
                </div>
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">Target customers</Label>
                <p className="text-xs text-slate-500 mb-2">One per line</p>
                <textarea
                  className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={3}
                  value={targetCustomers}
                  onChange={(e) => setTargetCustomers(e.target.value)}
                  placeholder="Growth marketers&#10;Product teams"
                />
              </div>
            </div>
          </Card>

          <Card hover gradientBorder>
            <div className="space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 rounded-xl bg-purple-500/10">
                  <Swords className="w-5 h-5 text-purple-600" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">Competitive Landscape</h2>
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">Competitors</Label>
                <p className="text-xs text-slate-500 mb-2">One per line</p>
                <textarea
                  className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={5}
                  value={competitors}
                  onChange={(e) => setCompetitors(e.target.value)}
                  placeholder="Competitor A&#10;Competitor B"
                />
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">Important keywords</Label>
                <p className="text-xs text-slate-500 mb-2">One per line, each becomes a topic</p>
                <textarea
                  className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={5}
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  placeholder="ai visibility&#10;share of voice"
                />
              </div>
            </div>
          </Card>
        </div>

        {/* Brand Terms Section */}
        <Card hover gradientBorder>
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-xl bg-amber-500/10">
                <Tag className="w-5 h-5 text-amber-600" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">Brand Terms & Topics</h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <Label className="text-slate-700 font-semibold">Preferred brand terms</Label>
                <p className="text-xs text-slate-500 mb-2">One per line</p>
                <textarea
                  className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={3}
                  value={preferredTerms}
                  onChange={(e) => setPreferredTerms(e.target.value)}
                  placeholder="RankInAI"
                />
              </div>
              <div>
                <Label className="text-slate-700 font-semibold">Banned terms</Label>
                <p className="text-xs text-slate-500 mb-2">One per line</p>
                <textarea
                  className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={3}
                  value={bannedTerms}
                  onChange={(e) => setBannedTerms(e.target.value)}
                  placeholder="Rank In AI"
                />
              </div>
            </div>

            <div>
              <Label className="text-slate-700 font-semibold">Topic clusters</Label>
              <p className="text-xs text-slate-500 mb-2">Format: Topic Name: keyword1, keyword2</p>
              <textarea
                className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                rows={5}
                value={topics}
                onChange={(e) => setTopics(e.target.value)}
                placeholder="Visibility: share of voice, rankings&#10;Citations: sources, mentions"
              />
            </div>
          </div>
        </Card>

        {/* Location Settings */}
        <Card hover gradientBorder>
          <div className="space-y-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-xl bg-emerald-500/10">
                <MapPin className="w-5 h-5 text-emerald-600" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">Location Settings</h2>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="isLocationBased"
                checked={isLocationBased}
                onChange={(e) => setIsLocationBased(e.target.checked)}
                className="h-5 w-5 rounded-lg border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <Label htmlFor="isLocationBased" className="cursor-pointer text-slate-700">
                This is a location-based business (restaurant, salon, clinic, store, etc.)
              </Label>
            </div>

            {isLocationBased && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="grid gap-6 md:grid-cols-2 pt-4"
              >
                <div>
                  <Label className="text-slate-700 font-semibold">Primary locations</Label>
                  <p className="text-xs text-slate-500 mb-2">Specific areas, e.g. &quot;Dubai Marina&quot;</p>
                  <textarea
                    className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                    rows={4}
                    value={primaryLocations}
                    onChange={(e) => setPrimaryLocations(e.target.value)}
                    placeholder="Dubai Marina&#10;JBR&#10;DIFC"
                  />
                </div>
                <div>
                  <Label className="text-slate-700 font-semibold">Service areas</Label>
                  <p className="text-xs text-slate-500 mb-2">Broader regions, e.g. &quot;Dubai&quot;</p>
                  <textarea
                    className="w-full rounded-xl border border-slate-200 bg-white/80 backdrop-blur-sm p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                    rows={4}
                    value={serviceAreas}
                    onChange={(e) => setServiceAreas(e.target.value)}
                    placeholder="Dubai&#10;Abu Dhabi&#10;UAE"
                  />
                </div>
              </motion.div>
            )}
          </div>
        </Card>

        {/* Customer Personas */}
        <Card hover gradientBorder>
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-pink-500/10">
                  <Users className="w-5 h-5 text-pink-600" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Customer Personas</h2>
                  <p className="text-xs text-slate-500">Define your typical customers for targeted prompts</p>
                </div>
              </div>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => openPersonaModal()}
                className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-pink-500 to-rose-500 rounded-xl shadow-md hover:shadow-lg transition-all"
              >
                <Plus className="w-4 h-4" />
                Add Persona
              </motion.button>
            </div>

            {personas.length === 0 ? (
              <EmptyState
                icon={<Users className="w-8 h-8" />}
                title="No personas defined yet"
                description="Add personas to generate more targeted prompts."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {personas.map((persona, index) => (
                  <motion.div
                    key={persona.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    whileHover={{ y: -2, boxShadow: '0 10px 30px -10px rgba(0,0,0,0.1)' }}
                    onClick={() => openPersonaModal(persona)}
                    className="p-5 border border-slate-200/50 rounded-2xl bg-white/80 backdrop-blur-sm cursor-pointer hover:border-blue-200 transition-all group"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                          {persona.name}
                        </h3>
                        {persona.description && (
                          <p className="text-sm text-slate-500 mt-1 line-clamp-2">{persona.description}</p>
                        )}
                        {persona.country && persona.country !== 'all' && (
                          <span className="inline-flex items-center gap-1 mt-3 text-xs bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full">
                            <MapPin className="w-3 h-3" />
                            {COUNTRIES.find(c => c.code === persona.country)?.name || persona.country}
                          </span>
                        )}
                      </div>
                      <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-blue-500 group-hover:translate-x-1 transition-all" />
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* Recent Updates */}
        <Card hover>
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 rounded-xl bg-slate-100">
              <Clock className="w-5 h-5 text-slate-600" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">Recent Updates</h2>
          </div>

          {historyRows.length === 0 ? (
            <p className="text-sm text-slate-500">No changes recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {historyRows.map((entry, index) => (
                <div key={`${entry.updatedAt}-${index}`} className="flex items-center justify-between p-3 rounded-xl bg-slate-50/50">
                  <span className="text-sm text-slate-700">{new Date(entry.updatedAt).toLocaleString()}</span>
                  <span className="text-xs text-slate-400 bg-white px-2.5 py-1 rounded-full">{entry.updatedBy}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Persona Modal */}
      {personaModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={closePersonaModal}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-pink-500/10">
                  <Users className="w-5 h-5 text-pink-600" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingPersona ? 'Edit Persona' : 'Add Persona'}
                </h2>
              </div>
              <button onClick={closePersonaModal} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <Label className="text-slate-700 font-semibold">Persona Name *</Label>
                <input
                  type="text"
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  value={personaForm.name}
                  onChange={(e) => setPersonaForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Frequent Traveler"
                />
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">Description</Label>
                <textarea
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none"
                  rows={5}
                  value={personaForm.description}
                  onChange={(e) => setPersonaForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe this persona's background, goals, and motivations..."
                />
              </div>

              <div>
                <Label className="text-slate-700 font-semibold">Country</Label>
                <select
                  className="mt-2 w-full rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                  value={personaForm.country}
                  onChange={(e) => setPersonaForm(prev => ({ ...prev, country: e.target.value }))}
                >
                  {COUNTRIES.map(country => (
                    <option key={country.code} value={country.code}>{country.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between p-6 border-t border-slate-100 bg-slate-50/50">
              {editingPersona ? (
                <button
                  onClick={() => archivePersona(editingPersona.id)}
                  className="text-sm text-slate-500 hover:text-red-600 transition-colors"
                >
                  Archive persona
                </button>
              ) : (
                <div />
              )}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={savePersona}
                disabled={savingPersona}
                className="flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-gradient-to-r from-pink-500 to-rose-500 rounded-xl shadow-md hover:shadow-lg transition-all disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {savingPersona ? 'Saving...' : 'Save Persona'}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AppShell>
  )
}
