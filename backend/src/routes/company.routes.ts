import { Router } from 'express'
import { z } from 'zod'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import scrapingService from '../services/scraping.service'
import analysisService from '../services/analysis.service'
import competitorService from '../services/competitor.service'
import promptService from '../services/prompt.service'
import marketAnalysisService from '../services/market-analysis.service'

const router = Router()

// All routes require authentication
router.use(authenticate)

// Create company and start analysis
router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const { websiteUrl, name, targetCustomer } = z.object({
      websiteUrl: z.string().url(),
      name: z.string().optional(),
      targetCustomer: z.string().optional(),
    }).parse(req.body)

    // Get user's organization
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.user!.userId },
    })

    if (!membership) {
      return res.status(404).json({ message: 'Organization not found' })
    }

    // Create company
    const company = await prisma.company.create({
      data: {
        organizationId: membership.organizationId,
        name: name || new URL(websiteUrl).hostname,
        websiteUrl,
        logoUrl: buildLogoUrl(websiteUrl),
        analysisStatus: 'PROCESSING',
        ...(targetCustomer ? { targetCustomer } : {}),
      },
    })

    // Start async analysis (in real app, use job queue)
    analyzeCompanyAsync(company.id, websiteUrl).catch(console.error)

    res.status(201).json({
      message: 'Company created, analysis started',
      company,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Get all companies for user's organization
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.user!.userId },
    })

    if (!membership) {
      return res.status(404).json({ message: 'Organization not found' })
    }

    const companies = await prisma.company.findMany({
      where: { organizationId: membership.organizationId },
      orderBy: { createdAt: 'desc' },
    })

    res.json({ companies })
  } catch (error) {
    next(error)
  }
})

// Get single company
router.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: {
        competitors: true,
        prompts: {
          where: { isActive: true },
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    res.json({ company })
  } catch (error) {
    next(error)
  }
})

// Update company
router.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { name, overview, keywords } = req.body

    const company = await prisma.company.update({
      where: { id: req.params.id },
      data: {
        ...(name && { name }),
        ...(overview && { overview }),
        ...(keywords && { keywords }),
      },
    })

    res.json({ company })
  } catch (error) {
    next(error)
  }
})

// Get topics for a company
router.get('/:id/topics', async (req: AuthRequest, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      select: { analyzedData: true, keywords: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const analyzedData = (company.analyzedData as any) || {}
    const brandHub = analyzedData.brandHub || {}
    let topics: string[] = []

    if (Array.isArray(brandHub.keywords) && brandHub.keywords.length > 0) {
      topics = brandHub.keywords
    } else if (Array.isArray(brandHub.topics) && brandHub.topics.length > 0) {
      topics = brandHub.topics.map((topic: any) => topic?.name).filter(Boolean)
    } else if (Array.isArray(analyzedData.topics) && analyzedData.topics.length > 0) {
      topics = analyzedData.topics
    } else {
      topics = company.keywords || []
    }

    res.json({ topics })
  } catch (error) {
    next(error)
  }
})

// Update topics for a company
router.put('/:id/topics', async (req: AuthRequest, res, next) => {
  try {
    const { topics } = z.object({
      topics: z.array(z.string()),
    }).parse(req.body)

    const cleanedTopics = topics.map(topic => topic.trim()).filter(Boolean)

    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      select: { analyzedData: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const analyzedData = (company.analyzedData as any) || {}
    const updatedBrandHub = {
      ...(analyzedData.brandHub || {}),
      keywords: cleanedTopics,
      topics: cleanedTopics.map(topic => ({ name: topic, keywords: [] })),
      updatedAt: new Date().toISOString(),
    }
    const updated = {
      ...analyzedData,
      topics: cleanedTopics,
      brandHub: updatedBrandHub,
    }

    await prisma.company.update({
      where: { id: req.params.id },
      data: { analyzedData: updated, keywords: cleanedTopics },
    })

    res.json({ topics: cleanedTopics })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Get Brand Hub profile for a company
router.get('/:id/brand-hub', async (req: AuthRequest, res, next) => {
  try {
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const analyzedData = (company.analyzedData as any) || {}
    const brandHub = analyzedData.brandHub || {}
    const listFrom = (value: unknown): string[] =>
      Array.isArray(value) ? value.map(item => String(item).trim()).filter(Boolean) : []

    const topics = Array.isArray(brandHub.topics)
      ? brandHub.topics
      : (Array.isArray(analyzedData.topics)
        ? analyzedData.topics.map((topic: string) => ({ name: topic, keywords: [] }))
        : [])

    // Fallback for targetCustomers: brandHub → analyzedData.targetAudience
    const onboardingAnswers = brandHub.onboardingAnswers || {}
    const audienceFallback = onboardingAnswers.targetAudience
      ? String(onboardingAnswers.targetAudience).split(',').map((s: string) => s.trim()).filter(Boolean)
      : listFrom(analyzedData.targetAudience)

    res.json({
      about: brandHub.about || analyzedData.overview || company.overview || '',
      valueProps: brandHub.valueProps?.length ? brandHub.valueProps : listFrom(analyzedData.uniqueSellingPropositions).concat(listFrom(analyzedData.keyFeatures)).slice(0, 10),
      productLines: brandHub.productLines?.length ? brandHub.productLines : (analyzedData.productName ? [analyzedData.productName] : []),
      targetCustomers: brandHub.targetCustomers?.length ? brandHub.targetCustomers : audienceFallback,
      competitors: brandHub.competitors?.length ? brandHub.competitors : company.competitors.map(comp => comp.name),
      keywords: brandHub.keywords?.length ? brandHub.keywords : listFrom(analyzedData.keywords).concat(listFrom(company.keywords)).filter((v: string, i: number, a: string[]) => a.indexOf(v) === i),
      brandTerms: brandHub.brandTerms || { preferred: [company.name], banned: [] },
      topics,
      // Location settings
      locationSettings: brandHub.locationSettings || {
        isLocationBased: false,
        primaryLocations: [],
        serviceAreas: [],
      },
      // Customer personas
      customerPersonas: brandHub.customerPersonas || [],
      updatedAt: brandHub.updatedAt || company.updatedAt,
      history: brandHub.history || [],
    })
  } catch (error) {
    next(error)
  }
})

// Update Brand Hub profile for a company
router.put('/:id/brand-hub', async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      about: z.string().optional(),
      valueProps: z.array(z.string()).optional(),
      productLines: z.array(z.string()).optional(),
      targetCustomers: z.array(z.string()).optional(),
      competitors: z.array(z.string()).optional(),
      keywords: z.array(z.string()).optional(),
      brandTerms: z.object({
        preferred: z.array(z.string()).optional(),
        banned: z.array(z.string()).optional(),
      }).optional(),
      topics: z.array(z.object({
        name: z.string(),
        keywords: z.array(z.string()).optional(),
      })).optional(),
      // Location settings for prompt generation
      locationSettings: z.object({
        isLocationBased: z.boolean().optional(),
        primaryLocations: z.array(z.string()).optional(), // e.g. ["Dubai", "Dubai Marina", "JBR"]
        serviceAreas: z.array(z.string()).optional(), // broader areas e.g. ["UAE", "GCC"]
      }).optional(),
      // Customer personas for more targeted prompts
      customerPersonas: z.array(z.object({
        name: z.string(), // e.g. "busy parent", "first-time buyer"
        description: z.string().optional(),
        painPoints: z.array(z.string()).optional(),
      })).optional(),
    })

    const payload = schema.parse(req.body)

    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const analyzedData = (company.analyzedData as any) || {}
    const existingBrandHub = analyzedData.brandHub || {}

    const cleanedList = (items?: string[]) =>
      (items || []).map(item => item.trim()).filter(Boolean)

    const cleanedTopics = (payload.topics || []).map(topic => ({
      name: topic.name.trim(),
      keywords: cleanedList(topic.keywords),
    })).filter(topic => topic.name)

    const updatedBrandHub = {
      ...existingBrandHub,
      ...(payload.about !== undefined && { about: payload.about.trim() }),
      ...(payload.valueProps && { valueProps: cleanedList(payload.valueProps) }),
      ...(payload.productLines && { productLines: cleanedList(payload.productLines) }),
      ...(payload.targetCustomers && { targetCustomers: cleanedList(payload.targetCustomers) }),
      ...(payload.competitors && { competitors: cleanedList(payload.competitors) }),
      ...(payload.keywords && { keywords: cleanedList(payload.keywords) }),
      ...(payload.brandTerms && {
        brandTerms: {
          preferred: cleanedList(payload.brandTerms.preferred),
          banned: cleanedList(payload.brandTerms.banned),
        },
      }),
      ...(payload.topics && { topics: cleanedTopics }),
      // Location settings
      ...(payload.locationSettings && {
        locationSettings: {
          isLocationBased: payload.locationSettings.isLocationBased ?? false,
          primaryLocations: cleanedList(payload.locationSettings.primaryLocations),
          serviceAreas: cleanedList(payload.locationSettings.serviceAreas),
        },
      }),
      // Customer personas
      ...(payload.customerPersonas && {
        customerPersonas: payload.customerPersonas
          .filter(p => p.name?.trim())
          .map(p => ({
            name: p.name.trim(),
            description: p.description?.trim() || '',
            painPoints: cleanedList(p.painPoints),
          })),
      }),
      updatedAt: new Date().toISOString(),
      history: [
        ...(Array.isArray(existingBrandHub.history) ? existingBrandHub.history : []),
        {
          updatedAt: new Date().toISOString(),
          updatedBy: req.user?.userId || 'system',
        },
      ].slice(-10),
    }

    const updatedAnalyzedData = {
      ...analyzedData,
      brandHub: updatedBrandHub,
      ...(payload.topics && { topics: cleanedTopics.map(topic => topic.name) }),
    }

    const updates: any = {
      analyzedData: updatedAnalyzedData,
    }

    if (payload.about !== undefined) {
      updates.overview = payload.about.trim()
    }

    if (payload.keywords) {
      updates.keywords = cleanedList(payload.keywords)
    }

    await prisma.$transaction(async (tx) => {
      await tx.company.update({
        where: { id: req.params.id },
        data: updates,
      })

      if (payload.competitors) {
        const desired = cleanedList(payload.competitors)
        const desiredSet = new Set(desired.map(name => name.toLowerCase()))
        const existing = await tx.competitor.findMany({
          where: { companyId: req.params.id },
        })
        const existingByName = new Map(existing.map(comp => [comp.name.toLowerCase(), comp]))
        const toCreate = desired.filter(name => !existingByName.has(name.toLowerCase()))
        const toDelete = existing.filter(comp => !desiredSet.has(comp.name.toLowerCase()))

        if (toDelete.length > 0) {
          await tx.competitor.deleteMany({
            where: { id: { in: toDelete.map(comp => comp.id) } },
          })
        }

        if (toCreate.length > 0) {
          await tx.competitor.createMany({
            data: toCreate.map(name => ({
              companyId: req.params.id,
              name,
              source: 'MANUAL',
              confidenceScore: 1.0,
            })),
          })
        }
      }
    })

    res.json({ brandHub: updatedBrandHub })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Delete company
router.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    await prisma.company.delete({
      where: { id: req.params.id },
    })

    res.json({ message: 'Company deleted' })
  } catch (error) {
    next(error)
  }
})

// Get competitors
router.get('/:id/competitors', async (req: AuthRequest, res, next) => {
  try {
    const competitors = await prisma.competitor.findMany({
      where: { companyId: req.params.id },
      orderBy: { confidenceScore: 'desc' },
    })

    res.json({ competitors })
  } catch (error) {
    next(error)
  }
})

// Add manual competitor
router.post('/:id/competitors', async (req: AuthRequest, res, next) => {
  try {
    const { name, websiteUrl } = z.object({
      name: z.string(),
      websiteUrl: z.string().url().optional(),
    }).parse(req.body)

    const competitor = await prisma.competitor.create({
      data: {
        companyId: req.params.id,
        name,
        websiteUrl,
        source: 'MANUAL',
        confidenceScore: 1.0,
      },
    })

    res.status(201).json({ competitor })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Refresh competitors using AI discovery
router.post('/:id/competitors/refresh', async (req: AuthRequest, res, next) => {
  try {
    // Sync competitors from discovered ones (from simulation results)
    await competitorService.syncCompetitorsFromDiscovered(req.params.id)

    // Return updated list
    const competitors = await prisma.competitor.findMany({
      where: { companyId: req.params.id },
      orderBy: { confidenceScore: 'desc' },
      take: 10,
    })

    res.json({
      message: 'Competitors synced from discovered mentions',
      competitors,
    })
  } catch (error) {
    next(error)
  }
})

// Delete competitor
router.delete('/:id/competitors/:competitorId', async (req: AuthRequest, res, next) => {
  try {
    await prisma.competitor.delete({
      where: { id: req.params.competitorId },
    })

    res.json({ message: 'Competitor removed' })
  } catch (error) {
    next(error)
  }
})

// Get market analysis
router.get('/:id/market-analysis', async (req: AuthRequest, res, next) => {
  try {
    const analysis = await marketAnalysisService.getMarketAnalysis(req.params.id)

    if (!analysis) {
      return res.status(404).json({ message: 'Market analysis not available yet' })
    }

    res.json({ analysis })
  } catch (error) {
    next(error)
  }
})

// Get initial SOV metrics (before simulations) — returns defaults; real metrics come from simulations
router.get('/:id/initial-metrics', async (_req: AuthRequest, res) => {
  res.json({
    metrics: {
      shareOfVoice: 0,
      estimatedMentions: 0,
      totalEstimatedQueries: 0,
      marketPosition: 'pending',
    },
  })
})

// ============ PERSONA ROUTES ============

// Get all personas for a company
router.get('/:id/personas', async (req: AuthRequest, res, next) => {
  try {
    const includeArchived = req.query.includeArchived === 'true'

    const personas = await prisma.persona.findMany({
      where: {
        companyId: req.params.id,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      orderBy: { createdAt: 'desc' },
    })

    res.json({ personas })
  } catch (error) {
    next(error)
  }
})

// Create a new persona
router.post('/:id/personas', async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1, 'Name is required'),
      description: z.string().optional(),
      country: z.string().optional(), // "all" or country code like "AE", "US"
    })

    const payload = schema.parse(req.body)

    const persona = await prisma.persona.create({
      data: {
        companyId: req.params.id,
        name: payload.name.trim(),
        description: payload.description?.trim() || null,
        country: payload.country || 'all',
      },
    })

    res.status(201).json({ persona })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Update a persona
router.put('/:id/personas/:personaId', async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      description: z.string().optional(),
      country: z.string().optional(),
      isArchived: z.boolean().optional(),
    })

    const payload = schema.parse(req.body)

    const persona = await prisma.persona.update({
      where: { id: req.params.personaId },
      data: {
        ...(payload.name && { name: payload.name.trim() }),
        ...(payload.description !== undefined && { description: payload.description?.trim() || null }),
        ...(payload.country !== undefined && { country: payload.country }),
        ...(payload.isArchived !== undefined && { isArchived: payload.isArchived }),
      },
    })

    res.json({ persona })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Archive a persona (soft delete)
router.post('/:id/personas/:personaId/archive', async (req: AuthRequest, res, next) => {
  try {
    const persona = await prisma.persona.update({
      where: { id: req.params.personaId },
      data: { isArchived: true },
    })

    res.json({ persona })
  } catch (error) {
    next(error)
  }
})

// Delete a persona (hard delete)
router.delete('/:id/personas/:personaId', async (req: AuthRequest, res, next) => {
  try {
    await prisma.persona.delete({
      where: { id: req.params.personaId },
    })

    res.json({ message: 'Persona deleted' })
  } catch (error) {
    next(error)
  }
})

// ============ END PERSONA ROUTES ============

// ============ INTERACTIVE ONBOARDING ROUTES ============

// Save onboarding answers and generate personas
router.post('/:id/onboarding-answers', async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      answers: z.object({
        targetAudience: z.string().optional(),
        useCases: z.string().optional(),
        geoFocus: z.string().optional(),
        competitors: z.string().optional(),
        targetRegions: z.array(z.string()).optional(),
        targetLocations: z.array(z.string()).optional(),
        targetCustomer: z.string().optional(),
      }),
    })

    const { answers } = schema.parse(req.body)

    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
      include: { competitors: true },
    })

    if (!company) {
      return res.status(404).json({ message: 'Company not found' })
    }

    const analyzedData = (company.analyzedData as any) || {}
    const existingBrandHub = analyzedData.brandHub || {}

    const cleanList = (items?: string[]) =>
      Array.from(new Set((items || []).map(item => item.trim()).filter(Boolean)))

    // Determine target regions - default to GLOBAL if not provided
    const targetRegions = answers.targetRegions && answers.targetRegions.length > 0
      ? cleanList(answers.targetRegions)
      : ['GLOBAL']
    const targetLocations = cleanList(answers.targetLocations)
    const primaryRegion = targetRegions[0] || 'GLOBAL'
    const hasLocations = targetLocations.length > 0
    const isLocationBased = !targetRegions.includes('GLOBAL') || hasLocations

    // Save user answers to brandHub
    const updatedBrandHub = {
      ...existingBrandHub,
      onboardingAnswers: {
        targetAudience: answers.targetAudience || '',
        useCases: answers.useCases || '',
        geoFocus: answers.geoFocus || '',
        competitors: answers.competitors || '',
        targetCustomer: answers.targetCustomer || '',
        targetRegions,
        targetLocations,
        submittedAt: new Date().toISOString(),
      },
      // Update location settings with selected regions
      locationSettings: {
        ...(existingBrandHub.locationSettings || {}),
        primaryLocations: hasLocations ? targetLocations : targetRegions,
        serviceAreas: hasLocations
          ? targetRegions.filter(region => region !== 'GLOBAL')
          : (existingBrandHub.locationSettings?.serviceAreas || []),
        primaryRegion,
        isLocationBased,
      },
      updatedAt: new Date().toISOString(),
    }

    // Update company with targetRegions and targetCustomer
    await prisma.company.update({
      where: { id: req.params.id },
      data: {
        targetRegions,
        primaryRegion,
        ...(answers.targetCustomer ? { targetCustomer: answers.targetCustomer } : {}),
        analyzedData: { ...analyzedData, brandHub: updatedBrandHub },
      },
    })

    // Add competitors from user input if provided (with region)
    if (answers.competitors) {
      const competitorNames = answers.competitors.split(',').map(c => c.trim()).filter(Boolean)
      const existingNames = company.competitors.map(c => c.name.toLowerCase())
      const newCompetitors = competitorNames.filter(name => !existingNames.includes(name.toLowerCase()))

      if (newCompetitors.length > 0) {
        await prisma.competitor.createMany({
          data: newCompetitors.map(name => ({
            companyId: req.params.id,
            name,
            source: 'MANUAL',
            confidenceScore: 1.0,
            region: primaryRegion, // Associate with primary region
          })),
        })
      }
    }

    // Generate personas using AI, incorporating user answers
    const personas = await generatePersonasWithContext(company, analyzedData, answers)

    res.json({ personas })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Finalize onboarding - save personas and generate prompts
router.post('/:id/finalize-onboarding', async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      personas: z.array(z.object({
        id: z.string().optional(),
        name: z.string(),
        description: z.string(),
        country: z.string().optional(),
      })),
    })

    const { personas } = schema.parse(req.body)
    const normalizedPersonas = personas
      .map(p => ({
        name: p.name?.trim() || '',
        description: p.description?.trim() || '',
        country: p.country || 'all',
      }))
      .filter(p => p.name.length > 0)

    // Delete existing personas and create new ones from user edits
    await prisma.persona.deleteMany({
      where: { companyId: req.params.id },
    })

    if (normalizedPersonas.length > 0) {
      await prisma.persona.createMany({
        data: normalizedPersonas.map(p => ({
          companyId: req.params.id,
          name: p.name,
          description: p.description || '',
          country: p.country || 'all',
        })),
      })
    }

    // Update brandHub with customer personas
    const company = await prisma.company.findUnique({
      where: { id: req.params.id },
    })

    if (company) {
      const analyzedData = (company.analyzedData as any) || {}
      const brandHub = analyzedData.brandHub || {}

      // Fetch competitors to populate brandHub
      const competitors = await prisma.competitor.findMany({
        where: { companyId: req.params.id },
        select: { name: true },
      })

      // Auto-populate Brand Hub fields from analyzed data and onboarding answers.
      // Only fill fields that haven't already been set (preserve existing edits).
      const listFrom = (value: unknown): string[] =>
        Array.isArray(value) ? value.map(item => String(item).trim()).filter(Boolean) : []

      const onboardingAnswers = brandHub.onboardingAnswers || {}
      const audienceFromAnswers = onboardingAnswers.targetAudience
        ? String(onboardingAnswers.targetAudience).split(',').map((s: string) => s.trim()).filter(Boolean)
        : []
      const targetCustomers = audienceFromAnswers.length > 0
        ? audienceFromAnswers
        : listFrom(analyzedData.targetAudience)

      // Build topic clusters from keywords + topics
      const rawTopics = listFrom(analyzedData.topics)
      const rawKeywords = listFrom(analyzedData.keywords).concat(listFrom(company.keywords))
      const topicClusters = brandHub.topics || (rawTopics.length > 0
        ? rawTopics.map((topic: string) => ({ name: topic, keywords: [] }))
        : rawKeywords.length > 0
          ? [{ name: 'Core Keywords', keywords: rawKeywords.slice(0, 20) }]
          : [])

      await prisma.company.update({
        where: { id: req.params.id },
        data: {
          analyzedData: {
            ...analyzedData,
            brandHub: {
              ...brandHub,
              about: brandHub.about || analyzedData.overview || company.overview || '',
              valueProps: brandHub.valueProps || listFrom(analyzedData.uniqueSellingPropositions).concat(listFrom(analyzedData.keyFeatures)).slice(0, 10),
              productLines: brandHub.productLines || (analyzedData.productName ? [analyzedData.productName] : []),
              targetCustomers: brandHub.targetCustomers || targetCustomers,
              competitors: brandHub.competitors || competitors.map(c => c.name),
              keywords: brandHub.keywords || listFrom(analyzedData.keywords).concat(listFrom(company.keywords)).filter((v: string, i: number, a: string[]) => a.indexOf(v) === i),
              brandTerms: brandHub.brandTerms || { preferred: [company.name], banned: [] },
              topics: topicClusters,
              customerPersonas: normalizedPersonas.map(p => ({
                name: p.name,
                description: p.description,
              })),
              updatedAt: new Date().toISOString(),
            },
          },
        },
      })
    }

    // Generate prompts based on personas
    console.log(`Generating prompts for company ${req.params.id} with ${normalizedPersonas.length} personas`)
    const prompts = await promptService.generatePrompts(req.params.id, normalizedPersonas)
    await promptService.savePrompts(req.params.id, prompts)
    console.log(`Generated ${prompts?.length || 0} prompts`)

    // Update company status to completed
    await prisma.company.update({
      where: { id: req.params.id },
      data: {
        analysisStatus: 'COMPLETED',
        lastAnalyzedAt: new Date(),
      },
    })

    res.json({ message: 'Onboarding completed', promptCount: prompts?.length || 0 })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Helper function to generate personas with user-provided context
async function generatePersonasWithContext(
  company: any,
  analyzedData: any,
  answers: { targetAudience?: string; useCases?: string; geoFocus?: string; competitors?: string }
): Promise<{ name: string; description: string; country?: string }[]> {
  const { openai } = await import('../lib/openai')

  const systemPrompt = `You are an expert at creating realistic customer personas for businesses. Generate detailed, specific personas based on the business information and user-provided context.`

  // Build context from analyzed data and user answers
  const targetAudience = answers.targetAudience || analyzedData.targetAudience?.join(', ') || ''
  const useCases = answers.useCases || analyzedData.painPoints?.join(', ') || analyzedData.keyFeatures?.join(', ') || ''
  const geoFocus = answers.geoFocus || ''
  const competitors = answers.competitors || ''

  const userPrompt = `Based on this business information, generate 3-5 realistic customer personas.

BUSINESS INFO:
- Company: ${company.name}
- Industry: ${analyzedData.industry || 'Unknown'}
- What they do: ${company.overview || analyzedData.overview || ''}
- Website: ${company.websiteUrl}

USER-PROVIDED CONTEXT (use this to refine personas):
- Target Audience: ${targetAudience || 'Not specified - infer from business type'}
- Problems/Use Cases: ${useCases || 'Not specified - infer from business type'}
- Geographic Focus: ${geoFocus || 'Global'}
- Competitors: ${competitors || 'Not specified'}

Generate personas that represent REAL people who would search for this type of business/service.

Each persona should have:
1. A short descriptive name (e.g., "Busy Working Parent", "First-Time Homebuyer", "Budget-Conscious Student")
2. A detailed 2-3 sentence description of who they are, their situation, what they're looking for, and what motivates them

IMPORTANT:
- Make personas SPECIFIC to this business type
- If target audience was provided, ensure personas align with it
- If geographic focus was provided, consider regional context
- Include their pain points and what drives them to search
- Think about WHO actually asks questions about this topic in AI assistants
- Vary the personas: different life stages, budgets, urgency levels, experience levels

Return JSON:
{
  "personas": [
    {
      "name": "Short descriptive name",
      "description": "2-3 sentence detailed description"
    }
  ]
}`

  try {
    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: 2000,
      temperature: 0.8,
    })

    // Track onboarding tokens (persona generation)
    const { trackTokenUsage } = await import('../services/token-tracking.service')
    if (company?.id && response.usage) {
      trackTokenUsage({
        companyId: company.id,
        userId: 'system',
        aiProvider: 'openai',
        aiModel: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        callType: 'onboarding',
        inputTokens: response.usage.prompt_tokens ?? 0,
        outputTokens: response.usage.completion_tokens ?? 0,
      }).catch(() => {})
    }

    const result = response.choices[0].message.content
    if (!result) {
      throw new Error('No response from OpenAI')
    }

    const parsed = JSON.parse(result)
    return parsed.personas || []
  } catch (error) {
    console.error('Persona generation with context failed:', error)
    // Return default personas if AI fails
    return [
      { name: 'General Customer', description: `Someone looking for ${company.name}'s services or products.` },
      { name: 'Price-Conscious Buyer', description: `A budget-minded customer comparing options before making a decision.` },
      { name: 'Research-First User', description: `Someone doing thorough research before committing to a service or product.` },
    ]
  }
}

// ============ END INTERACTIVE ONBOARDING ROUTES ============

// Async analysis function
async function analyzeCompanyAsync(companyId: string, websiteUrl: string) {
  try {
    console.log(`Starting analysis for company ${companyId}`)

    // Step 1: Scrape website
    const scrapedPages = await scrapingService.scrapeMultiplePages(websiteUrl)

    await prisma.company.update({
      where: { id: companyId },
      data: { rawScrapedContent: scrapedPages as any },
    })

    // Step 2: Analyze content
    let analysis
    try {
      analysis = await analysisService.analyzeCompany(scrapedPages, companyId)
    } catch (analysisError) {
      console.error('AI Analysis failed, using basic extraction:', analysisError)
      // Fallback: Use basic data extraction
      analysis = {
        companyName: new URL(websiteUrl).hostname.replace('www.', '').split('.')[0],
        overview: scrapedPages[0]?.metaDescription || 'No description available',
        industry: 'Unknown',
        targetAudience: [],
        keyFeatures: [],
        uniqueSellingPropositions: [],
        keywords: [],
        companyType: 'B2B',
      }
    }

    await prisma.company.update({
      where: { id: companyId },
      data: {
        name: analysis.companyName || new URL(websiteUrl).hostname,
        overview: analysis.overview,
        industry: analysis.industry,
        keywords: analysis.keywords || [],
        analyzedData: analysis as any,
        logoUrl: buildLogoUrl(websiteUrl),
        language: 'en',
      },
    })

    // Step 3: Discover competitors (disabled by default in V1)
    try {
      const allowDiscovery = process.env.ALLOW_COMPETITOR_DISCOVERY === 'true'
      if (allowDiscovery) {
        console.log('Step 3: Discovering competitors...')
        const competitors = await competitorService.discoverCompetitors(companyId)
        await competitorService.saveCompetitors(companyId, competitors)
        console.log(`Found ${competitors.length} competitors`)
      } else {
        console.log('Step 3: Competitor discovery skipped (fixed list in V1).')
      }
    } catch (competitorError) {
      console.error('Competitor discovery failed:', competitorError)
      // Continue anyway - not critical
    }

    // Step 3.5 & 4: Personas and prompts are now generated interactively
    // The user will go through the questions step, then personas step, then prompts are generated
    // via the /onboarding-answers and /finalize-onboarding endpoints

    // Step 5: Market position analysis — skipped (derived from prompt simulations instead)
    console.log('Step 4: Market position analysis skipped — metrics come from simulations.')

    // Mark as COMPLETED after scraping and analysis - prompts will be added interactively
    await prisma.company.update({
      where: { id: companyId },
      data: {
        analysisStatus: 'COMPLETED',
        lastAnalyzedAt: new Date(),
      },
    })

    console.log(`Analysis completed for company ${companyId}`)
  } catch (error) {
    console.error(`Analysis failed for company ${companyId}:`, error)

    await prisma.company.update({
      where: { id: companyId },
      data: { analysisStatus: 'FAILED' },
    })
  }
}

function buildLogoUrl(websiteUrl: string): string | null {
  try {
    const hostname = new URL(websiteUrl).hostname.replace(/^www\./, '')
    return `https://img.logo.dev/${hostname}?token=pk_E1mk71wCR7y9xzZUyr3Q3Q`
  } catch (error) {
    return null
  }
}

export default router
