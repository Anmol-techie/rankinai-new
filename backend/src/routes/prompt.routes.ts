import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import prisma from '../lib/db'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import promptService from '../services/prompt.service'
import simulationService from '../services/simulation.service'

const router = Router()
router.use(authenticate)

// Get prompts for a company
router.get('/company/:companyId', async (req: AuthRequest, res, next) => {
  try {
    const includeInactive = String(req.query.includeInactive) === 'true'
    const prompts = await prisma.prompt.findMany({
      where: {
        companyId: req.params.companyId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: { createdAt: 'desc' },
    })

    res.json({ prompts })
  } catch (error) {
    next(error)
  }
})

// Update prompt selection for a company
router.put('/company/:companyId/selection', async (req: AuthRequest, res, next) => {
  try {
    const { promptIds, runsPerPrompt } = z.object({
      promptIds: z.array(z.string()),
      runsPerPrompt: z.number().int().min(1).max(10).optional(),
    }).parse(req.body)

    const uniquePromptIds = Array.from(new Set(promptIds))

    if (uniquePromptIds.length > 0) {
      const ownedPrompts = await prisma.prompt.findMany({
        where: { id: { in: uniquePromptIds } },
        select: { id: true, companyId: true },
      })

      const invalid = ownedPrompts.find(prompt => prompt.companyId !== req.params.companyId)
      if (invalid || ownedPrompts.length !== uniquePromptIds.length) {
        return res.status(400).json({ message: 'One or more prompts are invalid for this company' })
      }
    }

    const operations: Prisma.PrismaPromise<unknown>[] = [
      prisma.prompt.updateMany({
        where: { companyId: req.params.companyId },
        data: { isActive: false },
      }),
      ...(uniquePromptIds.length > 0
        ? [
            prisma.prompt.updateMany({
              where: { companyId: req.params.companyId, id: { in: uniquePromptIds } },
              data: { isActive: true },
            }),
          ]
        : []),
    ]

    if (typeof runsPerPrompt === 'number') {
      const company = await prisma.company.findUnique({
        where: { id: req.params.companyId },
        select: { analyzedData: true },
      })

      if (!company) {
        return res.status(404).json({ message: 'Company not found' })
      }

      const analyzedData = (company.analyzedData as any) || {}
      const brandHub = analyzedData.brandHub || {}
      const updatedBrandHub = {
        ...brandHub,
        promptSettings: {
          ...(brandHub.promptSettings || {}),
          runsPerPrompt,
        },
        updatedAt: new Date().toISOString(),
      }

      operations.push(
        prisma.company.update({
          where: { id: req.params.companyId },
          data: {
            analyzedData: {
              ...analyzedData,
              brandHub: updatedBrandHub,
            },
          },
        })
      )
    }

    await prisma.$transaction(operations)

    // Auto-trigger first simulation run after prompt selection (non-blocking).
    // This fires in the background so the user sees data on their dashboard
    // immediately after onboarding instead of an empty state.
    if (uniquePromptIds.length > 0) {
      const companyId = req.params.companyId

      // Build model list from configured API keys
      const models: string[] = []
      const openaiModel = process.env.OPENAI_MODEL || (process.env.OPENAI_API_KEY ? 'gpt-4.1-2025-04-14' : undefined)
      if (openaiModel) models.push(openaiModel)
      const geminiModel = process.env.GEMINI_MODEL || (process.env.GEMINI_API_KEY ? 'gemini-2.5-pro' : undefined)
      if (geminiModel) models.push(geminiModel)
      const perplexityModel = process.env.PERPLEXITY_MODEL || (process.env.PERPLEXITY_API_KEY ? 'sonar-pro' : undefined)
      if (perplexityModel) models.push(perplexityModel)
      const modelsToUse = [...new Set(models)].length > 0 ? [...new Set(models)] : ['gpt-4.1-2025-04-14']

      const runCount = runsPerPrompt ?? 3

      // Only trigger if no batch is already running for this company
      const existingRun = await prisma.simulationRun.findFirst({
        where: {
          companyId,
          status: 'RUNNING',
          startedAt: { gte: new Date(Date.now() - 15 * 60 * 1000) },
        },
      })

      if (!existingRun) {
        const totalTasks = uniquePromptIds.length * modelsToUse.length * runCount

        const run = await prisma.simulationRun.create({
          data: {
            companyId,
            status: 'RUNNING',
            models: modelsToUse,
            totalPrompts: uniquePromptIds.length,
            totalTasks,
            startedAt: new Date(),
          },
        })

        simulationService
          .runBatchSimulation(companyId, modelsToUse, run.id, runCount)
          .catch(err => console.error('[Auto Simulation] Failed after prompt selection:', err))

        console.log(
          `[Auto Simulation] Triggered for company ${companyId}: ${uniquePromptIds.length} prompts x ${modelsToUse.length} models x ${runCount} runs = ${totalTasks} tasks`
        )

        return res.json({ updated: uniquePromptIds.length, runsPerPrompt, simulationRunId: run.id })
      }
    }

    res.json({ updated: uniquePromptIds.length, runsPerPrompt })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Generate prompts
router.post('/company/:companyId/generate', async (req: AuthRequest, res, next) => {
  try {
    const prompts = await promptService.generatePrompts(req.params.companyId)
    await promptService.savePrompts(req.params.companyId, prompts)

    res.json({ prompts })
  } catch (error) {
    next(error)
  }
})

// Create manual prompt
router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const { companyId, promptText, category, intent, targetPersona, topic, tags } = z.object({
      companyId: z.string(),
      promptText: z.string(),
      category: z.string().optional(),
      intent: z.string().optional(),
      targetPersona: z.string().optional(),
      topic: z.string().optional(),
      tags: z.array(z.string()).optional(),
    }).parse(req.body)

    const prompt = await prisma.prompt.create({
      data: {
        companyId,
        promptText,
        topic,
        category,
        intent,
        targetPersona,
        tags: tags || [],
        isActive: true,
      },
    })

    res.status(201).json({ prompt })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: 'Invalid input', errors: error.errors })
    }
    next(error)
  }
})

// Update prompt
router.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { promptText, category, intent, targetPersona, topic, isActive, tags } = req.body

    const existingPrompt = await prisma.prompt.findUnique({
      where: { id: req.params.id },
    })

    const prompt = await prisma.prompt.update({
      where: { id: req.params.id },
      data: {
        ...(promptText && {
          promptText,
          isEdited: true,
          originalText: existingPrompt?.originalText || existingPrompt?.promptText,
        }),
        ...(category && { category }),
        ...(intent && { intent }),
        ...(targetPersona && { targetPersona }),
        ...(topic && { topic }),
        ...(Array.isArray(tags) && { tags }),
        ...(typeof isActive === 'boolean' && { isActive }),
      },
    })

    res.json({ prompt })
  } catch (error) {
    next(error)
  }
})

// Delete prompt
router.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    await prisma.prompt.delete({
      where: { id: req.params.id },
    })

    res.json({ message: 'Prompt deleted' })
  } catch (error) {
    next(error)
  }
})

export default router
