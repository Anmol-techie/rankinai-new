import { Router, Response } from 'express'
import { authenticate, AuthRequest } from '../middleware/auth.middleware'
import agentService from '../services/agent.service'

const router = Router()
router.use(authenticate)

// List all agent templates
router.get('/templates', async (req: AuthRequest, res: Response) => {
  try {
    const templates = await agentService.listTemplates()
    res.json({ templates })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// List agents for a company
router.get('/company/:companyId', async (req: AuthRequest, res: Response) => {
  try {
    const agents = await agentService.listCompanyAgents(req.params.companyId)
    res.json({ agents })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Activate an agent from template
router.post('/company/:companyId/activate', async (req: AuthRequest, res: Response) => {
  try {
    const { templateId, config } = req.body
    if (!templateId) return res.status(400).json({ error: 'templateId required' })
    const agent = await agentService.activateAgent(req.params.companyId, templateId, config)
    res.json({ agent })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Run an agent
router.post('/:agentId/run', async (req: AuthRequest, res: Response) => {
  try {
    const run = await agentService.runAgent(req.params.agentId, req.body.trigger || 'manual')
    res.json({ run })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Get agent details
router.get('/:agentId', async (req: AuthRequest, res: Response) => {
  try {
    const agent = await agentService.getAgent(req.params.agentId)
    if (!agent) return res.status(404).json({ error: 'Agent not found' })
    res.json({ agent })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Get agent runs
router.get('/:agentId/runs', async (req: AuthRequest, res: Response) => {
  try {
    const take = parseInt(req.query.take as string) || 20
    const skip = parseInt(req.query.skip as string) || 0
    const runs = await agentService.getAgentRuns(req.params.agentId, take, skip)
    res.json({ runs })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Get specific run detail
router.get('/runs/:runId', async (req: AuthRequest, res: Response) => {
  try {
    const run = await agentService.getRunDetail(req.params.runId)
    if (!run) return res.status(404).json({ error: 'Run not found' })
    res.json({ run })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Update agent config
router.patch('/:agentId', async (req: AuthRequest, res: Response) => {
  try {
    const agent = await agentService.updateAgent(req.params.agentId, req.body)
    res.json({ agent })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Delete agent
router.delete('/:agentId', async (req: AuthRequest, res: Response) => {
  try {
    await agentService.deleteAgent(req.params.agentId)
    res.json({ success: true })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

// Company activity feed
router.get('/company/:companyId/activity', async (req: AuthRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50
    const activity = await agentService.getCompanyActivity(req.params.companyId, limit)
    res.json({ activity })
  } catch (err: any) {
    res.status(500).json({ error: err.message })
  }
})

export default router
