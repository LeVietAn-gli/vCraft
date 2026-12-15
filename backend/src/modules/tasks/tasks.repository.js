import { AppError } from '../../errors.js'
import { transition } from '../buyer/rfq.service.js'
import { approvedWorkshop } from '../workshops/approved-workshop.js'

const taskFields = {
  id: true,
  status: true,
  quantity: true,
  completedQuantity: true,
  progressNote: true,
  dueDate: true,
  startedAt: true,
  completedAt: true,
  handedOverAt: true,
  updatedAt: true,
  batch: { select: { id: true, batchCode: true, name: true, status: true, isPublic: true } },
  order: {
    select: {
      code: true,
      status: true,
      rfq: { select: { title: true, description: true, unit: true } },
    },
  },
}
const missing = () => new AppError(404, 'TASK_NOT_FOUND', 'Không tìm thấy nhiệm vụ.')

function progressData(task, body) {
  if (task.status === 'COMPLETED')
    throw new AppError(409, 'TASK_COMPLETED', 'Nhiệm vụ đã bàn giao.')
  const status = body.status ?? task.status
  if (task.status === 'IN_PROGRESS' && status === 'ASSIGNED') throw transition()

  const requested = body.completedQuantity ?? task.completedQuantity
  if (requested > task.quantity)
    throw new AppError(400, 'VALIDATION_ERROR', 'Số lượng hoàn thành vượt số lượng được giao.')
  if (status === 'ASSIGNED' && requested > 0)
    throw new AppError(409, 'INVALID_TRANSITION', 'Bắt đầu nhiệm vụ trước khi ghi sản lượng.')

  const now = new Date()
  return {
    status,
    completedQuantity: status === 'COMPLETED' ? task.quantity : requested,
    progressNote: body.progressNote === '' ? null : body.progressNote,
    startedAt: status !== 'ASSIGNED' ? (task.startedAt ?? now) : undefined,
    completedAt: status === 'COMPLETED' ? now : undefined,
    handedOverAt: status === 'COMPLETED' ? now : undefined,
  }
}

function taskEvent(task, { event, completedQuantity, progressNote }) {
  if (task.handedOverAt) throw transition()
  const quantity = completedQuantity ?? task.completedQuantity
  if (quantity < task.completedQuantity || quantity > task.quantity)
    throw new AppError(400, 'VALIDATION_ERROR', 'Số lượng hoàn thành ngoài phạm vi được giao.')
  if (event === 'HAND_OVER') {
    if (task.status !== 'COMPLETED' || quantity !== task.quantity) throw transition()
    return { handedOverAt: new Date() }
  }
  if (task.status === 'COMPLETED' || (event === 'COMPLETE' && task.status !== 'IN_PROGRESS'))
    throw transition()
  if (event === 'COMPLETE' && quantity !== task.quantity)
    throw new AppError(400, 'VALIDATION_ERROR', 'Cần hoàn thành đủ số lượng được giao.')
  const now = new Date()
  return {
    status: event === 'COMPLETE' ? 'COMPLETED' : 'IN_PROGRESS',
    progressNote: progressNote === '' ? null : progressNote,
    completedQuantity: quantity,
    startedAt: task.startedAt ?? now,
    completedAt: event === 'COMPLETE' ? now : undefined,
  }
}

export function taskRepository(db) {
  return {
    async list(ownerId, { page, limit, status }) {
      const workshopId = await approvedWorkshop(db, ownerId)
      const where = { workshopId, status, workshop: { status: 'APPROVED' } }
      const [data, total] = await db.$transaction(
        [
          db.productionTask.findMany({
            where,
            select: taskFields,
            orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * limit,
            take: limit,
          }),
          db.productionTask.count({ where }),
        ],
        { isolationLevel: 'RepeatableRead' },
      )
      return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } }
    },
    async detail(ownerId, id) {
      const workshopId = await approvedWorkshop(db, ownerId)
      const task = await db.productionTask.findFirst({
        where: { id, workshopId, workshop: { status: 'APPROVED' } },
        select: taskFields,
      })
      if (!task) throw missing()
      return task
    },
    linkBatch(ownerId, id, { batchId, expectedBatchId }) {
      return db.$transaction(
        async (tx) => {
          // Cùng thứ tự khóa với cập nhật tiến độ và quản lý lô.
          const workshopId = await approvedWorkshop(tx, ownerId, true)
          const where = { id, workshopId }
          const target = await tx.productionTask.findFirst({ where, select: { orderId: true } })
          if (!target) throw missing()
          const [order] =
            await tx.$queryRaw`SELECT status FROM "Order" WHERE id = ${target.orderId}::uuid FOR UPDATE`
          const task = await tx.productionTask.findFirst({ where })
          if (!task) throw missing()
          // Request lặp lại sau khi mất kết nối không ghi thêm hoặc đổi tiến độ.
          if (task.batchId === batchId)
            return tx.productionTask.findUniqueOrThrow({ where: { id }, select: taskFields })
          if (task.handedOverAt || order?.status !== 'IN_PRODUCTION')
            throw new AppError(
              409,
              'TASK_BATCH_LOCKED',
              'Không thể đổi lô sau khi bàn giao nhiệm vụ.',
            )
          if (task.batchId !== expectedBatchId)
            throw new AppError(
              409,
              'TASK_BATCH_CHANGED',
              'Lô đã được thay đổi. Hãy tải lại nhiệm vụ.',
            )
          if (batchId) {
            const batch = await tx.productionBatch.findFirst({
              where: { id: batchId, workshopId },
              select: { status: true },
            })
            if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Không tìm thấy lô của xưởng.')
            if (batch.status === 'CANCELLED')
              throw new AppError(409, 'BATCH_CANCELLED', 'Không thể gắn lô đã hủy vào nhiệm vụ.')
          }
          await tx.productionTask.update({ where: { id }, data: { batchId } })
          return tx.productionTask.findUniqueOrThrow({ where: { id }, select: taskFields })
        },
        { isolationLevel: 'ReadCommitted' },
      )
    },
    update(ownerId, id, body) {
      return db.$transaction(
        async (tx) => {
          const workshopId = await approvedWorkshop(tx, ownerId, true)
          const where = { id, workshopId }
          const target = await tx.productionTask.findFirst({ where, select: { orderId: true } })
          if (!target) throw missing()

          // Serialize updates from different workshops before counting remaining tasks.
          const [{ status, rfqId } = {}] =
            await tx.$queryRaw`SELECT status, "rfqId" FROM "Order" WHERE id = ${target.orderId}::uuid FOR UPDATE`
          const task = await tx.productionTask.findFirst({
            where: { ...where, orderId: target.orderId },
          })
          if (!task) throw missing()
          const data = body.event ? taskEvent(task, body) : progressData(task, body)
          if (status !== 'IN_PRODUCTION') throw transition()

          const changed = await tx.productionTask.updateMany({
            where: { ...where, status: task.status },
            data,
          })
          if (changed.count !== 1) throw transition()

          if (data.status && data.status !== 'ASSIGNED') {
            await tx.rfq.updateMany({
              where: { id: rfqId, status: 'ACCEPTED' },
              data: { status: 'IN_PRODUCTION' },
            })
          }
          if (data.handedOverAt) {
            const remaining = await tx.productionTask.count({
              where: { orderId: target.orderId, handedOverAt: null },
            })
            if (!remaining) {
              await tx.order.update({
                where: { id: target.orderId },
                data: { status: 'READY' },
              })
            }
          }
          return tx.productionTask.findUniqueOrThrow({ where: { id }, select: taskFields })
        },
        { isolationLevel: 'ReadCommitted' },
      )
    },
  }
}
