'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import api from '@/lib/api'

interface CompanyOnboardingProps {
  backHref?: string
  onCompleteHref?: string
}

interface OnboardingAnswers {
  targetCustomer: string
  targetAudience: string[]
  useCases: string
  geoFocus: string
  competitors: string
  targetRegions: string[]
  targetLocations: string[]
}

type OnboardingStep = 'url' | 'analyzing' | 'questions' | 'personas' | 'select'

// Comprehensive region/country list for autocomplete
const ALL_REGIONS: { id: string; label: string; icon: string }[] = [
  { id: 'GLOBAL', label: 'Global', icon: '🌍' },
  // Regions
  { id: 'EUROPE', label: 'Europe', icon: '🇪🇺' },
  { id: 'ASIA_PACIFIC', label: 'Asia Pacific', icon: '🌏' },
  { id: 'LATAM', label: 'Latin America', icon: '🌎' },
  { id: 'MIDDLE_EAST', label: 'Middle East', icon: '🌍' },
  { id: 'AFRICA', label: 'Africa', icon: '🌍' },
  { id: 'NORTH_AMERICA', label: 'North America', icon: '🌎' },
  // Countries
  { id: 'AF', label: 'Afghanistan', icon: '🇦🇫' },
  { id: 'AL', label: 'Albania', icon: '🇦🇱' },
  { id: 'DZ', label: 'Algeria', icon: '🇩🇿' },
  { id: 'AR', label: 'Argentina', icon: '🇦🇷' },
  { id: 'AM', label: 'Armenia', icon: '🇦🇲' },
  { id: 'AU', label: 'Australia', icon: '🇦🇺' },
  { id: 'AT', label: 'Austria', icon: '🇦🇹' },
  { id: 'AZ', label: 'Azerbaijan', icon: '🇦🇿' },
  { id: 'BH', label: 'Bahrain', icon: '🇧🇭' },
  { id: 'BD', label: 'Bangladesh', icon: '🇧🇩' },
  { id: 'BY', label: 'Belarus', icon: '🇧🇾' },
  { id: 'BE', label: 'Belgium', icon: '🇧🇪' },
  { id: 'BO', label: 'Bolivia', icon: '🇧🇴' },
  { id: 'BA', label: 'Bosnia and Herzegovina', icon: '🇧🇦' },
  { id: 'BR', label: 'Brazil', icon: '🇧🇷' },
  { id: 'BN', label: 'Brunei', icon: '🇧🇳' },
  { id: 'BG', label: 'Bulgaria', icon: '🇧🇬' },
  { id: 'KH', label: 'Cambodia', icon: '🇰🇭' },
  { id: 'CM', label: 'Cameroon', icon: '🇨🇲' },
  { id: 'CA', label: 'Canada', icon: '🇨🇦' },
  { id: 'CL', label: 'Chile', icon: '🇨🇱' },
  { id: 'CN', label: 'China', icon: '🇨🇳' },
  { id: 'CO', label: 'Colombia', icon: '🇨🇴' },
  { id: 'CR', label: 'Costa Rica', icon: '🇨🇷' },
  { id: 'HR', label: 'Croatia', icon: '🇭🇷' },
  { id: 'CU', label: 'Cuba', icon: '🇨🇺' },
  { id: 'CY', label: 'Cyprus', icon: '🇨🇾' },
  { id: 'CZ', label: 'Czech Republic', icon: '🇨🇿' },
  { id: 'DK', label: 'Denmark', icon: '🇩🇰' },
  { id: 'DO', label: 'Dominican Republic', icon: '🇩🇴' },
  { id: 'EC', label: 'Ecuador', icon: '🇪🇨' },
  { id: 'EG', label: 'Egypt', icon: '🇪🇬' },
  { id: 'SV', label: 'El Salvador', icon: '🇸🇻' },
  { id: 'EE', label: 'Estonia', icon: '🇪🇪' },
  { id: 'ET', label: 'Ethiopia', icon: '🇪🇹' },
  { id: 'FI', label: 'Finland', icon: '🇫🇮' },
  { id: 'FR', label: 'France', icon: '🇫🇷' },
  { id: 'GE', label: 'Georgia', icon: '🇬🇪' },
  { id: 'DE', label: 'Germany', icon: '🇩🇪' },
  { id: 'GH', label: 'Ghana', icon: '🇬🇭' },
  { id: 'GR', label: 'Greece', icon: '🇬🇷' },
  { id: 'GT', label: 'Guatemala', icon: '🇬🇹' },
  { id: 'HN', label: 'Honduras', icon: '🇭🇳' },
  { id: 'HK', label: 'Hong Kong', icon: '🇭🇰' },
  { id: 'HU', label: 'Hungary', icon: '🇭🇺' },
  { id: 'IS', label: 'Iceland', icon: '🇮🇸' },
  { id: 'IN', label: 'India', icon: '🇮🇳' },
  { id: 'ID', label: 'Indonesia', icon: '🇮🇩' },
  { id: 'IR', label: 'Iran', icon: '🇮🇷' },
  { id: 'IQ', label: 'Iraq', icon: '🇮🇶' },
  { id: 'IE', label: 'Ireland', icon: '🇮🇪' },
  { id: 'IL', label: 'Israel', icon: '🇮🇱' },
  { id: 'IT', label: 'Italy', icon: '🇮🇹' },
  { id: 'JM', label: 'Jamaica', icon: '🇯🇲' },
  { id: 'JP', label: 'Japan', icon: '🇯🇵' },
  { id: 'JO', label: 'Jordan', icon: '🇯🇴' },
  { id: 'KZ', label: 'Kazakhstan', icon: '🇰🇿' },
  { id: 'KE', label: 'Kenya', icon: '🇰🇪' },
  { id: 'KW', label: 'Kuwait', icon: '🇰🇼' },
  { id: 'LV', label: 'Latvia', icon: '🇱🇻' },
  { id: 'LB', label: 'Lebanon', icon: '🇱🇧' },
  { id: 'LT', label: 'Lithuania', icon: '🇱🇹' },
  { id: 'LU', label: 'Luxembourg', icon: '🇱🇺' },
  { id: 'MY', label: 'Malaysia', icon: '🇲🇾' },
  { id: 'MX', label: 'Mexico', icon: '🇲🇽' },
  { id: 'MA', label: 'Morocco', icon: '🇲🇦' },
  { id: 'MM', label: 'Myanmar', icon: '🇲🇲' },
  { id: 'NP', label: 'Nepal', icon: '🇳🇵' },
  { id: 'NL', label: 'Netherlands', icon: '🇳🇱' },
  { id: 'NZ', label: 'New Zealand', icon: '🇳🇿' },
  { id: 'NG', label: 'Nigeria', icon: '🇳🇬' },
  { id: 'NO', label: 'Norway', icon: '🇳🇴' },
  { id: 'OM', label: 'Oman', icon: '🇴🇲' },
  { id: 'PK', label: 'Pakistan', icon: '🇵🇰' },
  { id: 'PA', label: 'Panama', icon: '🇵🇦' },
  { id: 'PY', label: 'Paraguay', icon: '🇵🇾' },
  { id: 'PE', label: 'Peru', icon: '🇵🇪' },
  { id: 'PH', label: 'Philippines', icon: '🇵🇭' },
  { id: 'PL', label: 'Poland', icon: '🇵🇱' },
  { id: 'PT', label: 'Portugal', icon: '🇵🇹' },
  { id: 'QA', label: 'Qatar', icon: '🇶🇦' },
  { id: 'RO', label: 'Romania', icon: '🇷🇴' },
  { id: 'RU', label: 'Russia', icon: '🇷🇺' },
  { id: 'SA', label: 'Saudi Arabia', icon: '🇸🇦' },
  { id: 'RS', label: 'Serbia', icon: '🇷🇸' },
  { id: 'SG', label: 'Singapore', icon: '🇸🇬' },
  { id: 'SK', label: 'Slovakia', icon: '🇸🇰' },
  { id: 'SI', label: 'Slovenia', icon: '🇸🇮' },
  { id: 'ZA', label: 'South Africa', icon: '🇿🇦' },
  { id: 'KR', label: 'South Korea', icon: '🇰🇷' },
  { id: 'ES', label: 'Spain', icon: '🇪🇸' },
  { id: 'LK', label: 'Sri Lanka', icon: '🇱🇰' },
  { id: 'SE', label: 'Sweden', icon: '🇸🇪' },
  { id: 'CH', label: 'Switzerland', icon: '🇨🇭' },
  { id: 'TW', label: 'Taiwan', icon: '🇹🇼' },
  { id: 'TZ', label: 'Tanzania', icon: '🇹🇿' },
  { id: 'TH', label: 'Thailand', icon: '🇹🇭' },
  { id: 'TN', label: 'Tunisia', icon: '🇹🇳' },
  { id: 'TR', label: 'Turkey', icon: '🇹🇷' },
  { id: 'UA', label: 'Ukraine', icon: '🇺🇦' },
  { id: 'AE', label: 'United Arab Emirates', icon: '🇦🇪' },
  { id: 'GB', label: 'United Kingdom', icon: '🇬🇧' },
  { id: 'US', label: 'United States', icon: '🇺🇸' },
  { id: 'UY', label: 'Uruguay', icon: '🇺🇾' },
  { id: 'UZ', label: 'Uzbekistan', icon: '🇺🇿' },
  { id: 'VE', label: 'Venezuela', icon: '🇻🇪' },
  { id: 'VN', label: 'Vietnam', icon: '🇻🇳' },
]

interface Persona {
  id?: string
  name: string
  description: string
  country?: string
}

const collectTopicStrings = (input: unknown): string[] => {
  if (!input) return []
  if (Array.isArray(input)) {
    return input.flatMap(item => collectTopicStrings(item))
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map(value => value.trim())
      .filter(Boolean)
  }
  if (typeof input === 'object') {
    const candidate = (input as any).name || (input as any).title || (input as any).keyword
    if (typeof candidate === 'string') {
      return [candidate.trim()].filter(Boolean)
    }
  }
  return []
}

const buildTopicList = (company: any, analyzedData: any): string[] => {
  const brandHub = analyzedData?.brandHub || {}
  const brandKeywords = collectTopicStrings(brandHub.keywords)
  if (brandKeywords.length > 0) {
    return Array.from(new Set(brandKeywords))
  }

  const topicClusters = collectTopicStrings(
    Array.isArray(brandHub.topics)
      ? brandHub.topics.map((topic: any) => [topic?.name, topic?.keywords])
      : []
  )
  const fallbackCandidates = [
    ...topicClusters,
    ...collectTopicStrings(brandHub.productLines),
    ...collectTopicStrings(brandHub.valueProps),
    ...collectTopicStrings(brandHub.targetCustomers),
    ...collectTopicStrings(analyzedData?.topics),
    ...collectTopicStrings(analyzedData?.keywords),
    ...collectTopicStrings(company?.keywords),
    ...collectTopicStrings(analyzedData?.keyFeatures),
    ...collectTopicStrings(analyzedData?.uniqueSellingPropositions),
  ]

  if (fallbackCandidates.length > 0) {
    return Array.from(new Set(fallbackCandidates))
  }

  const ultimateFallback: string[] = []
  const analyzedIndustry = typeof analyzedData?.industry === 'string' ? analyzedData.industry.trim() : ''
  const companyIndustry = typeof company?.industry === 'string' ? company.industry.trim() : ''
  if (analyzedIndustry && analyzedIndustry.toLowerCase() !== 'unknown') {
    ultimateFallback.push(analyzedIndustry)
  }
  if (companyIndustry && companyIndustry.toLowerCase() !== 'unknown') {
    ultimateFallback.push(companyIndustry)
  }
  if (company?.name) {
    ultimateFallback.push(`${company.name} services`)
  }

  return ultimateFallback.length > 0 ? Array.from(new Set(ultimateFallback)) : ['general services']
}

export function CompanyOnboarding({ backHref, onCompleteHref = '/dashboard' }: CompanyOnboardingProps) {
  const router = useRouter()
  const [step, setStep] = useState<OnboardingStep>('url')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [companyId, setCompanyId] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [companyProfile, setCompanyProfile] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [prompts, setPrompts] = useState<any[]>([])
  const [selectedPromptIds, setSelectedPromptIds] = useState<string[]>([])
  const [loadingPrompts, setLoadingPrompts] = useState(false)
  const [savingSelection, setSavingSelection] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [analysisSteps, setAnalysisSteps] = useState({
    scraping: false,
    analyzing: false,
  })

  // New state for questions and personas
  const [answers, setAnswers] = useState<OnboardingAnswers>({
    targetCustomer: '',
    targetAudience: [],
    useCases: '',
    geoFocus: '',
    competitors: '',
    targetRegions: ['GLOBAL'],
    targetLocations: [],
  })
  const [personas, setPersonas] = useState<Persona[]>([])
  const [generatingPersonas, setGeneratingPersonas] = useState(false)
  const [generatingPrompts, setGeneratingPrompts] = useState(false)
  const [activeBucket, setActiveBucket] = useState<string>('discovery')
  const STEP_META: { id: OnboardingStep; label: string; description: string }[] = [
    { id: 'url', label: 'Company', description: 'Add your website' },
    { id: 'analyzing', label: 'Analysis', description: 'We scan your site' },
    { id: 'questions', label: 'Signals', description: 'Fine-tune inputs' },
    { id: 'personas', label: 'Personas', description: 'Review targets' },
    { id: 'select', label: 'Prompts', description: 'Choose what to track' },
  ]
  const STEP_COPY: Record<OnboardingStep, { title: string; description: string }> = {
    url: {
      title: 'Add your company',
      description: 'Start with your website URL. We will analyze it and build an initial prompt set.',
    },
    analyzing: {
      title: 'Analyzing your site',
      description: 'We are extracting product signals and competitive context from your website.',
    },
    questions: {
      title: `Tell us about ${companyName || 'your business'}`,
      description: 'Refine what we found so the prompts match how your customers search.',
    },
    personas: {
      title: 'Review customer personas',
      description: 'Edit or add personas to sharpen the prompts we generate.',
    },
    select: {
      title: 'Choose prompts to track',
      description: 'Pick the prompts you want to monitor across AI platforms.',
    },
  }
  const activeStepIndex = Math.max(0, STEP_META.findIndex((item) => item.id === step))
  const progressPercent = Math.round(((activeStepIndex + 1) / STEP_META.length) * 100)
  const activeCopy = STEP_COPY[step]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await api.post('/companies', { websiteUrl })
      setCompanyId(response.data.company.id)
      setStep('analyzing')
      pollAnalysisStatus(response.data.company.id)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to start analysis')
      setLoading(false)
    }
  }

  const pollAnalysisStatus = async (id: string) => {
    const interval = setInterval(async () => {
      try {
        const response = await api.get(`/companies/${id}`)
        const company = response.data.company

        setAnalysisSteps({
          scraping: true,
          analyzing: company.analyzedData !== null,
        })
        setCompanyProfile(company)

        // Stop at COMPLETED or when we have analyzed data - then ask questions
        if (company.analysisStatus === 'COMPLETED' || company.analyzedData) {
          clearInterval(interval)
          setLoading(false)
          setCompanyName(company.name || '')

          // Pre-fill answers from analyzed data if available
          const analyzed = company.analyzedData || {}
          const existingRegions = company.targetRegions || analyzed.brandHub?.onboardingAnswers?.targetRegions || ['GLOBAL']
          const rawLocations = analyzed.brandHub?.locationSettings?.primaryLocations || []
          const regionIds = new Set(ALL_REGIONS.map(region => region.id))
          const inferredLocations = Array.isArray(rawLocations)
            ? rawLocations.filter((location: string) => !regionIds.has(location))
            : []
          const existingLocations = analyzed.brandHub?.onboardingAnswers?.targetLocations || inferredLocations
          setAnswers({
            targetCustomer: company.targetCustomer || analyzed.brandHub?.onboardingAnswers?.targetCustomer || '',
            targetAudience: Array.isArray(analyzed.targetAudience) ? analyzed.targetAudience : [],
            useCases: analyzed.painPoints?.join(', ') || '',
            geoFocus: analyzed.brandHub?.locationSettings?.primaryLocations?.join(', ') || '',
            competitors: company.competitors?.map((c: any) => c.name).join(', ') || '',
            targetRegions: existingRegions,
            targetLocations: existingLocations,
          })

          setStep('questions')
        } else if (company.analysisStatus === 'FAILED') {
          clearInterval(interval)
          setError('Analysis failed. Please try again.')
          setLoading(false)
        }
      } catch (err) {
        console.error('Polling error:', err)
      }
    }, 2000)

    setTimeout(() => clearInterval(interval), 300000)
  }

  const loadPrompts = async (id: string) => {
    setLoadingPrompts(true)
    setError('')
    try {
      const response = await api.get(`/prompts/company/${id}?includeInactive=true`)
      const promptList = Array.isArray(response.data.prompts) ? response.data.prompts : []
      setPrompts(promptList)

      // Pre-select 10 per bucket
      const buckets: Record<string, any[]> = {}
      for (const p of promptList) {
        const bucket = p.category || 'general'
        if (!buckets[bucket]) buckets[bucket] = []
        buckets[bucket].push(p)
      }
      const preSelected: string[] = []
      for (const ids of Object.values(buckets)) {
        preSelected.push(...ids.slice(0, 10).map((p: any) => p.id))
      }
      setSelectedPromptIds(preSelected)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load prompts')
    } finally {
      setLoadingPrompts(false)
    }
  }

  // Handle questions submission - save answers and generate personas
  const handleQuestionsSubmit = async () => {
    setGeneratingPersonas(true)
    setError('')
    try {
      // Save answers to brand hub and generate personas
      const response = await api.post(`/companies/${companyId}/onboarding-answers`, {
        answers: {
          ...answers,
          targetAudience: answers.targetAudience.join(', '),
        },
      })

      // Get generated personas
      const personaList = response.data.personas || []
      setPersonas(personaList)
      const companyRes = await api.get(`/companies/${companyId}`)
      setCompanyProfile(companyRes.data.company)
      setStep('personas')
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to generate personas')
    } finally {
      setGeneratingPersonas(false)
    }
  }

  // Handle personas confirmation - generate prompts based on personas
  const handlePersonasConfirm = async () => {
    setGeneratingPrompts(true)
    setError('')
    try {
      // Save any persona edits and generate prompts
      await api.post(
        `/companies/${companyId}/finalize-onboarding`,
        { personas },
        { timeout: 120000 }
      )

      // Load generated prompts
      await loadPrompts(companyId)
      setStep('select')
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to generate prompts')
    } finally {
      setGeneratingPrompts(false)
    }
  }

  // Update a persona
  const updatePersona = (index: number, field: keyof Persona, value: string) => {
    setPersonas(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: value }
      return updated
    })
  }

  // Add persona modal state
  const [showAddPersona, setShowAddPersona] = useState(false)
  const [newPersona, setNewPersona] = useState<Persona>({ name: '', description: '' })

  const addPersona = () => {
    setNewPersona({ name: '', description: '' })
    setShowAddPersona(true)
  }

  const confirmAddPersona = () => {
    if (newPersona.name.trim()) {
      setPersonas(prev => [...prev, { name: newPersona.name.trim(), description: newPersona.description.trim() }])
      setShowAddPersona(false)
      setNewPersona({ name: '', description: '' })
    }
  }

  // Remove a persona
  const removePersona = (index: number) => {
    setPersonas(prev => prev.filter((_, i) => i !== index))
  }

  const togglePrompt = (id: string) => {
    setSelectedPromptIds((prev) =>
      prev.includes(id) ? prev.filter((promptId) => promptId !== id) : [...prev, id]
    )
  }

  const selectAllPrompts = () => {
    setSelectedPromptIds(prompts.map((prompt: any) => prompt.id))
  }

  const clearAllPrompts = () => {
    setSelectedPromptIds([])
  }

  const regeneratePrompts = async () => {
    if (!companyId) return
    setLoadingPrompts(true)
    setError('')
    try {
      await api.post(`/prompts/company/${companyId}/generate`)
      await loadPrompts(companyId)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to regenerate prompts')
    } finally {
      setLoadingPrompts(false)
    }
  }

  const handleStartTracking = async () => {
    if (!companyId) return
    if (selectedPromptIds.length === 0) {
      setError('Select at least one prompt to continue.')
      return
    }

    setSavingSelection(true)
    setError('')
    try {
      await api.put(`/prompts/company/${companyId}/selection`, {
        promptIds: selectedPromptIds,
      })
      router.push(onCompleteHref)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to save prompt selection')
    } finally {
      setSavingSelection(false)
    }
  }

  const filteredPrompts = prompts.filter((prompt) =>
    searchQuery
      ? prompt.promptText?.toLowerCase().includes(searchQuery.toLowerCase())
      : true
  )

  const BUCKET_META: Record<string, { label: string; color: string; bg: string; border: string }> = {
    discovery: { label: 'Discovery', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200' },
    comparison: { label: 'Comparison', color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200' },
    trust_validation: { label: 'Trust & Validation', color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200' },
    general: { label: 'General', color: 'text-slate-700', bg: 'bg-slate-50', border: 'border-slate-200' },
  }

  const promptsByBucket = useMemo(() => {
    const buckets: Record<string, any[]> = {}
    for (const p of prompts) {
      const bucket = p.category || 'general'
      if (!buckets[bucket]) buckets[bucket] = []
      buckets[bucket].push(p)
    }
    // Sort: discovery, comparison, trust_validation, then any others
    const order = ['discovery', 'comparison', 'trust_validation']
    const sorted = Object.entries(buckets).sort(([a], [b]) => {
      const ia = order.indexOf(a)
      const ib = order.indexOf(b)
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib)
    })
    return sorted
  }, [prompts])

  const toggleBucketAll = (bucketPrompts: any[]) => {
    const ids = bucketPrompts.map((p: any) => p.id)
    const allSelected = ids.every(id => selectedPromptIds.includes(id))
    if (allSelected) {
      setSelectedPromptIds(prev => prev.filter(id => !ids.includes(id)))
    } else {
      setSelectedPromptIds(prev => Array.from(new Set([...prev, ...ids])))
    }
  }

  const selectTopNPerBucket = (n: number) => {
    const selected: string[] = []
    for (const [, bucketPrompts] of promptsByBucket) {
      selected.push(...bucketPrompts.slice(0, n).map((p: any) => p.id))
    }
    setSelectedPromptIds(selected)
  }

  // Editable prompt context — initialized from analyzed data, user can override
  const [contextEdits, setContextEdits] = useState<Record<string, string | string[]>>({})

  const promptContext = useMemo(() => {
    if (!companyProfile) return null
    const analyzedData = companyProfile.analyzedData || {}
    const brandHub = analyzedData.brandHub || {}
    const listFrom = (value: unknown): string[] =>
      Array.isArray(value)
        ? value.map(item => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
        : []

    const brandName = companyProfile.name || analyzedData.companyName || '—'
    const productName = analyzedData.productName || ''
    const industry = analyzedData.industry || companyProfile.industry || ''
    const overview = companyProfile.overview || brandHub.about || analyzedData.overview || ''
    const targetUsers = listFrom(analyzedData.targetAudience)
    const keyFeatures = listFrom(analyzedData.keyFeatures)
    const painPoints = listFrom(analyzedData.painPoints)
    const locationSettings = brandHub.locationSettings || {}
    const primaryLocations = listFrom(locationSettings.primaryLocations)
    const serviceAreas = listFrom(locationSettings.serviceAreas)
    const isLocationBased = Boolean(locationSettings.isLocationBased)
    const locations = isLocationBased
      ? [...primaryLocations, ...serviceAreas]
      : []
    const topics = buildTopicList(companyProfile, analyzedData)
    const competitors = listFrom(brandHub.competitors)
      .concat(Array.isArray(companyProfile.competitors) ? companyProfile.competitors.map((comp: any) => comp.name) : [])
      .map(value => value.trim())
      .filter(Boolean)

    // Apply any user edits on top of defaults
    return {
      brandName: (contextEdits.brandName as string) ?? brandName,
      productName: (contextEdits.productName as string) ?? productName,
      industry: (contextEdits.industry as string) ?? industry,
      overview: (contextEdits.overview as string) ?? overview,
      targetUsers: (contextEdits.targetUsers as string[]) ?? targetUsers,
      keyFeatures: (contextEdits.keyFeatures as string[]) ?? keyFeatures,
      painPoints: (contextEdits.painPoints as string[]) ?? painPoints,
      isLocationBased,
      locations,
      topics: (contextEdits.topics as string[]) ?? topics,
      competitors: Array.from(new Set((contextEdits.competitors as string[]) ?? competitors)),
    }
  }, [companyProfile, contextEdits])

  const updateContextField = (field: string, value: string | string[]) => {
    setContextEdits(prev => ({ ...prev, [field]: value }))
  }

  const websiteDisplay = websiteUrl
    ? websiteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')
    : ''
  const regionSummary = answers.targetRegions.includes('GLOBAL')
    ? 'Global'
    : `${answers.targetRegions.length} selected`

  const renderChips = (items: string[], emptyLabel: string) => {
    if (items.length === 0) {
      return <span className="text-xs text-slate-400">{emptyLabel}</span>
    }
    return (
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <span key={item} className="px-2 py-1 text-xs rounded-full bg-slate-100 text-slate-600">
            {item}
          </span>
        ))}
      </div>
    )
  }

  const renderEditableChips = (items: string[], field: string, emptyLabel: string) => {
    const removeItem = (idx: number) => {
      updateContextField(field, items.filter((_, i) => i !== idx))
    }
    const addItem = (value: string) => {
      const trimmed = value.trim()
      if (trimmed && !items.includes(trimmed)) {
        updateContextField(field, [...items, trimmed])
      }
    }
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {items.map((item, idx) => (
          <span key={`${item}-${idx}`} className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-slate-100 text-slate-600 group">
            {item}
            <button
              type="button"
              onClick={() => removeItem(idx)}
              className="w-3.5 h-3.5 rounded-full flex items-center justify-center text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors"
            >
              <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        ))}
        <input
          type="text"
          placeholder={items.length === 0 ? emptyLabel : '+ Add'}
          className="text-xs bg-transparent outline-none text-slate-500 placeholder:text-slate-300 w-20 py-0.5"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              addItem(e.currentTarget.value)
              e.currentTarget.value = ''
            }
          }}
          onBlur={(e) => {
            if (e.currentTarget.value.trim()) {
              addItem(e.currentTarget.value)
              e.currentTarget.value = ''
            }
          }}
        />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-slate-900">
      <div className="relative overflow-hidden min-h-screen">
        <div className="pointer-events-none absolute -top-40 right-0 h-80 w-80 rounded-full bg-gradient-to-br from-emerald-200/70 via-teal-200/50 to-transparent blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 left-0 h-80 w-80 rounded-full bg-gradient-to-tr from-sky-200/60 via-slate-200/40 to-transparent blur-3xl" />

        <div className="relative z-10 min-h-screen flex flex-col">
          <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur">
            <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </div>
                <span className="font-semibold text-slate-900">RankInAI</span>
              </div>
              {backHref && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  onClick={() => router.push(backHref)}
                >
                  Back
                </Button>
              )}
            </div>
          </header>

          <div className="flex-1 flex justify-center px-6 py-10">
            <div className="w-full max-w-6xl">
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <aside className="space-y-4 lg:sticky lg:top-24 h-fit">
                  <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-5 shadow-sm backdrop-blur">
                    <div className="flex items-center justify-between">
                      <p className="text-xs uppercase tracking-wide text-slate-400">Setup progress</p>
                      <span className="text-xs text-slate-500">
                        Step {activeStepIndex + 1} of {STEP_META.length}
                      </span>
                    </div>
                    <div className="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-slate-900 via-slate-700 to-slate-600 transition-all"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div className="mt-4 space-y-3">
                      {STEP_META.map((item, index) => {
                        const isComplete = index < activeStepIndex
                        const isActive = index === activeStepIndex
                        return (
                          <div key={item.id} className="flex items-start gap-3">
                            <div
                              className={`mt-0.5 h-6 w-6 rounded-full border flex items-center justify-center ${
                                isComplete
                                  ? 'bg-emerald-500 border-emerald-500 text-white'
                                  : isActive
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-white border-slate-200 text-slate-400'
                              }`}
                            >
                              {isComplete ? (
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              ) : (
                                <span className="text-xs font-semibold">{index + 1}</span>
                              )}
                            </div>
                            <div>
                              <p className={`text-sm font-semibold ${isActive ? 'text-slate-900' : 'text-slate-600'}`}>
                                {item.label}
                              </p>
                              <p className="text-xs text-slate-400">{item.description}</p>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200/70 bg-white/70 p-5 shadow-sm">
                    <p className="text-xs uppercase tracking-wide text-slate-400">What you will get</p>
                    <div className="mt-3 space-y-2 text-sm text-slate-600">
                      <div className="flex items-start gap-2">
                        <span className="mt-1 h-2 w-2 rounded-full bg-emerald-500" />
                        <span>Prompt set tailored to your brand and audience.</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="mt-1 h-2 w-2 rounded-full bg-emerald-500" />
                        <span>Baseline visibility across AI models.</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="mt-1 h-2 w-2 rounded-full bg-emerald-500" />
                        <span>Tracking you can refine as you learn.</span>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                      <span>Estimated time</span>
                      <span className="font-semibold text-slate-700">2-3 minutes</span>
                    </div>
                  </div>

                  {(websiteDisplay || companyName || promptContext) && (
                    <div className="rounded-2xl border border-slate-200/70 bg-white/70 p-5 shadow-sm">
                      <p className="text-xs uppercase tracking-wide text-slate-400">Company snapshot</p>
                      <div className="mt-3 space-y-2 text-sm text-slate-600">
                        {websiteDisplay && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Website</span>
                            <span className="font-medium text-slate-700">{websiteDisplay}</span>
                          </div>
                        )}
                        {companyName && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Company</span>
                            <span className="font-medium text-slate-700">{companyName}</span>
                          </div>
                        )}
                        {promptContext?.industry && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Industry</span>
                            <span className="font-medium text-slate-700">{promptContext.industry}</span>
                          </div>
                        )}
                        {promptContext?.topics?.length ? (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Topic signals</span>
                            <span className="font-medium text-slate-700">{promptContext.topics.length}</span>
                          </div>
                        ) : null}
                        {answers.targetRegions.length > 0 && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Regions</span>
                            <span className="font-medium text-slate-700">{regionSummary}</span>
                          </div>
                        )}
                        {answers.targetLocations.length > 0 && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Cities</span>
                            <span className="font-medium text-slate-700">{answers.targetLocations.length}</span>
                          </div>
                        )}
                        {prompts.length > 0 && (
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-slate-400">Prompts</span>
                            <span className="font-medium text-slate-700">{prompts.length}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </aside>

                <Card className="w-full border-slate-200/80 bg-white text-slate-900 shadow-xl">
                  <CardHeader className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs uppercase tracking-wide text-slate-400">
                        {STEP_META[activeStepIndex]?.label || 'Onboarding'}
                      </span>
                      <span className="text-xs text-slate-400">
                        Step {activeStepIndex + 1} of {STEP_META.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <CardTitle className="text-2xl md:text-3xl">
                        {activeCopy.title}
                      </CardTitle>
                      <CardDescription className="text-slate-500 text-base leading-relaxed">
                        {activeCopy.description}
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent>
                {step === 'url' && (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {error && (
                      <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                        {error}
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="websiteUrl" className="text-slate-700">Website URL</Label>
                      <Input
                        id="websiteUrl"
                        type="url"
                        placeholder="https://yourcompany.com"
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        required
                        disabled={loading}
                        className="border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus-visible:ring-slate-300"
                      />
                      <p className="text-sm text-slate-500">
                        We'll analyze your website to understand your product and generate relevant prompts
                      </p>
                    </div>

                    <Button
                      type="submit"
                      className="w-full bg-slate-900 text-white hover:bg-slate-800"
                      disabled={loading}
                    >
                      {loading ? 'Starting analysis...' : 'Analyze Website'}
                    </Button>
                  </form>
                )}

                {step === 'analyzing' && (
                  <div className="space-y-4">
                    <div className="space-y-3">
                      <AnalysisStep
                        label="Scraping website content"
                        completed={analysisSteps.scraping}
                        active={!analysisSteps.scraping}
                      />
                      <AnalysisStep
                        label="Analyzing your product with AI"
                        completed={analysisSteps.analyzing}
                        active={analysisSteps.scraping && !analysisSteps.analyzing}
                      />
                    </div>

                    <p className="text-sm text-slate-500 text-center">
                      This usually takes 15-30 seconds...
                    </p>
                  </div>
                )}

                {step === 'questions' && (
                  <div className="space-y-5">
                    {error && (
                      <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                        {error}
                      </div>
                    )}

                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      We auto-fill from your site. Everything is optional and editable.
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label className="text-slate-700">
                          Which audiences should we include?
                        </Label>
                        <AudienceTagInput
                          values={answers.targetAudience}
                          onChange={(audiences) => setAnswers(prev => ({ ...prev, targetAudience: audiences }))}
                          placeholder="Type an audience and press Enter"
                        />
                      </div>

                      {/* <div className="space-y-2">
                        <Label htmlFor="useCases" className="text-slate-700">
                          What problems does your product solve?
                        </Label>
                        <Input
                          id="useCases"
                          placeholder="e.g., Save time on invoicing, Track expenses easily, Find nearby restaurants"
                          value={answers.useCases}
                          onChange={(e) => setAnswers(prev => ({ ...prev, useCases: e.target.value }))}
                          className="border-slate-200 bg-white text-slate-900 placeholder:text-slate-400"
                        />
                      </div> */}

                      <RegionAutocomplete
                        selectedRegions={answers.targetRegions}
                        onChange={(regions) => setAnswers(prev => ({ ...prev, targetRegions: regions }))}
                      />

                      <LocationTagInput
                        label="Specific cities or neighborhoods"
                        helper="Optionally add cities to get location-specific rankings and prompts."
                        placeholder="e.g., San Francisco, London, Toronto"
                        value={answers.targetLocations}
                        onChange={(locations) => setAnswers(prev => ({ ...prev, targetLocations: locations }))}
                      />

                      <div className="space-y-2">
                        <Label htmlFor="competitors" className="text-slate-700">
                          Who are your main competitors? (optional)
                          
                        </Label>
                        <Input
                          id="competitors"
                          placeholder="e.g., Competitor A, Competitor B, Competitor C"
                          value={answers.competitors}
                          onChange={(e) => setAnswers(prev => ({ ...prev, competitors: e.target.value }))}
                          className="border-slate-200 bg-white text-slate-900 placeholder:text-slate-400"
                        />
                      </div>
                    </div>

                    <Button
                      onClick={handleQuestionsSubmit}
                      className="w-full bg-slate-900 text-white hover:bg-slate-800"
                      disabled={generatingPersonas}
                    >
                      {generatingPersonas ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Generating personas...
                        </span>
                      ) : (
                        'Continue'
                      )}
                    </Button>
                  </div>
                )}

                {step === 'personas' && (
                  <div className="space-y-5">
                    {error && (
                      <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                        {error}
                      </div>
                    )}

                    <p className="text-sm text-slate-500">
                      We've created customer personas based on your input. You can edit or add more.
                    </p>

                    <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                      {personas.map((persona, index) => (
                        <div key={index} className="p-4 border border-slate-200 rounded-xl bg-white shadow-sm space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-sm font-semibold text-slate-500 shrink-0">
                              {index + 1}
                            </div>
                            <Input
                              placeholder="Persona name (e.g., Busy Parent)"
                              value={persona.name}
                              onChange={(e) => updatePersona(index, 'name', e.target.value)}
                              className="flex-1 border-slate-200 bg-slate-50 text-slate-900 font-semibold text-base h-10"
                            />
                            <button
                              onClick={() => removePersona(index)}
                              className="p-2 text-slate-300 hover:text-rose-500 transition-colors rounded-lg hover:bg-rose-50"
                              title="Remove persona"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                          <textarea
                            placeholder="Describe this persona's needs, goals, and challenges..."
                            value={persona.description}
                            onChange={(e) => updatePersona(index, 'description', e.target.value)}
                            rows={4}
                            className="w-full px-3 py-2.5 text-sm leading-relaxed border border-slate-200 rounded-lg bg-slate-50 text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-300 focus:bg-white transition-colors resize-y min-h-[80px]"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      onClick={addPersona}
                      className="w-full py-2.5 border-2 border-dashed border-slate-200 rounded-lg text-sm text-slate-500 hover:border-slate-300 hover:text-slate-600 transition-colors"
                    >
                      + Add another persona
                    </button>

                    {showAddPersona && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
                        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md mx-4 p-6 space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="text-base font-semibold text-slate-800">Add new persona</h3>
                            <button
                              onClick={() => setShowAddPersona(false)}
                              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                          <div className="space-y-3">
                            <div>
                              <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Name</label>
                              <Input
                                autoFocus
                                placeholder="e.g., Budget-conscious first-time buyer"
                                value={newPersona.name}
                                onChange={(e) => setNewPersona(prev => ({ ...prev, name: e.target.value }))}
                                className="mt-1.5 border-slate-200 bg-slate-50 text-slate-900 font-medium"
                                onKeyDown={(e) => { if (e.key === 'Enter') confirmAddPersona() }}
                              />
                            </div>
                            <div>
                              <label className="text-xs font-medium text-slate-500 uppercase tracking-wide">Description</label>
                              <textarea
                                placeholder="Describe this persona's needs, goals, and challenges..."
                                value={newPersona.description}
                                onChange={(e) => setNewPersona(prev => ({ ...prev, description: e.target.value }))}
                                rows={4}
                                className="mt-1.5 w-full px-3 py-2.5 text-sm leading-relaxed border border-slate-200 rounded-lg bg-slate-50 text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-300 focus:bg-white transition-colors resize-y min-h-[100px]"
                              />
                            </div>
                          </div>
                          <div className="flex gap-3 pt-2">
                            <Button
                              variant="outline"
                              onClick={() => setShowAddPersona(false)}
                              className="flex-1 border-slate-200"
                            >
                              Cancel
                            </Button>
                            <Button
                              onClick={confirmAddPersona}
                              disabled={!newPersona.name.trim()}
                              className="flex-1 bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
                            >
                              Add Persona
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {promptContext && (
                      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Prompt context</p>
                          <span className="text-xs text-slate-400">Click any field to edit</span>
                        </div>

                        <div className="grid gap-4 text-sm text-slate-700">
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Brand</label>
                            <input
                              type="text"
                              value={promptContext.brandName}
                              onChange={(e) => updateContextField('brandName', e.target.value)}
                              className="mt-1 w-full text-sm font-medium text-slate-800 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none py-0.5 transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Product / service</label>
                            <input
                              type="text"
                              value={promptContext.productName}
                              onChange={(e) => updateContextField('productName', e.target.value)}
                              placeholder="e.g., Property listing portal"
                              className="mt-1 w-full text-sm text-slate-700 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none py-0.5 placeholder:text-slate-300 transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Industry</label>
                            <input
                              type="text"
                              value={promptContext.industry}
                              onChange={(e) => updateContextField('industry', e.target.value)}
                              placeholder="e.g., Real Estate Technology"
                              className="mt-1 w-full text-sm text-slate-700 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-slate-400 focus:outline-none py-0.5 placeholder:text-slate-300 transition-colors"
                            />
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Overview</label>
                            <textarea
                              value={promptContext.overview}
                              onChange={(e) => updateContextField('overview', e.target.value)}
                              rows={4}
                              placeholder="Brief description of the company..."
                              className="mt-1.5 w-full text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-lg py-2.5 px-3 placeholder:text-slate-300 transition-colors resize-y min-h-[90px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-slate-300 focus:bg-white"
                            />
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-4 space-y-4">
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Target users</label>
                            <div className="mt-2">
                              {renderEditableChips(promptContext.targetUsers, 'targetUsers', 'Add target user...')}
                            </div>
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Key capabilities</label>
                            <div className="mt-2">
                              {renderEditableChips(promptContext.keyFeatures, 'keyFeatures', 'Add capability...')}
                            </div>
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Pain points</label>
                            <div className="mt-2">
                              {renderEditableChips(promptContext.painPoints, 'painPoints', 'Add pain point...')}
                            </div>
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">
                              Region / service area {promptContext.isLocationBased ? '(location-based)' : '(global)'}
                            </label>
                            <div className="mt-2">
                              {renderChips(promptContext.locations, 'No region set (global prompts)')}
                            </div>
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">Personas included</label>
                            <div className="mt-2">
                              {renderChips(
                                personas.map(persona => persona.name).filter(Boolean),
                                'No personas yet'
                              )}
                            </div>
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">
                              Topic signals ({promptContext.topics.length})
                            </label>
                            <div className="mt-2 max-h-28 overflow-y-auto pr-1">
                              {renderEditableChips(promptContext.topics, 'topics', 'Add topic...')}
                            </div>
                          </div>
                          <div>
                            <label className="text-xs uppercase tracking-wide text-slate-400">
                              Known competitors
                            </label>
                            <div className="mt-2 max-h-24 overflow-y-auto pr-1">
                              {renderEditableChips(promptContext.competitors, 'competitors', 'Add competitor...')}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <Button
                      onClick={handlePersonasConfirm}
                      className="w-full bg-slate-900 text-white hover:bg-slate-800"
                      disabled={generatingPrompts || personas.length === 0}
                    >
                      {generatingPrompts ? (
                        <span className="flex items-center gap-2">
                          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Generating prompts...
                        </span>
                      ) : (
                        'Generate Prompts'
                      )}
                    </Button>
                  </div>
                )}

                {step === 'select' && (
                  <div className="space-y-4">
                    {error && (
                      <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                        {error}
                      </div>
                    )}

                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      Start with 15-30 prompts for a fast baseline. You can refine the set anytime.
                    </div>

                    {loadingPrompts ? (
                      <div className="text-center text-sm text-slate-500">Loading prompts...</div>
                    ) : prompts.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center">
                        <p className="text-sm text-slate-500">No prompts were generated yet.</p>
                        <Button
                          onClick={regeneratePrompts}
                          className="mt-4 bg-slate-900 text-white hover:bg-slate-800"
                        >
                          Regenerate Prompts
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-sm text-slate-500">
                          <span>{selectedPromptIds.length} of {prompts.length} total selected</span>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              onClick={() => {
                                const bucketPrompts = prompts.filter((p: any) => (p.category || 'general') === activeBucket)
                                toggleBucketAll(bucketPrompts)
                              }}
                            >
                              {prompts.filter((p: any) => (p.category || 'general') === activeBucket).every((p: any) => selectedPromptIds.includes(p.id))
                                ? 'Deselect bucket'
                                : 'Select bucket'}
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            onClick={() => selectTopNPerBucket(5)}
                          >
                            Top 5 per bucket
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            onClick={() => selectTopNPerBucket(10)}
                          >
                            Top 10 per bucket
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            onClick={selectAllPrompts}
                          >
                            Select all prompts
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            onClick={clearAllPrompts}
                          >
                            Clear selection
                          </Button>
                        </div>

                        {/* Bucket filter tabs */}
                        <div className="flex items-center gap-2">
                          {(['discovery', 'comparison', 'trust_validation'] as const).map((bucket) => {
                            const meta = BUCKET_META[bucket]
                            const isActive = activeBucket === bucket
                            return (
                              <button
                                key={bucket}
                                type="button"
                                onClick={() => setActiveBucket(bucket)}
                                className={`px-4 py-1.5 rounded-full text-sm font-medium transition-all ${
                                  isActive
                                    ? `${meta.bg} ${meta.color} border ${meta.border}`
                                    : 'bg-white text-slate-500 border border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                {meta.label}
                              </button>
                            )
                          })}
                        </div>

                        <Input
                          className="border-slate-200 bg-white text-slate-900"
                          placeholder="Search prompts"
                          value={searchQuery}
                          onChange={(event) => setSearchQuery(event.target.value)}
                        />

                        <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                          {filteredPrompts
                            .filter((p: any) => (p.category || 'general') === activeBucket)
                            .map((prompt: any) => (
                              <label
                                key={prompt.id}
                                className="flex items-start gap-3 p-3 text-sm cursor-pointer hover:bg-slate-50"
                              >
                                <input
                                  type="checkbox"
                                  className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-400"
                                  checked={selectedPromptIds.includes(prompt.id)}
                                  onChange={() => togglePrompt(prompt.id)}
                                />
                                <div>
                                  <p className="text-slate-700">{prompt.promptText}</p>
                                  <p className="text-xs text-slate-400 mt-1">
                                    Persona: {prompt.targetPersona || 'General User'}
                                  </p>
                                </div>
                              </label>
                            ))}
                        </div>

                        <Button
                          onClick={handleStartTracking}
                          className="w-full bg-slate-900 text-white hover:bg-slate-800"
                          disabled={savingSelection || selectedPromptIds.length === 0}
                        >
                          {savingSelection ? 'Saving selection...' : 'Start tracking'}
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
  )
}

function AnalysisStep({
  label,
  completed,
  active,
}: {
  label: string
  completed: boolean
  active: boolean
}) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`w-6 h-6 rounded-full flex items-center justify-center ${
          completed
            ? 'bg-emerald-500'
            : active
            ? 'bg-emerald-100 animate-pulse'
            : 'bg-slate-200'
        }`}
      >
        {completed ? (
          <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        ) : active ? (
          <div className="w-2 h-2 bg-emerald-500 rounded-full" />
        ) : null}
      </div>
      <span className={`text-sm ${completed || active ? 'text-slate-700' : 'text-slate-400'}`}>
        {label}
      </span>
    </div>
  )
}

// Region autocomplete multi-select component
function RegionAutocomplete({
  selectedRegions,
  onChange,
}: {
  selectedRegions: string[]
  onChange: (regions: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const filteredRegions = useMemo(() => {
    if (!query.trim()) return ALL_REGIONS.filter(r => !selectedRegions.includes(r.id)).slice(0, 12)
    const q = query.toLowerCase()
    return ALL_REGIONS
      .filter(r => !selectedRegions.includes(r.id) && r.label.toLowerCase().includes(q))
      .slice(0, 8)
  }, [query, selectedRegions])

  const selectedItems = useMemo(
    () => selectedRegions.map(id => ALL_REGIONS.find(r => r.id === id)).filter(Boolean) as typeof ALL_REGIONS,
    [selectedRegions]
  )

  const addRegion = useCallback((regionId: string) => {
    if (regionId === 'GLOBAL') {
      onChange(['GLOBAL'])
    } else {
      const newRegions = selectedRegions.filter(r => r !== 'GLOBAL')
      if (!newRegions.includes(regionId)) {
        onChange([...newRegions, regionId])
      }
    }
    setQuery('')
    setHighlightedIndex(0)
    inputRef.current?.focus()
  }, [selectedRegions, onChange])

  const removeRegion = useCallback((regionId: string) => {
    const newRegions = selectedRegions.filter(r => r !== regionId)
    onChange(newRegions)
    inputRef.current?.focus()
  }, [selectedRegions, onChange])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex(i => Math.min(i + 1, filteredRegions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (filteredRegions[highlightedIndex]) {
        addRegion(filteredRegions[highlightedIndex].id)
      }
    } else if (e.key === 'Backspace' && !query && selectedRegions.length > 0) {
      const last = selectedRegions[selectedRegions.length - 1]
      removeRegion(last)
    } else if (e.key === 'Escape') {
      setIsOpen(false)
    }
  }

  return (
    <div className="space-y-3">
      <Label className="text-slate-700">
        Which regions or countries do you want to track? <span className="text-slate-400 font-normal">(City drill-down below)</span>
      </Label>

      <div className="relative">
        {/* Input with chips */}
        <div
          className="flex flex-wrap items-center gap-2 min-h-[48px] px-3 py-2 rounded-lg border border-slate-200 bg-white focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500 transition-all cursor-text"
          onClick={() => inputRef.current?.focus()}
        >
          {selectedItems.map(region => (
            <span
              key={region.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-sm text-emerald-700 font-medium"
            >
              <span>{region.icon}</span>
              {region.label}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  removeRegion(region.id)
                }}
                className="ml-0.5 w-4 h-4 rounded-full flex items-center justify-center hover:bg-emerald-200 transition-colors text-emerald-500 hover:text-emerald-700"
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setIsOpen(true)
              setHighlightedIndex(0)
            }}
            onFocus={() => setIsOpen(true)}
            onBlur={() => {
              // Delay to allow click on dropdown
              setTimeout(() => setIsOpen(false), 200)
            }}
            onKeyDown={handleKeyDown}
            placeholder={selectedItems.length === 0 ? 'Type a country or region...' : 'Add more...'}
            className="flex-1 min-w-[120px] outline-none bg-transparent text-sm text-slate-700 placeholder:text-slate-400"
          />
        </div>

        {/* Dropdown */}
        {isOpen && filteredRegions.length > 0 && (
          <div
            ref={dropdownRef}
            className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden max-h-60 overflow-y-auto"
          >
            {filteredRegions.map((region, index) => (
              <button
                key={region.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  addRegion(region.id)
                }}
                onMouseEnter={() => setHighlightedIndex(index)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                  index === highlightedIndex
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="text-lg">{region.icon}</span>
                <span className="text-sm font-medium">{region.label}</span>
              </button>
            ))}
          </div>
        )}

        {isOpen && query && filteredRegions.length === 0 && (
          <div className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg p-4 text-center text-sm text-slate-500">
            No matching regions found for "{query}"
          </div>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Type to search countries and regions. Select "Global" for worldwide reach. Add cities below for city-level prompts and rankings.
      </p>
    </div>
  )
}

function AudienceTagInput({
  values,
  onChange,
  placeholder,
}: {
  values: string[]
  onChange: (audiences: string[]) => void
  placeholder: string
}) {
  const [inputValue, setInputValue] = useState('')

  const addAudience = useCallback((rawValue: string) => {
    const parts = rawValue
      .split(/[\n,]+/)
      .map(part => part.trim())
      .filter(Boolean)
    if (parts.length === 0) return

    const existing = new Set(values.map(item => item.toLowerCase()))
    const next = [...values]
    for (const part of parts) {
      if (!existing.has(part.toLowerCase())) {
        existing.add(part.toLowerCase())
        next.push(part)
      }
    }
    onChange(next)
  }, [values, onChange])

  const removeAudience = useCallback((index: number) => {
    onChange(values.filter((_, i) => i !== index))
  }, [values, onChange])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      if (inputValue.trim()) {
        addAudience(inputValue)
        setInputValue('')
      }
    } else if (e.key === 'Backspace' && !inputValue && values.length > 0) {
      removeAudience(values.length - 1)
    }
  }

  const handleBlur = () => {
    if (inputValue.trim()) {
      addAudience(inputValue)
      setInputValue('')
    }
  }

  return (
    <div>
      <div
        className="flex flex-wrap items-center gap-2 min-h-[48px] px-3 py-2 rounded-lg border border-slate-200 bg-white focus-within:border-slate-900 focus-within:ring-1 focus-within:ring-slate-900 transition-all cursor-text"
        onClick={() => {
          const input = document.getElementById('audience-input')
          if (input instanceof HTMLInputElement) input.focus()
        }}
      >
        {values.map((audience, index) => (
          <span
            key={`${audience}-${index}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-sm text-blue-700 font-medium"
          >
            {audience}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                removeAudience(index)
              }}
              className="ml-0.5 w-4 h-4 rounded-full flex items-center justify-center hover:bg-blue-200 transition-colors text-blue-400 hover:text-blue-600"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        ))}
        <input
          id="audience-input"
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={values.length === 0 ? placeholder : 'Add another audience...'}
          className="flex-1 min-w-[160px] outline-none bg-transparent text-sm text-slate-700 placeholder:text-slate-400"
        />
      </div>
      <p className="text-xs text-slate-500 mt-1.5">Press Enter or comma to add. Backspace to remove the last one.</p>
    </div>
  )
}

function LocationTagInput({
  label,
  helper,
  placeholder,
  value,
  onChange,
}: {
  label: string
  helper: string
  placeholder: string
  value: string[]
  onChange: (locations: string[]) => void
}) {
  const [inputValue, setInputValue] = useState('')

  const addLocations = useCallback((rawValue: string) => {
    const parts = rawValue
      .split(/[\n,]+/)
      .map(part => part.trim())
      .filter(Boolean)
    if (parts.length === 0) return

    const existing = new Set(value.map(item => item.toLowerCase()))
    const next = [...value]
    for (const part of parts) {
      const normalized = part.toLowerCase()
      if (!existing.has(normalized)) {
        existing.add(normalized)
        next.push(part)
      }
    }
    onChange(next)
  }, [value, onChange])

  const removeLocation = useCallback((index: number) => {
    const next = value.filter((_, i) => i !== index)
    onChange(next)
  }, [value, onChange])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      if (inputValue.trim()) {
        addLocations(inputValue)
        setInputValue('')
      }
    } else if (event.key === 'Backspace' && !inputValue && value.length > 0) {
      removeLocation(value.length - 1)
    }
  }

  const handleBlur = () => {
    if (inputValue.trim()) {
      addLocations(inputValue)
      setInputValue('')
    }
  }

  return (
    <div className="space-y-3">
      <Label className="text-slate-700">
        {label} <span className="text-slate-400 font-normal">(optional)</span>
      </Label>
      <div
        className="flex flex-wrap items-center gap-2 min-h-[48px] px-3 py-2 rounded-lg border border-slate-200 bg-white focus-within:border-slate-900 focus-within:ring-1 focus-within:ring-slate-900 transition-all cursor-text"
        onClick={() => {
          const input = document.getElementById('location-input')
          if (input instanceof HTMLInputElement) input.focus()
        }}
      >
        {value.map((location, index) => (
          <span
            key={`${location}-${index}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-sm text-slate-700 font-medium"
          >
            {location}
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                removeLocation(index)
              }}
              className="ml-0.5 w-4 h-4 rounded-full flex items-center justify-center hover:bg-slate-200 transition-colors text-slate-400 hover:text-slate-600"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        ))}
        <input
          id="location-input"
          type="text"
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          placeholder={value.length === 0 ? placeholder : 'Add another city...'}
          className="flex-1 min-w-[160px] outline-none bg-transparent text-sm text-slate-700 placeholder:text-slate-400"
        />
      </div>
      <p className="text-xs text-slate-500">{helper}</p>
    </div>
  )
}
