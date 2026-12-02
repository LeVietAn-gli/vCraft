import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'
import { approvedWorkshop } from '../workshops/approved-workshop.js'
import { byId } from '../workshops/workshops.schema.js'
import { buyerRepository } from './buyer.repository.js'
import { listQuery } from './buyer.schema.js'
import { matchWorkshops, transition } from './rfq.service.js'

const day = 86400000
const quantity = z.number().int().min(1).max(1000000)
const quote = z.strictObject({
  quantity,
  unitPrice: z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/),
  completionAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(2000).default(''),
})
const intake = z.strictObject({ accepting: z.boolean(), maxQuantity: quantity.nullable() })
const distinct = (values) => new Set(values).size === values.length
const allocations = z.strictObject({
  allocations: z
    .array(z.strictObject({ bidId: z.uuid(), quantity }))
    .min(1)
    .max(100)
    .refine((rows) => distinct(rows.map((row) => row.bidId))),
})
const workshopIds = z.strictObject({
  workshopIds: z.array(z.uuid()).min(1).max(100).refine(distinct),
})
const offer = z.strictObject({ planId: z.uuid() })
const query = listQuery(['SENT', 'BIDDING', 'ACCEPTED', 'IN_PRODUCTION', 'DELIVERED'])
const missing = () => new AppError(404, 'RFQ_NOT_FOUND', 'Không tìm thấy yêu cầu báo giá.')
const bad = (message) => new AppError(400, 'VALIDATION_ERROR', message)
const stale = () => new AppError(409, 'PLAN_STALE', 'Báo giá đã thay đổi hoặc hết hạn hoàn thành.')
const calendarDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const publicBid = (bid) => ({
  id: bid.id,
  quantity: bid.quantityOffered,
  unitPrice: bid.unitPrice.toFixed(2),
  completionAt: bid.completionAt,
  notes: bid.note,
  status: bid.status,
})

function adminOnly(req, res, next) {
  res.set('Cache-Control', 'private, no-store')
  if (!req.user) throw new AppError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập.')
  if (req.user.role !== 'ADMIN')
    throw new AppError(403, 'FORBIDDEN', 'Chức năng dành cho ban quản lý.')
  next()
}

function bidWindow(rfq) {
  if (
    !['SENT', 'BIDDING'].includes(rfq.status) ||
    !rfq.bidDeadline ||
    rfq.bidDeadline <= new Date()
  )
    throw transition()
}

function validFinish(date, rfq, now) {
  const due = rfq.dueAt ?? rfq.requiredBy
  return date && due && date > now && date <= due
}

async function openPlan(tx, rfq) {
  if (
    rfq.status !== 'BIDDING' ||
    (await tx.allocationPlan.findFirst({
      where: { rfqId: rfq.id, status: 'PENDING_BUYER' },
      select: { id: true },
    }))
  )
    throw transition()
}

const json = (res, data) => res.json({ data })

export function rfqWorkflowRoutes(db, requireArtisan) {
  const router = Router()
  const params = validate(byId, 'params')
  const repo = buyerRepository(db)
  const atomic = (id, work) =>
    db.$transaction(async (tx) => {
      const rfq = await buyerRepository(tx).lockWorkflow(id)
      return work(tx, rfq)
    })
  const adminRfq = async (id) => {
    const rfq = await db.rfq.findFirst({
      where: { id, status: { not: 'DRAFT' } },
      include: {
        bids: { include: { workshop: { select: { id: true, name: true, slug: true } } } },
        invitations: { select: { workshopId: true, status: true } },
        plans: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          include: { items: true },
        },
      },
    })
    if (!rfq) throw missing()
    return rfq
  }
  router.get('/artisan/rfq-intake', requireArtisan, async (req, res) => {
    const id = await approvedWorkshop(db, req.user.id)
    const workshop = await db.workshop.findUniqueOrThrow({
      where: { id },
      include: { rfqIntake: true },
    })
    json(res, workshop.rfqIntake ?? { accepting: workshop.acceptsOrders, maxQuantity: null })
  })
  router.put('/artisan/rfq-intake', requireArtisan, validate(intake), async (req, res) => {
    const data = await db.$transaction(async (tx) => {
      const workshopId = await approvedWorkshop(tx, req.user.id, true)
      return tx.workshopIntake.upsert({
        where: { workshopId },
        create: { workshopId, ...req.validated.body },
        update: req.validated.body,
      })
    })
    json(res, data)
  })
  router.get('/artisan/rfqs/:id/bid', requireArtisan, params, async (req, res) => {
    const workshopId = await approvedWorkshop(db, req.user.id)
    const key = { rfqId: req.params.id, workshopId }
    const invitation = await db.rfqInvitation.findUnique({ where: { rfqId_workshopId: key } })
    if (!invitation) throw missing()
    const bid = await db.bid.findUnique({ where: { rfqId_workshopId: key } })
    json(res, bid ? { ...publicBid(bid), locked: Boolean(bid.lockedAt) } : { locked: false })
  })
  router.put('/artisan/rfqs/:id/bid', requireArtisan, params, validate(quote), async (req, res) => {
    const bid = await atomic(req.params.id, async (tx, rfq) => {
      const workshopId = await approvedWorkshop(tx, req.user.id, true)
      const invitation = await tx.rfqInvitation.findUnique({
        where: { rfqId_workshopId: { rfqId: rfq.id, workshopId } },
      })
      if (!invitation) throw missing()
      if (rfq.status !== 'BIDDING') throw transition()
      bidWindow(rfq)
      const previous = await tx.bid.findUnique({
        where: { rfqId_workshopId: { rfqId: rfq.id, workshopId } },
      })
      if (
        previous?.lockedAt ||
        (await tx.allocationPlan.findFirst({
          where: { rfqId: rfq.id, status: 'PENDING_BUYER' },
          select: { id: true },
        }))
      )
        throw transition()
      const cap = await tx.workshopIntake.findUnique({ where: { workshopId } })
      const input = req.validated.body
      const completionAt = new Date(input.completionAt)
      const now = new Date()
      if (
        input.quantity > Math.min(rfq.quantity, cap?.maxQuantity ?? rfq.quantity) ||
        !new Prisma.Decimal(input.unitPrice).gt(0) ||
        !validFinish(completionAt, rfq, now)
      ) {
        throw bad('Kiểm tra số lượng cam kết, đơn giá và hạn hoàn thành.')
      }
      const value = {
        quantityOffered: input.quantity,
        unitPrice: input.unitPrice,
        completionAt,
        leadTimeDays: Math.max(1, Math.ceil((+completionAt - +now) / day)),
        note: input.notes,
      }
      const saved = await tx.bid.upsert({
        where: { rfqId_workshopId: { rfqId: rfq.id, workshopId } },
        create: { rfqId: rfq.id, workshopId, ...value },
        update: value,
      })
      await tx.rfqInvitation.update({
        where: { id: invitation.id },
        data: { status: 'BID_SUBMITTED' },
      })
      return saved
    })
    json(res, publicBid(bid))
  })

  router.get('/admin/rfqs', adminOnly, validate(query, 'query'), async (req, res) => {
    const { page, limit, status } = req.validated.query
    const where = { status: status ?? { not: 'DRAFT' } }
    const [data, total] = await db.$transaction(
      [
        db.rfq.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, code: true, title: true, status: true, quantity: true },
        }),
        db.rfq.count({ where }),
      ],
      { isolationLevel: 'RepeatableRead' },
    )
    res.json({
      data,
      meta: { page, limit, pageSize: limit, total, totalPages: Math.ceil(total / limit) },
    })
  })
  router.get('/admin/rfqs/:id', adminOnly, params, async (req, res) => {
    const rfq = await adminRfq(req.params.id)
    json(res, {
      ...rfq,
      bids: rfq.bids.map((bid) => ({ ...publicBid(bid), workshop: bid.workshop })),
    })
  })
  router.get('/admin/rfqs/:id/matches', adminOnly, params, async (req, res) => {
    const rfq = await adminRfq(req.params.id)
    json(res, req.query.manual === '1' ? await repo.candidates() : await matchWorkshops(repo, rfq))
  })
  router.post(
    '/admin/rfqs/:id/invitations',
    adminOnly,
    params,
    validate(workshopIds),
    async (req, res) => {
      const result = await atomic(req.params.id, async (tx, rfq) => {
        if (rfq.status === 'DRAFT') throw missing()
        bidWindow(rfq)
        if (rfq.status === 'BIDDING') await openPlan(tx, rfq)
        const ids = req.validated.body.workshopIds
        const eligible = new Set((await buyerRepository(tx).candidates()).map(({ id }) => id))
        if (ids.some((id) => !eligible.has(id)))
          throw bad('Chỉ mời xưởng đã duyệt và đang nhận RFQ.')
        const invited = await tx.rfqInvitation.createMany({
          data: ids.map((workshopId) => ({ rfqId: rfq.id, workshopId, invitedById: req.user.id })),
          skipDuplicates: true,
        })
        if (rfq.status === 'SENT')
          await tx.rfq.update({ where: { id: rfq.id }, data: { status: 'BIDDING' } })
        return { invited: invited.count }
      })
      json(res, result)
    },
  )
  router.put('/admin/rfqs/:id/plan', adminOnly, params, validate(allocations), async (req, res) => {
    const saved = await atomic(req.params.id, async (tx, rfq) => {
      await openPlan(tx, rfq)
      const rows = req.validated.body.allocations
      if (rows.reduce((sum, row) => sum + row.quantity, 0) !== rfq.quantity)
        throw bad('Tổng phân bổ phải đúng số lượng RFQ.')
      const bids = await tx.bid.findMany({
        where: {
          rfqId: rfq.id,
          status: 'SUBMITTED',
          id: { in: rows.map((row) => row.bidId) },
          workshop: { status: 'APPROVED', owner: { status: 'ACTIVE' } },
        },
      })
      const byId = new Map(bids.map((bid) => [bid.id, bid]))
      const now = new Date()
      let totalAmount = new Prisma.Decimal(0)
      const items = rows.map(({ bidId, quantity }) => {
        const bid = byId.get(bidId)
        if (!bid || quantity > bid.quantityOffered || !validFinish(bid.completionAt, rfq, now))
          throw bad('Kiểm tra báo giá, số lượng và hạn hoàn thành.')
        const lineTotal = bid.unitPrice.mul(quantity)
        totalAmount = totalAmount.add(lineTotal)
        return {
          bidId,
          quantity,
          unitPrice: bid.unitPrice,
          workshopId: bid.workshopId,
          lineTotal,
          completionAt: bid.completionAt,
          dueDate: new Date(calendarDay.format(bid.completionAt)),
        }
      })
      if (totalAmount.gt('9999999999.99')) throw bad('Tổng phương án vượt giới hạn lưu trữ.')
      const draft = await tx.allocationPlan.findFirst({
        where: { rfqId: rfq.id, status: 'DRAFT' },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      })
      const data = { totalAmount, totalQuantity: rfq.quantity, createdById: req.user.id }
      if (draft) {
        await tx.allocationPlanItem.deleteMany({ where: { planId: draft.id } })
        return tx.allocationPlan.update({
          where: { id: draft.id },
          data: { ...data, items: { create: items } },
          include: { items: true },
        })
      }
      return tx.allocationPlan.create({
        data: { ...data, rfqId: rfq.id, items: { create: items } },
        include: { items: true },
      })
    })
    json(res, saved)
  })
  router.post('/admin/rfqs/:id/offer', adminOnly, params, validate(offer), async (req, res) => {
    const result = await atomic(req.params.id, async (tx, rfq) => {
      const plan = await tx.allocationPlan.findFirst({
        where: { id: req.validated.body.planId, rfqId: rfq.id },
        include: {
          items: {
            include: {
              bid: {
                include: {
                  workshop: { select: { status: true, owner: { select: { status: true } } } },
                },
              },
            },
          },
        },
      })
      if (!plan) throw stale()
      if (plan.status === 'PENDING_BUYER') return plan
      await openPlan(tx, rfq)
      if (plan.status !== 'DRAFT' || !plan.items.length) throw transition()
      const now = new Date()
      for (const item of plan.items) {
        const bid = item.bid
        if (
          bid.rfqId !== rfq.id ||
          bid.status !== 'SUBMITTED' ||
          bid.lockedAt ||
          bid.workshop.status !== 'APPROVED' ||
          bid.workshop.owner.status !== 'ACTIVE' ||
          item.quantity > bid.quantityOffered ||
          !item.unitPrice.equals(bid.unitPrice) ||
          +item.completionAt !== +bid.completionAt ||
          !validFinish(item.completionAt, rfq, now)
        )
          throw stale()
      }
      await tx.bid.updateMany({
        where: { id: { in: plan.items.map((item) => item.bidId) } },
        data: { lockedAt: now },
      })
      return tx.allocationPlan.update({
        where: { id: plan.id },
        data: { status: 'PENDING_BUYER', sentAt: now },
      })
    })
    json(res, result)
  })
  return router
}
