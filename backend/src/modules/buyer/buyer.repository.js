import { AppError } from '../../errors.js'
import { endOfVietnamDay } from './buyer.dates.js'

const workshop = { select: { name: true, slug: true } }
const orderSummary = { rfq: { select: { id: true, title: true, code: true, unit: true } } }
const adminOrderSummary = {
  ...orderSummary,
  buyer: { select: { fullName: true } },
  tasks: {
    select: {
      id: true,
      quantity: true,
      completedQuantity: true,
      status: true,
      dueDate: true,
      handedOverAt: true,
      workshop: { select: { id: true, name: true, slug: true } },
    },
    orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
  },
}
const contains = (value) => ({ contains: value, mode: 'insensitive' })
function adminOrderScope({ q, workshopId }) {
  return {
    ...(workshopId && { tasks: { some: { workshopId } } }),
    ...(q && {
      OR: [
        { code: contains(q) },
        { rfq: { code: contains(q) } },
        { rfq: { title: contains(q) } },
        { buyer: { fullName: contains(q) } },
      ],
    }),
  }
}
const rfqMissing = () => new AppError(404, 'RFQ_NOT_FOUND', 'Không tìm thấy yêu cầu báo giá.')
const orderMissing = () => new AppError(404, 'ORDER_NOT_FOUND', 'Không tìm thấy đơn hàng.')
const newestPlan = {
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  take: 1,
  include: { items: { include: { workshop }, orderBy: { id: 'asc' } } },
}
const latestPlan = { ...newestPlan, where: { status: { not: 'DRAFT' } } }
const buyerDetailPlan = {
  ...latestPlan,
  include: {
    items: {
      ...latestPlan.include.items,
      include: {
        workshop: {
          select: { ...workshop.select, status: true, owner: { select: { status: true } } },
        },
        bid: true,
      },
    },
  },
}
const buyerContact = { select: { fullName: true, email: true, phone: true } }
const deliveryFields = {
  ...orderSummary.rfq.select,
  quantity: true,
  deliveryAddress: true,
  dueAt: true,
  requiredBy: true,
  contactName: true,
  contactPhone: true,
}
const taskBatch = {
  select: { batchCode: true, isPublic: true, workshop: { select: { status: true } } },
}
const orderDetails = {
  ...orderSummary,
  tasks: {
    include: { workshop, batch: taskBatch },
    orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
  },
}
const adminOrderDetails = {
  rfq: { select: deliveryFields },
  buyer: buyerContact,
  tasks: {
    ...orderDetails.tasks,
    include: { workshop: adminOrderSummary.tasks.select.workshop, batch: taskBatch },
  },
}
const buyerOrderDetails = {
  rfq: { select: deliveryFields },
  buyer: { select: { fullName: true, email: true } },
  tasks: {
    ...orderDetails.tasks,
    include: {
      ...orderDetails.tasks.include,
      planItem: { select: { completionAt: true } },
    },
  },
}
const sent = { NOT: { status: 'DRAFT' } }
const bidList = { include: { workshop }, orderBy: [{ unitPrice: 'asc' }, { id: 'asc' }] }
const buyerBidList = {
  ...bidList,
  include: { workshop: buyerDetailPlan.include.items.include.workshop },
}
const withTotals = (bids) =>
  bids.map((b) => ({ ...b, lineTotal: b.unitPrice.mul(b.quantityOffered).toFixed(2) }))

const newestFirst = [{ createdAt: 'desc' }, { id: 'desc' }]
function buyerRfqScope(buyerId, { q, from, to }) {
  return {
    buyerId,
    ...(q && { OR: [{ code: contains(q) }, { title: contains(q) }] }),
    ...(from || to
      ? {
          createdAt: {
            gte: from ? new Date(from + 'T00:00:00+07:00') : undefined,
            lte: to ? endOfVietnamDay(to) : undefined,
          },
        }
      : {}),
  }
}
const buyerRfqSort = {
  newest: newestFirst,
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  delivery: [
    { requiredBy: { sort: 'asc', nulls: 'last' } },
    { dueAt: { sort: 'asc', nulls: 'last' } },
    ...newestFirst,
  ],
}

async function pageOf(table, scope, query, include, orderBy = newestFirst) {
  const { page, limit, status } = query,
    where = { ...scope, status }
  const [data, total] = await Promise.all([
    table.findMany({
      where,
      include,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    table.count({ where }),
  ])
  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } }
}
async function code(tx, kind) {
  const [{ number }] =
    kind === 'RFQ'
      ? await tx.$queryRaw`SELECT nextval('rfq_code_seq') AS number`
      : await tx.$queryRaw`SELECT nextval('order_code_seq') AS number`
  return [kind, new Date().getUTCFullYear(), String(number).padStart(4, '0')].join('-')
}
export function buyerRepository(db) {
  async function findRfq(where, include) {
    const row = await db.rfq.findFirst({ where, include })
    if (!row) throw rfqMissing()
    return row
  }
  const ownedRfq = (buyerId, id, include) => findRfq({ id, buyerId }, include)
  const sentRfq = (id, include) => findRfq({ id, ...sent }, include)
  async function rfqWithBids(where, include) {
    const row = await findRfq(where, {
      category: { select: { id: true, name: true } },
      referenceProduct: { select: { id: true, name: true, slug: true } },
      invitations: { include: { workshop }, orderBy: { createdAt: 'asc' } },
      order: { select: { id: true, status: true } },
      bids: bidList,
      ...include,
    })
    return { ...row, bids: withTotals(row.bids) }
  }
  async function findOrder(where, include) {
    const order = await db.order.findFirst({ where, include })
    if (!order) throw orderMissing()
    return order
  }
  return {
    transaction: (work) => db.$transaction((tx) => work(buyerRepository(tx))),
    listRfqs: (buyerId, query) =>
      pageOf(
        db.rfq,
        buyerRfqScope(buyerId, query),
        query,
        {
          order: { select: { id: true, status: true } },
          category: { select: { id: true, name: true, slug: true } },
          plans: {
            where: { status: 'PENDING_BUYER' },
            select: { id: true, status: true },
            take: 1,
          },
        },
        buyerRfqSort[query.sort],
      ),
    async rfqDetail(buyerId, id, withPlanChecks = false) {
      const row = await rfqWithBids(
        { id, buyerId },
        withPlanChecks ? { plans: buyerDetailPlan, bids: buyerBidList } : { plans: latestPlan },
      )
      const reference = row.referenceWorkshopSlug
        ? await db.workshop.findFirst({
            where: { slug: row.referenceWorkshopSlug, status: 'APPROVED' },
            select: { id: true, slug: true, name: true },
          })
        : null
      return { ...row, workshop: reference }
    },
    async planHistory(buyerId, id) {
      const row = await ownedRfq(buyerId, id, {
        plans: {
          where: { status: { not: 'DRAFT' }, sentAt: { not: null } },
          orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
          include: newestPlan.include,
        },
      })
      return row.plans
    },
    async bids(buyerId, id) {
      return withTotals((await ownedRfq(buyerId, id, { bids: bidList })).bids)
    },
    async currentPlan(buyerId, id) {
      return (await ownedRfq(buyerId, id, { plans: latestPlan })).plans[0] ?? null
    },
    listAdminRfqs: (query) =>
      pageOf(db.rfq, sent, query, {
        buyer: { select: { fullName: true } },
        order: { select: { id: true, status: true } },
        plans: { select: { id: true, status: true }, orderBy: newestPlan.orderBy, take: 1 },
        _count: { select: { invitations: true, bids: true } },
      }),
    adminRfq: (id) => rfqWithBids({ id, ...sent }, { buyer: buyerContact, plans: newestPlan }),
    async adminBids(id) {
      return withTotals((await sentRfq(id, { bids: bidList })).bids)
    },
    async adminPlan(id) {
      return (await sentRfq(id, { plans: newestPlan })).plans[0] ?? null
    },
    async lockRfq(buyerId, id) {
      const [found] =
        await db.$queryRaw`SELECT id FROM "Rfq" WHERE id=${id}::uuid AND "buyerId"=${buyerId}::uuid FOR UPDATE`
      if (!found) throw rfqMissing()
      return db.rfq.findUniqueOrThrow({ where: { id } })
    },
    referenceProduct: (slug) =>
      db.product.findFirst({
        where: { slug, status: 'VISIBLE', workshop: { status: 'APPROVED' } },
        select: { id: true, categoryId: true },
      }),
    checkWorkshop: (slug) =>
      db.workshop.findFirst({ where: { slug, status: 'APPROVED' }, select: { id: true } }),
    checkCategory: (id) => db.category.findUnique({ where: { id }, select: { id: true } }),
    checkProduct: (id, categoryId) =>
      db.product.findFirst({
        where: { id, categoryId, status: 'VISIBLE', workshop: { status: 'APPROVED' } },
        select: { id: true },
      }),
    contact: (buyerId) =>
      db.user.findUniqueOrThrow({
        where: { id: buyerId },
        select: { fullName: true, phone: true, address: true },
      }),
    createRfq: async (data) => db.rfq.create({ data: { ...data, code: await code(db, 'RFQ') } }),
    updateRfq: (id, data) => db.rfq.update({ where: { id }, data }),
    rfqImages: (rfqId) =>
      db.rfqImage.findMany({ where: { rfqId }, select: { imageUrl: true, thumbUrl: true } }),
    deleteDraft: (id, buyerId) =>
      db.rfq.deleteMany({
        where: {
          id,
          buyerId,
          status: 'DRAFT',
          sentAt: null,
          invitations: { none: {} },
          bids: { none: {} },
          plans: { none: {} },
          order: null,
        },
      }),
    candidates: (categoryId) =>
      db.workshop.findMany({
        where: {
          status: 'APPROVED',
          owner: { status: 'ACTIVE' },
          categories: categoryId ? { some: { categoryId } } : undefined,
          OR: [
            { rfqIntake: { is: { accepting: true } } },
            { rfqIntake: null, acceptsOrders: true },
          ],
        },
        select: { id: true, slug: true, name: true, rfqIntake: true },
        orderBy: { id: 'asc' },
      }),
    invite: (rfqId, matches) =>
      db.rfqInvitation.createMany({
        data: matches.map(({ id: workshopId }) => ({ rfqId, workshopId })),
      }),
    async lockWorkflow(id) {
      const [row] = await db.$queryRaw`SELECT id FROM "Rfq" WHERE id=${id}::uuid FOR UPDATE`
      if (!row) throw rfqMissing()
      return db.rfq.findUniqueOrThrow({ where: { id } })
    },
    async lockPlan(buyerId, id) {
      const [row] =
        await db.$queryRaw`SELECT p.id FROM "AllocationPlan" p JOIN "Rfq" r ON r.id=p."rfqId"
        WHERE p.id=${id}::uuid AND r."buyerId"=${buyerId}::uuid FOR UPDATE OF r`
      if (!row) throw new AppError(404, 'PLAN_NOT_FOUND', 'Không tìm thấy phương án.')
      return db.allocationPlan.findUniqueOrThrow({
        where: { id },
        include: {
          items: { include: { bid: true } },
          rfq: true,
        },
      })
    },
    async lockEligibleWorkshops(planId) {
      const rows = await db.$queryRaw`
        SELECT w.id FROM "AllocationPlanItem" i
        JOIN "Workshop" w ON w.id = i."workshopId"
        JOIN "User" u ON u.id = w."ownerId"
        WHERE i."planId" = ${planId}::uuid AND w.status = 'APPROVED' AND u.status = 'ACTIVE'
        ORDER BY w.id FOR SHARE OF w, u`
      return rows.length
    },
    orderForPlan: (planId) => db.order.findUniqueOrThrow({ where: { planId } }),
    setRfqStatus: (id, buyerId, from, to) =>
      db.rfq.updateMany({ where: { id, buyerId, status: from }, data: { status: to } }),
    decidePlan: (id, data) =>
      db.allocationPlan.update({ where: { id }, data: { ...data, decidedAt: new Date() } }),
    createOrder: async (plan, buyerId) =>
      db.order.create({
        data: {
          code: await code(db, 'ORD'),
          rfqId: plan.rfqId,
          planId: plan.id,
          buyerId,
          totalAmount: plan.totalAmount,
        },
      }),
    createTasks: (orderId, items) =>
      db.productionTask.createMany({
        data: items.map((item) => ({
          orderId,
          workshopId: item.workshopId,
          planItemId: item.id,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          dueDate: item.dueDate,
        })),
      }),
    updateBids: (rfqId, ids, data) => db.bid.updateMany({ where: { rfqId, id: ids }, data }),
    listOrders: (buyerId, query) => pageOf(db.order, { buyerId }, query, orderSummary),
    ownedOrder: (buyerId, id, details = false) =>
      findOrder({ id, buyerId }, details ? orderDetails : undefined),
    buyerOrder: (buyerId, id) => findOrder({ id, buyerId }, buyerOrderDetails),
    listAdminOrders: (query) => pageOf(db.order, adminOrderScope(query), query, adminOrderSummary),
    adminOrder: (id) => findOrder({ id }, adminOrderDetails),
    receive: (id, buyerId) =>
      db.order.updateMany({
        where: {
          id,
          buyerId,
          status: 'READY',
          tasks: { some: {}, every: { handedOverAt: { not: null } } },
        },
        data: { status: 'DELIVERED', receivedAt: new Date() },
      }),
  }
}
