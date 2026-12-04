import { Router } from 'express'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'
import { bidFields, withLineTotal } from '../bids/bids.repository.js'
import { listQuery } from '../buyer/buyer.schema.js'
import { approvedWorkshop } from '../workshops/approved-workshop.js'
import { byId } from '../workshops/workshops.schema.js'

const query = listQuery(['INVITED', 'VIEWED', 'BID_SUBMITTED'])
const fields = {
  id: true,
  status: true,
  viewedAt: true,
  createdAt: true,
  rfq: {
    select: {
      id: true,
      code: true,
      title: true,
      description: true,
      status: true,
      quantity: true,
      unit: true,
      bidDeadline: true,
      requiredBy: true,
      dueAt: true,
      category: { select: { name: true } },
    },
  },
}

// Chi tiết lời mời kèm báo giá của chính xưởng (hoặc null) để form báo giá điền sẵn dữ liệu cũ.
async function readInvitation(db, where) {
  const invitation = await db.rfqInvitation.findFirst({ where, select: fields })
  if (!invitation) throw new AppError(404, 'INVITATION_NOT_FOUND', 'Không tìm thấy lời mời.')
  const bid = await db.bid.findUnique({
    where: { rfqId_workshopId: { rfqId: invitation.rfq.id, workshopId: where.workshopId } },
    select: bidFields,
  })
  return { ...invitation, bid: bid && withLineTotal(bid) }
}

export function invitationRoutes(db, requireArtisan) {
  const router = Router()
  router.use('/invitations', requireArtisan, (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })
  router.get('/invitations', validate(query, 'query'), async (req, res) => {
    const workshopId = await approvedWorkshop(db, req.user.id)
    const { status, page, limit } = req.validated.query
    const where = { workshopId, status, workshop: { status: 'APPROVED' } }
    const [data, total] = await db.$transaction(
      async (tx) => {
        const data = await tx.rfqInvitation.findMany({
          where,
          select: fields,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
        })
        return [data, await tx.rfqInvitation.count({ where })]
      },
      { isolationLevel: 'RepeatableRead' },
    )
    res.json({ data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  })
  router.get('/invitations/:id', validate(byId, 'params'), async (req, res) => {
    const workshopId = await approvedWorkshop(db, req.user.id)
    const data = await readInvitation(db, {
      workshopId,
      id: req.params.id,
      workshop: { status: 'APPROVED' },
    })
    res.json({ data })
  })
  router.patch(
    '/invitations/:id/view',
    validate(byId, 'params'),
    validate(z.strictObject({})),
    async (req, res) => {
      const data = await db.$transaction(async (tx) => {
        const workshopId = await approvedWorkshop(tx, req.user.id, true)
        const where = { workshopId, id: req.params.id }
        await tx.rfqInvitation.updateMany({
          where: { ...where, status: 'INVITED' },
          data: { status: 'VIEWED', viewedAt: new Date() },
        })
        return readInvitation(tx, where)
      })
      res.json({ data })
    },
  )
  return router
}
