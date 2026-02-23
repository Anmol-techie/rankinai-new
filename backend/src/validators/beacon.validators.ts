import { z } from 'zod'

// ---------------------------------------------------------------------------
// Shared params
// ---------------------------------------------------------------------------
export const CompanyIdParams = z.object({
  companyId: z.string().uuid('companyId must be a valid UUID'),
})

export const ActionIdParams = z.object({
  companyId: z.string().uuid('companyId must be a valid UUID'),
  actionId: z.string().uuid('actionId must be a valid UUID'),
})

export const PromptIdParams = z.object({
  promptId: z.string().uuid('promptId must be a valid UUID'),
})

// ---------------------------------------------------------------------------
// Query schemas
// ---------------------------------------------------------------------------
export const TimeRangeQuery = z.object({
  timeRange: z
    .enum(['7', '30', '90', 'latest'])
    .optional()
    .default('30'),
  model: z
    .enum(['all', 'openai', 'gemini', 'perplexity'])
    .optional()
    .default('all'),
})

export const SourcesTableQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  offset: z.coerce.number().int().min(0).optional().default(0),
  mediaType: z.enum(['earned', 'social', 'owned', 'paid']).optional(),
  trustTier: z.enum(['TIER_1', 'TIER_2', 'TIER_3']).optional(),
  sortBy: z.enum(['citationCount', 'share']).optional().default('citationCount'),
})

export const ActionsQuery = z.object({
  status: z.enum(['open', 'in_progress', 'completed', 'all']).optional().default('open'),
})

// ---------------------------------------------------------------------------
// Body schemas
// ---------------------------------------------------------------------------
export const CreateActionBody = z.object({
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional().default('MEDIUM'),
  title: z.string().min(1, 'title is required').max(500),
  reason: z.string().min(1, 'reason is required').max(2000),
  impactArea: z.string().min(1, 'impactArea is required').max(200),
  evidenceType: z.string().min(1, 'evidenceType is required').max(200),
})

export const UpdateActionBody = z.object({
  status: z.enum(['open', 'in_progress', 'completed']).optional(),
  title: z.string().min(1).max(500).optional(),
  reason: z.string().min(1).max(2000).optional(),
  priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
})

export const StarPromptBody = z.object({
  starred: z.boolean(),
})

export const AskAnalystBody = z.object({
  question: z.string().min(1, 'question is required').max(2000),
  context: z
    .object({
      timeRange: z.number().int().min(1).max(365).optional(),
      model: z.string().optional(),
    })
    .optional(),
})
