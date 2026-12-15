import { Router } from 'express'
import { z } from 'zod'
import { validate } from '../../errors.js'
import { byId, catalogQuery } from '../workshops/workshops.schema.js'
import { taskRepository } from './tasks.repository.js'

const statuses = z.enum(['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'])
const list = catalogQuery.pick({ page: true, limit: true }).extend({ status: statuses.optional() })
const progress = z
  .strictObject({
    status: statuses.optional(),
    completedQuantity: z.number().int().min(0).max(2147483647).optional(),
    progressNote: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, { message: 'Nhập ít nhất một thay đổi.' })

export function taskRoutes(db, requireArtisan) {
  const router = Router()
  const repo = taskRepository(db)
  router.use('/tasks', requireArtisan, (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })
  router.get('/tasks', validate(list, 'query'), async (req, res) => {
    res.json(await repo.list(req.user.id, req.validated.query))
  })
  router.get('/tasks/:id', validate(byId, 'params'), async (req, res) => {
    res.json({ data: await repo.detail(req.user.id, req.params.id) })
  })
  router.patch(
    '/tasks/:id/batch',
    validate(byId, 'params'),
    validate(
      z.strictObject({ batchId: z.uuid().nullable(), expectedBatchId: z.uuid().nullable() }),
    ),
    async (req, res) => {
      res.json({ data: await repo.linkBatch(req.user.id, req.params.id, req.validated.body) })
    },
  )
  router.patch(
    '/tasks/:id/progress',
    validate(byId, 'params'),
    validate(progress),
    async (req, res) => {
      res.json({ data: await repo.update(req.user.id, req.params.id, req.validated.body) })
    },
  )
  router.patch(
    '/artisan/tasks/:id',
    requireArtisan,
    validate(byId, 'params'),
    validate(
      z.strictObject({
        event: z.enum(['PROGRESS', 'COMPLETE', 'HAND_OVER']),
        progressNote: progress.shape.progressNote,
        completedQuantity: z.number().int().min(0).max(2147483647).optional(),
      }),
    ),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store')
      const task = await repo.update(req.user.id, req.params.id, req.validated.body)
      res.json({ data: { ...task, status: task.handedOverAt ? 'HANDED_OVER' : task.status } })
    },
  )
  return router
}
