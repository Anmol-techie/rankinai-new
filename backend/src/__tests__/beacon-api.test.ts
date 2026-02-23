/**
 * beacon-api.test.ts — Test beacon endpoints with mocked Prisma
 */

// ---------------------------------------------------------------------------
// Mock Prisma before importing any module that uses it
// ---------------------------------------------------------------------------
const mockPrisma = {
  simulation: { findMany: jest.fn() },
  citationSource: { count: jest.fn() },
  alert: { findMany: jest.fn() },
  prompt: { findMany: jest.fn(), update: jest.fn() },
  action: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), findFirst: jest.fn() },
  company: { findUnique: jest.fn() },
  competitor: { findMany: jest.fn() },
}

jest.mock('../lib/db', () => ({
  __esModule: true,
  default: mockPrisma,
}))

jest.mock('../middleware/auth.middleware', () => ({
  authenticate: (_req: any, _res: any, next: any) => {
    _req.user = { id: 'user-1', companyId: 'company-1' }
    next()
  },
  AuthRequest: {},
}))

jest.mock('../lib/platforms', () => ({
  getPlatformLabel: (model: string, provider: string) => `${provider}/${model}`,
}))

jest.mock('../lib/cache', () => ({
  cacheKey: (...args: any[]) => args.join(':'),
  cacheGet: jest.fn().mockResolvedValue(null),
  cacheSet: jest.fn().mockResolvedValue(undefined),
}))

import express from 'express'
import request from 'supertest'
import beaconRoutes from '../routes/beacon.routes'

// ---------------------------------------------------------------------------
// Constants — UUIDs to satisfy Zod validation
// ---------------------------------------------------------------------------
const COMPANY_ID = '00000000-0000-0000-0000-000000000001'
const ACTION_ID = '00000000-0000-0000-0000-000000000002'
const PROMPT_ID = '00000000-0000-0000-0000-000000000003'

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------
const app = express()
app.use(express.json())
app.use('/beacon', beaconRoutes)

beforeEach(() => {
  jest.clearAllMocks()
  // Default: company exists (requireCompany check)
  mockPrisma.company.findUnique.mockResolvedValue({ id: COMPANY_ID })
})

// ===========================================================================
// GET /beacon/company/:companyId/overview-kpis
// ===========================================================================
describe('GET /beacon/company/:companyId/overview-kpis', () => {
  it('returns 5 KPIs with correct structure', async () => {
    mockPrisma.simulation.findMany.mockResolvedValue([
      {
        mentionsCompany: true,
        recommendationPosition: 1,
        sentiment: 'positive',
        prompt: { category: 'discovery' },
      },
      {
        mentionsCompany: true,
        recommendationPosition: 2,
        sentiment: null,
        prompt: { category: 'discovery' },
      },
      {
        mentionsCompany: false,
        recommendationPosition: null,
        sentiment: 'negative',
        prompt: { category: 'comparison' },
      },
    ])
    mockPrisma.citationSource.count.mockResolvedValue(42)

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/overview-kpis`)

    expect(res.status).toBe(200)
    const body = res.body

    // Expect all 5 KPIs present
    expect(body).toHaveProperty('visibilityRate')
    expect(body).toHaveProperty('firstChoiceRate')
    expect(body).toHaveProperty('avgPosition')
    expect(body).toHaveProperty('sentimentScore')
    expect(body).toHaveProperty('citationCount')

    // Type checks
    expect(typeof body.visibilityRate).toBe('number')
    expect(typeof body.firstChoiceRate).toBe('number')
    expect(typeof body.sentimentScore).toBe('number')
    expect(body.citationCount).toBe(42)
    expect(typeof body.totalSimulations).toBe('number')
  })

  it('returns zeros when no simulations exist', async () => {
    mockPrisma.simulation.findMany.mockResolvedValue([])
    mockPrisma.citationSource.count.mockResolvedValue(0)

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/overview-kpis`)

    expect(res.status).toBe(200)
    expect(res.body.visibilityRate).toBe(0)
    expect(res.body.firstChoiceRate).toBe(0)
    expect(res.body.avgPosition).toBeNull()
    expect(res.body.sentimentScore).toBe(0)
    expect(res.body.citationCount).toBe(0)
  })
})

// ===========================================================================
// GET /beacon/company/:companyId/what-changed
// ===========================================================================
describe('GET /beacon/company/:companyId/what-changed', () => {
  it('returns current, previous, and delta objects', async () => {
    // First call: current sims, second call: previous sims
    mockPrisma.simulation.findMany
      .mockResolvedValueOnce([
        { mentionsCompany: true, recommendationPosition: 1, prompt: { category: 'discovery' } },
        { mentionsCompany: true, recommendationPosition: 2, prompt: { category: 'discovery' } },
      ])
      .mockResolvedValueOnce([
        { mentionsCompany: true, recommendationPosition: 1, prompt: { category: 'discovery' } },
      ])

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/what-changed`)

    expect(res.status).toBe(200)
    expect(res.body).toHaveProperty('current')
    expect(res.body).toHaveProperty('previous')
    expect(res.body).toHaveProperty('delta')
    expect(typeof res.body.delta.visibilityRate).toBe('number')
    expect(typeof res.body.delta.firstChoiceRate).toBe('number')
  })
})

// ===========================================================================
// GET /beacon/company/:companyId/priority-alerts
// ===========================================================================
describe('GET /beacon/company/:companyId/priority-alerts', () => {
  it('returns alerts from the database', async () => {
    const alerts = [
      { id: 'a1', severity: 'high', message: 'Alert 1', companyId: COMPANY_ID, isDismissed: false },
      { id: 'a2', severity: 'medium', message: 'Alert 2', companyId: COMPANY_ID, isDismissed: false },
      { id: 'a3', severity: 'low', message: 'Alert 3', companyId: COMPANY_ID, isDismissed: false },
    ]
    mockPrisma.alert.findMany.mockResolvedValue(alerts)

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/priority-alerts`)

    expect(res.status).toBe(200)
    expect(res.body.alerts).toHaveLength(3)
    expect(res.body.alerts[0]).toHaveProperty('id')
    expect(res.body.alerts[0]).toHaveProperty('severity')
  })

  it('returns empty array when no alerts', async () => {
    mockPrisma.alert.findMany.mockResolvedValue([])

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/priority-alerts`)

    expect(res.status).toBe(200)
    expect(res.body.alerts).toHaveLength(0)
  })
})

// ===========================================================================
// GET /beacon/company/:companyId/starred-prompts
// ===========================================================================
describe('GET /beacon/company/:companyId/starred-prompts', () => {
  it('filters by starred=true', async () => {
    const starredPrompts = [
      { id: 'p1', promptText: 'Starred prompt', category: 'discovery', topic: 'SEO', starred: true, isActive: true, updatedAt: new Date() },
    ]
    mockPrisma.prompt.findMany.mockResolvedValue(starredPrompts)
    mockPrisma.simulation.findMany.mockResolvedValue([
      { mentionsCompany: true, createdAt: new Date() },
    ])

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/starred-prompts`)

    expect(res.status).toBe(200)
    expect(res.body.starredPrompts).toHaveLength(1)
    expect(res.body.starredPrompts[0]).toHaveProperty('id', 'p1')
    expect(res.body.starredPrompts[0]).toHaveProperty('visibilityRate')
    expect(res.body.starredPrompts[0]).toHaveProperty('totalRuns')

    // Verify Prisma was called with starred: true
    expect(mockPrisma.prompt.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ starred: true }),
      })
    )
  })

  it('returns empty when no starred prompts', async () => {
    mockPrisma.prompt.findMany.mockResolvedValue([])

    const res = await request(app).get(`/beacon/company/${COMPANY_ID}/starred-prompts`)

    expect(res.status).toBe(200)
    expect(res.body.starredPrompts).toHaveLength(0)
  })
})

// ===========================================================================
// POST /beacon/company/:companyId/actions
// ===========================================================================
describe('POST /beacon/company/:companyId/actions', () => {
  it('creates an action with required fields', async () => {
    const createdAction = {
      id: ACTION_ID,
      companyId: COMPANY_ID,
      title: 'Fix SEO',
      reason: 'Low visibility',
      priority: 'HIGH',
      impactArea: 'seo',
      evidenceType: 'manual',
      status: 'open',
    }
    mockPrisma.action.create.mockResolvedValue(createdAction)

    const res = await request(app)
      .post(`/beacon/company/${COMPANY_ID}/actions`)
      .send({
        title: 'Fix SEO',
        reason: 'Low visibility',
        priority: 'HIGH',
        impactArea: 'seo',
        evidenceType: 'manual',
      })

    expect(res.status).toBe(201)
    expect(res.body.action).toHaveProperty('id', ACTION_ID)
    expect(res.body.action.title).toBe('Fix SEO')
  })

  it('returns 400 when title is missing', async () => {
    const res = await request(app)
      .post(`/beacon/company/${COMPANY_ID}/actions`)
      .send({ reason: 'Low visibility', impactArea: 'seo', evidenceType: 'manual' })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Validation failed')
  })

  it('returns 400 when reason is missing', async () => {
    const res = await request(app)
      .post(`/beacon/company/${COMPANY_ID}/actions`)
      .send({ title: 'Fix SEO', impactArea: 'seo', evidenceType: 'manual' })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Validation failed')
  })
})

// ===========================================================================
// PATCH /beacon/company/:companyId/actions/:actionId
// ===========================================================================
describe('PATCH /beacon/company/:companyId/actions/:actionId', () => {
  it('updates action status', async () => {
    const updatedAction = {
      id: ACTION_ID,
      status: 'completed',
      completedAt: new Date(),
    }
    mockPrisma.action.update.mockResolvedValue(updatedAction)

    const res = await request(app)
      .patch(`/beacon/company/${COMPANY_ID}/actions/${ACTION_ID}`)
      .send({ status: 'completed' })

    expect(res.status).toBe(200)
    expect(res.body.action.status).toBe('completed')
    expect(mockPrisma.action.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ACTION_ID },
        data: expect.objectContaining({ status: 'completed' }),
      })
    )
  })
})

// ===========================================================================
// PATCH /beacon/prompts/:promptId/star
// ===========================================================================
describe('PATCH /beacon/prompts/:promptId/star', () => {
  it('toggles starred to true', async () => {
    mockPrisma.prompt.update.mockResolvedValue({ id: PROMPT_ID, starred: true })

    const res = await request(app)
      .patch(`/beacon/prompts/${PROMPT_ID}/star`)
      .send({ starred: true })

    expect(res.status).toBe(200)
    expect(res.body.prompt.starred).toBe(true)
    expect(mockPrisma.prompt.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: PROMPT_ID },
        data: { starred: true },
      })
    )
  })

  it('toggles starred to false', async () => {
    mockPrisma.prompt.update.mockResolvedValue({ id: PROMPT_ID, starred: false })

    const res = await request(app)
      .patch(`/beacon/prompts/${PROMPT_ID}/star`)
      .send({ starred: false })

    expect(res.status).toBe(200)
    expect(res.body.prompt.starred).toBe(false)
    expect(mockPrisma.prompt.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { starred: false },
      })
    )
  })
})
