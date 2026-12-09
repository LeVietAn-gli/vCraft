import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { bidRepository } from '../bids/bids.repository.js'
import { requireAdmin } from '../auth/auth.js'
import { AppError, validate } from '../../errors.js'
import { approvedWorkshop } from '../workshops/approved-workshop.js'
import { byId } from '../workshops/workshops.schema.js'
import { buyerRepository } from './buyer.repository.js'
import { listQuery } from './buyer.schema.js'
import { activeRfqStatuses, matchWorkshops, transition } from './rfq.service.js'

const quantity = z.number().int().min(1).max(1000000)
const quote = z.strictObject({
  quantity,
  unitPrice: z.string().regex(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/),
  completionAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(2000).default(''),
})
const intake = z.strictObject({ accepting: z.boolean(), maxQuantity: quantity.nullable() })
const distinct = (values) => new Set(values).size === values.length
// Duplicate bids are reported per row by the save handler (DUPLICATE_BID).
const allocations = z.strictObject({
  allocations: z
    .array(z.strictObject({ bidId: z.uuid(), quantity }))
    .min(1)
    .max(100),
})
const workshopIds = z.strictObject({
  workshopIds: z.array(z.uuid()).min(1).max(100).refine(distinct),
})
const offer = z.strictObject({ planId: z.uuid() })
// ACTIVE gộp các trạng thái đang xử lý, khớp với số RFQ trên dashboard Admin.
const query = listQuery([
  'ACTIVE',
  'SENT',
  'BIDDING',
  'ACCEPTED',
  'IN_PRODUCTION',
  'DELIVERED',
]).transform((q) => ({
  ...q,
  status: q.status === 'ACTIVE' ? { in: activeRfqStatuses } : q.status,
}))
const missing = () => new AppError(404, 'RFQ_NOT_FOUND', 'Không tìm thấy yêu cầu báo giá.')
const bad = (message) => new AppError(400, 'VALIDATION_ERROR', message)
const stale = () => new AppError(409, 'PLAN_STALE', 'Báo giá đã thay đổi hoặc hết hạn hoàn thành.')
const calendarDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const workshopRef = { select: { id: true, name: true, slug: true } }
const latestFirst = [{ createdAt: 'desc' }, { id: 'desc' }]
const money = (value) => value.toFixed(2)
const publicBid = (bid) => ({
  id: bid.id,
  quantity: bid.quantityOffered,
  unitPrice: typeof bid.unitPrice === 'string' ? bid.unitPrice : bid.unitPrice.toFixed(2),
  completionAt: bid.completionAt,
  notes: bid.note,
  status: bid.status,
})

function bidWindow(rfq) {
  if (
    !['SENT', 'BIDDING'].includes(rfq.status) ||
    !rfq.bidDeadline ||
    rfq.bidDeadline <= new Date()
  )
    throw transition()
}

const row = (index, name) => 'allocations.' + index + '.' + name

// Checks every allocation row so the admin UI can show each problem next to its row.
// Order follows 04-quotation_flow.md §5.1: duplicates, bid validity, commitment, then total.
function checkAllocations(rows, bids, rfq, now) {
  const seen = new Set()
  const duplicates = []
  rows.forEach(({ bidId }, index) => {
    if (seen.has(bidId))
      duplicates.push({ field: row(index, 'bidId'), message: 'Báo giá này đã có ở dòng khác.' })
    seen.add(bidId)
  })
  if (duplicates.length)
    throw new AppError(400, 'DUPLICATE_BID', 'Mỗi báo giá chỉ được phân bổ một lần.', duplicates)

  const invalid = []
  const exceeded = []
  rows.forEach(({ bidId, quantity }, index) => {
    const bid = bids.get(bidId)
    if (!bid)
      invalid.push({
        field: row(index, 'bidId'),
        message: 'Báo giá không thuộc yêu cầu này hoặc không còn hiệu lực.',
      })
    else if (!validFinish(bid.completionAt, rfq, now))
      invalid.push({
        field: row(index, 'bidId'),
        message: 'Hạn hoàn thành của báo giá không còn hợp lệ.',
      })
    else if (quantity > bid.quantityOffered)
      exceeded.push({
        field: row(index, 'quantity'),
        message: 'Vượt số lượng xưởng nhận làm (' + bid.quantityOffered + ').',
      })
  })
  if (invalid.length)
    throw new AppError(
      409,
      'BID_NOT_VALID_FOR_RFQ',
      'Có báo giá không dùng được cho phương án.',
      invalid,
    )
  if (exceeded.length)
    throw new AppError(
      400,
      'EXCEEDS_COMMITMENT',
      'Có xưởng được phân bổ vượt số lượng nhận làm.',
      exceeded,
    )

  const gap = rfq.quantity - rows.reduce((sum, { quantity }) => sum + quantity, 0)
  if (gap) {
    const message =
      (gap > 0 ? 'Còn thiếu ' + gap : 'Vượt ' + -gap) + ' ' + rfq.unit + ' so với số lượng RFQ.'
    throw new AppError(400, gap > 0 ? 'QUANTITY_SHORT' : 'QUANTITY_OVER', message, [
      { field: 'allocations', message },
    ])
  }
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
        buyer: { select: { fullName: true, email: true, phone: true } },
        category: { select: { id: true, name: true } },
        bids: {
          include: { workshop: workshopRef },
          orderBy: [{ unitPrice: 'asc' }, { id: 'asc' }],
        },
        invitations: {
          select: { workshopId: true, status: true, viewedAt: true, workshop: workshopRef },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
        plans: {
          orderBy: latestFirst,
          take: 1,
          include: { items: { include: { workshop: workshopRef }, orderBy: { id: 'asc' } } },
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
    const { quantity, unitPrice, completionAt, notes } = req.validated.body
    if (Number(unitPrice) <= 0) throw bad('Đơn giá phải lớn hơn 0.')
    const { bid } = await bidRepository(db).save(req.user.id, req.params.id, {
      quantityOffered: quantity,
      unitPrice,
      completionAt,
      note: notes || null,
    })
    json(res, publicBid(bid))
  })

  router.get('/admin/rfqs', requireAdmin, validate(query, 'query'), async (req, res) => {
    const { page, limit, status } = req.validated.query
    const where = { status: status ?? { not: 'DRAFT' } }
    const [data, total] = await db.$transaction(
      [
        db.rfq.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            code: true,
            title: true,
            status: true,
            quantity: true,
            unit: true,
            bidDeadline: true,
            dueAt: true,
            requiredBy: true,
            createdAt: true,
            buyer: { select: { fullName: true } },
            category: { select: { name: true } },
            _count: { select: { invitations: true, bids: true } },
            plans: { orderBy: latestFirst, take: 1, select: { id: true, status: true } },
          },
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
  router.get('/admin/rfqs/:id', requireAdmin, params, async (req, res) => {
    const rfq = await adminRfq(req.params.id)
    json(res, {
      ...rfq,
      budgetMax: rfq.budgetMax && money(rfq.budgetMax),
      bids: rfq.bids.map((bid) => ({
        ...publicBid(bid),
        leadTimeDays: bid.leadTimeDays,
        lockedAt: bid.lockedAt,
        lineTotal: money(bid.unitPrice.mul(bid.quantityOffered)),
        workshop: bid.workshop,
      })),
      plans: rfq.plans.map((plan) => ({
        ...plan,
        totalAmount: money(plan.totalAmount),
        items: plan.items.map((item) => ({
          ...item,
          unitPrice: money(item.unitPrice),
          lineTotal: money(item.lineTotal),
        })),
      })),
    })
  })
  router.get('/admin/rfqs/:id/matches', requireAdmin, params, async (req, res) => {
    const rfq = await adminRfq(req.params.id)
    json(res, req.query.manual === '1' ? await repo.candidates() : await matchWorkshops(repo, rfq))
  })
  router.post(
    '/admin/rfqs/:id/invitations',
    requireAdmin,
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
  router.put(
    '/admin/rfqs/:id/plan',
    requireAdmin,
    params,
    validate(allocations),
    async (req, res) => {
      const saved = await atomic(req.params.id, async (tx, rfq) => {
        await openPlan(tx, rfq)
        const rows = req.validated.body.allocations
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
        checkAllocations(rows, byId, rfq, now)
        let totalAmount = new Prisma.Decimal(0)
        const items = rows.map(({ bidId, quantity }) => {
          const bid = byId.get(bidId)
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
    },
  )
  router.post('/admin/rfqs/:id/offer', requireAdmin, params, validate(offer), async (req, res) => {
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
