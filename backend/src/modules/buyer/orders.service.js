import { AppError } from '../../errors.js'
import { transition } from './rfq.service.js'
import { deliveryDeadline, storedDay, vietnamDay } from './buyer.dates.js'

function checkRfq(plan, rfqId) {
  if (rfqId && plan.rfqId !== rfqId)
    throw new AppError(404, 'PLAN_NOT_FOUND', 'Không tìm thấy phương án.')
}
function pending(plan) {
  if (plan.status === 'DRAFT') throw new AppError(409, 'PLAN_NOT_SENT', 'Phương án chưa được gửi.')
  if (plan.status === 'REJECTED')
    throw new AppError(409, 'PLAN_REJECTED', 'Phương án đã bị từ chối.')
  if (plan.status !== 'PENDING_BUYER') throw transition()
  if (plan.rfq.status !== 'BIDDING')
    throw new AppError(409, 'RFQ_NOT_BIDDING', 'Yêu cầu không ở giai đoạn báo giá.')
}
function allocationIssue(plan) {
  let quantity = 0
  let amount = plan.totalAmount.mul(0)
  for (const item of plan.items) {
    const bid = item.bid
    if (
      bid.rfqId !== plan.rfqId ||
      bid.workshopId !== item.workshopId ||
      bid.status !== 'SUBMITTED' ||
      !bid.lockedAt ||
      item.quantity <= 0 ||
      item.quantity > bid.quantityOffered ||
      !item.unitPrice.equals(bid.unitPrice) ||
      !item.lineTotal.equals(item.unitPrice.mul(item.quantity))
    )
      return 'Báo giá và phương án không còn khớp.'
    quantity += item.quantity
    amount = amount.add(item.lineTotal)
  }
  if (
    !quantity ||
    quantity !== plan.rfq.quantity ||
    quantity !== plan.totalQuantity ||
    !amount.equals(plan.totalAmount)
  )
    return 'Tổng phân bổ không khớp với yêu cầu.'
  return null
}
export function planIssue(plan, eligibleWorkshops, now = new Date()) {
  const issue = allocationIssue(plan)
  if (issue) return issue
  if (eligibleWorkshops !== plan.items.length) return 'Có xưởng không còn đủ điều kiện nhận đơn.'
  const due = deliveryDeadline(plan.rfq)
  if (
    !due ||
    due <= now ||
    plan.items.some(({ completionAt, dueDate, bid }) => {
      if (completionAt || bid.completionAt)
        return (
          !completionAt ||
          +completionAt !== +bid.completionAt ||
          completionAt <= now ||
          completionAt > due ||
          storedDay(dueDate) !== vietnamDay(completionAt)
        )
      // Legacy rows store a calendar commitment without an exact completion time.
      const day = storedDay(dueDate)
      return day < vietnamDay(now) || day > vietnamDay(due)
    })
  )
    return 'Hạn hoàn thành trong phương án không còn hợp lệ.'
  return null
}
export async function acceptInTransaction(tx, buyerId, id, rfqId) {
  const plan = await tx.lockPlan(buyerId, id)
  checkRfq(plan, rfqId)
  if (plan.status === 'ACCEPTED')
    return { order: await tx.orderForPlan(id), alreadyProcessed: true }
  pending(plan)
  const issue = planIssue(plan, await tx.lockEligibleWorkshops(plan.id))
  if (issue) throw new AppError(409, 'PLAN_STALE', issue)
  const rfq = await tx.setRfqStatus(plan.rfqId, buyerId, 'BIDDING', 'ACCEPTED')
  if (rfq.count !== 1) throw transition()
  await tx.decidePlan(id, { status: 'ACCEPTED' })
  const order = await tx.createOrder(plan, buyerId)
  await tx.createTasks(order.id, plan.items)
  const chosen = plan.items.map((item) => item.bidId),
    lockedAt = new Date()
  await tx.updateBids(plan.rfqId, { in: chosen }, { status: 'ACCEPTED', lockedAt })
  await tx.updateBids(plan.rfqId, { notIn: chosen }, { status: 'REJECTED', lockedAt })
  return { order, alreadyProcessed: false }
}
const progressOf = (tasks) =>
  tasks.reduce(
    (sum, t) => ({
      quantity: sum.quantity + t.quantity,
      completedQuantity: sum.completedQuantity + t.completedQuantity,
    }),
    { quantity: 0, completedQuantity: 0 },
  )
const soonMs = 3 * 24 * 60 * 60 * 1000
export function handoverProgress(tasks) {
  return tasks.reduce(
    (sum, task) => ({
      quantity: sum.quantity + task.quantity,
      completedQuantity: sum.completedQuantity + (task.handedOverAt ? task.quantity : 0),
    }),
    { quantity: 0, completedQuantity: 0 },
  )
}
function buyerOrderDetail(order, now = new Date()) {
  const due = deliveryDeadline(order.rfq)
  const production = orderProgress(order)
  const handover = handoverProgress(order.tasks)
  return {
    ...production,
    handoverProgress: handover,
    canReceive:
      order.status === 'READY' &&
      handover.quantity > 0 &&
      handover.completedQuantity === handover.quantity,
    deliveryWarning:
      !due || order.receivedAt
        ? null
        : due <= now
          ? 'OVERDUE'
          : due - now <= soonMs
            ? 'DUE_SOON'
            : null,
    tasks: production.tasks.map(({ planItem, ...task }) => {
      const completionAt = planItem.completionAt
      const productionDue = completionAt ?? deliveryDeadline({ requiredBy: task.dueDate })
      return {
        ...task,
        completionAt,
        lineTotal: task.unitPrice.mul(task.quantity),
        productionOverdue: !task.completedAt && task.status !== 'COMPLETED' && now > productionDue,
        handoverTiming:
          task.handedOverAt && due ? (task.handedOverAt > due ? 'LATE' : 'ON_TIME') : null,
      }
    }),
  }
}
function orderProgress(order) {
  const tasks = order.tasks.map(({ batch, ...task }) => ({
    ...task,
    batchCode: batch?.isPublic && batch.workshop.status === 'APPROVED' ? batch.batchCode : null,
  }))
  return { ...order, tasks, progress: progressOf(tasks) }
}
// dueDate là cột DATE nên so theo ngày; xưởng đã bàn giao thì không còn trễ.
const isOverdue = (task, today = new Date().toISOString().slice(0, 10)) =>
  !task.handedOverAt && task.dueDate.toISOString().slice(0, 10) < today
function adminSummary(order) {
  return {
    ...order,
    progress: progressOf(order.tasks),
    overdue: order.tasks.some((t) => isOverdue(t)),
  }
}
// Admin thấy mã lô kể cả khi lô chưa công khai; batchPublic quyết định có link truy xuất không.
function adminDetail(order) {
  const tasks = order.tasks.map(({ batch, ...task }) => ({
    ...task,
    lineTotal: task.unitPrice.mul(task.quantity),
    overdue: isOverdue(task),
    batchCode: batch?.batchCode ?? null,
    batchPublic: Boolean(batch?.isPublic && batch.workshop.status === 'APPROVED'),
  }))
  return {
    ...order,
    tasks,
    progress: progressOf(tasks),
    overdue: tasks.some((t) => t.overdue),
  }
}
export function ordersService(repo) {
  return {
    list: repo.listOrders,
    async detail(buyerId, id) {
      const order = await repo.ownedOrder(buyerId, id, true)
      return orderProgress(order)
    },
    async buyerDetail(buyerId, id) {
      return buyerOrderDetail(await repo.buyerOrder(buyerId, id))
    },
    async listAdmin(query) {
      const { data, meta } = await repo.listAdminOrders(query)
      return { data: data.map(adminSummary), meta }
    },
    async detailAdmin(id) {
      return adminDetail(await repo.adminOrder(id))
    },
    async accept(buyerId, id, rfqId) {
      try {
        return await repo.transaction((tx) => acceptInTransaction(tx, buyerId, id, rfqId))
      } catch (e) {
        if (e.code === 'P2002')
          throw new AppError(
            409,
            'ORDER_ALREADY_EXISTS',
            'Phương án đã có đơn hàng hoặc trùng phân công.',
          )
        throw e
      }
    },
    reject(buyerId, id, reason, rfqId) {
      return repo.transaction(async (tx) => {
        const plan = await tx.lockPlan(buyerId, id)
        checkRfq(plan, rfqId)
        pending(plan)
        await tx.updateBids(plan.rfqId, { in: plan.items.map((i) => i.bidId) }, { lockedAt: null })
        return tx.decidePlan(id, { status: 'REJECTED', rejectReason: reason || null })
      })
    },
    receive(buyerId, id) {
      return repo.transaction(async (tx) => {
        const order = await tx.ownedOrder(buyerId, id)
        if ((await tx.receive(id, buyerId)).count !== 1) {
          const current = await tx.ownedOrder(buyerId, id)
          if (current.status === 'DELIVERED') return current
          throw transition()
        }
        if ((await tx.setRfqStatus(order.rfqId, buyerId, 'IN_PRODUCTION', 'DELIVERED')).count !== 1)
          throw transition()
        return tx.ownedOrder(buyerId, id)
      })
    },
  }
}
