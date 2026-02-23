import PDFDocument from 'pdfkit'
import { stringify } from 'csv-stringify/sync'
import prisma from '../lib/db'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function buildSimWhere(companyId: string, sinceDate: Date) {
  return { companyId, createdAt: { gte: sinceDate } }
}

const isDiscovery = (cat?: string | null) => (cat || '').toLowerCase() === 'discovery'
const isComparison = (cat?: string | null) => (cat || '').toLowerCase() === 'comparison'
const isTrust = (cat?: string | null) => (cat || '').toLowerCase() === 'trust_validation'

function sinceFromDays(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

// ---------------------------------------------------------------------------
// PDF Report
// ---------------------------------------------------------------------------
export async function generatePDF(companyId: string, timeRange: number): Promise<Buffer> {
  const sinceDate = sinceFromDays(timeRange)

  const [company, sims, competitors, sources, actions] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { name: true, websiteUrl: true, industry: true } }),
    prisma.simulation.findMany({
      where: buildSimWhere(companyId, sinceDate),
      include: { prompt: { select: { category: true, topic: true } } },
    }),
    prisma.competitor.findMany({ where: { companyId }, select: { name: true } }),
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

  if (!company) throw new Error('Company not found')

  // Compute KPIs
  const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
  const totalDisc = discovery.length
  const mentioned = discovery.filter(s => s.mentionsCompany).length
  const visibilityRate = totalDisc > 0 ? (mentioned / totalDisc) * 100 : 0
  const firstPositions = discovery.filter(s => s.recommendationPosition === 1).length
  const firstChoiceRate = totalDisc > 0 ? (firstPositions / totalDisc) * 100 : 0

  const sentimentSims = sims.filter(s => isComparison(s.prompt?.category) || isTrust(s.prompt?.category))
  const sentTotal = sentimentSims.length
  const positive = sentimentSims.filter(s => s.sentiment === 'positive').length
  const negative = sentimentSims.filter(s => s.sentiment === 'negative').length
  const sentimentScore = sentTotal > 0 ? ((positive - negative) / sentTotal) * 100 : 0

  const withPos = discovery.filter(s => s.mentionsCompany && s.recommendationPosition != null)
  const avgPosition = withPos.length > 0
    ? withPos.reduce((sum, s) => sum + (s.recommendationPosition ?? 0), 0) / withPos.length
    : null

  // Competitor leaderboard
  const compStats = new Map<string, { mentions: number; first: number }>()
  compStats.set(company.name, { mentions: 0, first: 0 })
  competitors.forEach(c => compStats.set(c.name, { mentions: 0, first: 0 }))

  for (const sim of discovery) {
    if (sim.mentionsCompany) {
      const s = compStats.get(company.name)!
      s.mentions++
      if (sim.recommendationPosition === 1) s.first++
    }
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

  const leaderboard = Array.from(compStats.entries())
    .map(([name, s]) => ({
      name,
      isYou: name === company.name,
      sov: totalDisc > 0 ? ((s.mentions / totalDisc) * 100).toFixed(1) : '0',
      firstChoice: totalDisc > 0 ? ((s.first / totalDisc) * 100).toFixed(1) : '0',
    }))
    .sort((a, b) => parseFloat(b.sov) - parseFloat(a.sov))

  // Build PDF
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 })
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    const pageWidth = doc.page.width - 100 // margins

    // Header
    doc.fontSize(22).font('Helvetica-Bold').text(company.name, { align: 'center' })
    doc.moveDown(0.3)
    doc.fontSize(10).font('Helvetica').fillColor('#666')
      .text(`AI Visibility Report  •  Last ${timeRange} days  •  ${new Date().toLocaleDateString()}`, { align: 'center' })
    if (company.industry) {
      doc.text(`Industry: ${company.industry}`, { align: 'center' })
    }
    doc.moveDown(1)

    // Divider
    doc.strokeColor('#ddd').lineWidth(0.5)
      .moveTo(50, doc.y).lineTo(50 + pageWidth, doc.y).stroke()
    doc.moveDown(0.8)

    // KPI Summary
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#111').text('KPI Summary')
    doc.moveDown(0.4)
    doc.fontSize(10).font('Helvetica').fillColor('#333')
    const kpis = [
      ['Visibility Rate', `${visibilityRate.toFixed(1)}%`],
      ['First Choice Rate', `${firstChoiceRate.toFixed(1)}%`],
      ['Avg Position', avgPosition !== null ? avgPosition.toFixed(1) : 'N/A'],
      ['Sentiment Score', `${sentimentScore.toFixed(1)}%`],
      ['Total Simulations', `${totalDisc}`],
    ]
    for (const [label, value] of kpis) {
      doc.text(`${label}: ${value}`)
    }
    doc.moveDown(1)

    // Competitor Leaderboard
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#111').text('Competitor Leaderboard')
    doc.moveDown(0.4)
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#555')
    doc.text('Rank    Name                              SOV       1st Choice', { lineGap: 2 })
    doc.font('Helvetica').fillColor('#333')
    leaderboard.forEach((row, i) => {
      const marker = row.isYou ? ' (You)' : ''
      const rank = String(i + 1).padEnd(8)
      const name = (row.name + marker).substring(0, 34).padEnd(34)
      doc.text(`${rank}${name}${row.sov.padStart(6)}%    ${row.firstChoice.padStart(6)}%`)
    })
    doc.moveDown(1)

    // Top Source Gaps
    if (sources.length > 0) {
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#111').text('Top Source Gaps')
      doc.moveDown(0.4)
      doc.fontSize(9).font('Helvetica').fillColor('#333')
      sources.forEach((s, i) => {
        doc.text(`${i + 1}. ${s.domain} — ${s.citationCount} citations (${s.trustTier})`)
      })
      doc.moveDown(1)
    }

    // Priority Actions
    if (actions.length > 0) {
      doc.fontSize(14).font('Helvetica-Bold').fillColor('#111').text('Priority Actions')
      doc.moveDown(0.4)
      doc.fontSize(9).font('Helvetica').fillColor('#333')
      actions.forEach((a, i) => {
        doc.text(`${i + 1}. [${a.priority}] ${a.title}`)
        if (a.reason) {
          doc.fontSize(8).fillColor('#666').text(`   ${a.reason.substring(0, 120)}`)
          doc.fontSize(9).fillColor('#333')
        }
      })
      doc.moveDown(1)
    }

    // Footer
    doc.moveDown(2)
    doc.fontSize(8).fillColor('#999').text('Generated by RankInAI Beacon', { align: 'center' })

    doc.end()
  })
}

// ---------------------------------------------------------------------------
// CSV Export
// ---------------------------------------------------------------------------
type DataType = 'prompts' | 'sources' | 'competitors' | 'actions' | 'performance'

export async function generateCSV(companyId: string, dataType: DataType, timeRange: number): Promise<string> {
  const sinceDate = sinceFromDays(timeRange)

  switch (dataType) {
    case 'prompts': {
      const prompts = await prisma.prompt.findMany({
        where: { companyId, isActive: true },
        orderBy: { createdAt: 'desc' },
      })
      return stringify(prompts.map(p => ({
        ID: p.id,
        Prompt: p.promptText,
        Category: p.category ?? '',
        Topic: p.topic ?? '',
        Intent: p.intent ?? '',
        Starred: p.starred ? 'Yes' : 'No',
        Region: p.region,
        CreatedAt: p.createdAt.toISOString(),
      })), { header: true })
    }

    case 'sources': {
      const sources = await prisma.citationSource.findMany({
        where: { companyId },
        orderBy: { citationCount: 'desc' },
      })
      return stringify(sources.map(s => ({
        Domain: s.domain,
        URL: s.url,
        Title: s.pageTitle ?? '',
        MediaType: s.mediaType,
        TrustTier: s.trustTier,
        MentionStatus: s.mentionStatus,
        CitationCount: s.citationCount,
        ShareOfVoice: s.shareOfVoice.toFixed(2),
        WeightedShare: s.weightedShare.toFixed(2),
        LastCited: s.lastCitedAt?.toISOString() ?? '',
      })), { header: true })
    }

    case 'competitors': {
      const [company, competitors, sims] = await Promise.all([
        prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }),
        prisma.competitor.findMany({ where: { companyId } }),
        prisma.simulation.findMany({
          where: buildSimWhere(companyId, sinceDate),
          include: { prompt: { select: { category: true } } },
        }),
      ])
      const discovery = sims.filter(s => isDiscovery(s.prompt?.category))
      const totalDisc = discovery.length

      const stats = new Map<string, { mentions: number; first: number }>()
      if (company) stats.set(company.name, { mentions: 0, first: 0 })
      competitors.forEach(c => stats.set(c.name, { mentions: 0, first: 0 }))

      for (const sim of discovery) {
        if (sim.mentionsCompany && company) {
          const s = stats.get(company.name)!
          s.mentions++
          if (sim.recommendationPosition === 1) s.first++
        }
        const mc = sim.mentionsCompetitors as any[] | null
        if (Array.isArray(mc)) {
          for (const m of mc) {
            if (m?.mentioned && m?.name && stats.has(m.name)) {
              const s = stats.get(m.name)!
              s.mentions++
              if (m.position === 1) s.first++
            }
          }
        }
      }

      const rows = Array.from(stats.entries())
        .map(([name, s]) => ({
          Name: name,
          IsYou: company && name === company.name ? 'Yes' : 'No',
          Mentions: s.mentions,
          FirstPositions: s.first,
          SOV: totalDisc > 0 ? ((s.mentions / totalDisc) * 100).toFixed(1) : '0',
          FirstChoiceRate: totalDisc > 0 ? ((s.first / totalDisc) * 100).toFixed(1) : '0',
        }))
        .sort((a, b) => parseFloat(b.SOV) - parseFloat(a.SOV))

      return stringify(rows, { header: true })
    }

    case 'actions': {
      const actions = await prisma.action.findMany({
        where: { companyId },
        orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
      })
      return stringify(actions.map(a => ({
        ID: a.id,
        Priority: a.priority,
        Title: a.title,
        Reason: a.reason,
        ImpactArea: a.impactArea,
        Status: a.status,
        CompletedAt: a.completedAt?.toISOString() ?? '',
        CreatedAt: a.createdAt.toISOString(),
      })), { header: true })
    }

    case 'performance': {
      const sims = await prisma.simulation.findMany({
        where: buildSimWhere(companyId, sinceDate),
        include: { prompt: { select: { promptText: true, category: true, topic: true } } },
        orderBy: { createdAt: 'desc' },
      })
      return stringify(sims.map(s => ({
        ID: s.id,
        Prompt: s.prompt?.promptText ?? '',
        Category: s.prompt?.category ?? '',
        Topic: s.prompt?.topic ?? '',
        Model: s.aiModel,
        Provider: s.aiProvider,
        Region: s.region,
        MentionsCompany: s.mentionsCompany ? 'Yes' : 'No',
        Position: s.recommendationPosition ?? '',
        PresenceQuality: s.presenceQuality ?? '',
        Sentiment: s.sentiment ?? '',
        CreatedAt: s.createdAt.toISOString(),
      })), { header: true })
    }

    default:
      throw new Error(`Unknown data type: ${dataType}`)
  }
}
