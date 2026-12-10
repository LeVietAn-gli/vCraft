import { planIssue } from './orders.service.js'
import { deliveryDeadline } from './buyer.dates.js'

const amounts = new Set(['budgetMax', 'unitPrice', 'lineTotal', 'totalAmount'])
function toWire(value, field) {
  if (value == null) return value
  if (amounts.has(field) && typeof value.toFixed === 'function') return value.toFixed(2)
  if (value instanceof Date)
    return ['requiredBy', 'dueDate'].includes(field)
      ? value.toISOString().slice(0, 10)
      : value.toISOString()
  if (Array.isArray(value)) return value.map((item) => toWire(item))
  if (typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toWire(item, key)]))
  return value
}

const buyerRfqStatus = (status) => (status === 'ACCEPTED' ? 'BUYER_ACCEPTED' : status)
const bidCompletion = (bid) =>
  bid.completionAt ?? new Date(+bid.createdAt + bid.leadTimeDays * 86400000)

function budgetSummary(budget, total) {
  if (budget == null) return null
  const difference = budget.minus(total)
  return {
    amount: budget.toFixed(2),
    difference: difference.abs().toFixed(2),
    overBudget: difference.isNegative() && !difference.isZero(),
    usedPercent: budget.isZero() ? null : total.div(budget).mul(100).toFixed(2),
  }
}

function buyerRfq(row) {
  const rfq = toWire(row)
  const selected = rfq.plans?.[0]
  const plan = selected && {
    ...selected,
    status: selected.status === 'PENDING_BUYER' ? 'OFFERED' : selected.status,
    total: selected.totalAmount,
    rejectionReason: selected.rejectReason,
    allocations: selected.items?.map((item) => ({
      ...item,
      completionAt: item.completionAt ?? item.dueDate,
    })),
  }
  const quotes = new Map(
    rfq.bids?.map((bid) => [
      bid.workshopId,
      {
        ...bid,
        quantity: bid.quantityOffered,
        notes: bid.note,
        completionAt:
          bid.completionAt ??
          new Date(Date.parse(bid.createdAt) + bid.leadTimeDays * 86400000).toISOString(),
      },
    ]),
  )
  return {
    ...rfq,
    plan: plan ?? null,
    product: rfq.referenceProduct,
    workshop: rfq.workshop ?? null,
    budget: rfq.budgetMax,
    dueAt: row.dueAt ?? row.requiredBy,
    bidUntil: rfq.bidDeadline,
    status: buyerRfqStatus(rfq.status),
    invitations: rfq.invitations?.map((invitation) => ({
      ...invitation,
      bid: quotes.get(invitation.workshopId) ?? null,
    })),
  }
}

const handedOver = (task) => ({
  ...task,
  status: task.handedOverAt ? 'HANDED_OVER' : task.status,
})

function buyerOrder(row) {
  const order = toWire(row)
  return {
    ...order,
    total: order.totalAmount,
    deliveredAt: order.receivedAt,
    tasks: order.tasks?.map(handedOver),
  }
}

function adminOrder(row) {
  const order = toWire(row)
  return { ...order, tasks: order.tasks?.map(handedOver) }
}

export function buyerController(rfqs, orders) {
  const detail = (read) => async (req, res) =>
    res.json({ data: toWire(await read(req.user.id, req.params.id)) })
  const list = (read) => async (req, res) =>
    res.json(toWire(await read(req.user.id, req.validated.query)))
  const adminDetail = (read) => async (req, res) =>
    res.json({ data: toWire(await read(req.params.id)) })
  return {
    listRfqs: list(rfqs.list),
    listAdminRfqs: async (req, res) => res.json(toWire(await rfqs.listAdmin(req.validated.query))),
    adminRfq: adminDetail(rfqs.detailAdmin),
    adminBids: adminDetail(rfqs.bidsAdmin),
    adminPlan: adminDetail(rfqs.currentPlanAdmin),
    async buyerRfqs(req, res) {
      const { data, meta } = await rfqs.list(req.user.id, req.validated.query)
      res.json({ data: data.map(buyerRfq), meta: { ...meta, pageSize: meta.limit } })
    },
    async buyerDetail(req, res) {
      const row = await rfqs.detail(req.user.id, req.params.id, true)
      const [plan] = row.plans
      const now = new Date()
      const open = ['SENT', 'BIDDING'].includes(row.status)
      const due = deliveryDeadline(row)
      const invited = new Set(row.invitations.map(({ workshopId }) => workshopId))
      const eligibleBidIds =
        open && due
          ? row.bids
              .filter((bid) => {
                const finish = bidCompletion(bid)
                return (
                  invited.has(bid.workshopId) &&
                  bid.status === 'SUBMITTED' &&
                  bid.workshop.status === 'APPROVED' &&
                  bid.workshop.owner.status === 'ACTIVE' &&
                  finish > now &&
                  finish <= due
                )
              })
              .map(({ id }) => id)
          : []
      const eligibleBids = new Set(eligibleBidIds)
      const workflow = open
        ? {
            noMatchingWorkshops: row.invitations.length === 0 && !(await rfqs.hasMatches(row)),
            bidClosed: Boolean(row.bidDeadline && row.bidDeadline <= now),
            committedQuantity: row.bids
              .filter(({ id }) => eligibleBids.has(id))
              .reduce((total, bid) => total + bid.quantityOffered, 0),
            planIssue:
              plan?.status === 'PENDING_BUYER'
                ? planIssue(
                    { ...plan, rfq: row },
                    plan.items.filter(
                      ({ workshop }) =>
                        workshop.status === 'APPROVED' && workshop.owner.status === 'ACTIVE',
                    ).length,
                    now,
                  )
                : null,
          }
        : null
      if (plan)
        plan.items = plan.items.map(({ workshop, ...item }) => {
          delete item.bid
          return { ...item, workshop: { name: workshop.name, slug: workshop.slug } }
        })
      row.bids = row.bids.map(({ workshop, ...bid }) => ({
        ...bid,
        workshop: { name: workshop.name, slug: workshop.slug },
        countsTowardCapacity: eligibleBids.has(bid.id),
      }))
      res.json({
        data: {
          ...buyerRfq(row),
          workflow,
          budgetAnalysis: plan ? budgetSummary(row.budgetMax, plan.totalAmount) : null,
        },
      })
    },
    async planHistory(req, res) {
      res.json({ data: toWire(await rfqs.planHistory(req.user.id, req.params.id)) })
    },
    listOrders: list(orders.list),
    async buyerOrders(req, res) {
      const { data, meta } = await orders.list(req.user.id, req.validated.query)
      res.json({ data: data.map(buyerOrder), meta: { ...meta, pageSize: meta.limit } })
    },
    async buyerOrder(req, res) {
      res.json({ data: buyerOrder(await orders.buyerDetail(req.user.id, req.params.id)) })
    },
    async receiveBuyer(req, res) {
      const order = buyerOrder(await orders.receive(req.user.id, req.params.id))
      res.json({ data: order })
    },
    async listAdminOrders(req, res) {
      const { data, meta } = await orders.listAdmin(req.validated.query)
      res.json({ data: data.map(adminOrder), meta })
    },
    adminOrder: async (req, res) =>
      res.json({ data: adminOrder(await orders.detailAdmin(req.params.id)) }),
    rfq: detail(rfqs.detail),
    bids: detail(rfqs.bids),
    currentPlan: detail(rfqs.currentPlan),
    order: detail(orders.detail),
    send: detail(rfqs.send),
    async sendBuyer(req, res) {
      const row = await rfqs.send(req.user.id, req.params.id, true)
      res.json({
        data: { id: row.id, status: buyerRfqStatus(row.status), invited: row.invitedCount },
      })
    },
    receive: detail(orders.receive),
    create: async (req, res) =>
      res.status(201).json({ data: toWire(await rfqs.create(req.user.id, req.validated.body)) }),
    edit: async (req, res) =>
      res.json({ data: toWire(await rfqs.edit(req.user.id, req.params.id, req.validated.body)) }),
    async deleteDraft(req, res) {
      await rfqs.deleteDraft(req.user.id, req.params.id)
      res.status(204).end()
    },
    async copyDraft(req, res) {
      res.status(201).json({ data: buyerRfq(await rfqs.copyDraft(req.user.id, req.params.id)) })
    },
    reject: async (req, res) =>
      res.json({
        data: toWire(await orders.reject(req.user.id, req.params.id, req.validated.body.reason)),
      }),
    async acceptForRfq(req, res) {
      const result = await orders.accept(req.user.id, req.validated.body.planId, req.params.id)
      res.json({ data: buyerOrder(result.order) })
    },
    async rejectForRfq(req, res) {
      const { planId, reason } = req.validated.body
      res.json({ data: toWire(await orders.reject(req.user.id, planId, reason, req.params.id)) })
    },
    async accept(req, res) {
      const data = await orders.accept(req.user.id, req.params.id)
      res.status(data.alreadyProcessed ? 200 : 201).json({ data: toWire(data) })
    },
  }
}
