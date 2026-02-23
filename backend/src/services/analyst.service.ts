import prisma from '../lib/db'
import { openai, shouldLogLLM } from '../lib/openai'
import { getPlatformLabel } from '../lib/platforms'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface AnalystContext {
  companyName: string
  kpis: {
    visibilityRate: number
    firstChoiceRate: number
    avgPosition: number | null
    sentimentScore: number
    citationCount: number
    totalSimulations: number
  }
  whatChanged: {
    currentVisibility: number
    previousVisibility: number
    delta: number
    currentSims: number
    previousSims: number
  }
  topCompetitors: { name: string; visibilityRate: number; firstChoiceRate: number }[]
  sourceGaps: { domain: string; url: string; citationCount: number; trustTier: string }[]
  activeActions: { title: string; priority: string; reason: string | null }[]
  recentSimSummary: { model: string; count: number }[]
}

export interface AnalystAnswer {
  answer: string
  evidence: {
    prompts: { id: string; text: string; category?: string | null }[]
    sources: { id: string; domain: string; url: string; citationCount: number }[]
    runs: { id: string; model: string; createdAt: Date }[]
  }
  suggestedLinks: { label: string; path: string }[]
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

// ---------------------------------------------------------------------------
// gatherContext — collects all relevant data for a company
// ---------------------------------------------------------------------------
export async function gatherContext(
  companyId: string,
  timeRange: number = 30,
  modelFilter?: string,
): Promise<AnalystContext> {
  const sinceDate = daysAgo(timeRange)
  const prevEnd = sinceDate
  const prevStart = new Date(prevEnd.getTime() - timeRange * 24 * 60 * 60 * 1000)

  const simWhere = {
    companyId,
    createdAt: { gte: sinceDate },
    ...(modelFilter ? { aiModel: modelFilter } : {}),
  }

  const [company, sims, prevSims, competitors, sourceGaps, actions] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
    prisma.simulation.findMany({
      where: simWhere,
      include: { prompt: { select: { id: true, promptText: true, category: true, topic: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.simulation.findMany({
      where: {
        companyId,
        createdAt: { gte: prevStart, lt: prevEnd },
        ...(modelFilter ? { aiModel: modelFilter } : {}),
      },
      include: { prompt: { select: { category: true } } },
    }),
    prisma.competitor.findMany({ where: { companyId }, select: { name: true, id: true } }),
    prisma.citationSource.findMany({
      where: { companyId, mentionStatus: 'UNDETECTED', citationCount: { gte: 2 } },
      orderBy: { citationCount: 'desc' },
      take: 10,
    }),
    prisma.action.findMany({
      where: { companyId, status: 'open' },
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
      take: 10,
    }),
  ])

  // KPIs
  const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
  const totalDiscovery = discovery.length
  const mentioned = discovery.filter(s => s.mentionsCompany).length
  const visibilityRate = totalDiscovery > 0 ? (mentioned / totalDiscovery) * 100 : 0
  const firstPositions = discovery.filter(s => s.recommendationPosition === 1).length
  const firstChoiceRate = totalDiscovery > 0 ? (firstPositions / totalDiscovery) * 100 : 0
  const withPos = discovery.filter(s => s.mentionsCompany && s.recommendationPosition != null)
  const avgPosition = withPos.length > 0
    ? withPos.reduce((sum, s) => sum + (s.recommendationPosition ?? 0), 0) / withPos.length
    : null

  const sentimentSims = sims.filter(s => isComparison(s.prompt?.category) || isTrust(s.prompt?.category))
  const sentTotal = sentimentSims.length
  const positive = sentimentSims.filter(s => s.sentiment === 'positive').length
  const negative = sentimentSims.filter(s => s.sentiment === 'negative').length
  const sentimentScore = sentTotal > 0 ? ((positive - negative) / sentTotal) * 100 : 0

  const citationCount = await prisma.citationSource.count({ where: { companyId } })

  // What changed
  const prevDiscovery = prevSims.filter(s => isDiscovery(s.prompt?.category))
  const prevVis = prevDiscovery.length > 0
    ? (prevDiscovery.filter(s => s.mentionsCompany).length / prevDiscovery.length) * 100
    : 0

  // Competitor SOV
  const compStats = new Map<string, { mentions: number; first: number }>()
  competitors.forEach(c => compStats.set(c.name, { mentions: 0, first: 0 }))
  for (const sim of discovery) {
    const mc = sim.mentionsCompetitors as any[] | null
    if (Array.isArray(mc)) {
      for (const m of mc) {
        if (m?.mentioned && m?.name && compStats.has(m.name)) {
          const s = compStats.get(m.name)!
          s.mentions++
          if (m.position === 1) s.first++
        }
      }
    }
  }
  const topCompetitors = Array.from(compStats.entries())
    .map(([name, s]) => ({
      name,
      visibilityRate: totalDiscovery > 0 ? Number(((s.mentions / totalDiscovery) * 100).toFixed(1)) : 0,
      firstChoiceRate: totalDiscovery > 0 ? Number(((s.first / totalDiscovery) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.visibilityRate - a.visibilityRate)
    .slice(0, 5)

  // Model breakdown
  const modelMap = new Map<string, number>()
  for (const sim of discovery) {
    const label = getPlatformLabel(sim.aiModel, sim.aiProvider)
    modelMap.set(label, (modelMap.get(label) || 0) + 1)
  }
  const recentSimSummary = Array.from(modelMap.entries())
    .map(([model, count]) => ({ model, count }))
    .sort((a, b) => b.count - a.count)

  return {
    companyName: company?.name || 'Unknown',
    kpis: {
      visibilityRate: Number(visibilityRate.toFixed(1)),
      firstChoiceRate: Number(firstChoiceRate.toFixed(1)),
      avgPosition: avgPosition !== null ? Number(avgPosition.toFixed(1)) : null,
      sentimentScore: Number(sentimentScore.toFixed(1)),
      citationCount,
      totalSimulations: totalDiscovery,
    },
    whatChanged: {
      currentVisibility: Number(visibilityRate.toFixed(1)),
      previousVisibility: Number(prevVis.toFixed(1)),
      delta: Number((visibilityRate - prevVis).toFixed(1)),
      currentSims: totalDiscovery,
      previousSims: prevDiscovery.length,
    },
    topCompetitors,
    sourceGaps: sourceGaps.map(g => ({
      domain: g.domain,
      url: g.url,
      citationCount: g.citationCount,
      trustTier: g.trustTier,
    })),
    activeActions: actions.map(a => ({
      title: a.title,
      priority: a.priority,
      reason: a.reason,
    })),
    recentSimSummary,
  }
}

// ---------------------------------------------------------------------------
// buildSystemPrompt — creates a grounded system prompt for the LLM
// ---------------------------------------------------------------------------
export function buildSystemPrompt(ctx: AnalystContext): string {
  const competitorList = ctx.topCompetitors.length > 0
    ? ctx.topCompetitors.map(c => `  - ${c.name}: ${c.visibilityRate}% visibility, ${c.firstChoiceRate}% first-choice`).join('\n')
    : '  (no competitor data)'

  const gapList = ctx.sourceGaps.length > 0
    ? ctx.sourceGaps.slice(0, 5).map(g => `  - ${g.domain} (${g.trustTier.replace('_', ' ')}) — cited ${g.citationCount} times`).join('\n')
    : '  (no source gaps detected)'

  const actionList = ctx.activeActions.length > 0
    ? ctx.activeActions.slice(0, 5).map(a => `  - [${a.priority}] ${a.title}`).join('\n')
    : '  (no open actions)'

  const modelBreakdown = ctx.recentSimSummary.length > 0
    ? ctx.recentSimSummary.map(m => `  - ${m.model}: ${m.count} simulations`).join('\n')
    : '  (no simulation data)'

  return `You are Beacon Analyst, an AI visibility intelligence assistant for "${ctx.companyName}".

RULES:
- You ONLY answer based on the provided data below. Never make up statistics or numbers.
- Always cite specific prompts, sources, or competitors when giving advice.
- Be concise and actionable. Answer first, then provide evidence, then suggest next steps.
- Format responses in plain text with markdown-style bold (**text**) for emphasis.
- When suggesting actions, reference specific dashboard sections using deep-link paths.

CURRENT DATA FOR ${ctx.companyName.toUpperCase()}:

KPIs (current period):
  - Visibility rate: ${ctx.kpis.visibilityRate}% across ${ctx.kpis.totalSimulations} discovery simulations
  - First-choice rate: ${ctx.kpis.firstChoiceRate}%
  - Average rank position: ${ctx.kpis.avgPosition ?? 'N/A'}
  - Sentiment score: ${ctx.kpis.sentimentScore}%
  - Total citation sources: ${ctx.kpis.citationCount}

Changes vs previous period:
  - Visibility moved from ${ctx.whatChanged.previousVisibility}% to ${ctx.whatChanged.currentVisibility}% (${ctx.whatChanged.delta > 0 ? '+' : ''}${ctx.whatChanged.delta}pp)
  - Current period: ${ctx.whatChanged.currentSims} sims | Previous period: ${ctx.whatChanged.previousSims} sims

Top competitors by SOV:
${competitorList}

Source gaps (AI cites these but you're not mentioned):
${gapList}

Active actions:
${actionList}

Simulation model breakdown:
${modelBreakdown}

DEEP-LINK PATHS (use these when suggesting next steps):
  - overview — Overview dashboard
  - performance — Performance analytics
  - competitors — Competitor comparison
  - sources — Source analysis
  - actions — Action items`
}

// ---------------------------------------------------------------------------
// askAnalyst — calls OpenAI with grounded data context
// ---------------------------------------------------------------------------
export async function askAnalyst(
  companyId: string,
  question: string,
  ctx: AnalystContext,
): Promise<AnalystAnswer> {
  const systemPrompt = buildSystemPrompt(ctx)

  if (shouldLogLLM()) {
    console.log('[Analyst] System prompt length:', systemPrompt.length)
    console.log('[Analyst] Question:', question)
  }

  const response = await openai.chat.completions.create({
    model: process.env.ANALYST_MODEL || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `${question}\n\nRespond in this JSON format:
{
  "answer": "Your main answer text with **bold** for emphasis",
  "suggestedLinks": [{"label": "Button label", "path": "deep-link-path"}]
}`,
      },
    ],
    temperature: 0.3,
    max_tokens: 1000,
    response_format: { type: 'json_object' },
  })

  const raw = response.choices[0]?.message?.content || '{}'

  if (shouldLogLLM()) {
    console.log('[Analyst] Raw response:', raw)
  }

  let parsed: { answer?: string; suggestedLinks?: { label: string; path: string }[] }
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = { answer: raw, suggestedLinks: [] }
  }

  // Build evidence from context data
  const evidence: AnalystAnswer['evidence'] = {
    prompts: [],
    sources: ctx.sourceGaps.slice(0, 3).map((g, i) => ({
      id: `gap-${i}`,
      domain: g.domain,
      url: g.url,
      citationCount: g.citationCount,
    })),
    runs: [],
  }

  return {
    answer: parsed.answer || 'I could not generate a response. Please try again.',
    evidence,
    suggestedLinks: parsed.suggestedLinks || [{ label: 'Open Overview', path: 'overview' }],
  }
}

// ---------------------------------------------------------------------------
// askAnalystStream — calls OpenAI with streaming via SSE
// ---------------------------------------------------------------------------
export async function askAnalystStream(
  companyId: string,
  question: string,
  ctx: AnalystContext,
  onChunk: (chunk: string) => void,
  onDone: (full: string) => void,
  onError: (err: Error) => void,
): Promise<void> {
  const systemPrompt = buildSystemPrompt(ctx)

  try {
    const stream = await openai.chat.completions.create({
      model: process.env.ANALYST_MODEL || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: question },
      ],
      temperature: 0.3,
      max_tokens: 1000,
      stream: true,
    })

    let full = ''
    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content || ''
      if (delta) {
        full += delta
        onChunk(delta)
      }
    }

    onDone(full)
  } catch (err: any) {
    onError(err)
  }
}

// ---------------------------------------------------------------------------
// generateInsights — auto-generate top 3 insights from current data
// ---------------------------------------------------------------------------
export async function generateInsights(
  companyId: string,
  ctx: AnalystContext,
): Promise<{ insights: { title: string; body: string; link: string }[] }> {
  const systemPrompt = buildSystemPrompt(ctx)

  const response = await openai.chat.completions.create({
    model: process.env.ANALYST_MODEL || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Based on the current data, generate exactly 3 key insights for this brand. Each should be a brief, actionable finding.

Respond in this JSON format:
{
  "insights": [
    {"title": "Short title", "body": "1-2 sentence explanation with specific numbers from the data", "link": "deep-link-path"}
  ]
}`,
      },
    ],
    temperature: 0.3,
    max_tokens: 800,
    response_format: { type: 'json_object' },
  })

  const raw = response.choices[0]?.message?.content || '{}'
  try {
    const parsed = JSON.parse(raw)
    return { insights: Array.isArray(parsed.insights) ? parsed.insights.slice(0, 3) : [] }
  } catch {
    return { insights: [] }
  }
}

// ---------------------------------------------------------------------------
// generateReport — generate a weekly summary report
// ---------------------------------------------------------------------------
export async function generateReport(
  companyId: string,
  ctx: AnalystContext,
): Promise<{ report: string }> {
  const systemPrompt = buildSystemPrompt(ctx)

  const response = await openai.chat.completions.create({
    model: process.env.ANALYST_MODEL || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Write a weekly AI visibility summary report for the team. Include:
1. A headline summary (1 sentence)
2. Key metrics with changes
3. Top 3 findings
4. Recommended next steps

Format with markdown (**bold**, bullet points). Keep it under 300 words. Use only the data provided.`,
      },
    ],
    temperature: 0.3,
    max_tokens: 1200,
  })

  const report = response.choices[0]?.message?.content || 'Unable to generate report. Please try again.'
  return { report }
}
