import { storedDay, vietnamDay } from './buyer.dates.js'
import { handoverProgress } from './orders.service.js'

const rfqInfo = { id: true, title: true, code: true, status: true, bidDeadline: true }
const orderInfo = {
  id: true,
  code: true,
  status: true,
  rfq: { select: { title: true, unit: true, dueAt: true, requiredBy: true } },
}
const recent = [{ createdAt: 'desc' }, { id: 'desc' }]
const openRfqs = ['SENT', 'BIDDING']
const counts = (rows) => Object.fromEntries(rows.map(({ status, _count }) => [status, _count._all]))
const windowEnd = (now) => new Date(+now + 3 * 86400000)

function upcomingWhere(now) {
  const end = windowEnd(now)
  return {
    bidDeadline: { gt: now, lte: end },
    orderDue: {
      OR: [
        { dueAt: { gt: now, lte: end } },
        {
          dueAt: null,
          requiredBy: {
            gte: new Date(vietnamDay(now)),
            lte: new Date(vietnamDay(end)),
          },
        },
      ],
    },
  }
}
const withOrderDate = (order) => ({
  ...order,
  rfq: { ...order.rfq, requiredBy: order.rfq.requiredBy ? storedDay(order.rfq.requiredBy) : null },
})

export function buyerHome(db) {
  async function upcoming(buyerId, now) {
    const due = upcomingWhere(now)
    return Promise.all([
      db.rfq.findMany({
        where: { buyerId, status: { in: openRfqs }, bidDeadline: due.bidDeadline },
        select: rfqInfo,
        orderBy: [{ bidDeadline: 'asc' }, { id: 'asc' }],
        take: 6,
      }),
      db.order.findMany({
        where: { buyerId, status: { not: 'DELIVERED' }, rfq: due.orderDue },
        select: orderInfo,
        orderBy: [{ rfq: { requiredBy: 'asc' } }, { rfq: { dueAt: 'asc' } }, { id: 'asc' }],
        take: 6,
      }),
    ])
  }
  return {
    async dashboard(buyerId) {
      const [
        rfqRows,
        orderRows,
        pendingPlans,
        recentRfqs,
        drafts,
        activeOrders,
        [dueRfqs, dueOrders],
        readyOrders,
      ] = await Promise.all([
        db.rfq.groupBy({ by: ['status'], where: { buyerId }, _count: { _all: true } }),
        db.order.groupBy({ by: ['status'], where: { buyerId }, _count: { _all: true } }),
        db.allocationPlan.findMany({
          where: { status: 'PENDING_BUYER', rfq: { buyerId, status: 'BIDDING' } },
          select: { rfq: { select: rfqInfo } },
          orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
          take: 6,
        }),
        db.rfq.findMany({ where: { buyerId }, select: rfqInfo, orderBy: recent, take: 6 }),
        db.rfq.findMany({
          where: { buyerId, status: 'DRAFT' },
          select: rfqInfo,
          orderBy: recent,
          take: 6,
        }),
        db.order.findMany({
          where: { buyerId, status: { not: 'DELIVERED' } },
          select: {
            ...orderInfo,
            tasks: { select: { quantity: true, completedQuantity: true, handedOverAt: true } },
          },
          orderBy: recent,
          take: 6,
        }),
        upcoming(buyerId, new Date()),
        db.order.findMany({
          where: { buyerId, status: 'READY' },
          select: orderInfo,
          orderBy: recent,
          take: 6,
        }),
      ])
      const rfqs = counts(rfqRows)
      const orders = counts(orderRows)
      const pending = await db.allocationPlan.count({
        where: { status: 'PENDING_BUYER', rfq: { buyerId, status: 'BIDDING' } },
      })
      return {
        counts: {
          rfqs: Object.values(rfqs).reduce((sum, count) => sum + count, 0),
          drafts: rfqs.DRAFT ?? 0,
          bidding: (rfqs.SENT ?? 0) + (rfqs.BIDDING ?? 0),
          pending,
          production: orders.IN_PRODUCTION ?? 0,
          ready: orders.READY ?? 0,
          delivered: orders.DELIVERED ?? 0,
        },
        recentRfqs,
        drafts,
        dueRfqs,
        pendingRfqs: pendingPlans.map(({ rfq }) => rfq),
        dueOrders: dueOrders.map(withOrderDate),
        readyOrders: readyOrders.map(withOrderDate),
        activeOrders: activeOrders.map(({ tasks, ...order }) => {
          const handover = handoverProgress(tasks)
          return {
            ...withOrderDate(order),
            handover,
            production: {
              quantity: handover.quantity,
              completedQuantity: tasks.reduce((sum, task) => sum + task.completedQuantity, 0),
            },
          }
        }),
      }
    },
    async notifications(buyerId) {
      const taskTypes = [
        ['startedAt', 'PRODUCTION_STARTED'],
        ['completedAt', 'TASK_COMPLETED'],
        ['handedOverAt', 'TASK_HANDED_OVER'],
      ]
      const [bids, plans, batches, readyOrders, [dueRfqs, dueOrders]] = await Promise.all([
        db.bid.findMany({
          where: { rfq: { buyerId } },
          select: {
            id: true,
            createdAt: true,
            rfq: { select: rfqInfo },
            workshop: { select: { name: true } },
          },
          orderBy: recent,
          take: 12,
        }),
        db.allocationPlan.findMany({
          where: { status: { not: 'DRAFT' }, sentAt: { not: null }, rfq: { buyerId } },
          select: { id: true, sentAt: true, status: true, rfq: { select: rfqInfo } },
          orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
          take: 12,
        }),
        Promise.all(
          taskTypes.map(([field, kind]) =>
            db.productionTask
              .findMany({
                where: { order: { buyerId }, [field]: { not: null } },
                select: {
                  id: true,
                  [field]: true,
                  order: { select: orderInfo },
                  workshop: { select: { name: true } },
                },
                orderBy: [{ [field]: 'desc' }, { id: 'desc' }],
                take: 12,
              })
              .then((rows) =>
                rows.map((task) => ({
                  id: kind + ':' + task.id,
                  kind,
                  at: task[field],
                  order: withOrderDate(task.order),
                  workshop: task.workshop.name,
                })),
              ),
          ),
        ),
        db.order.findMany({
          where: {
            buyerId,
            status: { in: ['READY', 'DELIVERED'] },
            tasks: { some: {}, every: { handedOverAt: { not: null } } },
          },
          select: {
            ...orderInfo,
            tasks: {
              select: { handedOverAt: true },
              orderBy: { handedOverAt: 'desc' },
              take: 1,
            },
          },
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: 12,
        }),
        upcoming(buyerId, new Date()),
      ])
      const events = [
        ...bids.map((bid) => ({
          id: 'BID:' + bid.id,
          kind: 'BID',
          at: bid.createdAt,
          rfq: bid.rfq,
          workshop: bid.workshop.name,
        })),
        ...plans.map((plan) => ({
          id: 'PLAN:' + plan.id,
          kind: plan.status === 'PENDING_BUYER' ? 'PLAN_PENDING' : 'PLAN',
          at: plan.sentAt,
          rfq: plan.rfq,
        })),
        ...batches.flat(),
        ...readyOrders.map(({ tasks, ...order }) => ({
          id: 'ORDER_READY:' + order.id,
          kind: 'ORDER_READY',
          at: tasks[0].handedOverAt,
          order: withOrderDate(order),
        })),
      ]
        .sort((a, b) => b.at - a.at)
        .slice(0, 30)
      return {
        events,
        dueRfqs,
        dueOrders: dueOrders.map(withOrderDate),
      }
    },
  }
}
