import { Request, Response, NextFunction } from 'express'
import { ZodSchema, ZodError } from 'zod'

type ValidationTarget = 'body' | 'query' | 'params'

/**
 * Generic Zod validation middleware factory.
 * Pass a map of request targets to Zod schemas and it will validate each one.
 * On failure returns 400 with structured error details.
 */
export function validate(schemas: Partial<Record<ValidationTarget, ZodSchema>>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const errors: { target: string; issues: ZodError['issues'] }[] = []

    for (const [target, schema] of Object.entries(schemas) as [ValidationTarget, ZodSchema][]) {
      const result = schema.safeParse(req[target])
      if (!result.success) {
        errors.push({ target, issues: result.error.issues })
      } else {
        // Replace with parsed (coerced / defaulted) values
        ;(req as any)[target] = result.data
      }
    }

    if (errors.length > 0) {
      const details = errors.flatMap(e =>
        e.issues.map(issue => ({
          target: e.target,
          path: issue.path.join('.'),
          message: issue.message,
        }))
      )
      return res.status(400).json({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details,
      })
    }

    next()
  }
}
