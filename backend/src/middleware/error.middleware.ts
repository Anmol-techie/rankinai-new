import { Request, Response, NextFunction } from 'express'
import { Prisma } from '@prisma/client'

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Error:', err)

  // Prisma known-request errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const target = (err.meta?.target as string[])?.join(', ') || 'field'
        return res.status(400).json({
          error: `A record with that ${target} already exists`,
          code: 'UNIQUE_CONSTRAINT',
        })
      }
      case 'P2025':
        return res.status(404).json({
          error: 'Record not found',
          code: 'NOT_FOUND',
        })
      default:
        return res.status(400).json({
          error: 'Database request error',
          code: `PRISMA_${err.code}`,
        })
    }
  }

  // Prisma validation errors (bad input types)
  if (err instanceof Prisma.PrismaClientValidationError) {
    return res.status(400).json({
      error: 'Invalid data provided',
      code: 'VALIDATION_ERROR',
    })
  }

  // Generic error
  const status = err.status || 500
  const message = status === 500 ? 'Internal server error' : (err.message || 'Internal server error')

  res.status(status).json({
    error: message,
    code: err.code || 'INTERNAL_ERROR',
  })
}
