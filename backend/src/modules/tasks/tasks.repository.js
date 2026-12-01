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
  updatedAt: true,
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
          const data = progressData(task, body)
          if (status !== 'IN_PRODUCTION') throw transition()

          const changed = await tx.productionTask.updateMany({
            where: { ...where, status: task.status },
            data,
          })
          if (changed.count !== 1) throw transition()

          if (data.status !== 'ASSIGNED') {
            await tx.rfq.updateMany({
              where: { id: rfqId, status: 'ACCEPTED' },
              data: { status: 'IN_PRODUCTION' },
            })
          }
          if (data.status === 'COMPLETED') {
            const remaining = await tx.productionTask.count({
              where: { orderId: target.orderId, status: { not: 'COMPLETED' } },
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
