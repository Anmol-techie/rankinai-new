'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'

const FAQS = [
  {
    question: 'How does RankInAI measure AI visibility?',
    answer:
      'RankInAI runs structured prompts across leading AI platforms, then analyzes where and how your brand appears, tracking citations, sentiment, ranking, and competitive presence.',
  },
  {
    question: 'Can I customize the prompts RankInAI runs?',
    answer:
      'Yes. We start you with a recommended prompt set based on your industry, and you can edit, disable, or add your own prompts to match your brand strategy.',
  },
  {
    question: 'What happens if I exceed my prompt limit?',
    answer:
      'More prompts increase coverage. We will notify you as you approach your limit and help you upgrade to keep tracking your full prompt library.',
  },
  {
    question: 'Should I use Lite or Enterprise?',
    answer:
      'If you have more than three people on your team or need custom workflows, Enterprise is likely a better fit. We can tailor usage, reporting, and support.',
  },
  {
    question: 'How long does setup take?',
    answer: 'Setup is instant. Once your company is onboarded, we can begin analysis right away.',
  },
]

export default function PricingPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  return (
    <main className="min-h-screen bg-background text-foreground">
      <nav className="border-b border-border/40 backdrop-blur-xl bg-background/80 fixed top-0 w-full z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-emerald-400 flex items-center justify-center">
              <svg className="w-5 h-5 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="font-semibold text-lg">RankInAI</span>
          </Link>

          <div className="flex items-center gap-4">
            <Link href="/login">
              <Button variant="ghost" size="sm">Log in</Button>
            </Link>
            <Link href="/signup">
              <Button size="sm">Get a Demo</Button>
            </Link>
          </div>
        </div>
      </nav>

      <section className="pt-32 pb-24 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-[1.1fr_2fr] gap-12">
            <div className="space-y-6">
              <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">Pricing FAQ</p>
              <h1 className="text-4xl md:text-5xl font-semibold leading-tight">
                Frequently
                <br />
                asked questions
              </h1>
              <p className="text-muted-foreground">
                Everything you need to know about how RankInAI measures AI visibility and how
                the platform scales with your team.
              </p>
            </div>

            <div className="space-y-4">
              {FAQS.map((faq, index) => {
                const isOpen = openIndex === index
                return (
                  <div key={faq.question} className="border border-border/50 rounded-2xl bg-card/70">
                    <button
                      className="w-full flex items-center justify-between gap-4 p-5 text-left"
                      onClick={() => setOpenIndex(isOpen ? null : index)}
                      type="button"
                    >
                      <span className="text-sm font-semibold">{faq.question}</span>
                      <span
                        className={`text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        aria-hidden
                      >
                        ▼
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
