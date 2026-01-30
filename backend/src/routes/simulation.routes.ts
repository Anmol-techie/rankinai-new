import { Router } from 'express'
import { z } from 'zod'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import simulationService from '../services/simulation.service'

const router = Router()
router.use(authenticate)

const getDefaultSimulationModels = (): string[] => {
  const models: string[] = []

  const openaiModel = process.env.OPENAI_MODEL || (process.env.OPENAI_API_KEY ? 'gpt-4.1-2025-04-14' : undefined)
  if (openaiModel) {
    models.push(openaiModel)
  }

  const geminiModel = process.env.GEMINI_MODEL || (process.env.GEMINI_API_KEY ? 'gemini-2.5-pro' : undefined)
  if (geminiModel) {
    models.push(geminiModel)
  }

  const perplexityModel = process.env.PERPLEXITY_MODEL || (process.env.PERPLEXITY_API_KEY ? 'sonar-pro' : undefined)
  if (perplexityModel) {
    models.push(perplexityModel)
  }

  const uniqueModels = Array.from(new Set(models))
  return uniqueModels.length > 0 ? uniqueModels : ['gpt-4.1-2025-04-14']
}

// Run single simulation
router.post('/run', async (req: AuthRequest, res, next) => {
  try {
    const { promptId, model } = z.object({
      promptId: z.string(),
      model: z.string().default('gpt-4.1-2025-04-14'),
    }).parse(req.body)

    const result = await simulationService.runSimulation(promptId, model)

    const prompt = await prisma.prompt.findUnique({
      where: { id: promptId },
    })

    await simulationService.saveSimulation(prompt!.companyId, result)

    res.json({ result })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Run simulations for a prompt using default models
router.post('/run-defaults', async (req: AuthRequest, res, next) => {
  try {
    const { promptId, models, runsPerPrompt } = z.object({
      promptId: z.string(),
      models: z.array(z.string()).optional(),
      runsPerPrompt: z.number().int().min(1).max(10).optional(),
    }).parse(req.body)

    const prompt = await prisma.prompt.findUnique({
      where: { id: promptId },
      select: { companyId: true },
    })

    if (!prompt) {
      return res.status(404).json({ message: 'Prompt not found' })
    }

    const filteredModels = (models || []).filter(Boolean)
    const modelsToUse = filteredModels.length > 0 ? filteredModels : getDefaultSimulationModels()
    const runCount = runsPerPrompt ?? 1
    const run = await prisma.simulationRun.create({
      data: {
        companyId: prompt.companyId,
        status: 'RUNNING',
        models: modelsToUse,
        totalPrompts: 1,
        totalTasks: modelsToUse.length * runCount,
        startedAt: new Date(),
      },
    })

    simulationService.runPromptSimulationSet(promptId, modelsToUse, run.id, runCount).catch(console.error)

    res.json({ message: 'Prompt simulations started', totalTasks: modelsToUse.length * runCount, runId: run.id })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Run batch simulation
router.post('/batch', async (req: AuthRequest, res, next) => {
  try {
    const { companyId, models, force, runsPerPrompt } = z.object({
      companyId: z.string(),
      models: z.array(z.string()).optional(),
      force: z.boolean().optional(),
      runsPerPrompt: z.number().int().min(1).max(10).optional(),
    }).parse(req.body)

    // Check for existing running batch (unless force=true)
    if (!force) {
      const existingRun = await prisma.simulationRun.findFirst({
        where: {
          companyId,
          status: 'RUNNING',
          startedAt: {
            gte: new Date(Date.now() - 15 * 60 * 1000), // Started within last 15 minutes
          },
        },
        orderBy: { startedAt: 'desc' },
      })

      if (existingRun) {
        const progress = existingRun.completedTasks + existingRun.failedTasks
        return res.status(409).json({
          message: 'A simulation batch is already running',
          runId: existingRun.id,
          progress: `${progress}/${existingRun.totalTasks}`,
          completedTasks: existingRun.completedTasks,
          failedTasks: existingRun.failedTasks,
          totalTasks: existingRun.totalTasks,
        })
      }
    }

    // Mark old stale RUNNING jobs as STALE (older than 15 minutes with no recent progress)
    await prisma.simulationRun.updateMany({
      where: {
        companyId,
        status: 'RUNNING',
        startedAt: {
          lt: new Date(Date.now() - 15 * 60 * 1000), // Older than 15 minutes
        },
      },
      data: {
        status: 'STALE',
      },
    })

    const prompts = await prisma.prompt.findMany({
      where: { companyId, isActive: true },
      select: { id: true },
    })

    if (prompts.length === 0) {
      return res.status(400).json({ message: 'No active prompts to simulate' })
    }

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { analyzedData: true },
    })
    const analyzedData = (company?.analyzedData as any) || {}
    const savedRuns = Number(analyzedData?.brandHub?.promptSettings?.runsPerPrompt)
    const defaultRuns = Number.isFinite(savedRuns) && savedRuns > 0 ? Math.min(10, Math.floor(savedRuns)) : 3
    const runCount = runsPerPrompt ?? defaultRuns

    const filteredModels = (models || []).filter(Boolean)
    const modelsToUse = filteredModels.length > 0 ? filteredModels : getDefaultSimulationModels()
    const totalTasks = prompts.length * modelsToUse.length * runCount

    const run = await prisma.simulationRun.create({
      data: {
        companyId,
        status: 'RUNNING',
        models: modelsToUse,
        totalPrompts: prompts.length,
        totalTasks,
        startedAt: new Date(),
      },
    })

    // Run in background (in production, use job queue)
    simulationService.runBatchSimulation(companyId, modelsToUse, run.id, runCount).catch(console.error)

    res.json({ message: 'Batch simulation started', totalTasks, runId: run.id, runsPerPrompt: runCount })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Get progress for a specific simulation run
router.get('/run/:runId/progress', async (req: AuthRequest, res, next) => {
  try {
    const run = await prisma.simulationRun.findUnique({
      where: { id: req.params.runId },
    })

    if (!run) {
      return res.status(404).json({ message: 'Run not found' })
    }

    res.json({
      id: run.id,
      status: run.status,
      totalTasks: run.totalTasks,
      completedTasks: run.completedTasks,
      failedTasks: run.failedTasks,
      progress: run.totalTasks > 0 ? Math.round((run.completedTasks / run.totalTasks) * 100) : 0,
      startedAt: run.startedAt,
      completedAt: run.completedAt,
      errorDetails: run.errorDetails,
    })
  } catch (error) {
    next(error)
  }
})

// Get simulations for a company
router.get('/company/:companyId', async (req: AuthRequest, res, next) => {
  try {
    const { limit = 50, offset = 0 } = req.query

    const simulations = await prisma.simulation.findMany({
      where: { companyId: req.params.companyId },
      include: {
        prompt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: Number(limit),
      skip: Number(offset),
    })

    res.json({ simulations })
  } catch (error) {
    next(error)
  }
})

// Get latest simulations
router.get('/company/:companyId/latest', async (req: AuthRequest, res, next) => {
  try {
    const simulations = await prisma.simulation.findMany({
      where: { companyId: req.params.companyId },
      include: {
        prompt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    })

    res.json({ simulations })
  } catch (error) {
    next(error)
  }
})

// Get simulation runs for a company
router.get('/company/:companyId/runs', async (req: AuthRequest, res, next) => {
  try {
    const { limit = 10 } = req.query
    const runs = await prisma.simulationRun.findMany({
      where: { companyId: req.params.companyId },
      orderBy: { createdAt: 'desc' },
      take: Number(limit),
    })

    res.json({ runs })
  } catch (error) {
    next(error)
  }
})

// Get simulations for a specific prompt
router.get('/prompt/:promptId', async (req: AuthRequest, res, next) => {
  try {
    const simulations = await prisma.simulation.findMany({
      where: { promptId: req.params.promptId },
      include: { run: true },
      orderBy: { createdAt: 'desc' },
    })

    res.json({ simulations })
  } catch (error) {
    next(error)
  }
})

// Get single simulation
router.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const simulation = await prisma.simulation.findUnique({
      where: { id: req.params.id },
      include: {
        prompt: true,
        company: true,
      },
    })

    if (!simulation) {
      return res.status(404).json({ message: 'Simulation not found' })
    }

    res.json({ simulation })
  } catch (error) {
    next(error)
  }
})

export default router
