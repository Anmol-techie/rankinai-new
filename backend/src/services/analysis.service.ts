import { ScrapedContent } from './scraping.service'
import { openai, shouldLogLLM } from '../lib/openai'
import prisma from '../lib/db'
import { trackTokenUsage } from './token-tracking.service'

export interface CompanyAnalysis {
  companyName: string
  productName?: string
  tagline?: string
  overview: string
  industry: string
  targetAudience: string[]
  keyFeatures: string[]
  uniqueSellingPropositions: string[]
  keywords: string[]
  pricingModel?: string
  companyType: string
}

export interface GeneratedPersona {
  name: string
  description: string
  country?: string
}

export class AnalysisService {
  /**
   * Analyze scraped content to extract company information
   */
  async analyzeCompany(scrapedPages: ScrapedContent[], companyId?: string, userId?: string): Promise<CompanyAnalysis> {
    try {
      // Combine content from all pages
      const combinedContent = this.preparecontent(scrapedPages)

      // Call OpenAI for analysis
      const analysis = await this.callOpenAI(combinedContent, companyId, userId)

      return analysis
    } catch (error) {
      console.error('Analysis error:', error)
      throw new Error(`Failed to analyze company: ${error}`)
    }
  }

  /**
   * Prepare content for AI analysis
   */
  private preparecontent(pages: ScrapedContent[]): string {
    let content = ''

    pages.forEach((page, index) => {
      content += `\n\n=== PAGE ${index + 1}: ${page.url} ===\n`
      content += `Title: ${page.title}\n`
      content += `Meta Description: ${page.metaDescription}\n`

      if (page.headings.h1.length > 0) {
        content += `\nMain Headings:\n${page.headings.h1.join('\n')}\n`
      }

      if (page.headings.h2.length > 0) {
        content += `\nSubheadings:\n${page.headings.h2.slice(0, 10).join('\n')}\n`
      }

      // Add body text (limited)
      content += `\nContent:\n${page.bodyText.substring(0, 3000)}\n`
    })

    return content.substring(0, 15000) // Limit total content
  }

  /**
   * Call OpenAI API for deep analysis
   */
  private async callOpenAI(content: string, companyId?: string, userId?: string): Promise<CompanyAnalysis> {
    const systemPrompt = `You are an expert business analyst specialized in analyzing companies and products. Your task is to extract detailed, accurate information from website content.

Focus on:
- Understanding the core product/service
- Identifying unique value propositions
- Extracting specific features and benefits
- Understanding the target market
- Identifying competitive advantages

Be specific and factual. Extract information directly from the content.`

    const userPrompt = `Analyze this website content and extract comprehensive company/business information.

WEBSITE CONTENT:
${content}

Extract the following information and return it in JSON format:
{
  "companyName": "Official company name or business name",
  "productName": "Main product/service name (if different from company/business)",
  "tagline": "Company tagline or value proposition",
  "overview": "Detailed 2-3 paragraph description of what the company does, their mission, and their approach. Write in third person, professional tone. Be specific about their unique approach and methodology.",
  "industry": "Primary industry/category (e.g., 'AI Software', 'Marketing Automation', 'Developer Tools', 'Hair saloon', 'restaurants','financial services')",
  "targetAudience": ["Specific customer segments/personas - be detailed"],
  "keyFeatures": ["List 7-10 main features or capabilities with specific details"],
  "uniqueSellingPropositions": ["5-7 things that differentiate them from competitors - be specific"],
  "keywords": ["10-15 important keywords/phrases that describe the product - include technical terms, use cases, benefits"],
}

IMPORTANT:
- Be extremely detailed and specific in the overview
- Extract actual features, not generic capabilities
- Include technical terms and specific methodologies in keywords
- USPs should be concrete differentiators, not marketing fluff
- Target audience should be specific role/industry combinations`

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      max_completion_tokens: 4000,
    })

    // Track onboarding tokens
    if (companyId) {
      trackTokenUsage({
        companyId,
        userId: userId || 'system',
        aiProvider: 'openai',
        aiModel: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
        callType: 'onboarding',
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
      }).catch(() => {})
    }

    if (shouldLogLLM()) {
      console.log('OpenAI Response:', JSON.stringify(response, null, 2))
    }

    const result = response.choices[0].message.content
    if (!result) {
      console.error('Empty response from OpenAI. Full response:', response)
      throw new Error('No response from OpenAI - content is null or empty')
    }

    if (shouldLogLLM()) {
      console.log('OpenAI Result:', result)
    }
    return JSON.parse(result) as CompanyAnalysis
  }

  /**
   * Enrich analysis with additional insights
   */
  async enrichAnalysis(analysis: CompanyAnalysis, scrapedContent: ScrapedContent[]): Promise<CompanyAnalysis> {
    // Add any additional enrichment logic here
    // For example: sentiment analysis, competitive positioning hints, etc.

    return analysis
  }

  /**
   * Generate customer personas based on company analysis
   */
  async generatePersonas(companyId: string, analysis: CompanyAnalysis, userId?: string): Promise<GeneratedPersona[]> {
    try {
      const systemPrompt = `You are an expert at creating realistic customer personas for businesses. Generate detailed, specific personas based on the business information provided.`

      const userPrompt = `Based on this business information, generate 3-5 realistic customer personas.

BUSINESS INFO:
- Company: ${analysis.companyName}
- Industry: ${analysis.industry}
- What they do: ${analysis.overview}
- Target Audience: ${analysis.targetAudience?.join(', ') || 'General audience'}
- Key Features: ${analysis.keyFeatures?.join(', ') || ''}
- Company Type: ${analysis.companyType || 'B2B'}

Generate personas that represent the REAL people who would search for this type of business/service.


Each persona should have:
1. A short descriptive name (e.g., "Busy Working Parent", "First-Time Homebuyer", "Budget-Conscious Student")
2. A detailed 2-3 sentence description of who they are, their situation, what they're looking for, and what motivates them

IMPORTANT:
- Make personas SPECIFIC to this business type
- Include their pain points and what drives them to search
- Think about WHO actually asks questions about this topic in AI assistants
- Vary the personas: different life stages, budgets, urgency levels, experience levels

Return JSON:
{
  "personas": [
    {
      "name": "Short descriptive name",
      "description": "2-3 sentence detailed description of who they are, their situation, goals, and motivations"
    }
  ]
}`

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
      if (companyId) {
        trackTokenUsage({
          companyId,
          userId: userId || 'system',
          aiProvider: 'openai',
          aiModel: process.env.OPENAI_MODEL || 'gpt-4.1-2025-04-14',
          callType: 'onboarding',
          inputTokens: response.usage?.prompt_tokens ?? 0,
          outputTokens: response.usage?.completion_tokens ?? 0,
        }).catch(() => {})
      }

      const result = response.choices[0].message.content
      if (!result) {
        throw new Error('No response from OpenAI')
      }

      const parsed = JSON.parse(result)
      const personas: GeneratedPersona[] = parsed.personas || []

      // Save personas to database
      if (personas.length > 0) {
        await prisma.persona.createMany({
          data: personas.map(p => ({
            companyId,
            name: p.name,
            description: p.description,
            country: 'all',
          })),
        })
        console.log(`Generated ${personas.length} personas for company ${companyId}`)
      }

      return personas
    } catch (error) {
      console.error('Persona generation failed:', error)
      return []
    }
  }
}

export default new AnalysisService()
