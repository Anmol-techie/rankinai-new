import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import dotenv from 'dotenv'
import { initSentry, sentryErrorHandler } from './lib/sentry'
import authRoutes from './routes/auth.routes'
import companyRoutes from './routes/company.routes'
import promptRoutes from './routes/prompt.routes'
import simulationRoutes from './routes/simulation.routes'
import analyticsRoutes from './routes/analytics.routes'
import citationRoutes from './routes/citation.routes'
import leaderboardRoutes from './routes/leaderboard.routes'
import schedulerRoutes from './routes/scheduler.routes'
import alertRoutes from './routes/alert.routes'
import recommendationsRoutes from './routes/recommendations.routes'
import beaconRoutes from './routes/beacon.routes'
import beaconAnalystRoutes from './routes/beacon-analyst.routes'
import notificationRoutes from './routes/notification.routes'
import queueRoutes from './routes/queue.routes'
import exportRoutes from './routes/export.routes'
import shareRoutes from './routes/share.routes'
import adminRoutes from './routes/admin.routes'
import agentRoutes from './routes/agent.routes'
import schedulerService from './services/scheduler.service'
import { errorHandler } from './middleware/error.middleware'
import { generalLimiter, authLimiter, analystLimiter } from './middleware/rate-limit.middleware'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 4000

// Initialize Sentry (before routes, after app creation)
initSentry(app)

// Security headers
app.use(helmet())

// CORS configuration
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000').split(',').map(s => s.trim())
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, Postman, etc.)
    if (!origin) return callback(null, true)
    // In development, allow all localhost origins
    if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
      if (origin.includes('localhost') || origin.includes('127.0.0.1')) return callback(null, true)
    }
    if (allowedOrigins.includes(origin)) return callback(null, true)
    callback(new Error('Not allowed by CORS'))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))

// Body parsing with size limits
app.use(express.json({ limit: '10kb' }))
app.use(express.urlencoded({ extended: true, limit: '10kb' }))

// Input sanitization: trim strings in request body
app.use((req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    const trimStrings = (obj: any): any => {
      if (typeof obj === 'string') return obj.trim()
      if (Array.isArray(obj)) return obj.map(trimStrings)
      if (obj && typeof obj === 'object') {
        for (const key of Object.keys(obj)) {
          obj[key] = trimStrings(obj[key])
        }
      }
      return obj
    }
    req.body = trimStrings(req.body)
  }
  next()
})

// Log all requests for debugging
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`)
  next()
})

// General rate limit on all API routes
app.use('/api', generalLimiter)

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'RankInAI API is running' })
})

// Routes — apply stricter limiters to sensitive endpoints
app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/companies', companyRoutes)
app.use('/api/prompts', promptRoutes)
app.use('/api/simulations', simulationRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/citations', citationRoutes)
app.use('/api/leaderboard', leaderboardRoutes)
app.use('/api/scheduler', schedulerRoutes)
app.use('/api/alerts', alertRoutes)
app.use('/api/recommendations', recommendationsRoutes)
app.use('/api/beacon', beaconRoutes)
app.use('/api/beacon-analyst', analystLimiter, beaconAnalystRoutes)
app.use('/api/notifications', notificationRoutes)
app.use('/api/queue', queueRoutes)
app.use('/api/export', exportRoutes)
app.use('/api/share', shareRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/agents', agentRoutes)

// Sentry error handler (must be before app error handler)
app.use(sentryErrorHandler())

// Error handling
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)

  // Seed agent templates
  import('./services/agent.service').then(({ seedAgentTemplates }) => {
    seedAgentTemplates().catch(err => console.error('[agents] Seed failed:', err.message))
  })

  // Start scheduler (check every minute)
  const schedulerEnabled = process.env.SCHEDULER_ENABLED !== 'false'
  if (schedulerEnabled) {
    const intervalMs = parseInt(process.env.SCHEDULER_INTERVAL_MS || '60000')
    schedulerService.start(intervalMs)
  }

  // Start BullMQ workers (importing registers them)
  if (process.env.WORKERS_ENABLED !== 'false') {
    import('./workers/simulation.worker').then(({ simulationWorker }) => {
      console.log(`[Workers] Simulation worker started (concurrency: ${simulationWorker.opts.concurrency})`)
    })
    import('./workers/analytics.worker').then(({ analyticsWorker }) => {
      console.log(`[Workers] Analytics worker started (concurrency: ${analyticsWorker.opts.concurrency})`)
    })
  }
})
