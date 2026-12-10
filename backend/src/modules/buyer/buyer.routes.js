import { workshopRepository } from '../workshops/workshops.repository.js'
import { productRepository } from '../products/products.repository.js'
import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, requireBuyer } from '../auth/auth.js'
import { validate } from '../../errors.js'
import { byId } from '../workshops/workshops.schema.js'
import {
  draft,
  patch,
  buyerDraft,
  buyerPatch,
  reason,
  rfqQuery,
  buyerRfqQuery,
  orderQuery,
  buyerOrderQuery,
  adminOrderQuery,
} from './buyer.schema.js'
import { rfqService } from './rfq.service.js'
import { ordersService } from './orders.service.js'
import { buyerRepository } from './buyer.repository.js'
import { buyerPublicRoutes } from './buyer-public.routes.js'
import { buyerController } from './buyer.controller.js'
import { buyerHome } from './buyer-home.js'
import { rfqMediaRoutes } from './rfq-media.routes.js'

function buyerOrAdmin(req, res, next) {
  return req.user?.role === 'ADMIN' ? requireAdmin(req, res, next) : requireBuyer(req, res, next)
}
const byRole = (admin, buyer) => (req, res) =>
  req.user.role === 'ADMIN' ? admin(req, res) : buyer(req, res)

export function buyerRoutes(db, rfqMedia) {
  const router = Router()
  router.use(buyerPublicRoutes(db))
  if (rfqMedia) router.use(rfqMediaRoutes(db, rfqMedia))
  router.get('/public/home', async (_req, res) => {
    const [products, workshops, news] = await Promise.all([
      productRepository(db).catalog({ page: 1, limit: 3, sort: '-createdAt' }),
      workshopRepository(db).list({ page: 1, limit: 3, newest: true }),
      db.news.findMany({
        where: { published: true },
        take: 3,
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
        select: {
          id: true,
          title: true,
          type: true,
          body: true,
          createdAt: true,
          publishedAt: true,
          images: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            select: { id: true, imageUrl: true, thumbUrl: true, altText: true, sortOrder: true },
          },
        },
      }),
    ])
    res.json({ data: { products: products.data, workshops: workshops.data, news } })
  })
  const repo = buyerRepository(db)
  const controller = buyerController(rfqService(repo, rfqMedia), ordersService(repo))
  const home = buyerHome(db)
  router.get('/buyer/dashboard', requireBuyer, async (req, res) =>
    res.json({ data: await home.dashboard(req.user.id) }),
  )
  router.get('/buyer/notifications', requireBuyer, async (req, res) =>
    res.json({ data: await home.notifications(req.user.id) }),
  )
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
  router.get('/buyer/rfqs', requireBuyer, validate(buyerRfqQuery, 'query'), controller.buyerRfqs)
  router.post('/buyer/rfqs', requireBuyer, validate(buyerDraft), controller.create)
  router.get('/buyer/rfqs/:id', requireBuyer, id, controller.buyerDetail)
  router.get('/buyer/rfqs/:id/plans', requireBuyer, id, controller.planHistory)
  router.patch('/rfqs/:id', requireBuyer, id, validate(patch), controller.edit)
  router.patch('/buyer/rfqs/:id', requireBuyer, id, validate(buyerPatch), controller.edit)
  router.delete('/buyer/rfqs/:id', requireBuyer, id, controller.deleteDraft)
  router.post('/buyer/rfqs/:id/copy', requireBuyer, id, empty, controller.copyDraft)
  router.post('/rfqs/:id/send', requireBuyer, id, empty, controller.send)
  router.get('/rfqs/:id/bids', buyerOrAdmin, id, byRole(controller.adminBids, controller.bids))
  router.get(
    '/rfqs/:id/plans/current',
    buyerOrAdmin,
    id,
    byRole(controller.adminPlan, controller.currentPlan),
  )
  router.post('/buyer/rfqs/:id/send', requireBuyer, id, empty, controller.sendBuyer)
  router.post('/plans/:id/accept', requireBuyer, id, empty, controller.accept)
  router.post('/plans/:id/reject', requireBuyer, id, validate(reason), controller.reject)
  router.get(
    '/orders',
    buyerOrAdmin,
    (req, res, next) =>
      validate(req.user.role === 'ADMIN' ? adminOrderQuery : buyerOrderQuery, 'query')(
        req,
        res,
        next,
      ),
    byRole(controller.listAdminOrders, controller.listOrders),
  )
  router.get('/orders/:id', buyerOrAdmin, id, byRole(controller.adminOrder, controller.order))
  router.post('/orders/:id/confirm-received', requireBuyer, id, empty, controller.receive)
  router.get('/buyer/orders', requireBuyer, validate(orderQuery, 'query'), controller.buyerOrders)
  router.get('/buyer/orders/:id', requireBuyer, id, controller.buyerOrder)
  const decision = z.strictObject({ planId: z.uuid() })
  router.post(
    '/buyer/rfqs/:id/accept',
    requireBuyer,
    id,
    validate(decision),
    controller.acceptForRfq,
  )
  router.post(
    '/buyer/rfqs/:id/reject',
    requireBuyer,
    id,
    validate(
      decision.extend({
        reason: z.string().trim().max(800).optional(),
      }),
    ),
    controller.rejectForRfq,
  )
  router.post('/buyer/orders/:id/receive', requireBuyer, id, empty, controller.receiveBuyer)
  return router
}
