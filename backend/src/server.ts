import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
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
import schedulerService from './services/scheduler.service'
import { errorHandler } from './middleware/error.middleware'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 4000

// Middleware - CORS configuration
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true)

    // Allow all localhost and 127.0.0.1 origins in development
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      return callback(null, true)
    }

    // Allow configured frontend URL
    const frontendUrl = process.env.FRONTEND_URL
    if (frontendUrl && origin === frontendUrl) {
      return callback(null, true)
    }

    // In production, also allow the same host on port 80 (via Nginx)
    if (frontendUrl) {
      const frontendHost = new URL(frontendUrl).hostname
      const originHost = new URL(origin).hostname
      if (frontendHost === originHost) {
        return callback(null, true)
      }
    }

    callback(new Error('Not allowed by CORS'))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Log all requests for debugging
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`)
  next()
})

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'RankInAI API is running' })
})

// Routes
app.use('/api/auth', authRoutes)
app.use('/api/companies', companyRoutes)
app.use('/api/prompts', promptRoutes)
app.use('/api/simulations', simulationRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/citations', citationRoutes)
app.use('/api/leaderboard', leaderboardRoutes)
app.use('/api/scheduler', schedulerRoutes)
app.use('/api/alerts', alertRoutes)
app.use('/api/recommendations', recommendationsRoutes)

// Error handling
app.use(errorHandler)

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`)

  // Start scheduler (check every minute)
  const schedulerEnabled = process.env.SCHEDULER_ENABLED !== 'false'
  if (schedulerEnabled) {
    const intervalMs = parseInt(process.env.SCHEDULER_INTERVAL_MS || '60000')
    schedulerService.start(intervalMs)
  }
})
