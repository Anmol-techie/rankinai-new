import { Router } from 'express'
import { z } from 'zod'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import citationService from '../services/citation.service'
import { MediaType } from '@prisma/client'

const router = Router()
router.use(authenticate)

// Fetch JSON-LD blocks from a URL
router.post('/json-ld', async (req: AuthRequest, res, next) => {
  try {
    const { url } = z.object({
      url: z.string().min(1),
    }).parse(req.body)

    const data = await citationService.fetchJsonLd(url)
    res.json({ url, ...data })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Get citation sources for a company (Profound-style)
router.get('/company/:companyId/sources', async (req: AuthRequest, res, next) => {
  try {
    const { limit, mediaType, sortBy, days, category, diversify, maxPerDomain, trustTier } = req.query

    const sources = await citationService.getCitationSources(req.params.companyId, {
      limit: limit ? Number(limit) : 50,
      mediaType: mediaType ? (mediaType as MediaType) : undefined,
      trustTier: trustTier ? String(trustTier).toUpperCase() : undefined,
      sortBy: (sortBy as 'rank' | 'count' | 'share') || 'rank',
      days: days ? Number(days) : undefined,
      category: category ? String(category) : undefined,
      diversify: diversify === 'true' || diversify === '1',
      maxPerDomain: maxPerDomain ? Number(maxPerDomain) : undefined,
    })

    res.json({ sources })
  } catch (error) {
    next(error)
  }
})

// Get citation statistics for a company
router.get('/company/:companyId/stats', async (req: AuthRequest, res, next) => {
  try {
    const { days, category, mediaType } = req.query
    const stats = await citationService.getCitationStats(req.params.companyId, {
      days: days ? Number(days) : undefined,
      category: category ? String(category) : undefined,
      mediaType: mediaType ? (String(mediaType) as MediaType) : undefined,
    })
    res.json({ stats })
  } catch (error) {
    next(error)
  }
})

// Get enhanced citation statistics with competitor visibility
router.get('/company/:companyId/stats/enhanced', async (req: AuthRequest, res, next) => {
  try {
    const { days, category } = req.query
    const stats = await citationService.getEnhancedCitationStats(req.params.companyId, {
      days: days ? Number(days) : undefined,
      category: category ? String(category) : undefined,
    })
    res.json({ stats })
  } catch (error) {
    next(error)
  }
})

// Trigger mention checking for unchecked sources
router.post('/company/:companyId/check-mentions', async (req: AuthRequest, res, next) => {
  try {
    const { limit } = z.object({
      limit: z.number().optional().default(10),
    }).parse(req.body)

    // Run in background
    citationService.batchCheckMentions(req.params.companyId, limit).catch(console.error)

    res.json({ message: 'Mention checking started' })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Snapshot counts for delta calculation
router.post('/company/:companyId/snapshot', async (req: AuthRequest, res, next) => {
  try {
    await citationService.snapshotCounts(req.params.companyId)
    res.json({ message: 'Snapshot created' })
  } catch (error) {
    next(error)
  }
})

// Recalculate share of voice
router.post('/company/:companyId/recalculate', async (req: AuthRequest, res, next) => {
  try {
    await citationService.recalculateShareOfVoice(req.params.companyId)
    res.json({ message: 'Share of voice recalculated' })
  } catch (error) {
    next(error)
  }
})

// Backfill trust tiers for existing sources
router.post('/company/:companyId/backfill-tiers', async (req: AuthRequest, res, next) => {
  try {
    const result = await citationService.backfillTrustTiers(req.params.companyId)
    res.json({ message: 'Trust tiers backfilled', ...result })
  } catch (error) {
    next(error)
  }
})

export default router
