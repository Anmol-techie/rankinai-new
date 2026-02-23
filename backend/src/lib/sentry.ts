import * as Sentry from '@sentry/node'
import { Express, Request, Response, NextFunction } from 'express'

export function initSentry(app: Express) {
  const dsn = process.env.SENTRY_DSN
  if (!dsn) {
    console.log('Sentry DSN not configured — error tracking disabled')
    return
  }

  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
  })

  // Request isolation middleware — must be added before routes
  app.use((req: Request, _res: Response, next: NextFunction) => {
    Sentry.setContext('request', {
      method: req.method,
      url: req.url,
      query: req.query,
    })
    next()
  })

  console.log('Sentry initialized')
}

/**
 * Error handler middleware — add after all routes
 */
export function sentryErrorHandler() {
  return (err: Error, req: Request, res: Response, next: NextFunction) => {
    if (process.env.SENTRY_DSN) {
      Sentry.captureException(err)
    }
    next(err)
  }
}

// Capture unhandled exceptions and rejections
if (process.env.SENTRY_DSN) {
  process.on('uncaughtException', (err) => {
    Sentry.captureException(err)
    console.error('Uncaught exception:', err)
    process.exit(1)
  })

  process.on('unhandledRejection', (reason) => {
    Sentry.captureException(reason)
    console.error('Unhandled rejection:', reason)
  })
}
