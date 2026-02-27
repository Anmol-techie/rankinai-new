import rateLimit from 'express-rate-limit'
import { AuthRequest } from './auth.middleware'

// General API rate limit
const isDev = process.env.NODE_ENV !== 'production'
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 1000 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { ip: false },
  message: { error: 'Too many requests, please try again later.' },
})

// Auth endpoints
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 100 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { ip: false },
  message: { error: 'Too many authentication attempts, please try again later.' },
})

// Beacon Analyst
export const analystLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 200 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => {
    const authReq = req as AuthRequest
    return authReq.user?.userId || req.ip || 'unknown'
  },
  message: { error: 'Analyst query limit reached. Please wait before asking more questions.' },
})
