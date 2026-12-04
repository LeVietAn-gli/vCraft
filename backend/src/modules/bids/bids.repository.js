import { z } from 'zod'
import { AppError } from '../../errors.js'
import { approvedWorkshop } from '../workshops/approved-workshop.js'

export const bidFields = {
  id: true,
  rfqId: true,
  status: true,
  quantityOffered: true,
  unitPrice: true,
  leadTimeDays: true,
  completionAt: true,
  note: true,
  lockedAt: true,
  createdAt: true,
  updatedAt: true,
}
const rfqMissing = () => new AppError(404, 'RFQ_NOT_FOUND', 'Không tìm thấy yêu cầu báo giá.')

export const withLineTotal = (bid) => ({
  ...bid,
  unitPrice: bid.unitPrice.toFixed(2),
  lineTotal: bid.unitPrice.mul(bid.quantityOffered).toFixed(2),
})

export function bidRepository(db) {
  return {
    save(ownerId, rfqId, body) {
      return db.$transaction(async (tx) => {
        const workshopId = await approvedWorkshop(tx, ownerId)
        // RFQ and plan writes use this same lock before touching bids.
        await tx.$queryRaw`SELECT id FROM "Rfq" WHERE id = ${rfqId}::uuid FOR UPDATE`
        // Khóa lời mời chứng minh xưởng đã được mời và tuần tự hóa các lần gửi báo giá của chính nó,
        // vì vậy nhấp đúp vào báo giá đầu tiên không thể vi phạm ràng buộc duy nhất.
        const [invitation] = await tx.$queryRaw`SELECT "id" FROM "RfqInvitation"
          WHERE "rfqId" = ${rfqId}::uuid AND "workshopId" = ${workshopId}::uuid FOR UPDATE`
        if (!invitation) throw rfqMissing()
        const rfq = await tx.rfq.findUniqueOrThrow({
          where: { id: rfqId },
          select: {
            status: true,
            bidDeadline: true,
            quantity: true,
            dueAt: true,
            requiredBy: true,
          },
        })
        if (!['SENT', 'BIDDING'].includes(rfq.status))
          throw new AppError(409, 'RFQ_NOT_OPEN', 'Yêu cầu báo giá đã ngừng nhận báo giá.')
        const now = new Date()
        if (!rfq.bidDeadline || rfq.bidDeadline <= now)
          throw new AppError(409, 'BID_DEADLINE_PASSED', 'Đã quá hạn gửi báo giá.')
        const intake = await tx.workshopIntake.findUnique({ where: { workshopId } })
        const maxQuantity = Math.min(rfq.quantity, intake?.maxQuantity ?? rfq.quantity)
        if (body.quantityOffered > maxQuantity)
          throw new z.ZodError([
            {
              code: 'custom',
              path: ['quantityOffered'],
              message: 'Số lượng nhận làm không được vượt ' + maxQuantity + '.',
            },
          ])

        const completionAt = body.completionAt ? new Date(body.completionAt) : undefined
        const due = rfq.dueAt ?? rfq.requiredBy
        if (completionAt && (!due || completionAt <= now || completionAt > due))
          throw new z.ZodError([
            {
              code: 'custom',
              path: ['completionAt'],
              message: 'Hạn hoàn thành phải ở tương lai và không vượt hạn giao RFQ.',
            },
          ])

        const where = { rfqId_workshopId: { rfqId, workshopId } }
        const existing = await tx.bid.findUnique({
          where,
          select: { id: true, lockedAt: true, completionAt: true },
        })
        const pending = await tx.allocationPlan.findFirst({
          where: { rfqId, status: 'PENDING_BUYER' },
          select: { id: true },
        })
        if (existing?.lockedAt || pending)
          throw new AppError(
            409,
            'BID_LOCKED',
            'Phương án đã gửi cho người mua nên không thể sửa báo giá.',
          )
        const data = {
          ...body,
          completionAt: completionAt ?? existing?.completionAt,
          leadTimeDays: completionAt
            ? Math.max(1, Math.ceil((completionAt - now) / 86400000))
            : body.leadTimeDays,
        }
        if (existing) {
          // Một báo giá được bao gồm trong một phương án đã gửi cho người mua sẽ bị khóa cho đến khi phương án bị từ chối.
          const { count } = await tx.bid.updateMany({
            where: { id: existing.id, lockedAt: null },
            data,
          })
          if (!count)
            throw new AppError(
              409,
              'BID_LOCKED',
              'Báo giá đang nằm trong phương án đã gửi cho người mua nên không sửa được.',
            )
        } else {
          await tx.bid.create({ data: { ...data, rfqId, workshopId } })
        }
        await tx.rfqInvitation.update({
          where: { id: invitation.id },
          data: { status: 'BID_SUBMITTED' },
        })
        await tx.rfq.updateMany({
          where: { id: rfqId, status: 'SENT' },
          data: { status: 'BIDDING' },
        })
        const bid = await tx.bid.findUniqueOrThrow({ where, select: bidFields })
        return { created: !existing, bid: withLineTotal(bid) }
      })
    },
  }
}
