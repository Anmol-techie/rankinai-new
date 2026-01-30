import { Router, Request, Response } from 'express'
import recommendationsService from '../services/recommendations.service'

const router = Router()

/**
 * GET /api/recommendations/company/:companyId
 * Get recommendations for a company
 */
router.get('/company/:companyId', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const recommendations = await recommendationsService.getRecommendations(companyId)
    res.json(recommendations)
  } catch (error) {
    console.error('Error getting recommendations:', error)
    res.status(500).json({ error: 'Failed to get recommendations' })
  }
})

/**
 * POST /api/recommendations/company/:companyId/refresh
 * Force refresh recommendations
 */
router.post('/company/:companyId/refresh', async (req: Request, res: Response) => {
  try {
    const { companyId } = req.params
    const recommendations = await recommendationsService.generateRecommendations(companyId)
    res.json(recommendations)
  } catch (error) {
    console.error('Error refreshing recommendations:', error)
    res.status(500).json({ error: 'Failed to refresh recommendations' })
  }
})

export default router
