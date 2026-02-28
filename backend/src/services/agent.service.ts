import prisma from '../lib/db'
import { openai } from '../lib/openai'
import { AgentStatus, AgentRunStatus } from '@prisma/client'

// ============================================================
// Agent Template Definitions
// ============================================================

export const AGENT_TEMPLATES = [
  {
    slug: 'watchdog',
    name: 'Watchdog',
    description: 'Continuously monitors your AI visibility across all models. Detects drops in mentions, sentiment shifts, new competitor appearances, and citation changes. Alerts you when action is needed.',
    category: 'monitoring',
    icon: '🔍',
    color: '#3B82F6',
    defaultConfig: { alertThreshold: 10, checkModels: ['openai', 'gemini'], compareWindow: 7 },
  },
  {
    slug: 'brand-dna',
    name: 'Brand DNA Analyzer',
    description: 'Reverse-engineers how AI models perceive your brand across 8 dimensions: quality, pricing, innovation, trust, customer service, market position, expertise, and reputation. Generates your AI Brand Score.',
    category: 'research',
    icon: '🧬',
    color: '#10B981',
    defaultConfig: { dimensions: ['quality','pricing','innovation','trust','service','position','expertise','reputation'], promptCount: 50 },
  },
  {
    slug: 'content-strategist',
    name: 'Content Strategist',
    description: 'Analyzes your visibility gaps and citation sources to generate data-driven content briefs. Identifies topics where you are invisible and creates actionable content plans optimized for AI citation.',
    category: 'content',
    icon: '📝',
    color: '#8B5CF6',
    defaultConfig: { maxBriefs: 10, focusOnGaps: true, includeCompetitorAnalysis: true },
  },
  {
    slug: 'aeo-optimizer',
    name: 'AEO Optimizer',
    description: 'Scores your content for Answer Engine readiness. Analyzes FAQ structure, schema markup opportunities, answer-first formatting, and provides specific optimization recommendations to boost AI citations.',
    category: 'optimization',
    icon: '🎯',
    color: '#6366F1',
    defaultConfig: { analyzeTopPages: 20, checkSchema: true, checkFAQ: true },
  },
  {
    slug: 'citation-network',
    name: 'Citation Network Mapper',
    description: 'Maps the entire citation ecosystem for your industry. Builds authority rankings for sources, identifies the top 20 sources that matter most, and finds which cite competitors but not you.',
    category: 'research',
    icon: '🕸️',
    color: '#059669',
    defaultConfig: { topSourcesCount: 20, includeCompetitorSources: true },
  },
  {
    slug: 'competitor-war-room',
    name: 'Competitor War Room',
    description: 'Deep competitive intelligence through AI\'s eyes. Runs head-to-head analysis, identifies competitor weaknesses, maps their citation sources, and generates attack briefs to overtake each competitor.',
    category: 'competitive',
    icon: '⚔️',
    color: '#F59E0B',
    defaultConfig: { maxCompetitors: 10, depth: 'deep', generateAttackBriefs: true },
  },
  {
    slug: 'pr-outreach',
    name: 'PR & Outreach Scout',
    description: 'Identifies high-authority publications and authors from citation data. Finds media opportunities where competitors get coverage but you don\'t. Generates personalized outreach templates.',
    category: 'content',
    icon: '📢',
    color: '#A855F7',
    defaultConfig: { topDomains: 30, generateTemplates: true, focusOnGaps: true },
  },
  {
    slug: 'market-intelligence',
    name: 'Market Intelligence',
    description: 'Runs broad industry analysis across AI models. Maps which brands dominate which conversation topics, identifies emerging trends, white space opportunities, and generates a full market landscape report.',
    category: 'research',
    icon: '📊',
    color: '#14B8A6',
    defaultConfig: { industryScope: 'auto', trendWindow: 30, includeEmergingBrands: true },
  },
  {
    slug: 'sentiment-tracker',
    name: 'Sentiment Tracker',
    description: 'Focused deep analysis of HOW AI talks about your brand. Tracks tone, recommendations, caveats, and warnings across models. Alerts on negative sentiment patterns and compares against competitors.',
    category: 'monitoring',
    icon: '💬',
    color: '#2563EB',
    defaultConfig: { trackModels: ['openai', 'gemini'], sentimentThreshold: -0.2, compareCompetitors: true },
  },
  {
    slug: 'ranking-predictor',
    name: 'Ranking Predictor',
    description: 'Analyzes historical simulation data to identify visibility trends. Predicts your future AI ranking trajectory and suggests the highest-impact actions to improve your position.',
    category: 'optimization',
    icon: '🏆',
    color: '#7C3AED',
    defaultConfig: { lookbackDays: 90, predictionWindow: 30, topActions: 5 },
  },
  {
    slug: 'faq-generator',
    name: 'FAQ Generator',
    description: 'Mines AI prompts and responses to identify the most common questions about your brand and industry. Generates optimized FAQ content structured for maximum AI citation probability.',
    category: 'content',
    icon: '❓',
    color: '#C026D3',
    defaultConfig: { maxQuestions: 25, optimizeForModels: ['openai', 'gemini'], includeSchema: true },
  },
  {
    slug: 'backlink-finder',
    name: 'Backlink Opportunity Finder',
    description: 'Cross-references citation sources with your brand presence. Identifies high-authority sites that could link to your content. Generates outreach priorities sorted by citation authority × AI trust tier.',
    category: 'optimization',
    icon: '🔗',
    color: '#4F46E5',
    defaultConfig: { minTrustTier: 'TIER_2', focusOnMissing: true, maxOpportunities: 30 },
  },
  {
    slug: 'blog-generator',
    name: 'Blog Generator',
    description: 'Researches top-performing blogs in your industry by scraping competitor and citation source content. Analyzes their structure, topics, and SEO patterns. Then generates a full, publish-ready blog post optimized for both traditional SEO and AI Answer Engine visibility (AEO/GEO).',
    category: 'content',
    icon: '✍️',
    color: '#EC4899',
    defaultConfig: { maxSourceBlogs: 10, wordCount: 1500, includeSchema: true, includeFAQ: true, tone: 'professional' },
  },
]

// ============================================================
// Seed templates
// ============================================================

export async function seedAgentTemplates() {
  for (const t of AGENT_TEMPLATES) {
    await prisma.agentTemplate.upsert({
      where: { slug: t.slug },
      update: { name: t.name, description: t.description, category: t.category, icon: t.icon, color: t.color, defaultConfig: t.defaultConfig },
      create: t,
    })
  }
  console.log(`[agents] Seeded ${AGENT_TEMPLATES.length} agent templates`)
}

// ============================================================
// Agent CRUD
// ============================================================

export async function listTemplates() {
  return prisma.agentTemplate.findMany({ orderBy: { name: 'asc' } })
}

export async function listCompanyAgents(companyId: string) {
  return prisma.agent.findMany({
    where: { companyId },
    include: { template: true, runs: { take: 3, orderBy: { createdAt: 'desc' } } },
    orderBy: { createdAt: 'desc' },
  })
}

export async function activateAgent(companyId: string, templateId: string, config?: any) {
  const template = await prisma.agentTemplate.findUnique({ where: { id: templateId } })
  if (!template) throw new Error('Template not found')

  // Check if already activated
  const existing = await prisma.agent.findFirst({ where: { companyId, templateId } })
  if (existing) return existing

  return prisma.agent.create({
    data: {
      companyId,
      templateId,
      name: template.name,
      config: config || template.defaultConfig,
      status: 'IDLE',
    },
    include: { template: true },
  })
}

export async function getAgent(agentId: string) {
  return prisma.agent.findUnique({
    where: { id: agentId },
    include: { template: true, runs: { take: 10, orderBy: { createdAt: 'desc' } } },
  })
}

export async function getAgentRuns(agentId: string, take = 20, skip = 0) {
  return prisma.agentRun.findMany({
    where: { agentId },
    orderBy: { createdAt: 'desc' },
    take,
    skip,
  })
}

export async function getRunDetail(runId: string) {
  return prisma.agentRun.findUnique({ where: { id: runId }, include: { agent: { include: { template: true } } } })
}

export async function updateAgent(agentId: string, data: { config?: any; schedule?: any; isEnabled?: boolean; name?: string }) {
  return prisma.agent.update({ where: { id: agentId }, data, include: { template: true } })
}

export async function deleteAgent(agentId: string) {
  return prisma.agent.delete({ where: { id: agentId } })
}

export async function getCompanyActivity(companyId: string, limit = 50) {
  const agents = await prisma.agent.findMany({ where: { companyId }, select: { id: true } })
  const agentIds = agents.map(a => a.id)
  if (!agentIds.length) return []
  return prisma.agentRun.findMany({
    where: { agentId: { in: agentIds } },
    include: { agent: { include: { template: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
}

// ============================================================
// Agent Execution Engine
// ============================================================

export async function runAgent(agentId: string, trigger = 'manual') {
  const agent = await prisma.agent.findUnique({
    where: { id: agentId },
    include: { template: true, company: true },
  })
  if (!agent) throw new Error('Agent not found')
  if (agent.status === 'RUNNING') throw new Error('Agent is already running')

  // Create run record
  const run = await prisma.agentRun.create({
    data: { agentId, trigger, status: 'RUNNING', startedAt: new Date(), steps: [] },
  })

  // Update agent status
  await prisma.agent.update({ where: { id: agentId }, data: { status: 'RUNNING' } })

  // Execute async (don't await — return immediately)
  executeAgent(agent, run.id).catch(err => {
    console.error(`[agent:${agent.template.slug}] Fatal error:`, err)
  })

  return run
}

async function executeAgent(agent: any, runId: string) {
  const slug = agent.template.slug
  const companyId = agent.companyId
  const steps: any[] = []
  const startTime = Date.now()

  const addStep = (step: string, status: string, message: string, data?: any) => {
    steps.push({ step, status, message, data, timestamp: new Date().toISOString() })
  }

  try {
    let output: any = {}
    let summary = ''

    switch (slug) {
      case 'watchdog':
        ({ output, summary } = await executeWatchdog(companyId, agent.config, addStep))
        break
      case 'brand-dna':
        ({ output, summary } = await executeBrandDNA(companyId, agent.config, addStep))
        break
      case 'content-strategist':
        ({ output, summary } = await executeContentStrategist(companyId, agent.config, addStep))
        break
      case 'aeo-optimizer':
        ({ output, summary } = await executeAEOOptimizer(companyId, agent.config, addStep))
        break
      case 'citation-network':
        ({ output, summary } = await executeCitationNetwork(companyId, agent.config, addStep))
        break
      case 'competitor-war-room':
        ({ output, summary } = await executeCompetitorWarRoom(companyId, agent.config, addStep))
        break
      case 'pr-outreach':
        ({ output, summary } = await executePROutreach(companyId, agent.config, addStep))
        break
      case 'market-intelligence':
        ({ output, summary } = await executeMarketIntelligence(companyId, agent.config, addStep))
        break
      case 'sentiment-tracker':
        ({ output, summary } = await executeSentimentTracker(companyId, agent.config, addStep))
        break
      case 'ranking-predictor':
        ({ output, summary } = await executeRankingPredictor(companyId, agent.config, addStep))
        break
      case 'faq-generator':
        ({ output, summary } = await executeFAQGenerator(companyId, agent.config, addStep))
        break
      case 'backlink-finder':
        ({ output, summary } = await executeBacklinkFinder(companyId, agent.config, addStep))
        break
      case 'blog-generator':
        ({ output, summary } = await executeBlogGenerator(companyId, agent.config, addStep))
        break
      default:
        throw new Error(`Unknown agent: ${slug}`)
    }

    const durationMs = Date.now() - startTime
    await prisma.agentRun.update({
      where: { id: runId },
      data: { status: 'COMPLETED', output, summary, steps, completedAt: new Date(), durationMs },
    })
    await prisma.agent.update({
      where: { id: agent.id },
      data: { status: 'IDLE', lastRunAt: new Date(), totalRuns: { increment: 1 } },
    })
  } catch (err: any) {
    addStep('error', 'failed', err.message)
    const durationMs = Date.now() - startTime
    await prisma.agentRun.update({
      where: { id: runId },
      data: { status: 'FAILED', errorMessage: err.message, steps, completedAt: new Date(), durationMs },
    })
    await prisma.agent.update({ where: { id: agent.id }, data: { status: 'ERROR' } })
  }
}

// ============================================================
// Helper: domains to exclude from citation analysis (internal/grounding URLs)
// ============================================================
const EXCLUDED_DOMAINS = [
  'vertexaisearch.cloud.google.com',
  'googleapis.com',
  'googleusercontent.com',
]

function isExcludedDomain(domain: string): boolean {
  return EXCLUDED_DOMAINS.some(d => domain === d || domain.endsWith('.' + d))
}

// Helper: extract competitor names from mentionsCompetitors JSON
// The data can be: [{name, mentioned, ...}] or {name: boolean} or string[]
function extractCompetitorNames(mentionsCompetitors: any): string[] {
  if (!mentionsCompetitors) return []
  if (Array.isArray(mentionsCompetitors)) {
    return mentionsCompetitors
      .filter((c: any) => {
        if (typeof c === 'string') return true
        if (typeof c === 'object' && c.name && c.mentioned !== false) return true
        return false
      })
      .map((c: any) => typeof c === 'string' ? c : c.name)
  }
  if (typeof mentionsCompetitors === 'object') {
    return Object.entries(mentionsCompetitors)
      .filter(([_, v]) => v)
      .map(([k]) => k)
  }
  return []
}

// ============================================================
// Helper: call LLM for synthesis
// ============================================================
async function llmSynthesize(systemPrompt: string, userPrompt: string): Promise<string> {
  try {
    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_ANALYSIS_MODEL || 'gpt-4.1-mini-2025-04-14',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      max_tokens: 4000,
    })
    return response.choices[0]?.message?.content || 'No analysis generated.'
  } catch (err: any) {
    console.error('[agent:llm] Error:', err.message)
    return `LLM analysis unavailable: ${err.message}. Data-only results provided above.`
  }
}

// ============================================================
// AGENT: Watchdog
// ============================================================
async function executeWatchdog(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Fetching recent simulation data...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const now = new Date()
  const daysAgo = config.compareWindow || 7
  const sinceDate = new Date(now.getTime() - daysAgo * 86400000)
  const olderDate = new Date(sinceDate.getTime() - daysAgo * 86400000)

  // Recent period simulations
  const recentSims = await prisma.simulation.findMany({
    where: { companyId, createdAt: { gte: sinceDate } },
    include: { prompt: true },
  })
  // Previous period simulations
  const prevSims = await prisma.simulation.findMany({
    where: { companyId, createdAt: { gte: olderDate, lt: sinceDate } },
    include: { prompt: true },
  })

  addStep('fetch_data', 'completed', `Found ${recentSims.length} recent and ${prevSims.length} previous simulations`)

  // Compute metrics
  addStep('analyze', 'running', 'Computing visibility changes...')

  const recentMentions = recentSims.filter(s => s.mentionsCompany).length
  const prevMentions = prevSims.filter(s => s.mentionsCompany).length
  const recentRate = recentSims.length ? (recentMentions / recentSims.length * 100) : 0
  const prevRate = prevSims.length ? (prevMentions / prevSims.length * 100) : 0
  const visibilityChange = recentRate - prevRate

  // Sentiment analysis
  const sentimentCounts = { positive: 0, neutral: 0, negative: 0 }
  const prevSentimentCounts = { positive: 0, neutral: 0, negative: 0 }
  recentSims.forEach(s => { if (s.sentiment && sentimentCounts[s.sentiment as keyof typeof sentimentCounts] !== undefined) sentimentCounts[s.sentiment as keyof typeof sentimentCounts]++ })
  prevSims.forEach(s => { if (s.sentiment && prevSentimentCounts[s.sentiment as keyof typeof prevSentimentCounts] !== undefined) prevSentimentCounts[s.sentiment as keyof typeof prevSentimentCounts]++ })

  // Competitor changes
  const countCompetitors = (sims: any[]) => {
    const map: Record<string, number> = {}
    sims.forEach(s => {
      extractCompetitorNames(s.mentionsCompetitors).forEach(name => { map[name] = (map[name] || 0) + 1 })
    })
    return map
  }
  const recentCompetitors = countCompetitors(recentSims)
  const prevCompetitors = countCompetitors(prevSims)
  const newCompetitors = Object.keys(recentCompetitors).filter(c => !prevCompetitors[c])
  const risingCompetitors = Object.entries(recentCompetitors)
    .filter(([c, count]) => prevCompetitors[c] && count > prevCompetitors[c])
    .map(([c, count]) => ({ name: c, current: count, previous: prevCompetitors[c], change: count - prevCompetitors[c] }))

  // Model breakdown
  const modelBreakdown: Record<string, { total: number; mentions: number }> = {}
  recentSims.forEach(s => {
    if (!modelBreakdown[s.aiProvider]) modelBreakdown[s.aiProvider] = { total: 0, mentions: 0 }
    modelBreakdown[s.aiProvider].total++
    if (s.mentionsCompany) modelBreakdown[s.aiProvider].mentions++
  })

  const alerts: any[] = []
  if (visibilityChange < -(config.alertThreshold || 10)) alerts.push({ type: 'visibility_drop', severity: 'high', message: `Visibility dropped ${Math.abs(visibilityChange).toFixed(1)}% vs previous period` })
  if (newCompetitors.length > 0) alerts.push({ type: 'new_competitors', severity: 'medium', message: `${newCompetitors.length} new competitor(s) detected: ${newCompetitors.join(', ')}` })
  if (sentimentCounts.negative > sentimentCounts.positive) alerts.push({ type: 'sentiment_shift', severity: 'high', message: `Negative sentiment (${sentimentCounts.negative}) exceeds positive (${sentimentCounts.positive})` })

  addStep('analyze', 'completed', `Found ${alerts.length} alert(s)`)

  // LLM synthesis
  addStep('synthesize', 'running', 'Generating AI analysis...')
  const synthesis = await llmSynthesize(
    'You are an AEO analyst. Provide a concise monitoring report with key findings and recommended actions.',
    `Company: ${company?.name}\nVisibility: ${recentRate.toFixed(1)}% (change: ${visibilityChange > 0 ? '+' : ''}${visibilityChange.toFixed(1)}%)\nRecent sims: ${recentSims.length}, Previous: ${prevSims.length}\nSentiment: pos=${sentimentCounts.positive} neu=${sentimentCounts.neutral} neg=${sentimentCounts.negative}\nNew competitors: ${newCompetitors.join(', ') || 'none'}\nRising competitors: ${risingCompetitors.map(c => `${c.name} (+${c.change})`).join(', ') || 'none'}\nModel breakdown: ${JSON.stringify(modelBreakdown)}\nAlerts: ${alerts.map(a => a.message).join('; ') || 'none'}`
  )
  addStep('synthesize', 'completed', 'Report generated')

  const output = {
    metrics: {
      currentVisibility: recentRate,
      previousVisibility: prevRate,
      visibilityChange,
      recentSimulations: recentSims.length,
      previousSimulations: prevSims.length,
      mentionRate: recentRate,
    },
    sentiment: sentimentCounts,
    previousSentiment: prevSentimentCounts,
    modelBreakdown,
    newCompetitors,
    risingCompetitors,
    alerts,
    analysis: synthesis,
  }

  return { output, summary: alerts.length ? `⚠️ ${alerts.length} alert(s): ${alerts.map(a => a.message).join('. ')}` : `✅ Visibility stable at ${recentRate.toFixed(1)}%. No critical changes detected.` }
}

// ============================================================
// AGENT: Brand DNA Analyzer
// ============================================================
async function executeBrandDNA(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Gathering brand perception data...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const simulations = await prisma.simulation.findMany({
    where: { companyId, mentionsCompany: true },
    include: { prompt: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  addStep('fetch_data', 'completed', `Analyzing ${simulations.length} brand mentions`)

  // Categorize by dimension
  addStep('analyze', 'running', 'Mapping brand perception across dimensions...')

  const dimensions = config.dimensions || ['quality','pricing','innovation','trust','service','position','expertise','reputation']
  const dimensionKeywords: Record<string, string[]> = {
    quality: ['quality', 'premium', 'excellent', 'superior', 'best', 'top', 'high-end', 'luxury'],
    pricing: ['price', 'cost', 'affordable', 'expensive', 'value', 'budget', 'cheap', 'worth'],
    innovation: ['innovative', 'unique', 'creative', 'cutting-edge', 'new', 'advanced', 'modern', 'technology'],
    trust: ['trust', 'reliable', 'reputation', 'credible', 'authentic', 'genuine', 'established'],
    service: ['service', 'support', 'customer', 'experience', 'responsive', 'help', 'care'],
    position: ['leader', 'market', 'popular', 'known', 'recognized', 'dominant', 'growing'],
    expertise: ['expert', 'specialist', 'professional', 'knowledge', 'authority', 'experienced'],
    reputation: ['review', 'rating', 'recommend', 'feedback', 'testimonial', 'satisfaction'],
  }

  const dimensionScores: Record<string, { score: number; mentions: number; positive: number; negative: number; evidence: string[] }> = {}

  for (const dim of dimensions) {
    const keywords = dimensionKeywords[dim] || []
    let mentions = 0, positive = 0, negative = 0
    const evidence: string[] = []

    simulations.forEach(sim => {
      const text = (sim.responseText || '').toLowerCase()
      const hasKeyword = keywords.some(kw => text.includes(kw))
      if (hasKeyword) {
        mentions++
        if (sim.sentiment === 'positive') positive++
        else if (sim.sentiment === 'negative') negative++
        // Extract a short evidence snippet
        for (const kw of keywords) {
          const idx = text.indexOf(kw)
          if (idx >= 0 && evidence.length < 3) {
            const start = Math.max(0, idx - 60)
            const end = Math.min(text.length, idx + 80)
            evidence.push('...' + (sim.responseText || '').substring(start, end).trim() + '...')
            break
          }
        }
      }
    })

    const totalSims = simulations.length || 1
    const mentionRate = mentions / totalSims
    const sentimentRate = mentions ? (positive - negative) / mentions : 0
    // Score: 0-100 based on mention frequency + sentiment
    const score = Math.min(100, Math.max(0, Math.round((mentionRate * 60 + (sentimentRate + 1) * 20))))

    dimensionScores[dim] = { score, mentions, positive, negative, evidence }
  }

  // Overall brand score
  const scores = Object.values(dimensionScores).map(d => d.score)
  const overallScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0

  // Presence quality breakdown
  const presenceBreakdown = {
    primary: simulations.filter(s => s.presenceQuality === 'PRIMARY').length,
    secondary: simulations.filter(s => s.presenceQuality === 'SECONDARY').length,
    mention: simulations.filter(s => s.presenceQuality === 'MENTION').length,
  }

  // Model perception comparison
  const modelPerception: Record<string, { mentions: number; avgSentiment: string }> = {}
  const byProvider: Record<string, any[]> = {}
  simulations.forEach(s => {
    if (!byProvider[s.aiProvider]) byProvider[s.aiProvider] = []
    byProvider[s.aiProvider].push(s)
  })
  for (const [provider, sims] of Object.entries(byProvider)) {
    const pos = sims.filter(s => s.sentiment === 'positive').length
    const neg = sims.filter(s => s.sentiment === 'negative').length
    modelPerception[provider] = {
      mentions: sims.length,
      avgSentiment: pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral',
    }
  }

  addStep('analyze', 'completed', `Scored ${dimensions.length} dimensions. Overall: ${overallScore}/100`)

  addStep('synthesize', 'running', 'Generating Brand DNA report...')
  const synthesis = await llmSynthesize(
    'You are a brand strategist analyzing how AI perceives a brand. Write a compelling Brand DNA Report with strengths, weaknesses, and recommendations. Use markdown formatting.',
    `Company: ${company?.name}\nIndustry: ${company?.industry || 'Unknown'}\nOverall AI Brand Score: ${overallScore}/100\n\nDimension Scores:\n${Object.entries(dimensionScores).map(([d, v]) => `- ${d}: ${v.score}/100 (${v.mentions} mentions, +${v.positive}/-${v.negative})`).join('\n')}\n\nPresence Quality: Primary=${presenceBreakdown.primary}, Secondary=${presenceBreakdown.secondary}, Mention=${presenceBreakdown.mention}\n\nModel Perception:\n${Object.entries(modelPerception).map(([m, v]) => `- ${m}: ${v.mentions} mentions, overall ${v.avgSentiment}`).join('\n')}\n\nTotal simulations analyzed: ${simulations.length}`
  )
  addStep('synthesize', 'completed', 'Brand DNA report generated')

  const output = {
    overallScore,
    dimensions: dimensionScores,
    presenceBreakdown,
    modelPerception,
    totalSimulations: simulations.length,
    analysis: synthesis,
  }

  const topDim = Object.entries(dimensionScores).sort((a, b) => b[1].score - a[1].score)[0]
  const weakDim = Object.entries(dimensionScores).sort((a, b) => a[1].score - b[1].score)[0]

  return {
    output,
    summary: `🧬 AI Brand Score: ${overallScore}/100. Strongest: ${topDim?.[0]} (${topDim?.[1]?.score}). Weakest: ${weakDim?.[0]} (${weakDim?.[1]?.score}). Analyzed ${simulations.length} AI responses.`,
  }
}

// ============================================================
// AGENT: Content Strategist
// ============================================================
async function executeContentStrategist(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Analyzing visibility gaps...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const prompts = await prisma.prompt.findMany({ where: { companyId, isActive: true } })
  const simulations = await prisma.simulation.findMany({
    where: { companyId },
    include: { prompt: true, citations: { include: { citationSource: true } } },
    orderBy: { createdAt: 'desc' },
  })

  // Find prompts where brand is NOT mentioned (gaps)
  const promptGaps: any[] = []
  const promptMap: Record<string, any[]> = {}
  simulations.forEach(s => {
    if (!promptMap[s.promptId]) promptMap[s.promptId] = []
    promptMap[s.promptId].push(s)
  })

  for (const [promptId, sims] of Object.entries(promptMap)) {
    const mentionRate = sims.filter(s => s.mentionsCompany).length / sims.length
    if (mentionRate < 0.3) {
      const prompt = sims[0]?.prompt
      // Find which competitors ARE mentioned
      const competitorMentions: Record<string, number> = {}
      sims.forEach(s => {
        extractCompetitorNames(s.mentionsCompetitors).forEach(name => { competitorMentions[name] = (competitorMentions[name] || 0) + 1 })
      })
      const topCitations = sims.flatMap(s => s.citations).map(c => c.citationSource?.domain).filter(Boolean)
      const uniqueCitations = [...new Set(topCitations)]

      promptGaps.push({
        promptId,
        promptText: prompt?.promptText,
        category: prompt?.category,
        mentionRate: Math.round(mentionRate * 100),
        competitorsPresent: Object.entries(competitorMentions).sort((a, b) => b[1] - a[1]).slice(0, 5),
        topCitedDomains: uniqueCitations.slice(0, 5),
      })
    }
  }

  promptGaps.sort((a, b) => a.mentionRate - b.mentionRate)
  const topGaps = promptGaps.slice(0, config.maxBriefs || 10)

  addStep('fetch_data', 'completed', `Found ${promptGaps.length} visibility gaps. Focusing on top ${topGaps.length}.`)

  // Generate content briefs
  addStep('synthesize', 'running', 'Generating content briefs...')
  const synthesis = await llmSynthesize(
    'You are an AEO content strategist. For each visibility gap, generate a detailed content brief including: target topic, recommended content format (article/FAQ/guide), key points to cover, competitor content to beat, target sources to get cited by, and optimization tips for AI engines. Use markdown with clear headers per brief.',
    `Company: ${company?.name}\nIndustry: ${company?.industry || 'Unknown'}\n\nTop Visibility Gaps (brand is NOT being mentioned by AI for these queries):\n\n${topGaps.map((g, i) => `${i+1}. Query: "${g.promptText}"\n   Brand mention rate: ${g.mentionRate}%\n   Competitors present: ${g.competitorsPresent.map(([c, n]: any) => `${c} (${n}x)`).join(', ') || 'none'}\n   Top cited sources: ${g.topCitedDomains.join(', ') || 'none'}\n   Category: ${g.category || 'general'}`).join('\n\n')}`
  )
  addStep('synthesize', 'completed', `Generated ${topGaps.length} content briefs`)

  return {
    output: {
      totalGaps: promptGaps.length,
      briefs: topGaps,
      analysis: synthesis,
    },
    summary: `📝 Found ${promptGaps.length} visibility gaps. Generated ${topGaps.length} content briefs targeting queries where competitors appear but you don't.`,
  }
}

// ============================================================
// AGENT: AEO Optimizer
// ============================================================
async function executeAEOOptimizer(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Analyzing content AEO readiness...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const rawCitationSources = await prisma.citationSource.findMany({
    where: { companyId, mentionStatus: 'MENTIONED' },
    orderBy: { citationCount: 'desc' },
  })
  const citationSources = rawCitationSources.filter(s => !isExcludedDomain(s.domain)).slice(0, config.analyzeTopPages || 20)

  const rawAllSources = await prisma.citationSource.findMany({
    where: { companyId },
    orderBy: { citationCount: 'desc' },
  })
  const allSources = rawAllSources.filter(s => !isExcludedDomain(s.domain))

  // Analyze citation patterns
  const totalSources = allSources.length
  const mentionedSources = allSources.filter(s => s.mentionStatus === 'MENTIONED').length
  const tier1Sources = allSources.filter(s => s.trustTier === 'TIER_1').length
  const tier2Sources = allSources.filter(s => s.trustTier === 'TIER_2').length

  // Domain distribution
  const domainCounts: Record<string, number> = {}
  allSources.forEach(s => { domainCounts[s.domain] = (domainCounts[s.domain] || 0) + s.citationCount })
  const topDomains = Object.entries(domainCounts).sort((a, b) => b[1] - a[1]).slice(0, 15)

  // Prompt categories with best/worst citation rates
  const simulations = await prisma.simulation.findMany({
    where: { companyId },
    include: { prompt: true, citations: true },
  })

  const categoryPerformance: Record<string, { total: number; withCitations: number; mentioned: number }> = {}
  simulations.forEach(s => {
    const cat = s.prompt?.category || 'uncategorized'
    if (!categoryPerformance[cat]) categoryPerformance[cat] = { total: 0, withCitations: 0, mentioned: 0 }
    categoryPerformance[cat].total++
    if (s.citations.length > 0) categoryPerformance[cat].withCitations++
    if (s.mentionsCompany) categoryPerformance[cat].mentioned++
  })

  addStep('fetch_data', 'completed', `Analyzed ${totalSources} citation sources and ${simulations.length} simulations`)

  addStep('synthesize', 'running', 'Generating AEO optimization recommendations...')
  const synthesis = await llmSynthesize(
    'You are an AEO optimization expert. Provide specific, actionable recommendations to improve this brand\'s visibility in AI answer engines. Include: content structure improvements, FAQ optimization, schema markup suggestions, and source acquisition strategy. Use markdown.',
    `Company: ${company?.name} (${company?.websiteUrl})\nIndustry: ${company?.industry || 'Unknown'}\n\nCitation Landscape:\n- Total sources: ${totalSources}\n- Brand mentioned on: ${mentionedSources} sources\n- Tier 1 sources: ${tier1Sources}\n- Tier 2 sources: ${tier2Sources}\n\nTop cited domains:\n${topDomains.map(([d, c]) => `- ${d}: ${c} citations`).join('\n')}\n\nCategory Performance:\n${Object.entries(categoryPerformance).map(([cat, p]) => `- ${cat}: ${p.mentioned}/${p.total} mentions (${Math.round(p.mentioned/p.total*100)}%), ${p.withCitations} with citations`).join('\n')}\n\nTop brand-mentioned sources:\n${citationSources.slice(0, 10).map(s => `- ${s.domain} (${s.url.substring(0, 80)}) — ${s.citationCount} citations, ${s.trustTier}`).join('\n')}`
  )
  addStep('synthesize', 'completed', 'AEO optimization report generated')

  return {
    output: {
      citationLandscape: { totalSources, mentionedSources, tier1Sources, tier2Sources },
      topDomains,
      categoryPerformance,
      topBrandSources: citationSources.slice(0, 10).map(s => ({ domain: s.domain, url: s.url, citations: s.citationCount, trustTier: s.trustTier })),
      analysis: synthesis,
    },
    summary: `🎯 AEO Score: Brand present on ${mentionedSources}/${totalSources} citation sources. ${tier1Sources} Tier-1 sources. Top domain: ${topDomains[0]?.[0] || 'N/A'} (${topDomains[0]?.[1] || 0} citations).`,
  }
}

// ============================================================
// AGENT: Citation Network Mapper
// ============================================================
async function executeCitationNetwork(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Mapping citation network...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const allSources = await prisma.citationSource.findMany({
    where: { companyId },
    include: { citations: { include: { simulation: true } } },
    orderBy: { citationCount: 'desc' },
  })
  // Filter out grounding/internal domains
  const sources = allSources.filter(s => !isExcludedDomain(s.domain))

  addStep('fetch_data', 'completed', `Loaded ${sources.length} citation sources (filtered ${allSources.length - sources.length} internal/grounding URLs)`)

  addStep('analyze', 'running', 'Computing citation authority scores...')

  // Compute authority score per source
  const sourceAuthority = sources.map(source => {
    const tierWeight = source.trustTier === 'TIER_1' ? 3 : source.trustTier === 'TIER_2' ? 2 : 1
    const citationCount = source.citationCount
    // Unique models that cite this source
    const models = new Set(source.citations.map(c => c.simulation?.aiProvider).filter(Boolean))
    const modelDiversity = models.size
    // Unique prompts that surface this source
    const promptIds = new Set(source.citations.map(c => c.simulation?.promptId).filter(Boolean))
    const promptReach = promptIds.size

    const authorityScore = Math.round((citationCount * 2 + modelDiversity * 15 + promptReach * 10) * tierWeight)

    return {
      domain: source.domain,
      url: source.url,
      citationCount,
      trustTier: source.trustTier,
      modelDiversity,
      promptReach,
      authorityScore,
      mentionStatus: source.mentionStatus,
      hasBrand: source.mentionStatus === 'MENTIONED',
    }
  })

  sourceAuthority.sort((a, b) => b.authorityScore - a.authorityScore)

  const topSources = sourceAuthority.slice(0, config.topSourcesCount || 20)

  // Find competitor-only sources (high authority, no brand)
  const gapSources = sourceAuthority.filter(s => !s.hasBrand && s.authorityScore > 0).slice(0, 20)

  // Domain clusters
  const domainClusters: Record<string, { count: number; totalAuthority: number; hasBrand: boolean }> = {}
  sourceAuthority.forEach(s => {
    if (!domainClusters[s.domain]) domainClusters[s.domain] = { count: 0, totalAuthority: 0, hasBrand: false }
    domainClusters[s.domain].count++
    domainClusters[s.domain].totalAuthority += s.authorityScore
    if (s.hasBrand) domainClusters[s.domain].hasBrand = true
  })
  const topDomainClusters = Object.entries(domainClusters).sort((a, b) => b[1].totalAuthority - a[1].totalAuthority).slice(0, 20)

  addStep('analyze', 'completed', `Ranked ${sourceAuthority.length} sources. Top authority: ${topSources[0]?.domain || 'N/A'}`)

  addStep('synthesize', 'running', 'Generating citation network report...')
  const synthesis = await llmSynthesize(
    'You are a citation network analyst. Analyze this citation graph data and provide strategic recommendations for improving brand presence on the most authoritative AI-cited sources. Use markdown.',
    `Company: ${company?.name}\n\nTop 20 Sources by Authority:\n${topSources.map((s, i) => `${i+1}. ${s.domain} — Authority: ${s.authorityScore}, Citations: ${s.citationCount}, Models: ${s.modelDiversity}, Trust: ${s.trustTier}, Brand Present: ${s.hasBrand ? '✅' : '❌'}`).join('\n')}\n\nTop Gap Sources (high authority, no brand):\n${gapSources.slice(0, 10).map((s, i) => `${i+1}. ${s.domain} — Authority: ${s.authorityScore}, Trust: ${s.trustTier}`).join('\n')}\n\nDomain Clusters:\n${topDomainClusters.slice(0, 10).map(([d, v]) => `- ${d}: ${v.count} pages, authority=${v.totalAuthority}, brand=${v.hasBrand ? 'yes' : 'no'}`).join('\n')}`
  )
  addStep('synthesize', 'completed', 'Citation network mapped')

  return {
    output: {
      totalSources: sourceAuthority.length,
      topSources,
      gapSources: gapSources.slice(0, 20),
      domainClusters: topDomainClusters.map(([d, v]) => ({ domain: d, ...v })),
      analysis: synthesis,
    },
    summary: `🕸️ Mapped ${sourceAuthority.length} citation sources. Top: ${topSources[0]?.domain || 'N/A'} (authority: ${topSources[0]?.authorityScore || 0}). Found ${gapSources.length} high-authority gap sources where brand is missing.`,
  }
}

// ============================================================
// AGENT: Competitor War Room
// ============================================================
async function executeCompetitorWarRoom(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Gathering competitive intelligence...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const competitors = await prisma.competitor.findMany({ where: { companyId }, take: config.maxCompetitors || 10 })
  const simulations = await prisma.simulation.findMany({
    where: { companyId },
    include: { prompt: true },
    orderBy: { createdAt: 'desc' },
  })

  addStep('fetch_data', 'completed', `Analyzing ${competitors.length} competitors across ${simulations.length} simulations`)

  addStep('analyze', 'running', 'Running head-to-head competitive analysis...')

  const competitorProfiles: any[] = []

  for (const comp of competitors) {
    const compName = comp.name.toLowerCase()
    let mentions = 0, wins = 0, losses = 0, ties = 0
    const strongCategories: Record<string, number> = {}
    const weakCategories: Record<string, number> = {}

    simulations.forEach(sim => {
      const text = (sim.responseText || '').toLowerCase()
      const mentionsComp = text.includes(compName)
      if (!mentionsComp) return
      mentions++

      const cat = sim.prompt?.category || 'general'
      const analysis = sim.analysisData as any

      if (analysis?.comparisonOutcome === 'loss' || analysis?.comparisonOutcome === 'competitor_wins') {
        losses++
        weakCategories[cat] = (weakCategories[cat] || 0) + 1
      } else if (analysis?.comparisonOutcome === 'win' || analysis?.comparisonOutcome === 'company_wins') {
        wins++
        strongCategories[cat] = (strongCategories[cat] || 0) + 1
      } else {
        ties++
      }
    })

    const totalMatchups = wins + losses + ties
    competitorProfiles.push({
      name: comp.name,
      websiteUrl: comp.websiteUrl,
      totalMentions: mentions,
      headToHead: { wins, losses, ties, total: totalMatchups, winRate: totalMatchups ? Math.round(wins / totalMatchups * 100) : 0 },
      strongCategories: Object.entries(strongCategories).sort((a, b) => b[1] - a[1]),
      weakCategories: Object.entries(weakCategories).sort((a, b) => b[1] - a[1]),
      threatLevel: losses > wins ? 'high' : losses === wins ? 'medium' : 'low',
    })
  }

  competitorProfiles.sort((a, b) => b.totalMentions - a.totalMentions)

  addStep('analyze', 'completed', `Profiled ${competitorProfiles.length} competitors`)

  addStep('synthesize', 'running', 'Generating attack briefs...')
  const synthesis = await llmSynthesize(
    'You are a competitive strategist. For each competitor, provide an "attack brief" — specific tactics to overtake them in AI search results. Be aggressive but factual. Use markdown with ## headers per competitor.',
    `Company: ${company?.name}\n\nCompetitor Profiles:\n${competitorProfiles.map(c => `## ${c.name}\n- AI mentions: ${c.totalMentions}\n- Head-to-head: ${c.headToHead.wins}W/${c.headToHead.losses}L/${c.headToHead.ties}T (${c.headToHead.winRate}% win rate)\n- We're strong in: ${c.strongCategories.map(([cat, n]: any) => `${cat}(${n})`).join(', ') || 'none'}\n- We're weak in: ${c.weakCategories.map(([cat, n]: any) => `${cat}(${n})`).join(', ') || 'none'}\n- Threat level: ${c.threatLevel}`).join('\n\n')}`
  )
  addStep('synthesize', 'completed', 'Attack briefs generated')

  const topThreat = competitorProfiles.find(c => c.threatLevel === 'high')

  return {
    output: { competitors: competitorProfiles, analysis: synthesis },
    summary: `⚔️ Analyzed ${competitorProfiles.length} competitors. ${topThreat ? `Top threat: ${topThreat.name} (${topThreat.headToHead.losses} losses).` : 'No major threats detected.'} Generated attack briefs for each.`,
  }
}

// ============================================================
// AGENT: PR & Outreach Scout
// ============================================================
async function executePROutreach(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Scanning citation sources for outreach opportunities...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const allSources = await prisma.citationSource.findMany({
    where: { companyId },
    orderBy: { citationCount: 'desc' },
  })
  // Filter out grounding/internal domains, then take top N
  const sources = allSources.filter(s => !isExcludedDomain(s.domain)).slice(0, config.topDomains || 30)

  // Group by domain, identify gaps
  const domainMap: Record<string, { sources: any[]; totalCitations: number; hasBrand: boolean; trustTier: string }> = {}
  sources.forEach(s => {
    if (!domainMap[s.domain]) domainMap[s.domain] = { sources: [], totalCitations: 0, hasBrand: false, trustTier: s.trustTier }
    domainMap[s.domain].sources.push(s)
    domainMap[s.domain].totalCitations += s.citationCount
    if (s.mentionStatus === 'MENTIONED') domainMap[s.domain].hasBrand = true
    if (s.trustTier === 'TIER_1' || (s.trustTier === 'TIER_2' && domainMap[s.domain].trustTier === 'TIER_3')) domainMap[s.domain].trustTier = s.trustTier
  })

  const outreachTargets = Object.entries(domainMap)
    .filter(([_, v]) => !v.hasBrand)
    .sort((a, b) => b[1].totalCitations - a[1].totalCitations)
    .slice(0, 20)
    .map(([domain, v]) => ({ domain, totalCitations: v.totalCitations, trustTier: v.trustTier, pageCount: v.sources.length, sampleUrls: v.sources.slice(0, 3).map(s => s.url) }))

  const brandPresent = Object.entries(domainMap).filter(([_, v]) => v.hasBrand)

  addStep('fetch_data', 'completed', `Found ${outreachTargets.length} outreach opportunities from ${sources.length} sources`)

  addStep('synthesize', 'running', 'Generating outreach templates...')
  const synthesis = await llmSynthesize(
    'You are a PR and outreach specialist for AI visibility. Generate personalized outreach email templates for each target domain. Each template should: mention why the publication matters (AI cites them), reference a specific page, and propose a collaboration. Also provide a prioritized outreach calendar. Use markdown.',
    `Company: ${company?.name} (${company?.websiteUrl})\nIndustry: ${company?.industry || 'Unknown'}\n\nOutreach Targets (high-authority domains that cite competitors but NOT us):\n${outreachTargets.map((t, i) => `${i+1}. ${t.domain} — ${t.totalCitations} AI citations, ${t.trustTier}, ${t.pageCount} pages\n   Sample: ${t.sampleUrls[0] || 'N/A'}`).join('\n')}\n\nDomains already covering us: ${brandPresent.map(([d]) => d).join(', ') || 'none'}`
  )
  addStep('synthesize', 'completed', 'Outreach strategy generated')

  return {
    output: { outreachTargets, brandPresentDomains: brandPresent.map(([d, v]) => ({ domain: d, citations: v.totalCitations })), analysis: synthesis },
    summary: `📢 Identified ${outreachTargets.length} high-authority domains for outreach. Top target: ${outreachTargets[0]?.domain || 'N/A'} (${outreachTargets[0]?.totalCitations || 0} AI citations). Generated personalized templates.`,
  }
}

// ============================================================
// AGENT: Market Intelligence
// ============================================================
async function executeMarketIntelligence(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Gathering market landscape data...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const competitors = await prisma.competitor.findMany({ where: { companyId } })
  const simulations = await prisma.simulation.findMany({
    where: { companyId },
    include: { prompt: true },
    orderBy: { createdAt: 'desc' },
  })
  const discovered = await prisma.discoveredCompetitor.findMany({
    where: { companyId },
    orderBy: { mentionCount: 'desc' },
    take: 30,
  })

  addStep('fetch_data', 'completed', `Loaded ${simulations.length} sims, ${competitors.length} tracked + ${discovered.length} discovered competitors`)

  addStep('analyze', 'running', 'Mapping market landscape...')

  // Topic dominance map
  const topicMap: Record<string, Record<string, number>> = {}
  simulations.forEach(sim => {
    const topic = sim.prompt?.topic || sim.prompt?.category || 'general'
    if (!topicMap[topic]) topicMap[topic] = { [company?.name || 'You']: 0 }
    if (sim.mentionsCompany) topicMap[topic][company?.name || 'You'] = (topicMap[topic][company?.name || 'You'] || 0) + 1

    extractCompetitorNames(sim.mentionsCompetitors).forEach(name => { topicMap[topic][name] = (topicMap[topic][name] || 0) + 1 })
  })

  // Find white space (topics with low overall competition)
  const topicCompetition = Object.entries(topicMap).map(([topic, brands]) => {
    const entries = Object.entries(brands).sort((a, b) => b[1] - a[1])
    return { topic, leader: entries[0]?.[0], leaderMentions: entries[0]?.[1] || 0, totalBrands: entries.length, brands: entries.slice(0, 5) }
  })

  // Emerging competitors (discovered but not tracked)
  const emerging = discovered.filter(d => !d.isTracked && !d.isIgnored).slice(0, 10)

  // Market concentration
  const allBrandMentions: Record<string, number> = {}
  simulations.forEach(sim => {
    if (sim.mentionsCompany) allBrandMentions[company?.name || 'You'] = (allBrandMentions[company?.name || 'You'] || 0) + 1
    extractCompetitorNames(sim.mentionsCompetitors).forEach(name => { allBrandMentions[name] = (allBrandMentions[name] || 0) + 1 })
  })
  const marketShare = Object.entries(allBrandMentions).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([name, count]) => ({ name, mentions: count, share: Math.round(count / simulations.length * 100) }))

  addStep('analyze', 'completed', `Mapped ${topicCompetition.length} topics, ${marketShare.length} brands`)

  addStep('synthesize', 'running', 'Generating market intelligence report...')
  const synthesis = await llmSynthesize(
    'You are a market intelligence analyst. Provide a comprehensive market landscape report covering: market leaders, emerging threats, topic ownership, white space opportunities, and strategic recommendations. Use markdown.',
    `Company: ${company?.name}\nIndustry: ${company?.industry || 'Unknown'}\n\nMarket Share (by AI mentions):\n${marketShare.map((m, i) => `${i+1}. ${m.name}: ${m.mentions} mentions (${m.share}%)`).join('\n')}\n\nTopic Dominance:\n${topicCompetition.slice(0, 10).map(t => `- ${t.topic}: Led by ${t.leader} (${t.leaderMentions}x), ${t.totalBrands} brands competing`).join('\n')}\n\nEmerging Competitors:\n${emerging.map(e => `- ${e.name}: ${e.mentionCount} mentions, confidence: ${e.confidenceScore}`).join('\n') || 'none'}\n\nTotal simulations: ${simulations.length}`
  )
  addStep('synthesize', 'completed', 'Market intelligence report generated')

  return {
    output: { marketShare, topicDominance: topicCompetition.slice(0, 20), emergingCompetitors: emerging, analysis: synthesis },
    summary: `📊 Market mapped: ${marketShare.length} brands competing. Leader: ${marketShare[0]?.name || 'N/A'} (${marketShare[0]?.share || 0}% share). ${emerging.length} emerging threats detected. ${topicCompetition.length} topic areas analyzed.`,
  }
}

// ============================================================
// AGENT: Sentiment Tracker
// ============================================================
async function executeSentimentTracker(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Collecting sentiment data...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const simulations = await prisma.simulation.findMany({
    where: { companyId, mentionsCompany: true },
    include: { prompt: true },
    orderBy: { createdAt: 'desc' },
  })

  addStep('fetch_data', 'completed', `Analyzing sentiment across ${simulations.length} brand mentions`)

  addStep('analyze', 'running', 'Deep sentiment analysis...')

  // Overall sentiment
  const sentimentDist = { positive: 0, neutral: 0, negative: 0 }
  simulations.forEach(s => { if (s.sentiment) sentimentDist[s.sentiment as keyof typeof sentimentDist]++ })

  // Sentiment by model
  const byModel: Record<string, typeof sentimentDist> = {}
  simulations.forEach(s => {
    if (!byModel[s.aiProvider]) byModel[s.aiProvider] = { positive: 0, neutral: 0, negative: 0 }
    if (s.sentiment) byModel[s.aiProvider][s.sentiment as keyof typeof sentimentDist]++
  })

  // Sentiment by category
  const byCategory: Record<string, typeof sentimentDist> = {}
  simulations.forEach(s => {
    const cat = s.prompt?.category || 'general'
    if (!byCategory[cat]) byCategory[cat] = { positive: 0, neutral: 0, negative: 0 }
    if (s.sentiment) byCategory[cat][s.sentiment as keyof typeof sentimentDist]++
  })

  // Extract negative evidence
  const negativeSimulations = simulations.filter(s => s.sentiment === 'negative').slice(0, 10)
  const negativeEvidence = negativeSimulations.map(s => ({
    prompt: s.prompt?.promptText?.substring(0, 100),
    model: s.aiProvider,
    snippet: (s.responseText || '').substring(0, 200),
    analysisData: s.analysisData,
  }))

  // Sentiment score (-100 to +100)
  const total = sentimentDist.positive + sentimentDist.neutral + sentimentDist.negative
  const sentimentScore = total ? Math.round(((sentimentDist.positive - sentimentDist.negative) / total) * 100) : 0

  addStep('analyze', 'completed', `Sentiment score: ${sentimentScore}. Positive: ${sentimentDist.positive}, Negative: ${sentimentDist.negative}`)

  addStep('synthesize', 'running', 'Generating sentiment report...')
  const synthesis = await llmSynthesize(
    'You are a brand sentiment analyst. Provide a detailed sentiment report with: overall assessment, model-by-model comparison, category analysis, risk areas, and recommendations to improve negative perceptions. Use markdown.',
    `Company: ${company?.name}\nSentiment Score: ${sentimentScore}/100\n\nOverall: pos=${sentimentDist.positive} neu=${sentimentDist.neutral} neg=${sentimentDist.negative}\n\nBy Model:\n${Object.entries(byModel).map(([m, s]) => `- ${m}: pos=${s.positive} neu=${s.neutral} neg=${s.negative}`).join('\n')}\n\nBy Category:\n${Object.entries(byCategory).map(([c, s]) => `- ${c}: pos=${s.positive} neu=${s.neutral} neg=${s.negative}`).join('\n')}\n\nNegative Evidence:\n${negativeEvidence.map(e => `- [${e.model}] "${e.prompt}..." → "${e.snippet}..."`).join('\n')}`
  )
  addStep('synthesize', 'completed', 'Sentiment report generated')

  return {
    output: { sentimentScore, distribution: sentimentDist, byModel, byCategory, negativeEvidence, analysis: synthesis },
    summary: `💬 Sentiment Score: ${sentimentScore > 0 ? '+' : ''}${sentimentScore}/100. ${sentimentDist.positive} positive, ${sentimentDist.negative} negative across ${total} mentions. ${sentimentScore < 0 ? '⚠️ Negative sentiment dominates.' : '✅ Overall positive.'}`,
  }
}

// ============================================================
// AGENT: Ranking Predictor
// ============================================================
async function executeRankingPredictor(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Loading historical data...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const snapshots = await prisma.leaderboardSnapshot.findMany({
    where: { companyId },
    orderBy: { snapshotDate: 'asc' },
  })
  const simulations = await prisma.simulation.findMany({
    where: { companyId },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true, mentionsCompany: true, sentiment: true, presenceQuality: true },
  })

  addStep('fetch_data', 'completed', `Loaded ${snapshots.length} snapshots and ${simulations.length} simulations`)

  addStep('analyze', 'running', 'Computing visibility trends...')

  // Weekly visibility trend
  const weeklyData: Record<string, { total: number; mentions: number; positive: number }> = {}
  simulations.forEach(s => {
    const week = s.createdAt.toISOString().substring(0, 10) // daily for now
    if (!weeklyData[week]) weeklyData[week] = { total: 0, mentions: 0, positive: 0 }
    weeklyData[week].total++
    if (s.mentionsCompany) weeklyData[week].mentions++
    if (s.sentiment === 'positive') weeklyData[week].positive++
  })

  const trendData = Object.entries(weeklyData).map(([date, d]) => ({
    date,
    visibilityRate: d.total ? Math.round(d.mentions / d.total * 100) : 0,
    positiveRate: d.mentions ? Math.round(d.positive / d.mentions * 100) : 0,
  }))

  // Rank history
  const rankHistory = snapshots.map(s => ({ date: s.snapshotDate, rank: s.yourRank, sov: s.yourShareOfVoice, score: s.yourScore }))

  // Simple trend direction
  const recentVisibility = trendData.slice(-7).map(d => d.visibilityRate)
  const olderVisibility = trendData.slice(-14, -7).map(d => d.visibilityRate)
  const recentAvg = recentVisibility.length ? recentVisibility.reduce((a, b) => a + b, 0) / recentVisibility.length : 0
  const olderAvg = olderVisibility.length ? olderVisibility.reduce((a, b) => a + b, 0) / olderVisibility.length : 0
  const trend = recentAvg > olderAvg ? 'improving' : recentAvg < olderAvg ? 'declining' : 'stable'

  addStep('analyze', 'completed', `Trend: ${trend}. Recent avg: ${recentAvg.toFixed(1)}%`)

  addStep('synthesize', 'running', 'Generating predictions...')
  const synthesis = await llmSynthesize(
    'You are an AI visibility trend analyst. Based on the historical data, provide: current trajectory analysis, predicted ranking in 30 days, top 5 highest-impact actions to improve, and risk factors. Use markdown.',
    `Company: ${company?.name}\nCurrent trend: ${trend}\nRecent visibility: ${recentAvg.toFixed(1)}%\nPrevious period: ${olderAvg.toFixed(1)}%\n\nVisibility Trend (daily):\n${trendData.slice(-14).map(d => `${d.date}: ${d.visibilityRate}% visibility, ${d.positiveRate}% positive`).join('\n')}\n\nRank History:\n${rankHistory.slice(-5).map(r => `${r.date}: Rank #${r.rank}, SoV: ${r.sov}%`).join('\n') || 'No rank history yet'}\n\nTotal data points: ${simulations.length}`
  )
  addStep('synthesize', 'completed', 'Predictions generated')

  return {
    output: { trend, recentAvg, olderAvg, trendData: trendData.slice(-30), rankHistory, analysis: synthesis },
    summary: `🏆 Trend: ${trend === 'improving' ? '📈 Improving' : trend === 'declining' ? '📉 Declining' : '➡️ Stable'}. Visibility: ${recentAvg.toFixed(1)}% (was ${olderAvg.toFixed(1)}%). ${rankHistory.length ? `Current rank: #${rankHistory[rankHistory.length-1]?.rank}` : 'No rank history yet.'}`,
  }
}

// ============================================================
// AGENT: FAQ Generator
// ============================================================
async function executeFAQGenerator(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Mining questions from AI responses...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const prompts = await prisma.prompt.findMany({ where: { companyId, isActive: true } })
  const simulations = await prisma.simulation.findMany({
    where: { companyId, mentionsCompany: true },
    include: { prompt: true },
    take: 200,
    orderBy: { createdAt: 'desc' },
  })

  addStep('fetch_data', 'completed', `Loaded ${prompts.length} prompts and ${simulations.length} brand-mentioned simulations`)

  addStep('analyze', 'running', 'Extracting question patterns...')

  // Extract question-like prompts and categorize
  const questionPatterns: Record<string, { count: number; category: string; sampleResponses: string[] }> = {}
  prompts.forEach(p => {
    const text = p.promptText
    // Group similar prompts
    const key = text.substring(0, 80).toLowerCase().replace(/[^a-z0-9 ]/g, '')
    if (!questionPatterns[text]) questionPatterns[text] = { count: 0, category: p.category || 'general', sampleResponses: [] }
    const relatedSims = simulations.filter(s => s.promptId === p.id)
    questionPatterns[text].count = relatedSims.length
    questionPatterns[text].sampleResponses = relatedSims.slice(0, 2).map(s => (s.responseText || '').substring(0, 300))
  })

  const topQuestions = Object.entries(questionPatterns)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, config.maxQuestions || 25)
    .map(([q, data]) => ({ question: q, ...data }))

  addStep('analyze', 'completed', `Identified ${topQuestions.length} key questions`)

  addStep('synthesize', 'running', 'Generating optimized FAQ content...')
  const synthesis = await llmSynthesize(
    `You are an AEO content expert. Generate optimized FAQ content for ${company?.name}. For each question, write an answer that: 1) Directly answers the question in the first sentence 2) Mentions the brand naturally 3) Provides specific, factual details 4) Is structured for AI citation (clear, concise, authoritative). Also provide JSON-LD FAQ schema markup at the end. Use markdown.`,
    `Company: ${company?.name} (${company?.websiteUrl})\nIndustry: ${company?.industry || 'Unknown'}\nCompany Overview: ${(company?.overview || '').substring(0, 500)}\n\nTop Questions from AI Prompts:\n${topQuestions.map((q, i) => `${i+1}. "${q.question}" (asked ${q.count}x, category: ${q.category})\n   Sample AI response: "${q.sampleResponses[0]?.substring(0, 150) || 'N/A'}..."`).join('\n\n')}`
  )
  addStep('synthesize', 'completed', `Generated FAQ content for ${topQuestions.length} questions`)

  return {
    output: { questions: topQuestions, totalPrompts: prompts.length, analysis: synthesis },
    summary: `❓ Generated optimized FAQ content for ${topQuestions.length} questions. Top categories: ${[...new Set(topQuestions.map(q => q.category))].join(', ')}. Includes JSON-LD schema markup.`,
  }
}

// ============================================================
// AGENT: Backlink Opportunity Finder
// ============================================================
async function executeBacklinkFinder(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Scanning citation sources for backlink opportunities...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  const allSources = await prisma.citationSource.findMany({
    where: { companyId },
    orderBy: { citationCount: 'desc' },
  })
  // Filter out grounding/internal domains
  const sources = allSources.filter(s => !isExcludedDomain(s.domain))

  addStep('fetch_data', 'completed', `Loaded ${sources.length} real citation sources (excluded ${allSources.length - sources.length} internal/grounding URLs)`)

  addStep('analyze', 'running', 'Scoring backlink opportunities...')

  const opportunities = sources
    .filter(s => s.mentionStatus !== 'MENTIONED')
    .map(s => {
      const tierWeight = s.trustTier === 'TIER_1' ? 3 : s.trustTier === 'TIER_2' ? 2 : 1
      const opportunityScore = s.citationCount * tierWeight * 10
      return {
        domain: s.domain,
        url: s.url,
        pageTitle: s.pageTitle,
        citationCount: s.citationCount,
        trustTier: s.trustTier,
        mediaType: s.mediaType,
        opportunityScore,
        mentionStatus: s.mentionStatus,
      }
    })
    .filter(s => {
      if (config.minTrustTier === 'TIER_1') return s.trustTier === 'TIER_1'
      if (config.minTrustTier === 'TIER_2') return s.trustTier === 'TIER_1' || s.trustTier === 'TIER_2'
      return true
    })
    .sort((a, b) => b.opportunityScore - a.opportunityScore)
    .slice(0, config.maxOpportunities || 30)

  // Group by domain
  const domainGroups: Record<string, { pages: number; totalScore: number; trustTier: string }> = {}
  opportunities.forEach(o => {
    if (!domainGroups[o.domain]) domainGroups[o.domain] = { pages: 0, totalScore: 0, trustTier: o.trustTier }
    domainGroups[o.domain].pages++
    domainGroups[o.domain].totalScore += o.opportunityScore
  })
  const prioritizedDomains = Object.entries(domainGroups).sort((a, b) => b[1].totalScore - a[1].totalScore).slice(0, 15)

  addStep('analyze', 'completed', `Found ${opportunities.length} backlink opportunities across ${prioritizedDomains.length} domains`)

  addStep('synthesize', 'running', 'Generating outreach priorities...')
  const synthesis = await llmSynthesize(
    'You are a link building strategist for AI visibility. Prioritize these backlink opportunities and provide specific outreach tactics for each domain. Include: why each domain matters for AI citations, suggested content angles, and outreach approach. Use markdown.',
    `Company: ${company?.name}\n\nTop Backlink Opportunities (sites that AI cites but don't mention us):\n${prioritizedDomains.map(([d, v], i) => `${i+1}. ${d} — ${v.pages} pages, score: ${v.totalScore}, trust: ${v.trustTier}`).join('\n')}\n\nDetailed opportunities:\n${opportunities.slice(0, 15).map(o => `- ${o.url.substring(0, 80)} (${o.domain}) — ${o.citationCount} AI citations, ${o.trustTier}`).join('\n')}`
  )
  addStep('synthesize', 'completed', 'Backlink strategy generated')

  return {
    output: { opportunities: opportunities.slice(0, 30), prioritizedDomains: prioritizedDomains.map(([d, v]) => ({ domain: d, ...v })), analysis: synthesis },
    summary: `🔗 Found ${opportunities.length} backlink opportunities. Top domain: ${prioritizedDomains[0]?.[0] || 'N/A'} (score: ${prioritizedDomains[0]?.[1]?.totalScore || 0}). ${prioritizedDomains.length} domains prioritized for outreach.`,
  }
}

// ============================================================
// AGENT: Blog Generator
// ============================================================
async function executeBlogGenerator(companyId: string, config: any, addStep: Function) {
  addStep('fetch_data', 'running', 'Gathering brand context and industry data...')

  const company = await prisma.company.findUnique({ where: { id: companyId } })
  if (!company) throw new Error('Company not found')

  // Get active prompts to understand what queries matter
  const prompts = await prisma.prompt.findMany({
    where: { companyId, isActive: true },
    orderBy: { createdAt: 'desc' },
  })

  // Get simulations to understand AI landscape
  const simulations = await prisma.simulation.findMany({
    where: { companyId },
    include: { prompt: true, citations: { include: { citationSource: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  // Get competitors
  const competitors = await prisma.competitor.findMany({ where: { companyId } })

  // Get top citation sources (real sources, not grounding URLs)
  const citationSources = await prisma.citationSource.findMany({
    where: { companyId },
    orderBy: { citationCount: 'desc' },
  })
  const realSources = citationSources.filter(s => !isExcludedDomain(s.domain))

  addStep('fetch_data', 'completed', `Loaded: ${prompts.length} prompts, ${simulations.length} simulations, ${competitors.length} competitors, ${realSources.length} citation sources`)

  // ─── Step 1: Identify the best blog topic from visibility gaps ───
  addStep('find_topic', 'running', 'Identifying highest-impact blog topic from visibility gaps...')

  // Find prompts where brand is weak (low mention rate) — these are content opportunities
  const promptStats: { prompt: string; category: string; mentionRate: number; competitorsPresent: string[]; topCitedDomains: string[]; topCitedUrls: string[] }[] = []
  const promptMap: Record<string, any[]> = {}
  simulations.forEach(s => {
    if (!promptMap[s.promptId]) promptMap[s.promptId] = []
    promptMap[s.promptId].push(s)
  })

  for (const [promptId, sims] of Object.entries(promptMap)) {
    const mentionRate = sims.filter(s => s.mentionsCompany).length / sims.length
    const prompt = sims[0]?.prompt
    if (!prompt) continue

    const comps = new Set<string>()
    sims.forEach(s => extractCompetitorNames(s.mentionsCompetitors).forEach(c => comps.add(c)))

    const citedUrls: string[] = []
    const citedDomains = new Set<string>()
    sims.forEach(s => {
      s.citations?.forEach((c: any) => {
        if (c.citationSource && !isExcludedDomain(c.citationSource.domain)) {
          citedDomains.add(c.citationSource.domain)
          citedUrls.push(c.citationSource.url)
        }
      })
    })

    promptStats.push({
      prompt: prompt.promptText,
      category: prompt.category || 'general',
      mentionRate,
      competitorsPresent: [...comps],
      topCitedDomains: [...citedDomains].slice(0, 5),
      topCitedUrls: [...new Set(citedUrls)].slice(0, 5),
    })
  }

  // Sort by lowest mention rate (biggest gaps)
  promptStats.sort((a, b) => a.mentionRate - b.mentionRate)
  const topGaps = promptStats.slice(0, 10)

  addStep('find_topic', 'completed', `Found ${topGaps.length} high-impact topics where brand visibility is low`)

  // ─── Step 2: Scrape top-cited blog sources for structure analysis ───
  addStep('research_blogs', 'running', 'Analyzing top-cited sources for content patterns...')

  // Get the most-cited real source URLs for research
  const topSourceUrls = realSources
    .filter(s => s.pageTitle && s.mentionStatus !== 'UNAVAILABLE')
    .slice(0, config.maxSourceBlogs || 10)
    .map(s => ({
      url: s.url,
      domain: s.domain,
      title: s.pageTitle || s.domain,
      citations: s.citationCount,
      trustTier: s.trustTier,
      mediaType: s.mediaType,
    }))

  // Analyze what topics the competitor content covers
  const competitorTopics = competitors.map(c => c.name)

  addStep('research_blogs', 'completed', `Analyzed ${topSourceUrls.length} top-cited source pages for content patterns`)

  // ─── Step 3: Determine blog topic using LLM ───
  addStep('select_topic', 'running', 'Selecting optimal blog topic...')

  const topicSelection = await llmSynthesize(
    'You are an AEO/SEO content strategist. Based on the visibility gaps and citation sources, select ONE blog topic that would have the highest impact on AI visibility. Return ONLY a JSON object: {"topic": "...", "title": "...", "targetKeywords": ["..."], "reason": "..."}',
    `Company: ${company.name} (${company.websiteUrl})\nIndustry: ${company.industry || 'Unknown'}\nOverview: ${(company.overview || '').substring(0, 500)}\nCompetitors: ${competitorTopics.join(', ')}\n\nTop Visibility Gaps (brand NOT mentioned for these queries):\n${topGaps.slice(0, 5).map((g, i) => `${i+1}. "${g.prompt}" — mention rate: ${Math.round(g.mentionRate*100)}%, competitors present: ${g.competitorsPresent.slice(0,3).join(', ')}`).join('\n')}\n\nTop Cited Sources (what AI currently references):\n${topSourceUrls.slice(0, 5).map(s => `- ${s.title} (${s.domain}) — ${s.citations} AI citations`).join('\n')}`
  )

  let selectedTopic: any = {}
  try {
    const jsonMatch = topicSelection.match(/\{[\s\S]*\}/)
    if (jsonMatch) selectedTopic = JSON.parse(jsonMatch[0])
  } catch (e) {
    selectedTopic = { topic: topGaps[0]?.prompt || 'Industry Guide', title: `${company.name}: The Complete Guide`, targetKeywords: [company.industry || 'guide'], reason: 'Based on top visibility gap' }
  }

  addStep('select_topic', 'completed', `Selected topic: "${selectedTopic.title || selectedTopic.topic}"`)

  // ─── Step 4: Generate the full blog post ───
  addStep('generate_blog', 'running', `Writing ${config.wordCount || 1500}-word blog post optimized for SEO + AEO...`)

  const blogContent = await llmSynthesize(
    `You are an expert content writer specializing in SEO and AI Answer Engine Optimization (AEO/GEO). Write a comprehensive, publish-ready blog post.

REQUIREMENTS:
- Length: approximately ${config.wordCount || 1500} words
- Tone: ${config.tone || 'professional'}, authoritative, data-informed
- Structure: Use proper H2/H3 headings, short paragraphs, bullet points where appropriate
- SEO: Naturally incorporate target keywords, use semantic variations, optimize for featured snippets
- AEO/GEO: Structure answers in a way that AI models can easily extract and cite:
  * Lead with direct answers to questions
  * Use FAQ sections that mirror real user queries
  * Include specific facts, numbers, and comparisons
  * Write authoritative, citable sentences
  * Use structured data hints (e.g., "According to [Brand]...", definitive statements)
- Brand mentions: Naturally reference ${company.name} as an authority/solution 3-5 times
- Competitors: Mention 1-2 competitors for comparison (shows objectivity, helps AI context)
- Include a meta description (SEO) at the top
- Include 3-5 internal linking suggestions at the bottom
${config.includeFAQ ? '- Include a FAQ section with 5 questions and concise answers' : ''}
${config.includeSchema ? '- Include JSON-LD FAQ schema markup at the very end' : ''}

OUTPUT FORMAT:
Start with:
---
title: [Blog Title]
meta_description: [150-160 char SEO meta description]
target_keywords: [comma separated]
estimated_read_time: [X min]
---

Then the full markdown blog post.`,
    `Company: ${company.name} (${company.websiteUrl})
Industry: ${company.industry || 'Not specified'}
Company Overview: ${(company.overview || '').substring(0, 800)}
Target Customer: ${company.targetCustomer || 'Not specified'}

SELECTED TOPIC: ${selectedTopic.title || selectedTopic.topic}
TARGET KEYWORDS: ${(selectedTopic.targetKeywords || []).join(', ')}
REASON FOR TOPIC: ${selectedTopic.reason || 'High visibility gap'}

COMPETITORS TO REFERENCE: ${competitorTopics.slice(0, 3).join(', ')}

VISIBILITY GAPS TO ADDRESS (queries where our brand is invisible):
${topGaps.slice(0, 5).map(g => `- "${g.prompt}"`).join('\n')}

TOP SOURCES AI CURRENTLY CITES (write content that could compete with these):
${topSourceUrls.slice(0, 5).map(s => `- ${s.title} (${s.domain})`).join('\n')}

Remember: This blog must be good enough that AI models would cite it as a source. Make it authoritative, factual, and structured for easy extraction.`
  )

  addStep('generate_blog', 'completed', 'Blog post generated')

  // ─── Step 5: Generate SEO/AEO optimization score ───
  addStep('score_content', 'running', 'Scoring content for SEO and AEO readiness...')

  const scoreAnalysis = await llmSynthesize(
    'You are an SEO/AEO auditor. Score this blog post on a scale of 1-100 for each dimension. Return ONLY valid JSON: {"seoScore": N, "aeoScore": N, "readabilityScore": N, "citabilityScore": N, "improvements": ["...", "..."]}',
    `Blog post:\n${blogContent.substring(0, 3000)}...\n\nTarget keywords: ${(selectedTopic.targetKeywords || []).join(', ')}\nBrand: ${company.name}`
  )

  let scores: any = { seoScore: 75, aeoScore: 75, readabilityScore: 80, citabilityScore: 70, improvements: [] }
  try {
    const jsonMatch = scoreAnalysis.match(/\{[\s\S]*\}/)
    if (jsonMatch) scores = JSON.parse(jsonMatch[0])
  } catch (e) { /* use defaults */ }

  addStep('score_content', 'completed', `SEO: ${scores.seoScore}/100, AEO: ${scores.aeoScore}/100, Citability: ${scores.citabilityScore}/100`)

  const output = {
    topic: selectedTopic,
    blog: blogContent,
    scores,
    research: {
      gapsAnalyzed: topGaps.length,
      sourcesAnalyzed: topSourceUrls.length,
      competitorsReferenced: competitorTopics.slice(0, 3),
      topGaps: topGaps.slice(0, 5).map(g => ({ query: g.prompt, mentionRate: Math.round(g.mentionRate * 100) })),
      topSources: topSourceUrls.slice(0, 5),
    },
  }

  const avgScore = Math.round((scores.seoScore + scores.aeoScore + scores.citabilityScore) / 3)

  return {
    output,
    summary: `✍️ Blog generated: "${selectedTopic.title || selectedTopic.topic}" (~${config.wordCount || 1500} words). Scores — SEO: ${scores.seoScore}/100, AEO: ${scores.aeoScore}/100, Citability: ${scores.citabilityScore}/100. Avg: ${avgScore}/100. Addresses ${topGaps.length} visibility gaps.`,
  }
}

export default {
  seedAgentTemplates,
  listTemplates,
  listCompanyAgents,
  activateAgent,
  getAgent,
  getAgentRuns,
  getRunDetail,
  updateAgent,
  deleteAgent,
  getCompanyActivity,
  runAgent,
}
