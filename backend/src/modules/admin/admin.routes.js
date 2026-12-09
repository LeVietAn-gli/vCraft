import { Router } from 'express'
import { z } from 'zod'
import { validate } from '../../errors.js'
import { requireAdmin } from '../auth/auth.js'
import { byId } from '../workshops/workshops.schema.js'
import { adminRepository } from './admin.repository.js'
import { rejection, workshopQuery } from './admin.schema.js'

export function adminRoutes(db) {
  const router = Router()
  const repo = adminRepository(db)
  const id = validate(byId, 'params')
  router.use('/admin', requireAdmin)
  router.get('/admin/dashboard', async (req, res) => res.json({ data: await repo.dashboard() }))
  router.get('/admin/workshops', validate(workshopQuery, 'query'), async (req, res) =>
    res.json(await repo.listWorkshops(req.validated.query)),
  )
  router.get('/admin/workshops/:id', id, async (req, res) =>
    res.json({ data: await repo.workshop(req.validated.params.id) }),
  )
  router.post('/admin/workshops/:id/approve', id, validate(z.strictObject({})), async (req, res) =>
    res.json({ data: await repo.approveWorkshop(req.validated.params.id, req.user.id) }),
  )
  router.post('/admin/workshops/:id/reject', id, validate(rejection), async (req, res) =>
    res.json({
      data: await repo.rejectWorkshop(
        req.validated.params.id,
        req.user.id,
        req.validated.body.reason,
      ),
    }),
  )
  return router
}
