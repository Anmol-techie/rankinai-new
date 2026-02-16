import axios from 'axios'
import * as cheerio from 'cheerio'
import { chromium } from 'playwright'

export interface ScrapedContent {
  url: string
  title: string
  metaDescription: string
  headings: {
    h1: string[]
    h2: string[]
    h3: string[]
  }
  bodyText: string
  images: Array<{ src: string; alt: string }>
  links: string[]
  structuredData: any[]
  scrapedAt: Date
}

const REAL_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const BLOCKED_INDICATORS = [
  'access denied',
  'just a moment',
  'checking your browser',
  'enable javascript',
  'cf-browser-verification',
  'attention required',
  'blocked',
  'captcha',
  'ray id',
]

export class ScrapingService {
  /**
   * Scrape a website and extract detailed content
   */
  async scrapeWebsite(url: string): Promise<ScrapedContent> {
    try {
      const validatedUrl = this.validateUrl(url)

      // Try simple scraping first
      try {
        const result = await this.scrapeWithAxios(validatedUrl)
        if (this.isBlockedPage(result)) {
          console.log('Axios returned a blocked/captcha page, falling back to Playwright')
          return await this.scrapeWithPlaywright(validatedUrl)
        }
        return result
      } catch (error) {
        console.log('Axios scraping failed, falling back to Playwright')
        return await this.scrapeWithPlaywright(validatedUrl)
      }
    } catch (error) {
      throw new Error(`Failed to scrape website: ${error}`)
    }
  }

  /**
   * Detect bot-blocked or captcha pages
   */
  private isBlockedPage(content: ScrapedContent): boolean {
    const text = (content.title + ' ' + content.bodyText).toLowerCase()
    if (content.bodyText.length < 500 && BLOCKED_INDICATORS.some(ind => text.includes(ind))) {
      return true
    }
    return false
  }

  /**
   * Scrape using Axios + Cheerio (faster, for static content)
   */
  private async scrapeWithAxios(url: string): Promise<ScrapedContent> {
    const response = await axios.get(url, {
      headers: {
        'User-Agent': REAL_USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      timeout: 15000,
      maxRedirects: 5,
    })

    return this.parseHtml(url, response.data)
  }

  /**
   * Scrape using Playwright (for dynamic content)
   */
  private async scrapeWithPlaywright(url: string): Promise<ScrapedContent> {
    const browser = await chromium.launch({ headless: true })
    const context = await browser.newContext({
      userAgent: REAL_USER_AGENT,
      viewport: { width: 1920, height: 1080 },
      locale: 'en-US',
    })
    const page = await context.newPage()

    try {
      await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
      // Wait a bit for any JS-based content to render
      await page.waitForTimeout(2000)
      const html = await page.content()
      await browser.close()

      return this.parseHtml(url, html)
    } catch (error) {
      await browser.close()
      throw error
    }
  }

  /**
   * Parse HTML and extract structured content
   */
  private parseHtml(url: string, html: string): ScrapedContent {
    const $ = cheerio.load(html)

    // Remove unwanted elements
    $('script, style, nav, footer, header, aside, .cookie, .modal').remove()

    // Extract meta information
    const title = $('title').text().trim() || $('h1').first().text().trim()
    const metaDescription = $('meta[name="description"]').attr('content') || ''

    // Extract headings
    const h1s: string[] = []
    const h2s: string[] = []
    const h3s: string[] = []

    $('h1').each((_, el) => { h1s.push($(el).text().trim()) })
    $('h2').each((_, el) => { h2s.push($(el).text().trim()) })
    $('h3').each((_, el) => { h3s.push($(el).text().trim()) })

    // Extract main body text
    const bodyText = $('body').text()
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 50000) // Limit to 50k chars

    // Extract images
    const images: Array<{ src: string; alt: string }> = []
    $('img').each((_, el) => {
      const src = $(el).attr('src')
      const alt = $(el).attr('alt') || ''
      if (src) {
        images.push({ src, alt })
      }
    })

    // Extract links
    const links: string[] = []
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href')
      if (href && (href.startsWith('http') || href.startsWith('/'))) {
        links.push(href)
      }
    })

    // Extract structured data (JSON-LD)
    const structuredData: any[] = []
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const data = JSON.parse($(el).html() || '')
        structuredData.push(data)
      } catch (e) {
        // Ignore invalid JSON
      }
    })

    return {
      url,
      title,
      metaDescription,
      headings: { h1: h1s, h2: h2s, h3: h3s },
      bodyText,
      images: images.slice(0, 20), // Limit images
      links: links.slice(0, 50), // Limit links
      structuredData,
      scrapedAt: new Date(),
    }
  }

  /**
   * Scrape multiple pages (homepage + key pages)
   */
  async scrapeMultiplePages(baseUrl: string): Promise<ScrapedContent[]> {
    const urls = [baseUrl]

    // Find common pages
    const commonPaths = ['/about', '/product', '/features', '/pricing', '/solutions']

    try {
      const homepage = await this.scrapeWebsite(baseUrl)
      const results = [homepage]

      // Find additional pages from homepage links
      const foundUrls = homepage.links
        .filter(link => {
          const lowerLink = link.toLowerCase()
          return commonPaths.some(path => lowerLink.includes(path))
        })
        .slice(0, 3) // Limit to 3 additional pages

      for (const url of foundUrls) {
        try {
          const fullUrl = url.startsWith('http') ? url : new URL(url, baseUrl).href
          const content = await this.scrapeWebsite(fullUrl)
          results.push(content)
        } catch (error) {
          console.log(`Failed to scrape ${url}:`, error)
        }
      }

      return results
    } catch (error) {
      throw new Error(`Failed to scrape multiple pages: ${error}`)
    }
  }

  /**
   * Validate and normalize URL
   */
  private validateUrl(url: string): string {
    try {
      // Add protocol if missing
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url
      }

      const parsed = new URL(url)
      return parsed.href
    } catch (error) {
      throw new Error('Invalid URL format')
    }
  }

  /**
   * Detect language from content
   */
  detectLanguage(text: string): string {
    // Simple language detection based on common words
    const englishWords = ['the', 'is', 'are', 'and', 'or', 'but', 'in', 'on', 'at']
    const words = text.toLowerCase().split(/\s+/).slice(0, 100)

    const englishCount = words.filter(w => englishWords.includes(w)).length

    return englishCount > 5 ? 'en' : 'unknown'
  }
}

export default new ScrapingService()
