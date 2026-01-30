'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import api from '@/lib/api'

export default function CompanyProfilePage() {
  const params = useParams()
  const router = useRouter()
  const companyId = params.id as string

  const [company, setCompany] = useState<any>(null)
  const [marketAnalysis, setMarketAnalysis] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'overview' | 'analysis' | 'scraped' | 'market'>('overview')

  useEffect(() => {
    loadCompany()
  }, [companyId])

  const loadCompany = async () => {
    try {
      const [companyResponse, marketResponse] = await Promise.all([
        api.get(`/companies/${companyId}`),
        api.get(`/companies/${companyId}/market-analysis`).catch(() => ({ data: { analysis: null } })),
      ])
      setCompany(companyResponse.data.company)
      setMarketAnalysis(marketResponse.data.analysis)
    } catch (err) {
      console.error('Failed to load company:', err)
    } finally {
      setLoading(false)
    }
  }

  const reanalyze = async () => {
    if (!confirm('Re-analyze this company? This will overwrite existing data.')) return

    try {
      setLoading(true)
      await api.post('/companies', {
        websiteUrl: company.websiteUrl,
        name: company.name,
      })
      alert('Re-analysis started! This may take a few minutes.')
      setTimeout(loadCompany, 3000)
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to start re-analysis')
    } finally {
      setLoading(false)
    }
  }

  const stats = useMemo(() => {
    if (!company) return []
    return [
      { label: 'Keywords', value: company.keywords?.length || 0 },
      { label: 'Competitors', value: company.competitors?.length || 0 },
      { label: 'Prompts', value: company.prompts?.length || 0 },
    ]
  }, [company])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f8fb] text-slate-900">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-slate-900" />
      </div>
    )
  }

  if (!company) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f7f8fb] text-slate-900">
        <div className="text-center">
          <h2 className="text-2xl font-semibold mb-2">Company not found</h2>
          <Button onClick={() => router.push('/dashboard')}>Go to Dashboard</Button>
        </div>
      </div>
    )
  }

  const analyzedData = company.analyzedData || {}
  const scrapedContent = company.rawScrapedContent || []

  return (
    <div className="min-h-screen bg-[#f7f8fb] text-slate-900">
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 right-0 h-80 w-80 rounded-full bg-gradient-to-br from-emerald-200/70 via-teal-200/50 to-transparent blur-3xl" />
        <div className="relative z-10">
          <div className="border-b border-slate-200/70 bg-white/80 backdrop-blur sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
              <div className="flex items-center gap-6">
                <Link href="/dashboard" className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center">
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                  </div>
                  <span className="font-semibold text-slate-900">RankInAI</span>
                </Link>

                <nav className="hidden md:flex items-center gap-2 text-sm text-slate-500">
                  <Link href="/dashboard" className="px-3 py-1 rounded-full hover:bg-slate-100">Dashboard</Link>
                  <Link href={`/companies/${companyId}/brand-hub`} className="px-3 py-1 rounded-full hover:bg-slate-100">Brand Hub</Link>
                  <Link href={`/companies/${companyId}/analytics`} className="px-3 py-1 rounded-full hover:bg-slate-100">Visibility</Link>
                  <Link href={`/companies/${companyId}/prompts`} className="px-3 py-1 rounded-full hover:bg-slate-100">Prompts</Link>
                  <Link href={`/companies/${companyId}/platforms`} className="px-3 py-1 rounded-full hover:bg-slate-100">Platforms</Link>
                  <Link href={`/companies/${companyId}/citations`} className="px-3 py-1 rounded-full hover:bg-slate-100">Citations</Link>
                  <Link href={`/companies/${companyId}/competitors`} className="px-3 py-1 rounded-full hover:bg-slate-100">Competitors</Link>
                  <Link href={`/companies/${companyId}/leaderboard`} className="px-3 py-1 rounded-full hover:bg-slate-100">Leaderboard</Link>
                </nav>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                onClick={() => router.push('/dashboard')}
              >
                Back to Dashboard
              </Button>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
            {company?.analysisStatus !== 'COMPLETED' && (
              <Card className="border-amber-200 bg-amber-50/80">
                <CardContent className="p-4 text-sm text-amber-700">
                  {company?.analysisStatus === 'PROCESSING'
                    ? 'Analysis is still running. Refresh in a few minutes to see full insights.'
                    : 'Analysis failed or incomplete. Re-analyze the company to restore insights.'}
                </CardContent>
              </Card>
            )}
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <p className="text-xs uppercase tracking-[0.25em] text-slate-500">Company profile</p>
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center overflow-hidden">
                    {company.logoUrl ? (
                      <img src={company.logoUrl} alt={`${company.name} logo`} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-lg font-semibold text-slate-500">{company.name?.[0]}</span>
                    )}
                  </div>
                  <h1 className="text-3xl font-semibold">{company.name}</h1>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
                  <a
                    href={company.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-slate-700"
                  >
                    {company.websiteUrl}
                  </a>
                  {company.industry && (
                    <span className="px-2 py-1 rounded-full border border-slate-200 bg-white text-slate-600">
                      {company.industry}
                    </span>
                  )}
                  <StatusBadge status={company.analysisStatus} />
                </div>
                {company.lastAnalyzedAt && (
                  <p className="text-xs text-slate-400">
                    Last analyzed: {new Date(company.lastAnalyzedAt).toLocaleString()}
                  </p>
                )}
              </div>
              <Button size="sm" className="bg-slate-900 text-white hover:bg-slate-800" onClick={reanalyze}>
                Re-analyze
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 text-sm">
              {['overview', 'analysis', 'market', 'scraped'].map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab as typeof activeTab)}
                  className={`px-3 py-1 rounded-full border ${
                    activeTab === tab
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {tab === 'overview' && 'Overview'}
                  {tab === 'analysis' && 'AI Analysis'}
                  {tab === 'market' && 'Market Analysis'}
                  {tab === 'scraped' && 'Scraped Data'}
                </button>
              ))}
            </div>

            {activeTab === 'overview' && (
              <div className="space-y-6">
                <Card className="border-slate-200 bg-white">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between gap-6">
                      <div className="space-y-3">
                        <h2 className="text-lg font-semibold">Company overview</h2>
                        <p className="text-sm text-slate-500 whitespace-pre-wrap">
                          {company.overview || 'No overview available yet.'}
                        </p>
                      </div>
                      <div className="flex flex-col gap-2 text-sm text-slate-500">
                        <Link href={`/companies/${companyId}/analytics`} className="hover:text-slate-700">
                          View visibility →
                        </Link>
                        <Link href={`/companies/${companyId}/prompts`} className="hover:text-slate-700">
                          View prompts →
                        </Link>
                        <Link href={`/companies/${companyId}/competitors`} className="hover:text-slate-700">
                          View competitors →
                        </Link>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid gap-6 md:grid-cols-3">
                  {stats.map(stat => (
                    <Card key={stat.label} className="border-slate-200 bg-white">
                      <CardContent className="p-5">
                        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">{stat.label}</p>
                        <p className="text-2xl font-semibold mt-2">{stat.value}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                {company.keywords && company.keywords.length > 0 && (
                  <Card className="border-slate-200 bg-white">
                    <CardContent className="p-6">
                      <h2 className="text-lg font-semibold mb-3">Keywords</h2>
                      <div className="flex flex-wrap gap-2">
                        {company.keywords.map((keyword: string, i: number) => (
                          <Badge key={i} variant="secondary">{keyword}</Badge>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {activeTab === 'analysis' && (
              <div className="space-y-6">
                {Object.keys(analyzedData).length === 0 ? (
                  <Card className="border-dashed border-slate-300 bg-white">
                    <CardContent className="p-6 text-center">
                      <h3 className="text-lg font-semibold mb-2">No AI analysis yet</h3>
                      <p className="text-sm text-slate-500 mb-4">
                        {company.analysisStatus === 'PROCESSING'
                          ? 'Analysis in progress...'
                          : 'Click Re-analyze to start AI analysis.'}
                      </p>
                      {company.analysisStatus !== 'PROCESSING' && (
                        <Button onClick={reanalyze} className="bg-slate-900 text-white hover:bg-slate-800">
                          Start analysis
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    {Array.isArray(analyzedData.targetAudience) && analyzedData.targetAudience.length > 0 && (
                      <Card className="border-slate-200 bg-white">
                        <CardContent className="p-6">
                          <h2 className="text-lg font-semibold mb-3">Target audience</h2>
                          <ul className="space-y-2 text-sm text-slate-600">
                            {analyzedData.targetAudience.map((audience: string, i: number) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="text-emerald-500">•</span>
                                {audience}
                              </li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}

                    {Array.isArray(analyzedData.keyFeatures) && analyzedData.keyFeatures.length > 0 && (
                      <Card className="border-slate-200 bg-white">
                        <CardContent className="p-6">
                          <h2 className="text-lg font-semibold mb-3">Key features</h2>
                          <ul className="space-y-2 text-sm text-slate-600">
                            {analyzedData.keyFeatures.map((feature: string, i: number) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="text-emerald-500">•</span>
                                {feature}
                              </li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}

                    {Array.isArray(analyzedData.uniqueSellingPropositions) && analyzedData.uniqueSellingPropositions.length > 0 && (
                      <Card className="border-slate-200 bg-white">
                        <CardContent className="p-6">
                          <h2 className="text-lg font-semibold mb-3">Unique selling propositions</h2>
                          <ul className="space-y-2 text-sm text-slate-600">
                            {analyzedData.uniqueSellingPropositions.map((usp: string, i: number) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="text-emerald-500">•</span>
                                {usp}
                              </li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}

                    <div className="grid gap-6 md:grid-cols-2">
                      {analyzedData.companyType && (
                        <Card className="border-slate-200 bg-white">
                          <CardContent className="p-6">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Company type</p>
                            <p className="text-lg font-semibold mt-2">{analyzedData.companyType}</p>
                          </CardContent>
                        </Card>
                      )}

                      {analyzedData.pricingModel && (
                        <Card className="border-slate-200 bg-white">
                          <CardContent className="p-6">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Pricing model</p>
                            <p className="text-sm text-slate-600 mt-2">{analyzedData.pricingModel}</p>
                          </CardContent>
                        </Card>
                      )}
                    </div>

                    {(analyzedData.productName || analyzedData.tagline) && (
                      <Card className="border-slate-200 bg-white">
                        <CardContent className="p-6 space-y-3">
                          <h2 className="text-lg font-semibold">Product details</h2>
                          {analyzedData.productName && (
                            <div>
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Product name</p>
                              <p className="text-sm text-slate-600 mt-1">{analyzedData.productName}</p>
                            </div>
                          )}
                          {analyzedData.tagline && (
                            <div>
                              <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Tagline</p>
                              <p className="text-sm text-slate-600 mt-1">{analyzedData.tagline}</p>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTab === 'market' && (
              <div className="space-y-6">
                {marketAnalysis ? (
                  <>
                    <div className="grid gap-6 md:grid-cols-3">
                      <StatCard label="Estimated share of voice" value={`${marketAnalysis.estimatedShareOfVoice}%`} caption="AI-generated estimate" />
                      <StatCard label="Brand visibility" value={`${marketAnalysis.brandVisibilityScore}/100`} caption="Market presence score" />
                      <StatCard label="Market position" value={marketAnalysis.marketPosition} caption="Category standing" />
                    </div>

                    <Card className="border-slate-200 bg-white">
                      <CardContent className="p-6">
                        <h2 className="text-lg font-semibold mb-2">Market presence</h2>
                        <p className="text-sm text-slate-600">{marketAnalysis.industryPresence}</p>
                      </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white">
                      <CardContent className="p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-lg font-semibold">Competitive strength</h2>
                          <span className="text-sm text-slate-500">{marketAnalysis.competitiveStrength}/100</span>
                        </div>
                        <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500" style={{ width: `${marketAnalysis.competitiveStrength}%` }} />
                        </div>
                        <div className="grid gap-4 md:grid-cols-2 text-sm text-slate-600">
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Est. market share</p>
                            <p className="text-lg font-semibold mt-1">{marketAnalysis.estimatedMarketShare}%</p>
                          </div>
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Brand visibility</p>
                            <p className="text-lg font-semibold mt-1">{marketAnalysis.brandVisibilityScore}/100</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {Array.isArray(marketAnalysis.recommendedActions) && marketAnalysis.recommendedActions.length > 0 && (
                      <Card className="border-slate-200 bg-white">
                        <CardContent className="p-6">
                          <h2 className="text-lg font-semibold mb-3">Recommended actions</h2>
                          <ul className="space-y-2 text-sm text-slate-600">
                            {marketAnalysis.recommendedActions.map((action: string, i: number) => (
                              <li key={i} className="flex items-start gap-2">
                                <span className="text-emerald-500">{i + 1}.</span>
                                {action}
                              </li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    )}

                    <Card className="border-amber-200 bg-amber-50/80">
                      <CardContent className="p-5 text-sm text-amber-700">
                        AI-generated metrics are directional. Run simulations to validate results.
                      </CardContent>
                    </Card>
                  </>
                ) : (
                  <Card className="border-dashed border-slate-300 bg-white">
                    <CardContent className="p-6 text-center">
                      <h3 className="text-lg font-semibold mb-2">No market analysis yet</h3>
                      <p className="text-sm text-slate-500 mb-4">
                        {company.analysisStatus === 'PROCESSING'
                          ? 'Market analysis in progress...'
                          : 'Click Re-analyze to generate market analysis.'}
                      </p>
                      {company.analysisStatus !== 'PROCESSING' && (
                        <Button onClick={reanalyze} className="bg-slate-900 text-white hover:bg-slate-800">
                          Start analysis
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {activeTab === 'scraped' && (
              <div className="space-y-6">
                {scrapedContent.length === 0 ? (
                  <Card className="border-dashed border-slate-300 bg-white">
                    <CardContent className="p-6 text-center text-sm text-slate-500">
                      {company.analysisStatus === 'PROCESSING'
                        ? 'Scraping in progress...'
                        : 'Click Re-analyze to scrape website data.'}
                    </CardContent>
                  </Card>
                ) : (
                  scrapedContent.map((page: any, pageIndex: number) => (
                    <Card key={pageIndex} className="border-slate-200 bg-white">
                      <CardContent className="p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Page {pageIndex + 1}</p>
                            {page.title && <h3 className="text-lg font-semibold">{page.title}</h3>}
                          </div>
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm text-slate-500 hover:text-slate-700"
                          >
                            Open page →
                          </a>
                        </div>

                        {page.metaDescription && (
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Meta description</p>
                            <p className="text-sm text-slate-600 mt-1">{page.metaDescription}</p>
                          </div>
                        )}

                        {page.headings && (
                          <div className="text-sm text-slate-600">
                            {page.headings.h1 && page.headings.h1.length > 0 && (
                              <div>
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">H1</p>
                                {page.headings.h1.map((h: string, i: number) => (
                                  <p key={i} className="font-medium">{h}</p>
                                ))}
                              </div>
                            )}
                            {page.headings.h2 && page.headings.h2.length > 0 && (
                              <div className="mt-2">
                                <p className="text-xs uppercase tracking-[0.2em] text-slate-400">H2</p>
                                {page.headings.h2.slice(0, 5).map((h: string, i: number) => (
                                  <p key={i}>{h}</p>
                                ))}
                                {page.headings.h2.length > 5 && (
                                  <p className="text-xs text-slate-400 mt-1">+{page.headings.h2.length - 5} more</p>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {page.bodyText && (
                          <div>
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">Body text preview</p>
                            <p className="text-sm text-slate-500 mt-1 line-clamp-6">
                              {page.bodyText.substring(0, 500)}...
                            </p>
                          </div>
                        )}

                        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                          {page.images && page.images.length > 0 && (
                            <span>{page.images.length} images found</span>
                          )}
                          {page.links && page.links.length > 0 && (
                            <span>{page.links.length} links found</span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const statusConfig = {
    PENDING: { label: 'Pending', color: 'bg-slate-100 text-slate-500' },
    PROCESSING: { label: 'Processing', color: 'bg-amber-100 text-amber-700' },
    COMPLETED: { label: 'Completed', color: 'bg-emerald-100 text-emerald-700' },
    FAILED: { label: 'Failed', color: 'bg-rose-100 text-rose-700' },
  }

  const config = statusConfig[status as keyof typeof statusConfig] || statusConfig.PENDING

  return (
    <span className={`px-2 py-1 text-xs rounded-full ${config.color}`}>
      {config.label}
    </span>
  )
}

function StatCard({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <Card className="border-slate-200 bg-white">
      <CardContent className="p-5 space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</p>
        <p className="text-2xl font-semibold">{value}</p>
        <p className="text-xs text-slate-500">{caption}</p>
      </CardContent>
    </Card>
  )
}
