import { Router } from 'express'
import { validate } from '../../errors.js'
import { requireAdmin } from '../auth/auth.js'
import { byId } from '../workshops/workshops.schema.js'
import { adminRepository } from './admin.repository.js'
import { workshopQuery } from './admin.schema.js'

export function adminRoutes(db) {
  const router = Router()
  const repo = adminRepository(db)
  router.use('/admin', requireAdmin)
  router.get('/admin/workshops', validate(workshopQuery, 'query'), async (req, res) =>
    res.json(await repo.listWorkshops(req.validated.query)),
  )
  router.get('/admin/workshops/:id', validate(byId, 'params'), async (req, res) =>
    res.json({ data: await repo.workshop(req.validated.params.id) }),
  )
  return router
}
