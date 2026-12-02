import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, requireBuyer } from '../auth/auth.js'
import { validate } from '../../errors.js'
import { byId } from '../workshops/workshops.schema.js'
import { draft, patch, reason, rfqQuery, orderQuery } from './buyer.schema.js'
import { rfqService } from './rfq.service.js'
import { ordersService } from './orders.service.js'
import { buyerRepository } from './buyer.repository.js'
import { buyerController } from './buyer.controller.js'

function buyerOrAdmin(req, res, next) {
  return req.user?.role === 'ADMIN' ? requireAdmin(req, res, next) : requireBuyer(req, res, next)
}
const byRole = (admin, buyer) => (req, res) =>
  req.user.role === 'ADMIN' ? admin(req, res) : buyer(req, res)

export function buyerRoutes(db) {
  const router = Router()
  const repo = buyerRepository(db)
  const controller = buyerController(rfqService(repo), ordersService(repo))
  const id = validate(byId, 'params')
  const empty = validate(z.strictObject({}))
  router.get(
    '/rfqs',
    buyerOrAdmin,
    validate(rfqQuery, 'query'),
    byRole(controller.listAdminRfqs, controller.listRfqs),
  )
  router.post('/rfqs', requireBuyer, validate(draft), controller.create)
  router.get('/rfqs/:id', buyerOrAdmin, id, byRole(controller.adminRfq, controller.rfq))
  router.patch('/rfqs/:id', requireBuyer, id, validate(patch), controller.edit)
  router.post('/rfqs/:id/send', requireBuyer, id, empty, controller.send)
  router.get('/rfqs/:id/bids', buyerOrAdmin, id, byRole(controller.adminBids, controller.bids))
  router.get(
    '/rfqs/:id/plans/current',
    buyerOrAdmin,
    id,
    byRole(controller.adminPlan, controller.currentPlan),
  )
  router.post('/plans/:id/accept', requireBuyer, id, empty, controller.accept)
  router.post('/plans/:id/reject', requireBuyer, id, validate(reason), controller.reject)
  router.get(
    '/orders',
    buyerOrAdmin,
    validate(orderQuery, 'query'),
    byRole(controller.listAdminOrders, controller.listOrders),
  )
  router.get('/orders/:id', buyerOrAdmin, id, byRole(controller.adminOrder, controller.order))
  router.post('/orders/:id/confirm-received', requireBuyer, id, empty, controller.receive)
  return router
}
