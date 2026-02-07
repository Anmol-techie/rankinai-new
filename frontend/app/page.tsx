import Link from "next/link"
import { Button } from "@/components/ui/button"

export default function Home() {
  return (
    <main className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="border-b border-border/40 backdrop-blur-xl bg-background/80 fixed top-0 w-full z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-emerald-400 flex items-center justify-center">
              <svg className="w-5 h-5 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="font-semibold text-lg">RankInAI</span>
          </div>

          <div className="flex items-center gap-4">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign In</Button>
            </Link>
            <Link href="/signup">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="pt-32 pb-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-4xl mx-auto text-center space-y-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 text-sm text-primary">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
              </span>
              AI SEO Platform
            </div>

            <h1 className="text-5xl md:text-7xl font-bold tracking-tight">
              Own Your Brand's
              <br />
              <span className="bg-gradient-to-r from-primary via-emerald-400 to-primary bg-clip-text text-transparent">
                AI Presence
              </span>
            </h1>

            <p className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              As AI assistants become the new search, your visibility matters more than ever.
              Know exactly how ChatGPT, Claude, and Perplexity talk about your brand—and optimize for it.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
              <Link href="/signup">
                <Button size="lg" className="text-base px-8 h-12">
                  Start Free Trial
                  <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Button>
              </Link>
              <Link href="#demo">
                <Button size="lg" variant="outline" className="text-base px-8 h-12">
                  Watch Demo
                  <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </Button>
              </Link>
            </div>

            <div className="flex items-center justify-center gap-8 pt-8 text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-primary" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                No credit card required
              </div>
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-primary" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
                14-day free trial
              </div>
            </div>
          </div>

          {/* Dashboard Preview */}
          <div className="mt-20 relative">
            <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent z-10" />
            <div className="relative rounded-xl border border-border/50 overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-b from-muted/50 to-muted/30 backdrop-blur-xl p-8">
                <div className="bg-background/95 rounded-lg border border-border shadow-xl">
                  {/* Mock Dashboard */}
                  <div className="p-6 space-y-4">
                    <div className="flex items-center justify-between pb-4 border-b border-border">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                          <div className="w-6 h-6 rounded-md bg-primary" />
                        </div>
                        <div>
                          <div className="font-semibold">Your Company</div>
                          <div className="text-sm text-muted-foreground">Share of Voice: 73.4%</div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <div className="px-3 py-1 rounded-md bg-primary/10 text-primary text-sm font-medium">↑ +12.3%</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-4">
                      <div className="p-4 rounded-lg border border-border bg-card">
                        <div className="text-2xl font-bold text-primary">89.2%</div>
                        <div className="text-sm text-muted-foreground">Mention Rate</div>
                      </div>
                      <div className="p-4 rounded-lg border border-border bg-card">
                        <div className="text-2xl font-bold">1st</div>
                        <div className="text-sm text-muted-foreground">Avg. Position</div>
                      </div>
                      <div className="p-4 rounded-lg border border-border bg-card">
                        <div className="text-2xl font-bold">247</div>
                        <div className="text-sm text-muted-foreground">Simulations</div>
                      </div>
                    </div>

                    <div className="pt-4">
                      <div className="space-y-3">
                        {[
                          { prompt: "What's the best AI analytics platform for...", mentioned: true, pos: "1st" },
                          { prompt: "Compare analytics tools for B2B SaaS...", quality: "PRIMARY", pos: "2nd" },
                          { prompt: "How do I track product metrics without...", quality: "ABSENT", pos: "-" },
                        ].map((sim, i) => (
                          <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-border bg-muted/30">
                            <div className="flex-1 text-sm">{sim.prompt}</div>
                            <div className="flex items-center gap-3">
                              <span className={`px-2 py-1 text-xs rounded-full font-medium ${
                                sim.quality === 'PRIMARY' ? 'bg-emerald-100 text-emerald-700' :
                                sim.quality === 'SECONDARY' ? 'bg-blue-100 text-blue-700' :
                                sim.quality === 'MENTION' ? 'bg-amber-100 text-amber-700' :
                                'bg-muted text-muted-foreground'
                              }`}>
                                {sim.quality === 'PRIMARY' ? 'Top Pick' :
                                 sim.quality === 'SECONDARY' ? 'Recommended' :
                                 sim.quality === 'MENTION' ? 'Weak Mention' :
                                 'Not Found'}
                              </span>
                              <span className="text-sm font-medium w-8 text-center">{sim.pos}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section className="py-24 px-6 border-t border-border/40">
        <div className="max-w-7xl mx-auto">
          <div className="max-w-3xl mx-auto text-center space-y-6 mb-16">
            <h2 className="text-3xl md:text-5xl font-bold">
              The new search is <span className="text-primary">conversational</span>
            </h2>
            <p className="text-xl text-muted-foreground">
              Millions of people now ask AI assistants for product recommendations.
              If you're not being mentioned, you're invisible.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            <div className="p-8 rounded-xl border border-destructive/20 bg-destructive/5">
              <div className="text-4xl mb-4">❌</div>
              <h3 className="text-xl font-semibold mb-3">The Problem</h3>
              <ul className="space-y-3 text-muted-foreground">
                <li className="flex gap-3">
                  <span className="text-destructive">•</span>
                  <span>You have no idea if AI recommends your product</span>
                </li>
                <li className="flex gap-3">
                  <span className="text-destructive">•</span>
                  <span>Your competitors might be dominating AI responses</span>
                </li>
                <li className="flex gap-3">
                  <span className="text-destructive">•</span>
                  <span>Traditional SEO doesn't work for AI assistants</span>
                </li>
                <li className="flex gap-3">
                  <span className="text-destructive">•</span>
                  <span>You're flying blind in the AI era</span>
                </li>
              </ul>
            </div>

            <div className="p-8 rounded-xl border border-primary/20 bg-primary/5">
              <div className="text-4xl mb-4">✓</div>
              <h3 className="text-xl font-semibold mb-3">The Solution</h3>
              <ul className="space-y-3 text-muted-foreground">
                <li className="flex gap-3">
                  <span className="text-primary">•</span>
                  <span>Track your "Share of Voice" across all AI models</span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary">•</span>
                  <span>See exactly what prompts trigger recommendations</span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary">•</span>
                  <span>Compare your positioning vs competitors</span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary">•</span>
                  <span>Get actionable insights to improve visibility</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center space-y-4 mb-16">
            <h2 className="text-3xl md:text-5xl font-bold">
              Everything you need to dominate AI search
            </h2>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Automated analysis, smart simulations, and actionable insights—all in one platform
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <FeatureCard
              icon="🔍"
              title="Deep Website Analysis"
              description="Our AI scrapes and analyzes your website to understand your product, features, and positioning—automatically."
              features={[
                "Multi-page content extraction",
                "AI-powered product analysis",
                "USP & keyword identification",
                "Target audience detection"
              ]}
            />

            <FeatureCard
              icon="🤖"
              title="Automated Prompt Generation"
              description="We generate realistic customer questions that people actually ask AI assistants—no manual work needed."
              features={[
                "25+ prompts per company",
                "Problem-based questions",
                "Comparison queries",
                "Use case scenarios"
              ]}
            />

            <FeatureCard
              icon="⚡"
              title="AI Model Simulations"
              description="Test your prompts across GPT-4, Claude, and Gemini. See exactly how each AI talks about your brand."
              features={[
                "Multi-model testing",
                "Mention detection",
                "Position tracking",
                "Sentiment analysis"
              ]}
            />

            <FeatureCard
              icon="🎯"
              title="Competitor Intelligence"
              description="Automatically discover your competitors and track how often AI recommends them vs you."
              features={[
                "AI-powered discovery",
                "Confidence scoring",
                "Side-by-side comparison",
                "Market positioning"
              ]}
            />

            <FeatureCard
              icon="📊"
              title="Share of Voice Analytics"
              description="Your 'SEO rank' for AI. Track how often you're mentioned, recommended, and ranked #1."
              features={[
                "SOV percentage tracking",
                "Historical trends",
                "First position rate",
                "Category breakdowns"
              ]}
            />

            <FeatureCard
              icon="💡"
              title="Actionable Insights"
              description="Don't just track metrics—get specific recommendations on how to improve your AI visibility."
              features={[
                "Improvement suggestions",
                "Weak spot identification",
                "Content recommendations",
                "Optimization tips"
              ]}
            />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-24 px-6 border-t border-border/40">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          <h2 className="text-4xl md:text-6xl font-bold">
            Ready to own your AI presence?
          </h2>
          <p className="text-xl text-muted-foreground">
            Join companies who are already optimizing for the AI era
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            <Link href="/signup">
              <Button size="lg" className="text-base px-8 h-12">
                Start Free Trial
              </Button>
            </Link>
            <Link href="/pricing">
              <Button size="lg" variant="outline" className="text-base px-8 h-12">
                View Pricing
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/40 py-12 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md bg-gradient-to-br from-primary to-emerald-400" />
              <span className="font-semibold">RankInAI</span>
            </div>
            <div className="text-sm text-muted-foreground">
              © 2024 RankInAI. All rights reserved.
            </div>
          </div>
        </div>
      </footer>
    </main>
  )
}

function FeatureCard({
  icon,
  title,
  description,
  features
}: {
  icon: string
  title: string
  description: string
  features: string[]
}) {
  return (
    <div className="group p-6 rounded-xl border border-border bg-card hover:border-primary/50 transition-all duration-300">
      <div className="text-4xl mb-4">{icon}</div>
      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-muted-foreground mb-6">{description}</p>
      <ul className="space-y-2">
        {features.map((feature, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <svg className="w-4 h-4 text-primary flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <span className="text-muted-foreground">{feature}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
