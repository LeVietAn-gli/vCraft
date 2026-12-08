import { Router } from 'express'
import { z } from 'zod'
import { validate } from '../../errors.js'
import { requireAdmin } from '../auth/auth.js'
import { byId } from '../workshops/workshops.schema.js'
import { newsRepository } from './news.repository.js'
import { adminNewsQuery, newsInput, newsPatch } from './news.schema.js'

export function newsRoutes(db, media) {
  const router = Router()
  const repo = newsRepository(db)
  const id = validate(byId, 'params')
  const empty = validate(z.strictObject({}))
  router.use('/admin/news', requireAdmin)
  router.get('/admin/news', validate(adminNewsQuery, 'query'), async (req, res) =>
    res.json(await repo.list(req.validated.query)),
  )
  router.post('/admin/news', validate(newsInput), async (req, res) =>
    res.status(201).json({ data: await repo.create(req.user.id, req.validated.body) }),
  )
  router.get('/admin/news/:id', id, async (req, res) =>
    res.json({ data: await repo.get(req.validated.params.id) }),
  )
  router.patch('/admin/news/:id', id, validate(newsPatch), async (req, res) =>
    res.json({ data: await repo.update(req.validated.params.id, req.validated.body) }),
  )
  router.post('/admin/news/:id/publish', id, empty, async (req, res) =>
    res.json({ data: await repo.publish(req.validated.params.id) }),
  )
  router.post('/admin/news/:id/hide', id, empty, async (req, res) =>
    res.json({ data: await repo.hide(req.validated.params.id) }),
  )
  router.delete('/admin/news/:id', id, async (req, res) => {
    await media.clean(await repo.remove(req.validated.params.id))
    res.sendStatus(204)
  })
  return router
}
