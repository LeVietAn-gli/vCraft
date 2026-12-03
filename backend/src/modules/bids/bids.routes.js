import { Router } from 'express'
import { validate } from '../../errors.js'
import { byId } from '../workshops/workshops.schema.js'
import { bidRepository } from './bids.repository.js'
import { bidBody } from './bids.schema.js'

export function bidRoutes(db, requireArtisan) {
  const router = Router()
  const repo = bidRepository(db)
  router.put(
    '/rfqs/:id/bids/mine',
    requireArtisan,
    (_req, res, next) => {
      res.set('Cache-Control', 'private, no-store')
      next()
    },
    validate(byId, 'params'),
    validate(bidBody),
    async (req, res) => {
      const { created, bid } = await repo.save(
        req.user.id,
        req.validated.params.id,
        req.validated.body,
      )
      res.status(created ? 201 : 200).json({ data: bid })
    },
  )
  return router
}
