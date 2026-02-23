import rateLimit from 'express-rate-limit'
import { AuthRequest } from './auth.middleware'

// General API rate limit: 100 requests per 15 minutes per IP
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { ip: false },
  message: { error: 'Too many requests, please try again later.' },
})

// Auth endpoints: 10 requests per 15 minutes per IP
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { ip: false },
  message: { error: 'Too many authentication attempts, please try again later.' },
})

// Beacon Analyst: 20 requests per 15 minutes, keyed by userId
export const analystLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => {
    const authReq = req as AuthRequest
    return authReq.user?.userId || req.ip || 'unknown'
  },
  message: { error: 'Analyst query limit reached. Please wait before asking more questions.' },
})
