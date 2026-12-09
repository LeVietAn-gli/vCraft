import { bidRoutes } from '../src/modules/bids/bids.routes.js'
import { buyerRepository } from '../src/modules/buyer/buyer.repository.js'
import { createMedia } from '../src/modules/media/media.service.js'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { invitationRoutes } from '../src/modules/invitations/invitations.routes.js'
import { taskRoutes } from '../src/modules/tasks/tasks.routes.js'
import { createApp, requireArtisan } from '../src/app.js'
import { installAuth } from '../src/modules/auth/auth.js'
import { rfqWorkflowRoutes } from '../src/modules/buyer/rfq-workflow.routes.js'
import { buyerRoutes } from '../src/modules/buyer/buyer.routes.js'
import { draft, patch, checkDates } from '../src/modules/buyer/buyer.schema.js'
import { ordersService } from '../src/modules/buyer/orders.service.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

const day = 86400000
const sample = (categoryId) => ({
  title: 'Đặt cốc gốm',
  description: 'Cốc men lam',
  categoryId,
  quantity: 100,
  unit: 'chiếc',
  budgetMax: '1500.50',
  deliveryAddress: 'Hà Nội',
  bidDeadline: new Date(Date.now() + day).toISOString(),
  requiredBy: new Date(Date.now() + 7 * day).toISOString().slice(0, 10),
})
test('RFQ kiểm tra dữ liệu đầu vào và cập nhật từng trường', () => {
  const value = sample(randomUUID())
  assert.equal(draft.parse(value).budgetMax, '1500.50')
  for (const invalid of [
    { quantity: 0 },
    { quantity: 1.5 },
    { budgetMax: '1.234' },
    { status: 'DELIVERED' },
    { buyerId: randomUUID() },
  ]) {
    assert.equal(draft.safeParse({ ...value, ...invalid }).success, false)
  }
  assert.deepEqual(patch.parse({ contactName: '  Test  ' }), { contactName: 'Test' })
  assert.equal(patch.safeParse({}).success, false)
  assert.throws(() => checkDates({ ...value, bidDeadline: '2020-01-01T00:00:00Z' }))
  assert.throws(() => checkDates({ ...value, requiredBy: value.bidDeadline.slice(0, 10) }))
})

const url = process.env.VCRAFT_TEST_DATABASE_URL
test('Buyer, Artisan và Admin qua HTTP và PostgreSQL', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID(),
    origin = 'http://buyer.test'
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media: createMedia(tmpdir(), 1),
    origin,
    supplementalRoutes: [
      buyerRoutes(db),
      rfqWorkflowRoutes(db, requireArtisan),
      bidRoutes(db, requireArtisan),
      taskRoutes(db, requireArtisan),
      invitationRoutes(db, requireArtisan),
    ],
    installSession: (app) => {
      store = installAuth(app, { db, connectionString: url, secret: randomUUID(), secure: false })
    },
  }).listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
  const users = [],
    categories = [],
    studios = [],
    rfqs = []
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await store.close()
    await db.order.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.allocationPlan.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.bid.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.rfq.deleteMany({ where: { id: { in: rfqs } } })
    await db.workshop.deleteMany({ where: { id: { in: studios } } })
    await db.category.deleteMany({ where: { id: { in: categories } } })
    await db.session.deleteMany({
      where: { OR: users.map((userId) => ({ sess: { path: ['userId'], equals: userId } })) },
    })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.$disconnect()
  })
  const call = (method, path, cookie, body, source = origin) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          method,
          path: '/api' + path,
          host: '127.0.0.1',
          port: server.address().port,
          headers: {
            ...(source ? { Origin: source } : {}),
            ...(cookie ? { Cookie: cookie } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
        },
        (res) => {
          let data = ''
          res.setEncoding('utf8')
          res
            .on('data', (s) => {
              data += s
            })
            .on('end', () =>
              resolve({
                status: res.statusCode,
                ...(data ? JSON.parse(data) : {}),
                cookie: res.headers['set-cookie']?.[0],
              }),
            )
        },
      )
      req.on('error', reject)
      req.end(body ? JSON.stringify(body) : undefined)
    })
  const password = randomUUID()
  async function account(prefix, role = 'BUYER') {
    const email = prefix + '-' + tag + '@example.test',
      profile = { email, password, fullName: prefix, phone: '0900000000' }
    const signup = await call('POST', '/auth/register', null, profile)
    assert.equal(signup.status, 201)
    users.push(signup.data.id)
    assert.equal((await call('POST', '/auth/register', null, profile)).status, 409)
    if (role !== 'BUYER') await db.user.update({ where: { id: signup.data.id }, data: { role } })
    const login = await call('POST', '/auth/login', null, { email, password })
    assert.equal(login.status, 200)
    assert.match(login.cookie, /HttpOnly/)
    assert.match(login.cookie, /SameSite=Lax/i)
    return { id: signup.data.id, cookie: login.cookie.split(';')[0] }
  }
  const a = await account('An'),
    b = await account('Binh'),
    artisan = await account('Tho', 'ARTISAN'),
    secondArtisan = await account('ThoHai', 'ARTISAN'),
    admin = await account('QuanLy', 'ADMIN')
  await t.test('Hết hạn phiên ở server, Buyer đăng nhập lại để tiếp tục', async () => {
    const buyer = await account('Phien')
    assert.equal((await call('GET', '/auth/me', buyer.cookie)).data.id, buyer.id)
    const expired = await db.session.updateMany({
      where: { sess: { path: ['userId'], equals: buyer.id } },
      data: { expire: new Date(Date.now() - day) },
    })
    assert.equal(expired.count, 1)
    assert.equal((await call('GET', '/auth/me', buyer.cookie)).status, 401)
    assert.equal((await call('GET', '/rfqs', buyer.cookie)).status, 401)
    const login = await call('POST', '/auth/login', null, {
      email: 'Phien-' + tag + '@example.test',
      password,
    })
    assert.equal(login.status, 200)
    const fresh = login.cookie.split(';')[0]
    assert.notEqual(fresh, buyer.cookie)
    assert.equal((await call('GET', '/rfqs', fresh)).status, 200)
    assert.equal((await call('GET', '/rfqs', buyer.cookie)).status, 401)
  })
  const addCategory = async (name) => {
    const c = await db.category.create({ data: { name, slug: name + tag } })
    categories.push(c.id)
    return c.id
  }
  const category = await addCategory('gom'),
    empty = await addCategory('khac')
  const studio = await db.workshop.create({
    data: {
      ownerId: artisan.id,
      name: 'Test',
      slug: tag,
      address: 'HN',
      status: 'APPROVED',
      categories: { create: { categoryId: category } },
    },
  })
  studios.push(studio.id)
  async function addStudio(label, settings) {
    const owner = await db.user.create({
      data: {
        email: label + tag + '@example.test',
        role: 'ARTISAN',
        passwordHash: 'unused',
        fullName: label,
      },
    })
    users.push(owner.id)
    const result = await db.workshop.create({
      data: {
        ownerId: owner.id,
        name: label,
        slug: label + tag,
        address: 'Huế',
        status: 'APPROVED',
        categories: { create: { categoryId: category } },
        ...settings,
      },
    })
    studios.push(result.id)
    return result
  }
  const second = await db.workshop.create({
    data: {
      ownerId: secondArtisan.id,
      name: 'Xưởng thứ hai',
      slug: 'second' + tag,
      address: 'Huế',
      status: 'APPROVED',
      categories: { create: { categoryId: category } },
    },
  })
  studios.push(second.id)
  await addStudio('pending', { status: 'PENDING' })
  await addStudio('closed', { acceptsOrders: false })
  await t.test('Buyer lưu nháp chỉ tham chiếu xưởng, thiếu ngày và danh mục', async () => {
    const created = await call('POST', '/buyer/rfqs', b.cookie, {
      title: 'Cốc gốm',
      description: 'Đặt cốc',
      quantity: 1,
      workshopSlug: tag,
      dueAt: null,
      budget: null,
    })
    assert.equal(created.status, 201)
    rfqs.push(created.data.id)
    const path = '/buyer/rfqs/' + created.data.id
    const read = await call('GET', path, b.cookie)
    assert.equal(read.data.referenceWorkshopSlug, tag)
    assert.equal(read.data.categoryId, null)
    assert.equal(read.data.requiredBy, null)
    assert.equal((await call('POST', path + '/send', b.cookie)).status, 422)
    assert.equal((await call('GET', '/buyer/rfqs?pageSize=1', b.cookie)).meta.limit, 1)
  })
  await t.test('Trang chủ chỉ đọc tin đã công bố', async () => {
    const data = { authorId: admin.id, title: tag, type: 'SUPPORT_POLICY', body: 'Thông báo' }
    const posted = await db.news.create({
      data: { ...data, published: true, publishedAt: new Date() },
    })
    try {
      await db.news.create({ data })
      const home = await call('GET', '/public/home')
      assert.equal(home.status, 200)
      assert.deepEqual(
        home.data.news.filter((item) => item.title === tag).map((item) => item.id),
        [posted.id],
      )
    } finally {
      await db.news.deleteMany({ where: { authorId: admin.id, title: tag } })
    }
  })
  await t.test(
    'RFQ chuẩn dự phòng giữ hạn giao, khóa nháp sau gửi và gửi lại an toàn',
    async () => {
      const dayInVietnam = new Date(Date.now() + 10 * day).toISOString().slice(0, 10)
      const dueAt = new Date(dayInVietnam + 'T01:00:00+07:00').toISOString()
      const saved = await call('POST', '/buyer/rfqs', b.cookie, {
        title: 'Đơn riêng',
        description: 'Đặt hàng',
        quantity: 2,
        categoryId: empty,
        dueAt,
        budget: '1500.50',
      })
      assert.equal(saved.status, 201)
      rfqs.push(saved.data.id)
      const path = '/buyer/rfqs/' + saved.data.id
      const detail = await call('GET', path, b.cookie)
      assert.equal(detail.data.dueAt, dueAt)
      assert.equal(detail.data.requiredBy, dayInVietnam)
      assert.equal(detail.data.budget, '1500.50')
      assert.equal((await call('POST', path + '/send', b.cookie)).data.status, 'SENT')
      assert.equal((await call('POST', path + '/send', b.cookie)).data.status, 'SENT')
      assert.equal((await call('PATCH', path, b.cookie, { title: 'Đổi tên đơn' })).status, 409)
      await db.rfq.delete({ where: { id: saved.data.id } })
    },
  )
  let id, plan, order
  await t.test('Phiên, quyền sở hữu, nháp, matching và gửi lặp', async () => {
    const account = await call('GET', '/auth/me', a.cookie)
    assert.equal(account.status, 200)
    assert.equal(account.data.id, a.id)
    assert.equal(account.data.role, 'BUYER')
    assert.equal(account.data.fullName, 'An')
    assert.equal(account.data.phone, '0900000000')
    assert.equal(Object.hasOwn(account.data, 'passwordHash'), false)
    assert.equal((await call('GET', '/rfqs')).status, 401)
    assert.equal((await call('GET', '/rfqs', artisan.cookie)).status, 403)
    assert.equal(
      (await call('POST', '/rfqs', a.cookie, sample(empty), 'http://elsewhere.test')).status,
      403,
    )
    const created = await call('POST', '/rfqs', a.cookie, sample(empty))
    assert.equal(created.status, 201)
    id = created.data.id
    rfqs.push(id)
    assert.equal(created.data.budgetMax, '1500.50')
    assert.match(created.data.requiredBy, /^\d{4}-\d{2}-\d{2}$/)
    assert.equal(created.data.contactName, 'An')
    assert.equal(created.data.contactPhone, '0900000000')
    assert.equal((await call('GET', '/rfqs/' + id, b.cookie)).status, 404)
    assert.equal((await call('PATCH', '/rfqs/' + id, b.cookie, { title: 'Đổi tên' })).status, 404)
    assert.equal((await call('POST', '/rfqs/' + id + '/send', a.cookie)).status, 422)
    assert.equal((await call('GET', '/rfqs/' + id, a.cookie)).data.status, 'DRAFT')
    assert.equal(
      (await call('PATCH', '/rfqs/' + id, a.cookie, { categoryId: category })).status,
      200,
    )
    assert.equal((await call('POST', '/rfqs/' + id + '/send', a.cookie)).data.invitedCount, 2)
    assert.equal((await call('POST', '/rfqs/' + id + '/send', a.cookie)).status, 409)
    assert.equal((await call('PATCH', '/rfqs/' + id, a.cookie, { quantity: 42 })).status, 409)
    assert.equal(
      (await call('PATCH', '/rfqs/' + id, a.cookie, { deliveryAddress: 'Huế' })).status,
      200,
    )
    assert.equal((await call('GET', '/rfqs?status=SENT', b.cookie)).data.length, 0)
  })
  await t.test('Phân trang RFQ theo trạng thái và theo đúng Buyer', async () => {
    const ownDrafts = []
    for (const buyer of [a, b, a]) {
      const created = await call('POST', '/rfqs', buyer.cookie, sample(category))
      assert.equal(created.status, 201)
      rfqs.push(created.data.id)
      if (buyer === a) ownDrafts.push(created.data.id)
    }
    const seen = []
    for (const page of [1, 2, 3]) {
      const result = await call('GET', '/rfqs?status=DRAFT&limit=1&page=' + page, a.cookie)
      assert.equal(result.status, 200)
      assert.deepEqual(result.meta, { page, limit: 1, total: 2, totalPages: 2 })
      assert.equal(result.data.length, page <= 2 ? 1 : 0)
      seen.push(...result.data.map((row) => row.id))
    }
    assert.deepEqual(seen.sort(), ownDrafts.sort())
  })
  await t.test('Lời mời của đúng xưởng và ghi nhận đã xem một lần', async () => {
    assert.equal((await call('GET', '/invitations')).status, 401)
    assert.equal((await call('GET', '/invitations', a.cookie)).status, 403)
    assert.equal((await call('GET', '/invitations', admin.cookie)).status, 403)
    const listed = await call('GET', '/invitations?status=INVITED', artisan.cookie)
    assert.equal(listed.status, 200)
    assert.equal(listed.meta.total, 1)
    const [invitation] = listed.data
    const path = '/invitations/' + invitation.id
    assert.equal(invitation.rfq.title, 'Đặt cốc gốm')
    assert.equal(Object.hasOwn(invitation.rfq, 'contactPhone'), false)
    assert.equal((await call('GET', path, secondArtisan.cookie)).status, 404)
    assert.equal((await call('PATCH', path + '/view', secondArtisan.cookie)).status, 404)
    assert.equal((await call('GET', path, artisan.cookie)).data.status, 'INVITED')
    const opened = await call('PATCH', path + '/view', artisan.cookie)
    assert.equal(opened.status, 200)
    assert.equal(opened.data.status, 'VIEWED')
    assert.ok(opened.data.viewedAt)
    const reopened = await call('PATCH', path + '/view', artisan.cookie)
    assert.equal(reopened.data.viewedAt, opened.data.viewedAt)
    assert.equal((await call('GET', '/invitations?status=INVITED', artisan.cookie)).meta.total, 0)
  })
  async function offer() {
    await db.rfq.update({ where: { id }, data: { status: 'BIDDING' } })
    const items = []
    for (const [workshopId, quantity] of [
      [studio.id, 60],
      [second.id, 40],
    ]) {
      const bid = await db.bid.upsert({
        where: { rfqId_workshopId: { rfqId: id, workshopId } },
        update: { lockedAt: new Date() },
        create: {
          rfqId: id,
          workshopId,
          quantityOffered: quantity,
          unitPrice: '12.34',
          leadTimeDays: 2,
          lockedAt: new Date(),
        },
      })
      items.push({
        bidId: bid.id,
        workshopId,
        quantity,
        unitPrice: bid.unitPrice,
        lineTotal: bid.unitPrice.mul(quantity),
        dueDate: new Date(Date.now() + day),
      })
    }
    await db.rfqInvitation.updateMany({ where: { rfqId: id }, data: { status: 'BID_SUBMITTED' } })
    return db.allocationPlan.create({
      data: {
        rfqId: id,
        createdById: admin.id,
        status: 'PENDING_BUYER',
        sentAt: new Date(),
        totalQuantity: 100,
        totalAmount: '1234',
        items: { create: items },
      },
    })
  }
  await t.test('Chỉ chủ RFQ được duyệt hoặc từ chối, từ chối mở khóa bid', async () => {
    const p = await offer()
    assert.deepEqual(
      (await call('GET', '/rfqs/' + id + '/bids', a.cookie)).data.map((b) => b.lineTotal).sort(),
      ['493.60', '740.40'],
    )
    assert.equal((await call('POST', '/plans/' + p.id + '/accept', b.cookie)).status, 404)
    assert.equal(
      (
        await call('POST', '/plans/' + p.id + '/reject', a.cookie, {
          reason: 'Điều chỉnh hạn giao',
        })
      ).data.rejectReason,
      'Điều chỉnh hạn giao',
    )
    assert.equal((await db.bid.findFirst({ where: { rfqId: id } })).lockedAt, null)
    assert.equal((await call('POST', '/plans/' + p.id + '/accept', a.cookie)).status, 409)
    plan = await offer()
  })
  await t.test('Admin đọc được RFQ đã gửi, báo giá và phương án nhưng không sửa được', async () => {
    const draftId = rfqs[1]
    const listed = await call('GET', '/rfqs?limit=50', admin.cookie)
    assert.equal(listed.status, 200)
    assert.ok(listed.data.some((row) => row.id === id))
    assert.equal(
      listed.data.some((row) => row.status === 'DRAFT'),
      false,
    )
    assert.equal((await call('GET', '/rfqs?status=DRAFT', admin.cookie)).meta.total, 0)
    const detail = await call('GET', '/rfqs/' + id, admin.cookie)
    assert.equal(detail.status, 200)
    assert.equal(detail.data.buyer.fullName, 'An')
    assert.equal(detail.data.plans[0].id, plan.id)
    assert.equal((await call('GET', '/rfqs/' + draftId, admin.cookie)).status, 404)
    assert.deepEqual(
      (await call('GET', '/rfqs/' + id + '/bids', admin.cookie)).data
        .map((b) => b.lineTotal)
        .sort(),
      ['493.60', '740.40'],
    )
    assert.equal(
      (await call('GET', '/rfqs/' + id + '/plans/current', admin.cookie)).data.id,
      plan.id,
    )
    assert.equal((await call('GET', '/rfqs/' + id + '/bids', artisan.cookie)).status, 403)
    assert.equal((await call('PATCH', '/rfqs/' + id, admin.cookie, { title: 'X' })).status, 403)
    assert.equal((await call('POST', '/rfqs', admin.cookie, sample(category))).status, 403)
    assert.equal((await call('POST', '/plans/' + plan.id + '/accept', admin.cookie)).status, 403)
  })
  await t.test('Buyer không duyệt phương án có hạn hoàn thành đã qua', async () => {
    const item = await db.allocationPlanItem.findFirstOrThrow({ where: { planId: plan.id } })
    await db.allocationPlanItem.update({
      where: { id: item.id },
      data: { dueDate: new Date(Date.now() - 2 * day) },
    })
    try {
      const response = await call('POST', '/buyer/rfqs/' + id + '/accept', a.cookie, {
        planId: plan.id,
      })
      assert.equal(response.status, 409)
      assert.equal(response.error.code, 'PLAN_STALE')
      assert.equal(await db.order.count({ where: { rfqId: id } }), 0)
    } finally {
      await db.allocationPlanItem.update({
        where: { id: item.id },
        data: { dueDate: item.dueDate },
      })
    }
  })
  await t.test('Buyer chỉ duyệt được phương án còn khớp với báo giá đã khóa', async () => {
    const bid = await db.bid.findUniqueOrThrow({
      where: { rfqId_workshopId: { rfqId: id, workshopId: studio.id } },
    })
    await db.bid.update({ where: { id: bid.id }, data: { unitPrice: bid.unitPrice.add(1) } })
    try {
      assert.equal(
        (
          await call('POST', '/buyer/rfqs/' + randomUUID() + '/accept', a.cookie, {
            planId: plan.id,
          })
        ).status,
        404,
      )
      const response = await call('POST', '/buyer/rfqs/' + id + '/accept', a.cookie, {
        planId: plan.id,
      })
      assert.equal(response.status, 409)
      assert.equal(response.error.code, 'PLAN_STALE')
      assert.equal(await db.order.count({ where: { rfqId: id } }), 0)
      assert.equal(
        (await db.allocationPlan.findUniqueOrThrow({ where: { id: plan.id } })).status,
        'PENDING_BUYER',
      )
      assert.equal((await db.rfq.findUniqueOrThrow({ where: { id } })).status, 'BIDDING')
    } finally {
      await db.bid.update({ where: { id: bid.id }, data: { unitPrice: bid.unitPrice } })
    }
  })
  await t.test('Lỗi khi tạo nhiệm vụ hoàn tác cả phương án, RFQ và đơn', async () => {
    const broken = db.$extends({
      query: {
        productionTask: {
          createMany() {
            throw new Error('test task failure')
          },
        },
      },
    })
    await assert.rejects(
      ordersService(buyerRepository(broken)).accept(a.id, plan.id),
      /test task failure/,
    )
    assert.equal(await db.order.count({ where: { rfqId: id } }), 0)
    assert.equal((await db.rfq.findUnique({ where: { id } })).status, 'BIDDING')
    assert.equal(
      (await db.allocationPlan.findUnique({ where: { id: plan.id } })).status,
      'PENDING_BUYER',
    )
  })
  await t.test('Hai lần duyệt đồng thời tạo đúng một đơn và một bộ nhiệm vụ', async () => {
    const responses = await Promise.all(
      [1, 2].map(() => call('POST', '/plans/' + plan.id + '/accept', a.cookie)),
    )
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201])
    assert.equal(responses[0].data.order.id, responses[1].data.order.id)
    assert.deepEqual(responses.map((r) => r.data.alreadyProcessed).sort(), [false, true])
    order = responses[0].data.order
    assert.equal(await db.productionTask.count({ where: { orderId: order.id } }), 2)
  })
  await t.test('Tiến độ, xác nhận nhận hàng, kết thúc phiên', async () => {
    assert.equal((await call('GET', '/orders/' + order.id, b.cookie)).status, 404)
    assert.equal(
      (await call('POST', '/buyer/orders/' + order.id + '/receive', a.cookie)).status,
      409,
    )
    assert.equal((await call('GET', '/tasks', a.cookie)).status, 403)
    assert.equal((await call('GET', '/tasks', admin.cookie)).status, 403)
    const [firstTask] = (await call('GET', '/tasks?status=ASSIGNED', artisan.cookie)).data
    const [secondTask] = (await call('GET', '/tasks?status=ASSIGNED', secondArtisan.cookie)).data
    const firstPath = '/tasks/' + firstTask.id
    const secondPath = '/tasks/' + secondTask.id
    assert.equal((await call('GET', secondPath, artisan.cookie)).status, 404)
    assert.equal(
      (await call('PATCH', secondPath + '/progress', artisan.cookie, { status: 'COMPLETED' }))
        .status,
      404,
    )
    assert.equal((await call('GET', firstPath, artisan.cookie)).data.order.code, order.code)
    assert.equal(
      (
        await call('PATCH', firstPath + '/progress', artisan.cookie, {
          status: 'IN_PROGRESS',
          completedQuantity: 61,
        })
      ).status,
      400,
    )

    const started = await call('PATCH', firstPath + '/progress', artisan.cookie, {
      status: 'IN_PROGRESS',
      completedQuantity: 30,
      progressNote: 'Đã chuẩn bị xong phôi.',
    })
    assert.equal(started.status, 200)
    assert.ok(started.data.startedAt)
    assert.equal((await call('GET', '/rfqs/' + id, a.cookie)).data.status, 'IN_PRODUCTION')
    assert.equal(
      (await call('PATCH', firstPath + '/progress', artisan.cookie, { status: 'ASSIGNED' })).status,
      409,
    )
    const observed = await call('GET', '/orders/' + order.id, admin.cookie)
    assert.equal(observed.status, 200)
    assert.equal(observed.data.status, 'IN_PRODUCTION')
    assert.deepEqual(observed.data.progress, { completedQuantity: 30, quantity: 100 })
    assert.ok((await call('GET', '/orders', admin.cookie)).data.some((row) => row.id === order.id))
    assert.equal(
      (await call('POST', '/buyer/orders/' + order.id + '/receive', a.cookie)).status,
      409,
    )

    const finished = await Promise.all([
      call('PATCH', firstPath + '/progress', artisan.cookie, { status: 'COMPLETED' }),
      call('PATCH', secondPath + '/progress', secondArtisan.cookie, { status: 'COMPLETED' }),
    ])
    assert.deepEqual(
      finished.map(({ status }) => status),
      [200, 200],
    )
    assert.deepEqual(
      finished.map(({ data }) => data.completedQuantity),
      [60, 40],
    )
    assert.equal(finished[0].data.startedAt, started.data.startedAt)
    assert.ok(finished[1].data.startedAt)
    assert.ok(finished[1].data.completedAt)
    assert.equal(
      (await call('PATCH', firstPath + '/progress', artisan.cookie, { progressNote: 'Sửa lại' }))
        .error.code,
      'TASK_COMPLETED',
    )
    assert.equal((await call('GET', '/orders/' + order.id, a.cookie)).data.status, 'READY')
    assert.equal(
      (await call('POST', '/buyer/orders/' + order.id + '/receive', admin.cookie)).status,
      403,
    )
    assert.deepEqual((await call('GET', '/orders/' + order.id, a.cookie)).data.progress, {
      completedQuantity: 100,
      quantity: 100,
    })
    assert.equal(
      (await call('POST', '/buyer/orders/' + order.id + '/receive', b.cookie)).status,
      404,
    )
    assert.equal(
      (await call('POST', '/buyer/orders/' + order.id + '/receive', artisan.cookie)).status,
      403,
    )
    assert.equal(
      (await call('POST', '/buyer/orders/' + order.id + '/receive', a.cookie)).data.status,
      'DELIVERED',
    )
    const repeated = await call('POST', '/buyer/orders/' + order.id + '/receive', a.cookie)
    assert.equal(repeated.status, 200)
    assert.equal(repeated.data.id, order.id)
    assert.equal((await call('GET', '/rfqs/' + id, a.cookie)).data.status, 'DELIVERED')
    assert.equal((await call('POST', '/auth/logout', a.cookie)).status, 204)
    assert.equal((await call('GET', '/auth/me', a.cookie)).status, 401)
  })
  await t.test('Buyer nhận đơn từ báo giá thật sau khi xưởng bàn giao', async () => {
    const created = await call('POST', '/buyer/rfqs', b.cookie, {
      title: 'Bộ chén mua buôn',
      description: 'Giao hai bộ chén',
      quantity: 2,
      categoryId: category,
      workshopSlug: studio.slug,
      dueAt: new Date(Date.now() + 9 * day).toISOString(),
    })
    assert.equal(created.status, 201)
    const workflowId = created.data.id
    rfqs.push(workflowId)
    const buyerPath = '/buyer/rfqs/' + workflowId
    const adminPath = '/admin/rfqs/' + workflowId
    const bidPath = '/artisan/rfqs/' + workflowId + '/bid'
    const intakePath = '/artisan/rfq-intake'
    assert.equal(
      (await call('PUT', intakePath, artisan.cookie, { accepting: true, maxQuantity: 1 })).status,
      200,
    )
    assert.equal((await call('POST', buyerPath + '/send', b.cookie)).data.status, 'BIDDING')
    assert.equal((await call('GET', adminPath + '/matches', admin.cookie)).data[0].id, studio.id)

    const completionAt = new Date(Date.now() + 3 * day).toISOString()
    const quote = { quantity: 2, unitPrice: '2000.25', completionAt }
    assert.equal((await call('PUT', bidPath, b.cookie, quote)).status, 403)
    assert.equal((await call('PUT', bidPath, artisan.cookie, quote)).status, 400)
    assert.equal(
      (await call('PUT', intakePath, artisan.cookie, { accepting: true, maxQuantity: 2 })).status,
      200,
    )
    const bid = await call('PUT', '/rfqs/' + workflowId + '/bids/mine', artisan.cookie, {
      quantityOffered: quote.quantity,
      unitPrice: quote.unitPrice,
      completionAt,
    })
    assert.equal(bid.status, 201)
    assert.equal(bid.data.completionAt, completionAt)
    const overview = await call('GET', buyerPath, b.cookie)
    assert.equal(
      overview.data.invitations.find((row) => row.bid?.id === bid.data.id).bid.completionAt,
      completionAt,
    )

    const plan = { allocations: [{ bidId: bid.data.id, quantity: 2 }] }
    assert.equal((await call('PUT', adminPath + '/plan', b.cookie, plan)).status, 403)
    const saved = await call('PUT', adminPath + '/plan', admin.cookie, plan)
    assert.equal(saved.status, 200)
    assert.equal(Number(saved.data.totalAmount), 4000.5)
    assert.equal((await call('GET', buyerPath, b.cookie)).data.plan, null)
    const offer = { planId: saved.data.id }
    assert.equal((await call('POST', adminPath + '/offer', admin.cookie, offer)).status, 200)
    assert.equal((await call('PUT', bidPath, artisan.cookie, quote)).status, 409)
    assert.equal(
      (await call('GET', buyerPath, b.cookie)).data.plan.allocations[0].completionAt,
      completionAt,
    )
    assert.equal(
      (await call('POST', buyerPath + '/reject', b.cookie, { ...offer, reason: 'Xin chia lại' }))
        .status,
      200,
    )
    assert.equal((await call('PUT', bidPath, artisan.cookie, quote)).status, 200)
    const revised = await call('PUT', adminPath + '/plan', admin.cookie, plan)
    assert.equal(revised.status, 200)
    const revisedOffer = { planId: revised.data.id }
    assert.notEqual(revisedOffer.planId, offer.planId)
    assert.equal((await call('POST', adminPath + '/offer', admin.cookie, revisedOffer)).status, 200)
    assert.equal((await call('POST', buyerPath + '/accept', b.cookie, offer)).status, 409)
    const accepted = await call('POST', buyerPath + '/accept', b.cookie, revisedOffer)
    assert.equal(accepted.status, 200)
    const orderPath = '/buyer/orders/' + accepted.data.id
    const taskPath = '/artisan/tasks/' + (await call('GET', orderPath, b.cookie)).data.tasks[0].id
    assert.equal(
      (await call('PATCH', taskPath, secondArtisan.cookie, { event: 'PROGRESS' })).status,
      404,
    )
    assert.equal(
      (await call('PATCH', taskPath, artisan.cookie, { event: 'PROGRESS', completedQuantity: 1 }))
        .status,
      200,
    )
    assert.equal(
      (await call('PATCH', taskPath, artisan.cookie, { event: 'COMPLETE', completedQuantity: 2 }))
        .data.status,
      'COMPLETED',
    )
    assert.equal((await call('POST', orderPath + '/receive', b.cookie)).status, 409)
    assert.equal(
      (await call('PATCH', taskPath, artisan.cookie, { event: 'HAND_OVER' })).data.status,
      'HANDED_OVER',
    )
    assert.equal((await call('GET', orderPath, b.cookie)).data.status, 'READY')
    const received = await call('POST', orderPath + '/receive', b.cookie)
    assert.equal(received.data.status, 'DELIVERED')
    assert.equal(
      (await call('POST', orderPath + '/receive', b.cookie)).data.deliveredAt,
      received.data.deliveredAt,
    )
  })
  await t.test('API gợi ý và phân trang tin cộng đồng', async () => {
    const hints = await call('GET', '/public/suggestions?category=gom' + tag)
    assert.equal(hints.status, 200)
    assert.equal(hints.data.selectedCategory.id, category)
    const input = { authorId: admin.id, title: tag, type: 'SUPPORT_POLICY', body: 'Thông báo' }
    const published = await db.news.create({
      data: { ...input, published: true, publishedAt: new Date() },
    })
    try {
      await db.news.create({ data: input })
      const list = await call('GET', '/public/news?type=SUPPORT_POLICY&pageSize=1')
      assert.equal(list.status, 200)
      assert.equal(list.meta.pageSize, 1)
      assert.equal(list.data[0].id, published.id)
    } finally {
      await db.news.deleteMany({ where: { authorId: admin.id, title: tag } })
    }
  })
  await t.test('Origin thiếu hoặc khác origin ứng dụng không thể đăng xuất Buyer', async () => {
    for (const originHeader of [null, 'http://elsewhere.test']) {
      const denied = await call('POST', '/auth/logout', b.cookie, undefined, originHeader)
      assert.equal(denied.status, 403)
      assert.equal(denied.error.code, 'CSRF_REJECTED')
      assert.equal((await call('GET', '/auth/me', b.cookie)).data.id, b.id)
    }
    assert.equal((await call('POST', '/auth/logout', b.cookie)).status, 204)
  })
  await t.test('Giới hạn đăng nhập sai trả đúng mã lỗi và không cấp phiên', async () => {
    const email = 'An-' + tag + '@example.test'
    for (let attempt = 1; attempt <= 10; attempt++) {
      const denied = await call('POST', '/auth/login', null, { email, password: 'sai' })
      assert.equal(denied.status, 401)
      assert.equal(denied.cookie, undefined)
    }
    const limited = await call('POST', '/auth/login', null, { email, password })
    assert.equal(limited.status, 429)
    assert.equal(limited.error.code, 'TOO_MANY_ATTEMPTS')
    assert.equal(limited.cookie, undefined)
  })
})
