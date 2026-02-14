import prisma from '../lib/db'
import { MediaType, MentionStatus, Prisma } from '@prisma/client'
import * as cheerio from 'cheerio'
import type { EnhancedCitationInput } from '../types/citations'
import { getDomainTrustTier, getDomainTrustTierBatch, getTrustTierWeight, TrustTier } from '../config/domain-authority'

// Social media domains for media type detection
const SOCIAL_DOMAINS = new Set([
  'linkedin.com',
  'reddit.com',
  'twitter.com',
  'x.com',
  'facebook.com',
  'instagram.com',
  'youtube.com',
  'tiktok.com',
  'medium.com',
  'quora.com',
  'pinterest.com',
  'tumblr.com',
  'discord.com',
  'slack.com',
  'threads.net',
])

// Subdomains that indicate social
const SOCIAL_SUBDOMAINS = [
  'sg.linkedin.com',
  'in.linkedin.com',
  'uk.linkedin.com',
]

const TRACKING_PARAM_PREFIXES = ['utm_', 'uta_', 'icid', 'ref_', 'ref', 'fbclid', 'gclid', 'gbraid', 'wbraid']
const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'gbraid',
  'wbraid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'mkt_tok',
  'ref',
  'ref_src',
  'ref_url',
  'source',
  'utm',
])

const COMPANY_SUFFIXES = new Set([
  'inc',
  'inc.',
  'llc',
  'l.l.c',
  'ltd',
  'ltd.',
  'limited',
  'corp',
  'corp.',
  'corporation',
  'co',
  'co.',
  'company',
  'gmbh',
  'sa',
  'plc',
])

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

interface CitationInput {
  url: string
  title?: string
  position?: number
}

interface ProcessedCitation {
  url: string
  title?: string
  domain: string
  mediaType: MediaType
  position?: number
}

export class CitationService {
  private normalizeUrl(rawUrl: string): string {
    try {
      const withScheme = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`
      const urlObj = new URL(withScheme)
      urlObj.hash = ''
      urlObj.username = ''
      urlObj.password = ''

      urlObj.hostname = urlObj.hostname.toLowerCase()
      if (urlObj.hostname.startsWith('www.')) {
        urlObj.hostname = urlObj.hostname.slice(4)
      }

      const params = new URLSearchParams(urlObj.search)
      for (const key of Array.from(params.keys())) {
        const normalizedKey = key.toLowerCase()
        if (TRACKING_PARAMS.has(normalizedKey)) {
          params.delete(key)
          continue
        }
        if (TRACKING_PARAM_PREFIXES.some(prefix => normalizedKey.startsWith(prefix))) {
          params.delete(key)
        }
      }
      const sortedParams = new URLSearchParams(Array.from(params.entries()).sort())
      urlObj.search = sortedParams.toString()

      if (urlObj.pathname.length > 1 && urlObj.pathname.endsWith('/')) {
        urlObj.pathname = urlObj.pathname.slice(0, -1)
      }

      if (urlObj.port === '80' || urlObj.port === '443') {
        urlObj.port = ''
      }

      return urlObj.toString()
    } catch {
      return rawUrl.trim()
    }
  }

  private normalizeTextForMatch(text: string): string {
    return text
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  private buildMentionTerms(companyName: string, companyKeywords: string[] = []): {
    terms: string[]
    compactTerms: string[]
  } {
    const normalizedName = this.normalizeTextForMatch(companyName)
    const nameTokens = normalizedName.split(' ').filter(Boolean)
    const trimmedNameTokens = nameTokens.filter(token => !COMPANY_SUFFIXES.has(token))
    const trimmedName = trimmedNameTokens.join(' ')

    const termCandidates = new Set<string>([
      normalizedName,
      trimmedName,
      ...companyKeywords.map(keyword => this.normalizeTextForMatch(keyword)),
    ])

    const terms = Array.from(termCandidates)
      .map(term => term.trim())
      .filter(term => term.length >= 2)

    const compactTerms = terms
      .map(term => term.replace(/\s+/g, ''))
      .filter(term => term.length >= 4)

    return { terms, compactTerms }
  }

  private textHasMention(text: string, companyName: string, companyKeywords: string[] = []): boolean {
    const normalizedText = this.normalizeTextForMatch(text)
    if (!normalizedText) return false

    const { terms, compactTerms } = this.buildMentionTerms(companyName, companyKeywords)
    for (const term of terms) {
      const termRegex = new RegExp(`\\b${escapeRegex(term).replace(/\s+/g, '\\\\s+')}\\b`)
      if (termRegex.test(normalizedText)) {
        return true
      }
    }

    const compactText = normalizedText.replace(/\s+/g, '')
    for (const term of compactTerms) {
      if (compactText.includes(term)) {
        return true
      }
    }

    return false
  }

  /**
   * Extract domain from URL
   */
  extractDomain(url: string): string {
    try {
      const normalizedUrl = this.normalizeUrl(url)
      const urlObj = new URL(normalizedUrl.startsWith('http') ? normalizedUrl : `https://${normalizedUrl}`)
      let domain = urlObj.hostname.toLowerCase()
      // Remove www. prefix
      if (domain.startsWith('www.')) {
        domain = domain.slice(4)
      }
      return domain
    } catch {
      // If URL parsing fails, try to extract domain manually
      const match = url.match(/(?:https?:\/\/)?(?:www\.)?([^\/\s]+)/i)
      return match ? match[1].toLowerCase() : url.toLowerCase()
    }
  }

  /**
   * Detect media type based on domain
   */
  detectMediaType(domain: string, companyDomain?: string): MediaType {
    // Check if it's the company's own website
    if (companyDomain && domain.includes(companyDomain)) {
      return MediaType.OWNED
    }

    // Check for social domains
    if (SOCIAL_DOMAINS.has(domain)) {
      return MediaType.SOCIAL
    }

    // Check for social subdomains
    for (const socialDomain of SOCIAL_SUBDOMAINS) {
      if (domain === socialDomain || domain.endsWith(`.${socialDomain.split('.').slice(-2).join('.')}`)) {
        return MediaType.SOCIAL
      }
    }

    // Check if domain contains social platform names
    const socialKeywords = ['linkedin', 'reddit', 'twitter', 'facebook', 'youtube', 'medium']
    for (const keyword of socialKeywords) {
      if (domain.includes(keyword)) {
        return MediaType.SOCIAL
      }
    }

    // Default to earned media
    return MediaType.EARNED
  }

  async fetchJsonLd(url: string): Promise<{ raw: string[]; parsed: Array<any | { error: string }> }> {
    const trimmedUrl = url.trim()
    const fetchUrl = trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')
      ? trimmedUrl
      : `https://${trimmedUrl}`

    const response = await fetch(fetchUrl, {
      headers: {
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
        'accept-language': 'en-GB,en-US;q=0.9,en;q=0.8,hi;q=0.7',
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
        'upgrade-insecure-requests': '1',
        'dnt': '1',
      },
      signal: AbortSignal.timeout(15000),
    })

    if (!response.ok) {
      throw new Error(`Fetch failed: ${response.status} ${response.statusText}`)
    }

    const html = await response.text()
    const $ = cheerio.load(html)

    const blocks = $('script[type="application/ld+json"]')
      .map((_, el) => {
        const block = $(el).html()
        return block ? block.trim() : ''
      })
      .get()
      .filter(Boolean)

    if (!blocks.length) {
      return { raw: [], parsed: [] }
    }

    const parsed = blocks.map((block, idx) => {
      try {
        return JSON.parse(block)
      } catch {
        return { error: `Invalid JSON-LD in block #${idx}` }
      }
    })

    return { raw: blocks, parsed }
  }

  /**
   * Process enhanced citations (with metadata) in background
   */
  processEnhancedCitationsBackground(
    simulationId: string,
    companyId: string,
    citations: EnhancedCitationInput[]
  ): void {
    // Fire and forget - process in background
    this.processEnhancedCitations(simulationId, companyId, citations).catch(err => {
      console.error('Background enhanced citation processing failed:', err)
    })
  }

  /**
   * Process citations in background (non-blocking)
   */
  processCitationsBackground(
    simulationId: string,
    companyId: string,
    citations: CitationInput[]
  ): void {
    // Fire and forget - process in background
    this.processCitations(simulationId, companyId, citations).catch(err => {
      console.error('Background citation processing failed:', err)
    })
  }

  /**
   * Process enhanced citations with full metadata
   */
  async processEnhancedCitations(
    simulationId: string,
    companyId: string,
    citations: EnhancedCitationInput[],
    companyDomain?: string
  ): Promise<void> {
    if (!citations || citations.length === 0) return

    // Get company domain if not provided
    if (!companyDomain) {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { websiteUrl: true },
      })
      companyDomain = company?.websiteUrl ? this.extractDomain(company.websiteUrl) : undefined
    }

    const citationMap = new Map<string, ProcessedCitation & { snippet?: string; metadata?: any }>()
    citations.forEach((citation, index) => {
      const rawUrl = citation.url
      if (!rawUrl) return

      const url = this.normalizeUrl(rawUrl)
      const domain = this.extractDomain(url)
      const mediaType = this.detectMediaType(domain, companyDomain)
      const position = citation.position ?? index + 1

      const existing = citationMap.get(url)
      if (existing) {
        // Keep the earliest position
        if (existing.position && position && position < existing.position) {
          existing.position = position
        }
        // Merge titles and snippets
        if (!existing.title && citation.title) {
          existing.title = citation.title
        }
        if (!existing.snippet && citation.snippet) {
          existing.snippet = citation.snippet
        }
        // Merge metadata
        if (citation.metadata) {
          existing.metadata = { ...existing.metadata, ...citation.metadata }
        }
        return
      }

      citationMap.set(url, {
        url,
        title: citation.title,
        domain,
        mediaType,
        position,
        snippet: citation.snippet,
        metadata: citation.metadata,
      })
    })

    const processedCitations = Array.from(citationMap.values())

    // Process each citation with enhanced metadata
    for (const citation of processedCitations) {
      await this.upsertCitationEnhanced(simulationId, companyId, citation)
    }

    // Recalculate share of voice for all citation sources
    await this.recalculateShareOfVoice(companyId)
  }

  /**
   * Process citations from a simulation response
   */
  async processCitations(
    simulationId: string,
    companyId: string,
    citations: CitationInput[],
    companyDomain?: string
  ): Promise<void> {
    if (!citations || citations.length === 0) return

    // Get company domain if not provided
    if (!companyDomain) {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { websiteUrl: true },
      })
      companyDomain = company?.websiteUrl ? this.extractDomain(company.websiteUrl) : undefined
    }

    const citationMap = new Map<string, ProcessedCitation>()
    citations.forEach((citation, index) => {
      const rawUrl = typeof citation === 'string' ? citation : citation.url
      if (!rawUrl) return
      const url = this.normalizeUrl(rawUrl)
      const title = typeof citation === 'string' ? undefined : citation.title
      const domain = this.extractDomain(url)
      const mediaType = this.detectMediaType(domain, companyDomain)
      const position = citation.position ?? index + 1

      const existing = citationMap.get(url)
      if (existing) {
        if (existing.position && position && position < existing.position) {
          existing.position = position
        }
        if (!existing.title && title) {
          existing.title = title
        }
        return
      }

      citationMap.set(url, {
        url,
        title,
        domain,
        mediaType,
        position,
      })
    })

    const processedCitations = Array.from(citationMap.values())

    // Process each citation
    for (const citation of processedCitations) {
      await this.upsertCitation(simulationId, companyId, citation)
    }

    // Recalculate share of voice for all citation sources
    await this.recalculateShareOfVoice(companyId)
  }

  /**
   * Upsert a citation with enhanced metadata
   */
  private async upsertCitationEnhanced(
    simulationId: string,
    companyId: string,
    citation: ProcessedCitation & { snippet?: string; metadata?: any }
  ): Promise<void> {
    // First, find or create the citation source
    let citationSource = await prisma.citationSource.findUnique({
      where: {
        companyId_url: {
          companyId,
          url: citation.url,
        },
      },
    })

    if (citationSource) {
      // Update existing source
      citationSource = await prisma.citationSource.update({
        where: { id: citationSource.id },
        data: {
          citationCount: { increment: 1 },
          lastCitedAt: new Date(),
          // Update title if we got a better one
          ...(citation.title && !citationSource.pageTitle && { pageTitle: citation.title }),
          ...(citation.mediaType === MediaType.OWNED &&
            citationSource.mentionStatus !== MentionStatus.MENTIONED && {
              mentionStatus: MentionStatus.MENTIONED,
              lastCheckedAt: new Date(),
            }),
        },
      })
    } else {
      // Create new source with metadata
      citationSource = await prisma.citationSource.create({
        data: {
          companyId,
          url: citation.url,
          domain: citation.domain,
          pageTitle: citation.title,
          mediaType: citation.mediaType,
          trustTier: await getDomainTrustTier(citation.domain),
          citationCount: 1,
          lastCitedAt: new Date(),
          ...(citation.mediaType === MediaType.OWNED && {
            mentionStatus: MentionStatus.MENTIONED,
            lastCheckedAt: new Date(),
          }),
        },
      })
    }

    // Create the citation record with enhanced metadata
    await prisma.citation.create({
      data: {
        simulationId,
        citationSourceId: citationSource.id,
        url: citation.url,
        title: citation.title,
        position: citation.position,
        metadata: citation.metadata || citation.snippet ? {
          ...(citation.snippet && { snippet: citation.snippet }),
          ...(citation.metadata && { providerMetadata: citation.metadata }),
        } : undefined,
      },
    })
  }

  /**
   * Upsert a citation and its source
   */
  private async upsertCitation(
    simulationId: string,
    companyId: string,
    citation: ProcessedCitation
  ): Promise<void> {
    // First, find or create the citation source
    let citationSource = await prisma.citationSource.findUnique({
      where: {
        companyId_url: {
          companyId,
          url: citation.url,
        },
      },
    })

    if (citationSource) {
      // Update existing source
      citationSource = await prisma.citationSource.update({
        where: { id: citationSource.id },
        data: {
          citationCount: { increment: 1 },
          lastCitedAt: new Date(),
          // Update title if we got a better one
          ...(citation.title && !citationSource.pageTitle && { pageTitle: citation.title }),
          ...(citation.mediaType === MediaType.OWNED &&
            citationSource.mentionStatus !== MentionStatus.MENTIONED && {
              mentionStatus: MentionStatus.MENTIONED,
              lastCheckedAt: new Date(),
            }),
        },
      })
    } else {
      // Create new source
      citationSource = await prisma.citationSource.create({
        data: {
          companyId,
          url: citation.url,
          domain: citation.domain,
          pageTitle: citation.title,
          mediaType: citation.mediaType,
          trustTier: await getDomainTrustTier(citation.domain),
          citationCount: 1,
          lastCitedAt: new Date(),
          ...(citation.mediaType === MediaType.OWNED && {
            mentionStatus: MentionStatus.MENTIONED,
            lastCheckedAt: new Date(),
          }),
        },
      })
    }

    // Create the citation record
    await prisma.citation.create({
      data: {
        simulationId,
        citationSourceId: citationSource.id,
        url: citation.url,
        title: citation.title,
        position: citation.position,
      },
    })
  }

  /**
   * Recalculate share of voice for all citation sources of a company
   */
  async recalculateShareOfVoice(companyId: string): Promise<void> {
    // Get all citation sources with their citation counts
    const sources = await prisma.citationSource.findMany({
      where: { companyId },
      orderBy: { citationCount: 'desc' },
    })

    if (sources.length === 0) return

    // Calculate total citations
    const totalCitations = sources.reduce((sum, s) => sum + s.citationCount, 0)
    if (totalCitations === 0) return

    // Calculate total weighted citations
    const totalWeightedCitations = sources.reduce((sum, s) => {
      return sum + (s.citationCount * getTrustTierWeight(s.trustTier as TrustTier))
    }, 0)

    // Update share of voice and rank for each source
    for (let i = 0; i < sources.length; i++) {
      const source = sources[i]
      const share = (source.citationCount / totalCitations) * 100
      const weight = getTrustTierWeight(source.trustTier as TrustTier)
      const weightedShare = totalWeightedCitations > 0
        ? ((source.citationCount * weight) / totalWeightedCitations) * 100
        : 0

      await prisma.citationSource.update({
        where: { id: source.id },
        data: {
          previousShare: source.shareOfVoice,
          shareOfVoice: share,
          previousWeightedShare: source.weightedShare,
          weightedShare,
          rank: i + 1,
        },
      })
    }
  }

  /**
   * Check company mention status on a page
   */
  async checkMentionStatus(
    citationSourceId: string,
    companyName: string,
    companyKeywords: string[] = [],
    companyDomain?: string
  ): Promise<MentionStatus> {
    const source = await prisma.citationSource.findUnique({
      where: { id: citationSourceId },
    })
  
    if (!source) return MentionStatus.UNAVAILABLE
  
    // Fast path: domain match
    if (companyDomain && source.domain.includes(companyDomain)) {
      await this.updateMentionStatus(citationSourceId, MentionStatus.MENTIONED)
      return MentionStatus.MENTIONED
    }
  
    const fetchUrl = source.url.startsWith('http')
      ? source.url
      : `https://${source.url}`

    let response: Response
    try {
      response = await fetch(fetchUrl, {
        headers: {
          accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
          'accept-language': 'en-GB,en-US;q=0.9,en;q=0.8,hi;q=0.7',
          'user-agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
          'upgrade-insecure-requests': '1',
          dnt: '1',
        },
        signal: AbortSignal.timeout(15000),
      })
    } catch (error) {
      console.error(`Failed to check mention status for ${source.url}:`, error)
      await this.removeCitationSource(citationSourceId, source.url, 'fetch_failed')
      return MentionStatus.UNAVAILABLE
    }

    console.log('urlfetched', fetchUrl, response.status, response.statusText)

    if (!response.ok) {
      if (response.status === 401 || response.status === 403 || response.status === 404) {
        await this.removeCitationSource(
          citationSourceId,
          source.url,
          `http_${response.status}`
        )
      } else {
        await this.updateMentionStatus(citationSourceId, MentionStatus.UNAVAILABLE)
      }
      return MentionStatus.UNAVAILABLE
    }

    try {
      const html = await response.text()

      // Parse HTML
      const $ = cheerio.load(html)

      // --- 1) Extract ALL application/ld+json blocks (generic) ---
      const jsonLdBlocks: string[] = $('script[type="application/ld+json"]')
        .map((_, el) => ($(el).html() || '').trim())
        .get()
        .filter((block) => block.length > 0)

      // Optionally parse them (in case you ever want structured fields)
      // Not strictly needed for textHasMention, so this is just for debug / future.
      const parsedJsonLd = jsonLdBlocks.map((block, idx) => {
        try {
          return JSON.parse(block)
        } catch (e) {
          console.error(`Failed to parse JSON-LD block #${idx} for ${fetchUrl}`, e)
          return null
        }
      })

      console.log(
        `Found ${jsonLdBlocks.length} JSON-LD blocks for ${fetchUrl}`
      )

      // --- 2) Now clean up body for plain text scraping ---
      $('script, style, noscript').remove()

      const metaContent = [
        $('title').text() || '',
        $('meta[name="description"]').attr('content') || '',
        $('meta[property="og:title"]').attr('content') || '',
        $('meta[property="og:description"]').attr('content') || '',
      ].join(' ')

      const bodyText = $('body').text() || ''

      // --- 3) Build a combined text corpus to search for mentions ---
      const contentBuckets: string[] = []

      // JSON-LD as raw text (stringified) – captures organization/article names, etc.
      if (jsonLdBlocks.length) {
        contentBuckets.push(...jsonLdBlocks)
      }

      // You can also add parsed JSON back as text if you want:
      // parsedJsonLd.forEach(obj => obj && contentBuckets.push(JSON.stringify(obj)))

      // Meta + body fallback
      contentBuckets.push(metaContent, bodyText)

      const textContent = contentBuckets
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()

      // --- 4) Mention detection ---
      console.log(textContent, companyName, companyKeywords)
      if (this.textHasMention(textContent, companyName, companyKeywords)) {
        await this.updateMentionStatus(citationSourceId, MentionStatus.MENTIONED)
        return MentionStatus.MENTIONED
      }

      await this.updateMentionStatus(citationSourceId, MentionStatus.UNDETECTED)
      return MentionStatus.UNDETECTED
    } catch (error) {
      console.error(`Failed to parse mention status for ${source.url}:`, error)
      await this.updateMentionStatus(citationSourceId, MentionStatus.UNAVAILABLE)
      return MentionStatus.UNAVAILABLE
    }
  }
  
  /**
   * Update mention status for a citation source
   */
  private async updateMentionStatus(
    citationSourceId: string,
    status: MentionStatus
  ): Promise<void> {
    await prisma.citationSource.update({
      where: { id: citationSourceId },
      data: {
        mentionStatus: status,
        lastCheckedAt: new Date(),
      },
    })
  }

  private async removeCitationSource(
    citationSourceId: string,
    url: string,
    reason: string
  ): Promise<void> {
    const result = await prisma.citationSource.deleteMany({
      where: { id: citationSourceId },
    })

    if (result.count > 0) {
      console.warn(`Removed citation source ${url} (${reason})`)
    }
  }

  /**
   * Get citation sources for a company (Profound-style data)
   */
  async getCitationSources(companyId: string, options?: {
    limit?: number
    mediaType?: MediaType
    trustTier?: string
    sortBy?: 'rank' | 'count' | 'share'
    days?: number
    category?: string
    diversify?: boolean
    maxPerDomain?: number
  }): Promise<any[]> {
    const {
      limit = 50,
      mediaType,
      trustTier,
      sortBy = 'rank',
      days,
      category,
      diversify = false,
      maxPerDomain = 2,
    } = options || {}

    const sinceDate = typeof days === 'number' && days > 0
      ? new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      : undefined

    const citationWhere: any = {
      simulation: {
        companyId,
        ...(category && category !== 'all' ? { prompt: { category } } : {}),
      },
      ...(sinceDate ? { createdAt: { gte: sinceDate } } : {}),
      ...(mediaType || trustTier ? {
        citationSource: {
          ...(mediaType ? { mediaType } : {}),
          ...(trustTier ? { trustTier } : {}),
        },
      } : {}),
    }

    const grouped = await prisma.citation.groupBy({
      by: ['citationSourceId'],
      where: citationWhere,
      _count: { _all: true },
    })

    if (grouped.length === 0) return []

    const totalCitations = grouped.reduce((sum, row) => sum + row._count._all, 0)
    if (totalCitations === 0) return []

    const sourceIds = grouped.map(row => row.citationSourceId)
    const sources = await prisma.citationSource.findMany({
      where: { id: { in: sourceIds } },
    })

    // Get model breakdown and mention info for each source
    const citationsWithDetails = await prisma.citation.findMany({
      where: {
        citationSourceId: { in: sourceIds },
        ...citationWhere,
      },
      select: {
        citationSourceId: true,
        simulation: {
          select: {
            aiModel: true,
            aiProvider: true,
            mentionsCompany: true,
            mentionsCompetitors: true,
          },
        },
      },
    })

    // Build model breakdown map: sourceId -> { model: count }
    const modelBreakdownMap = new Map<string, Map<string, { aiModel: string; aiProvider: string; count: number }>>()
    // Build company mention map: sourceId -> { companyMentioned: boolean, competitorsMentioned: Map<name, count> }
    const mentionInfoMap = new Map<string, { companyMentioned: boolean; competitorsMentioned: Map<string, number> }>()

    for (const citation of citationsWithDetails) {
      const sourceId = citation.citationSourceId
      const model = citation.simulation.aiModel
      const provider = citation.simulation.aiProvider

      // Model breakdown
      if (!modelBreakdownMap.has(sourceId)) {
        modelBreakdownMap.set(sourceId, new Map())
      }
      const sourceModels = modelBreakdownMap.get(sourceId)!
      const key = `${provider}:${model}`
      if (sourceModels.has(key)) {
        sourceModels.get(key)!.count++
      } else {
        sourceModels.set(key, { aiModel: model, aiProvider: provider, count: 1 })
      }

      // Mention info
      if (!mentionInfoMap.has(sourceId)) {
        mentionInfoMap.set(sourceId, { companyMentioned: false, competitorsMentioned: new Map() })
      }
      const mentionInfo = mentionInfoMap.get(sourceId)!

      // Track company mention
      if (citation.simulation.mentionsCompany) {
        mentionInfo.companyMentioned = true
      }

      // Track competitor mentions
      const competitors = citation.simulation.mentionsCompetitors as Array<{ name: string; mentioned: boolean }> | null
      if (competitors && Array.isArray(competitors)) {
        for (const comp of competitors) {
          if (comp.mentioned && comp.name) {
            const current = mentionInfo.competitorsMentioned.get(comp.name) || 0
            mentionInfo.competitorsMentioned.set(comp.name, current + 1)
          }
        }
      }
    }

    const sourceMap = new Map(sources.map(source => [source.id, source]))

    // Calculate total weighted citations for this context
    const totalWeightedInContext = grouped.reduce((sum, row) => {
      const source = sourceMap.get(row.citationSourceId)
      if (!source) return sum
      return sum + (row._count._all * getTrustTierWeight(source.trustTier as TrustTier))
    }, 0)

    const rankedSources = grouped
      .map(row => {
        const source = sourceMap.get(row.citationSourceId)
        if (!source) return null
        const count = row._count._all
        const share = (count / totalCitations) * 100
        const weight = getTrustTierWeight(source.trustTier as TrustTier)
        const weightedShare = totalWeightedInContext > 0
          ? ((count * weight) / totalWeightedInContext) * 100
          : 0
        return {
          source,
          count,
          share,
          weightedShare,
        }
      })
      .filter((item): item is { source: typeof sources[0], count: number, share: number, weightedShare: number } => item !== null)
      .sort((a, b) => {
        if (sortBy === 'rank') {
          return b.count - a.count
        }
        return b.count - a.count
      })

    const rankedWithMeta = rankedSources.map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }))

    const baseResults = rankedWithMeta.map(entry => {
      const source = entry.source
      // Get model breakdown for this source, sorted by count descending
      const modelMap = modelBreakdownMap.get(source.id)
      const modelCitations = modelMap
        ? Array.from(modelMap.values()).sort((a, b) => b.count - a.count)
        : []

      // Get mention info for this source
      const mentionInfo = mentionInfoMap.get(source.id)
      const companyMentioned = mentionInfo?.companyMentioned || false
      const competitorsMentioned = mentionInfo?.competitorsMentioned
        ? Array.from(mentionInfo.competitorsMentioned.entries())
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)
        : []

      return {
        rank: entry.rank,
        page: source.url,
        pageTitle: source.pageTitle,
        domain: source.domain,
        mediaType: source.mediaType.toLowerCase(),
        trustTier: source.trustTier.toLowerCase(),
        mentioned: source.mentionStatus === MentionStatus.MENTIONED
          ? 'mentioned'
          : source.mentionStatus === MentionStatus.UNDETECTED
            ? 'undetected'
            : 'n/a',
        count: entry.count,
        countDelta: (!sinceDate && !category)
          ? source.citationCount - source.previousCount
          : 0,
        share: Math.round(entry.share * 100) / 100,
        shareDelta: (!sinceDate && !category)
          ? Math.round((source.shareOfVoice - source.previousShare) * 100) / 100
          : 0,
        weightedShare: Math.round(entry.weightedShare * 100) / 100,
        weightedShareDelta: (!sinceDate && !category)
          ? Math.round((source.weightedShare - source.previousWeightedShare) * 100) / 100
          : 0,
        lastCitedAt: source.lastCitedAt,
        lastCheckedAt: source.lastCheckedAt,
        modelCitations, // Array of { aiModel, aiProvider, count }
        companyMentioned, // Whether your company was mentioned in responses citing this source
        competitorsMentioned, // Array of { name, count } - competitors mentioned in responses citing this source
      }
    })

    let results = baseResults
    if (diversify) {
      const perDomainCount = new Map<string, number>()
      const diversified: typeof baseResults = []
      for (const item of baseResults) {
        const current = perDomainCount.get(item.domain) || 0
        if (current >= maxPerDomain) {
          continue
        }
        perDomainCount.set(item.domain, current + 1)
        diversified.push(item)
        if (diversified.length >= limit) {
          break
        }
      }
      results = diversified
    }

    if (!diversify) {
      results = results.slice(0, limit)
    }

    return results
  }

  /**
   * Get citation statistics for a company
   */
  async getCitationStats(companyId: string, options?: {
    days?: number
    category?: string
    mediaType?: MediaType
  }): Promise<{
    totalSources: number
    totalCitations: number
    earnedCount: number
    socialCount: number
    ownedCount: number
    mentionedCount: number
    undetectedCount: number
    tier1Count: number
    tier2Count: number
    tier3Count: number
  }> {
    const { days, category, mediaType } = options || {}
    const sinceDate = typeof days === 'number' && days > 0
      ? new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      : undefined

    const conditions: Prisma.Sql[] = [
      Prisma.sql`cs."companyId" = ${companyId}`,
    ]
    if (sinceDate) {
      conditions.push(Prisma.sql`c."createdAt" >= ${sinceDate}`)
    }
    if (category && category !== 'all') {
      conditions.push(Prisma.sql`p."category" = ${category}`)
    }
    if (mediaType) {
      conditions.push(Prisma.sql`cs."mediaType" = ${mediaType}::"MediaType"`)
    }

    const whereClause = Prisma.join(conditions, ' AND ')

    const [stats] = await prisma.$queryRaw<any[]>`
      SELECT
        COUNT(DISTINCT cs.id)::int as "totalSources",
        COUNT(c.id)::int as "totalCitations",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."mediaType" = 'EARNED'::"MediaType")::int as "earnedCount",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."mediaType" = 'SOCIAL'::"MediaType")::int as "socialCount",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."mediaType" = 'OWNED'::"MediaType")::int as "ownedCount",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."mentionStatus" = 'MENTIONED'::"MentionStatus")::int as "mentionedCount",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."mentionStatus" = 'UNDETECTED'::"MentionStatus")::int as "undetectedCount",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."trustTier" = 'TIER_1'::"TrustTier")::int as "tier1Count",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."trustTier" = 'TIER_2'::"TrustTier")::int as "tier2Count",
        COUNT(DISTINCT cs.id) FILTER (WHERE cs."trustTier" = 'TIER_3'::"TrustTier")::int as "tier3Count"
      FROM "Citation" c
      JOIN "CitationSource" cs ON cs.id = c."citationSourceId"
      JOIN "Simulation" s ON s.id = c."simulationId"
      LEFT JOIN "Prompt" p ON p.id = s."promptId"
      WHERE ${whereClause}
    `

    return {
      totalSources: stats?.totalSources || 0,
      totalCitations: stats?.totalCitations || 0,
      earnedCount: stats?.earnedCount || 0,
      socialCount: stats?.socialCount || 0,
      ownedCount: stats?.ownedCount || 0,
      mentionedCount: stats?.mentionedCount || 0,
      undetectedCount: stats?.undetectedCount || 0,
      tier1Count: stats?.tier1Count || 0,
      tier2Count: stats?.tier2Count || 0,
      tier3Count: stats?.tier3Count || 0,
    }
  }

  /**
   * Get enhanced citation statistics including competitor visibility
   */
  async getEnhancedCitationStats(companyId: string, options?: {
    days?: number
    category?: string
  }): Promise<{
    totalSources: number
    totalCitations: number
    earnedCount: number
    socialCount: number
    ownedCount: number
    mentionedCount: number
    undetectedCount: number
    companyMentionedInSources: number
    competitorStats: Array<{
      name: string
      mentionCount: number
      citationCount: number
      shareOfVoice: number
    }>
  }> {
    const { days, category } = options || {}

    const sinceDate = typeof days === 'number' && days > 0
      ? new Date(Date.now() - days * 24 * 60 * 60 * 1000)
      : undefined

    // Get basic citation stats
    const [basicStats] = await prisma.$queryRaw<any[]>`
      SELECT
        COUNT(*)::int as "totalSources",
        SUM("citationCount")::int as "totalCitations",
        COUNT(*) FILTER (WHERE "mediaType" = 'EARNED'::"MediaType")::int as "earnedCount",
        COUNT(*) FILTER (WHERE "mediaType" = 'SOCIAL'::"MediaType")::int as "socialCount",
        COUNT(*) FILTER (WHERE "mediaType" = 'OWNED'::"MediaType")::int as "ownedCount",
        COUNT(*) FILTER (WHERE "mentionStatus" = 'MENTIONED'::"MentionStatus")::int as "mentionedCount",
        COUNT(*) FILTER (WHERE "mentionStatus" = 'UNDETECTED'::"MentionStatus")::int as "undetectedCount"
      FROM "CitationSource"
      WHERE "companyId" = ${companyId}
    `

    // Get simulations with citations to analyze competitor mentions
    const simulationWhere: any = {
      companyId,
      citations: { some: {} }, // Only simulations that have citations
      ...(sinceDate ? { createdAt: { gte: sinceDate } } : {}),
      ...(category && category !== 'all' ? { prompt: { category } } : {}),
    }

    const simulations = await prisma.simulation.findMany({
      where: simulationWhere,
      select: {
        id: true,
        mentionsCompany: true,
        mentionsCompetitors: true,
        citations: {
          select: {
            citationSourceId: true,
          },
        },
      },
    })

    // Count sources where company is mentioned (based on simulation mentionsCompany)
    const sourcesWithCompanyMention = new Set<string>()
    const competitorMentionCounts = new Map<string, { mentionCount: number; citationSourceIds: Set<string> }>()

    for (const sim of simulations) {
      const citationSourceIds = sim.citations.map(c => c.citationSourceId)

      // Track sources where company was mentioned
      if (sim.mentionsCompany) {
        citationSourceIds.forEach(id => sourcesWithCompanyMention.add(id))
      }

      // Track competitor mentions
      const competitors = sim.mentionsCompetitors as Array<{ name: string; mentioned: boolean; position?: number }> | null
      if (competitors && Array.isArray(competitors)) {
        for (const comp of competitors) {
          if (comp.mentioned) {
            if (!competitorMentionCounts.has(comp.name)) {
              competitorMentionCounts.set(comp.name, { mentionCount: 0, citationSourceIds: new Set() })
            }
            const entry = competitorMentionCounts.get(comp.name)!
            entry.mentionCount++
            citationSourceIds.forEach(id => entry.citationSourceIds.add(id))
          }
        }
      }
    }

    // Calculate total citations for share of voice
    const totalCitations = basicStats?.totalCitations || 0

    // Build competitor stats sorted by mention count
    const competitorStats = Array.from(competitorMentionCounts.entries())
      .map(([name, data]) => ({
        name,
        mentionCount: data.mentionCount,
        citationCount: data.citationSourceIds.size,
        shareOfVoice: totalCitations > 0 ? Math.round((data.citationSourceIds.size / totalCitations) * 10000) / 100 : 0,
      }))
      .sort((a, b) => b.mentionCount - a.mentionCount)

    return {
      totalSources: basicStats?.totalSources || 0,
      totalCitations: totalCitations,
      earnedCount: basicStats?.earnedCount || 0,
      socialCount: basicStats?.socialCount || 0,
      ownedCount: basicStats?.ownedCount || 0,
      mentionedCount: basicStats?.mentionedCount || 0,
      undetectedCount: basicStats?.undetectedCount || 0,
      companyMentionedInSources: sourcesWithCompanyMention.size,
      competitorStats,
    }
  }

  /**
   * Validate a URL's accessibility (HTTP HEAD request)
   */
  async validateUrlAccessibility(url: string, timeoutMs = 10000): Promise<{
    accessible: boolean
    status?: number
    error?: string
  }> {
    const fetchUrl = url.startsWith('http') ? url : `https://${url}`

    try {
      const response = await fetch(fetchUrl, {
        method: 'HEAD',
        headers: {
          'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(timeoutMs),
      })

      return {
        accessible: response.ok,
        status: response.status,
      }
    } catch (error) {
      return {
        accessible: false,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }

  /**
   * Validate citations in bulk with parallel requests
   */
  async validateCitationsBulk(
    citations: EnhancedCitationInput[],
    options?: {
      checkAccessibility?: boolean
      parallelRequests?: number
      timeoutMs?: number
    }
  ): Promise<Array<EnhancedCitationInput & { validation: { accessible: boolean; status?: number; error?: string } }>> {
    const { checkAccessibility = true, parallelRequests = 10, timeoutMs = 10000 } = options || {}

    if (!checkAccessibility) {
      return citations.map(c => ({ ...c, validation: { accessible: true } }))
    }

    const results: Array<EnhancedCitationInput & { validation: { accessible: boolean; status?: number; error?: string } }> = []

    // Process in batches to limit parallel requests
    for (let i = 0; i < citations.length; i += parallelRequests) {
      const batch = citations.slice(i, i + parallelRequests)
      const batchResults = await Promise.all(
        batch.map(async (citation) => {
          const validation = await this.validateUrlAccessibility(citation.url, timeoutMs)
          return { ...citation, validation }
        })
      )
      results.push(...batchResults)
    }

    return results
  }

  /**
   * Filter out broken/inaccessible citations
   */
  filterValidCitations(
    citations: Array<EnhancedCitationInput & { validation: { accessible: boolean; status?: number; error?: string } }>
  ): EnhancedCitationInput[] {
    return citations
      .filter(c => c.validation.accessible)
      .map(({ validation, ...citation }) => citation)
  }

  /**
   * Batch check mention status for unchecked sources
   */
  async batchCheckMentions(companyId: string, limit = 10): Promise<void> {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, keywords: true, websiteUrl: true },
    })

    if (!company) return
    const companyDomain = company.websiteUrl ? this.extractDomain(company.websiteUrl) : undefined

    const uncheckedSources = await prisma.citationSource.findMany({
      where: {
        companyId,
        mentionStatus: MentionStatus.UNCHECKED,
      },
      take: limit,
      orderBy: { citationCount: 'desc' },
    })

    for (const source of uncheckedSources) {
      await this.checkMentionStatus(source.id, company.name, company.keywords, companyDomain)
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 500))
    }
  }

  /**
   * Backfill trust tiers for existing citation sources
   */
  async backfillTrustTiers(companyId?: string): Promise<{ updated: number }> {
    const where = companyId ? { companyId } : {}
    const sources = await prisma.citationSource.findMany({
      where,
      select: { id: true, domain: true },
    })

    // Use batch AI classification for efficiency
    const domains = [...new Set(sources.map(s => s.domain))]
    const tierMap = await getDomainTrustTierBatch(domains)

    let updated = 0
    for (const source of sources) {
      const tier = tierMap.get(source.domain) ?? TrustTier.TIER_3
      await prisma.citationSource.update({
        where: { id: source.id },
        data: { trustTier: tier },
      })
      updated++
    }

    // Recalculate weighted shares after backfill
    if (companyId) {
      await this.recalculateShareOfVoice(companyId)
    } else {
      // If no companyId filter, get distinct company IDs
      const allSources = await prisma.citationSource.findMany({
        where: {},
        select: { companyId: true },
        distinct: ['companyId'],
      })
      for (const { companyId: cId } of allSources) {
        await this.recalculateShareOfVoice(cId)
      }
    }

    return { updated }
  }

  /**
   * Snapshot current counts for delta calculation (run periodically)
   */
  async snapshotCounts(companyId: string): Promise<void> {
    // Use raw SQL to copy current values to previous values
    await prisma.$executeRaw`
      UPDATE "CitationSource"
      SET "previousCount" = "citationCount",
          "previousShare" = "shareOfVoice",
          "previousWeightedShare" = "weightedShare"
      WHERE "companyId" = ${companyId}
    `
  }
}


export default new CitationService()
