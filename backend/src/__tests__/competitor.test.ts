/**
 * competitor.test.ts — Test competitor service logic
 */

// ---------------------------------------------------------------------------
// Mock dependencies before importing
// ---------------------------------------------------------------------------
const mockPrisma = {
  company: { findUnique: jest.fn() },
  competitor: {
    findMany: jest.fn(),
    createMany: jest.fn(),
    updateMany: jest.fn(),
  },
  discoveredCompetitor: {
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
}

jest.mock('../lib/db', () => ({
  __esModule: true,
  default: mockPrisma,
}))

jest.mock('../lib/openai', () => ({
  openai: {
    chat: {
      completions: {
        create: jest.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                competitors: [
                  { name: 'Comp A', website: 'https://compa.com', reason: 'Direct competitor', confidence: 0.95 },
                  { name: 'Comp B', website: 'https://compb.com', reason: 'Similar product', confidence: 0.9 },
                  { name: 'Comp C', website: 'https://compc.com', reason: 'Same market', confidence: 0.85 },
                  { name: 'Comp D', website: 'https://compd.com', reason: 'Emerging player', confidence: 0.8 },
                  { name: 'Comp E', website: 'https://compe.com', reason: 'Alternative tool', confidence: 0.75 },
                  { name: 'Comp F', website: 'https://compf.com', reason: 'Low confidence', confidence: 0.6 },
                  { name: 'Comp G', website: 'https://compg.com', reason: 'Tangential', confidence: 0.5 },
                ],
              }),
            },
          }],
        }),
      },
    },
  },
}))

import { CompetitorService } from '../services/competitor.service'

beforeEach(() => {
  jest.clearAllMocks()
})

describe('CompetitorService.discoverCompetitors', () => {
  const service = new CompetitorService()

  it('caps at 5 competitors', async () => {
    mockPrisma.company.findUnique.mockResolvedValue({
      id: 'company-1',
      name: 'My Company',
      websiteUrl: 'https://mycompany.com',
      overview: 'A SaaS tool',
      analyzedData: {
        industry: 'SaaS',
        keyFeatures: ['feature1'],
        targetAudience: ['startups'],
      },
    })

    const result = await service.discoverCompetitors('company-1')

    // Should return at most 5, sorted by confidence
    expect(result.length).toBeLessThanOrEqual(5)
    expect(result.length).toBe(5)

    // Should be sorted by confidence descending
    for (let i = 1; i < result.length; i++) {
      expect(result[i - 1].confidence).toBeGreaterThanOrEqual(result[i].confidence)
    }

    // Top 5 by confidence should be A, B, C, D, E
    expect(result.map(c => c.name)).toEqual(['Comp A', 'Comp B', 'Comp C', 'Comp D', 'Comp E'])
  })

  it('throws when company not found', async () => {
    mockPrisma.company.findUnique.mockResolvedValue(null)

    await expect(service.discoverCompetitors('nonexistent')).rejects.toThrow(
      /Failed to discover competitors/
    )
  })

  it('throws when company has no analyzedData', async () => {
    mockPrisma.company.findUnique.mockResolvedValue({
      id: 'company-1',
      name: 'My Company',
      analyzedData: null,
    })

    await expect(service.discoverCompetitors('company-1')).rejects.toThrow(
      /Failed to discover competitors/
    )
  })
})

describe('CompetitorService.syncCompetitorsFromDiscovered', () => {
  const service = new CompetitorService()

  it('syncs newly discovered competitors that are not already tracked', async () => {
    mockPrisma.discoveredCompetitor.findMany.mockResolvedValue([
      { id: 'd1', name: 'New Comp', mentionCount: 5, confidenceScore: 0.8, sampleContexts: ['context'], companyId: 'c1' },
      { id: 'd2', name: 'Existing Comp', mentionCount: 3, confidenceScore: 0.7, sampleContexts: ['context'], companyId: 'c1' },
    ])

    mockPrisma.competitor.findMany.mockResolvedValue([
      { name: 'Existing Comp' },
    ])

    mockPrisma.competitor.createMany.mockResolvedValue({ count: 1 })
    mockPrisma.competitor.updateMany.mockResolvedValue({ count: 1 })
    mockPrisma.discoveredCompetitor.updateMany.mockResolvedValue({ count: 2 })

    await service.syncCompetitorsFromDiscovered('c1')

    // Should only create the new competitor, not the existing one
    expect(mockPrisma.competitor.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ name: 'New Comp' }),
        ]),
      })
    )

    // The created data should NOT include 'Existing Comp'
    const createCall = mockPrisma.competitor.createMany.mock.calls[0][0]
    const createdNames = createCall.data.map((d: any) => d.name)
    expect(createdNames).not.toContain('Existing Comp')
    expect(createdNames).toContain('New Comp')
  })

  it('does nothing when no discovered competitors exist', async () => {
    mockPrisma.discoveredCompetitor.findMany.mockResolvedValue([])

    await service.syncCompetitorsFromDiscovered('c1')

    expect(mockPrisma.competitor.createMany).not.toHaveBeenCalled()
    expect(mockPrisma.competitor.findMany).not.toHaveBeenCalled()
  })

  it('updates confidence scores for existing simulation-discovered competitors', async () => {
    mockPrisma.discoveredCompetitor.findMany.mockResolvedValue([
      { id: 'd1', name: 'Tracked Comp', mentionCount: 10, confidenceScore: 0.9, sampleContexts: [], companyId: 'c1' },
    ])

    mockPrisma.competitor.findMany.mockResolvedValue([
      { name: 'Tracked Comp' },
    ])

    mockPrisma.competitor.updateMany.mockResolvedValue({ count: 1 })
    mockPrisma.discoveredCompetitor.updateMany.mockResolvedValue({ count: 1 })

    await service.syncCompetitorsFromDiscovered('c1')

    // Should update confidence for existing competitor
    expect(mockPrisma.competitor.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: 'c1',
          name: expect.objectContaining({ equals: 'Tracked Comp', mode: 'insensitive' }),
        }),
        data: expect.objectContaining({ confidenceScore: 0.9 }),
      })
    )
  })

  it('marks all discovered competitors as tracked', async () => {
    mockPrisma.discoveredCompetitor.findMany.mockResolvedValue([
      { id: 'd1', name: 'Comp X', mentionCount: 1, confidenceScore: 0.5, sampleContexts: [], companyId: 'c1' },
    ])

    mockPrisma.competitor.findMany.mockResolvedValue([])
    mockPrisma.competitor.createMany.mockResolvedValue({ count: 1 })
    mockPrisma.discoveredCompetitor.updateMany.mockResolvedValue({ count: 1 })

    await service.syncCompetitorsFromDiscovered('c1')

    // Should mark all as tracked
    expect(mockPrisma.discoveredCompetitor.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { companyId: 'c1', isIgnored: false },
        data: { isTracked: true },
      })
    )
  })
})

describe('CompetitorService deduplication', () => {
  it('deduplicates competitors by normalized name', () => {
    // Access the private method via prototype for testing
    const service = new CompetitorService()
    const dedup = (service as any).deduplicateCompetitors.bind(service)

    const result = dedup([
      { name: 'Comp A', confidence: 0.8, reason: 'First', website: 'https://a.com' },
      { name: 'comp a', confidence: 0.9, reason: 'Second', website: 'https://a.com' },
      { name: 'Comp B', confidence: 0.7, reason: 'Third', website: 'https://b.com' },
    ])

    expect(result).toHaveLength(2)
    // Should keep the higher confidence version of 'Comp A'
    const compA = result.find((c: any) => c.name.toLowerCase().includes('comp a'))
    expect(compA?.confidence).toBe(0.9)
  })
})
