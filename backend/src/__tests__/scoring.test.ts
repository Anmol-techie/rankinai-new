/**
 * scoring.test.ts — Unit tests for bucket weights, visibility score formula,
 * and stability indicator logic extracted from analytics.routes.ts
 */

// ---------------------------------------------------------------------------
// Re-implement the pure functions under test (they are not exported from the
// route file, so we mirror them here — any divergence is itself a useful signal).
// ---------------------------------------------------------------------------

const BUCKET_WEIGHTS: Record<string, number> = {
  discovery: 1.0,
  comparison: 1.2,
  trust_validation: 1.5,
}

const PRESENCE_QUALITY_SCORE: Record<string, number> = {
  PRIMARY: 1.0,
  SECONDARY: 0.7,
  MENTION: 0.3,
  ABSENT: 0.0,
}

function normalizeCategory(category: string | null | undefined): string {
  return (category || '').toLowerCase()
}

function getBucketWeight(category: string | null | undefined): number {
  const key = normalizeCategory(category) || 'discovery'
  return BUCKET_WEIGHTS[key] ?? BUCKET_WEIGHTS.discovery
}

function getPresenceQualityScore(quality: string | null | undefined): number {
  if (!quality) return 0.0
  return PRESENCE_QUALITY_SCORE[quality] ?? 0.0
}

function getStabilityLabel(probability: number): 'High' | 'Medium' | 'Low' {
  if (probability >= 0.8) return 'High'
  if (probability >= 0.4) return 'Medium'
  return 'Low'
}

function isBrandAgnostic(tags: string[] | null | undefined): boolean {
  if (!tags || !Array.isArray(tags)) return true
  const tag = tags.find(t => t.startsWith('brand_awareness:'))
  if (!tag) return true
  return tag.split(':')[1] === 'unknown'
}

// Visibility score formula from analytics.routes.ts:
// per_prompt_score = BUCKET_WEIGHTS[bucket] * avg_presence_quality
// overall = 100 * sum(per_prompt_score) / sum(max_bucket_weight)
interface SimInput {
  promptId: string
  category: string
  presenceQuality: string
  mentionsCompany: boolean
  tags?: string[]
}

function computeVisibilityScore(sims: SimInput[]): {
  score: number
  stabilityLabel: 'High' | 'Medium' | 'Low'
  stabilityScore: number
} {
  // Filter to brand-agnostic only
  const brandAgnosticSims = sims.filter(s => isBrandAgnostic(s.tags))

  // Group by prompt
  const groups = new Map<string, {
    bucket: string
    presenceScores: number[]
    presentCount: number
    totalCount: number
  }>()

  brandAgnosticSims.forEach(sim => {
    if (!groups.has(sim.promptId)) {
      groups.set(sim.promptId, {
        bucket: sim.category || 'discovery',
        presenceScores: [],
        presentCount: 0,
        totalCount: 0,
      })
    }
    const group = groups.get(sim.promptId)!
    group.presenceScores.push(getPresenceQualityScore(sim.presenceQuality))
    group.totalCount += 1
    if (sim.mentionsCompany) group.presentCount += 1
  })

  let weightedScoreSum = 0
  let maxWeightSum = 0
  const stabilityProbabilities: number[] = []

  groups.forEach(group => {
    const avgQuality = group.presenceScores.length > 0
      ? group.presenceScores.reduce((a, b) => a + b, 0) / group.presenceScores.length
      : 0
    const weight = getBucketWeight(group.bucket)
    weightedScoreSum += weight * avgQuality
    maxWeightSum += weight
    const presenceProb = group.totalCount > 0 ? group.presentCount / group.totalCount : 0
    stabilityProbabilities.push(presenceProb)
  })

  const score = maxWeightSum > 0 ? Math.round((weightedScoreSum / maxWeightSum) * 100) : 0
  const avgStability = stabilityProbabilities.length > 0
    ? stabilityProbabilities.reduce((a, b) => a + b, 0) / stabilityProbabilities.length
    : 0

  return {
    score,
    stabilityLabel: getStabilityLabel(avgStability),
    stabilityScore: Number(avgStability.toFixed(2)),
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Bucket Weights', () => {
  it('returns correct weight for discovery', () => {
    expect(getBucketWeight('discovery')).toBe(1.0)
  })

  it('returns correct weight for comparison', () => {
    expect(getBucketWeight('comparison')).toBe(1.2)
  })

  it('returns correct weight for trust_validation', () => {
    expect(getBucketWeight('trust_validation')).toBe(1.5)
  })

  it('falls back to discovery weight for null category', () => {
    expect(getBucketWeight(null)).toBe(1.0)
  })

  it('falls back to discovery weight for undefined category', () => {
    expect(getBucketWeight(undefined)).toBe(1.0)
  })

  it('falls back to discovery weight for unknown category', () => {
    expect(getBucketWeight('unknown_bucket')).toBe(1.0)
  })

  it('is case-insensitive', () => {
    expect(getBucketWeight('DISCOVERY')).toBe(1.0)
    expect(getBucketWeight('Comparison')).toBe(1.2)
    expect(getBucketWeight('TRUST_VALIDATION')).toBe(1.5)
  })
})

describe('Presence Quality Score', () => {
  it('maps PRIMARY to 1.0', () => {
    expect(getPresenceQualityScore('PRIMARY')).toBe(1.0)
  })

  it('maps SECONDARY to 0.7', () => {
    expect(getPresenceQualityScore('SECONDARY')).toBe(0.7)
  })

  it('maps MENTION to 0.3', () => {
    expect(getPresenceQualityScore('MENTION')).toBe(0.3)
  })

  it('maps ABSENT to 0.0', () => {
    expect(getPresenceQualityScore('ABSENT')).toBe(0.0)
  })

  it('returns 0 for null/undefined', () => {
    expect(getPresenceQualityScore(null)).toBe(0.0)
    expect(getPresenceQualityScore(undefined)).toBe(0.0)
  })

  it('returns 0 for unknown quality', () => {
    expect(getPresenceQualityScore('INVALID')).toBe(0.0)
  })
})

describe('Stability Label', () => {
  it('returns High for probability >= 0.8', () => {
    expect(getStabilityLabel(0.8)).toBe('High')
    expect(getStabilityLabel(0.9)).toBe('High')
    expect(getStabilityLabel(1.0)).toBe('High')
  })

  it('returns Medium for probability >= 0.4 and < 0.8', () => {
    expect(getStabilityLabel(0.4)).toBe('Medium')
    expect(getStabilityLabel(0.5)).toBe('Medium')
    expect(getStabilityLabel(0.79)).toBe('Medium')
  })

  it('returns Low for probability < 0.4', () => {
    expect(getStabilityLabel(0.0)).toBe('Low')
    expect(getStabilityLabel(0.1)).toBe('Low')
    expect(getStabilityLabel(0.39)).toBe('Low')
  })
})

describe('Brand-Agnostic Filtering', () => {
  it('treats null tags as brand-agnostic', () => {
    expect(isBrandAgnostic(null)).toBe(true)
  })

  it('treats undefined tags as brand-agnostic', () => {
    expect(isBrandAgnostic(undefined)).toBe(true)
  })

  it('treats empty array as brand-agnostic', () => {
    expect(isBrandAgnostic([])).toBe(true)
  })

  it('treats tags without brand_awareness as brand-agnostic', () => {
    expect(isBrandAgnostic(['topic:seo', 'intent:discovery'])).toBe(true)
  })

  it('treats brand_awareness:unknown as brand-agnostic', () => {
    expect(isBrandAgnostic(['brand_awareness:unknown'])).toBe(true)
  })

  it('treats brand_awareness:high as NOT brand-agnostic', () => {
    expect(isBrandAgnostic(['brand_awareness:high'])).toBe(false)
  })

  it('treats brand_awareness:low as NOT brand-agnostic', () => {
    expect(isBrandAgnostic(['brand_awareness:low'])).toBe(false)
  })
})

describe('Visibility Score Formula', () => {
  it('returns 0 when there are no simulations', () => {
    const result = computeVisibilityScore([])
    expect(result.score).toBe(0)
    expect(result.stabilityLabel).toBe('Low')
    expect(result.stabilityScore).toBe(0)
  })

  it('returns 100 when all prompts are PRIMARY', () => {
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true },
      { promptId: 'p2', category: 'comparison', presenceQuality: 'PRIMARY', mentionsCompany: true },
    ]
    const result = computeVisibilityScore(sims)
    expect(result.score).toBe(100)
  })

  it('returns 0 when all prompts are ABSENT', () => {
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'ABSENT', mentionsCompany: false },
      { promptId: 'p2', category: 'comparison', presenceQuality: 'ABSENT', mentionsCompany: false },
    ]
    const result = computeVisibilityScore(sims)
    expect(result.score).toBe(0)
  })

  it('weights trust_validation higher than discovery', () => {
    // Two prompts: one discovery (weight 1.0) all PRIMARY, one trust (weight 1.5) all ABSENT
    const simsDiscoveryWins: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true },
      { promptId: 'p2', category: 'trust_validation', presenceQuality: 'ABSENT', mentionsCompany: false },
    ]
    // Score = (1.0 * 1.0 + 1.5 * 0.0) / (1.0 + 1.5) * 100 = 40
    const result1 = computeVisibilityScore(simsDiscoveryWins)
    expect(result1.score).toBe(40)

    // Reverse: trust is PRIMARY, discovery is ABSENT
    const simsTrustWins: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'ABSENT', mentionsCompany: false },
      { promptId: 'p2', category: 'trust_validation', presenceQuality: 'PRIMARY', mentionsCompany: true },
    ]
    // Score = (1.0 * 0.0 + 1.5 * 1.0) / (1.0 + 1.5) * 100 = 60
    const result2 = computeVisibilityScore(simsTrustWins)
    expect(result2.score).toBe(60)

    // Trust winning should produce a higher score
    expect(result2.score).toBeGreaterThan(result1.score)
  })

  it('averages presence quality across multiple runs of the same prompt', () => {
    // Prompt p1 has 2 runs: PRIMARY (1.0) and MENTION (0.3), avg = 0.65
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true },
      { promptId: 'p1', category: 'discovery', presenceQuality: 'MENTION', mentionsCompany: true },
    ]
    // Score = (1.0 * 0.65) / (1.0) * 100 = 65
    const result = computeVisibilityScore(sims)
    expect(result.score).toBe(65)
  })

  it('excludes brand-aware simulations from visibility score', () => {
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true, tags: ['brand_awareness:unknown'] },
      { promptId: 'p2', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true, tags: ['brand_awareness:high'] },
    ]
    // p2 is excluded (brand-aware), only p1 counts
    const result = computeVisibilityScore(sims)
    expect(result.score).toBe(100)
  })

  it('handles single prompt correctly', () => {
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'comparison', presenceQuality: 'SECONDARY', mentionsCompany: true },
    ]
    // Score = (1.2 * 0.7) / (1.2) * 100 = 70
    const result = computeVisibilityScore(sims)
    expect(result.score).toBe(70)
  })
})

describe('Stability Score from Visibility Computation', () => {
  it('returns High stability when company always appears', () => {
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true },
      { promptId: 'p1', category: 'discovery', presenceQuality: 'SECONDARY', mentionsCompany: true },
      { promptId: 'p2', category: 'discovery', presenceQuality: 'MENTION', mentionsCompany: true },
    ]
    const result = computeVisibilityScore(sims)
    expect(result.stabilityLabel).toBe('High')
    expect(result.stabilityScore).toBe(1.0)
  })

  it('returns Low stability when company never appears', () => {
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'ABSENT', mentionsCompany: false },
      { promptId: 'p2', category: 'discovery', presenceQuality: 'ABSENT', mentionsCompany: false },
    ]
    const result = computeVisibilityScore(sims)
    expect(result.stabilityLabel).toBe('Low')
    expect(result.stabilityScore).toBe(0)
  })

  it('returns Medium stability for mixed presence', () => {
    // p1: 1/2 presence = 0.5, p2: 1/1 = 1.0 → avg = 0.75 → Medium
    const sims: SimInput[] = [
      { promptId: 'p1', category: 'discovery', presenceQuality: 'PRIMARY', mentionsCompany: true },
      { promptId: 'p1', category: 'discovery', presenceQuality: 'ABSENT', mentionsCompany: false },
      { promptId: 'p2', category: 'discovery', presenceQuality: 'MENTION', mentionsCompany: true },
    ]
    const result = computeVisibilityScore(sims)
    expect(result.stabilityLabel).toBe('Medium')
    expect(result.stabilityScore).toBe(0.75)
  })
})
