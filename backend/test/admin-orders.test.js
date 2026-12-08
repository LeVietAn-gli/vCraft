import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { installAuth } from '../src/modules/auth/auth.js'
import { adminOrderQuery, buyerOrderQuery } from '../src/modules/buyer/buyer.schema.js'
import { buyerRoutes } from '../src/modules/buyer/buyer.routes.js'
import { createMedia } from '../src/modules/media/media.service.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

test('Bộ lọc đơn hàng: Admin có workshopId và q, Buyer thì không', () => {
  const workshopId = randomUUID()
  assert.deepEqual(adminOrderQuery.parse({ q: ' coc ', workshopId, pageSize: '5' }), {
    q: 'coc',
    workshopId,
    page: 1,
    limit: 5,
  })
  assert.equal(adminOrderQuery.safeParse({ workshopId: 'abc' }).success, false)
  assert.equal(adminOrderQuery.safeParse({ q: 'x'.repeat(101) }).success, false)
  assert.equal(adminOrderQuery.safeParse({ status: 'ASSIGNED' }).success, false)
  assert.equal(buyerOrderQuery.safeParse({ status: 'READY', page: '2' }).success, true)
  assert.equal(buyerOrderQuery.safeParse({ q: 'coc' }).success, false)
  assert.equal(buyerOrderQuery.safeParse({ workshopId }).success, false)
})

const url = process.env.VCRAFT_TEST_DATABASE_URL
test('Admin xem đơn toàn làng qua HTTP và PostgreSQL', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID(),
    short = tag.slice(0, 8),
    origin = 'http://admin-orders.test',
    password = randomUUID()
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media: createMedia(tmpdir(), 1),
    origin,
    supplementalRoutes: [buyerRoutes(db)],
    installSession: (app) => {
      store = installAuth(app, { db, connectionString: url, secret: randomUUID(), secure: false })
    },
  }).listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
  const users = [],
    studios = [],
    batches = [],
    rfqs = []
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await store.close()
    await db.order.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.allocationPlanItem.deleteMany({ where: { plan: { rfqId: { in: rfqs } } } })
    await db.allocationPlan.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.bid.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.rfq.deleteMany({ where: { id: { in: rfqs } } })
    await db.productionBatch.deleteMany({ where: { id: { in: batches } } })
    await db.workshop.deleteMany({ where: { id: { in: studios } } })
    await db.session.deleteMany({
      where: { OR: users.map((userId) => ({ sess: { path: ['userId'], equals: userId } })) },
    })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.$disconnect()
  })
  const call = (method, path, cookie, body) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          method,
          path: '/api' + path,
          host: '127.0.0.1',
          port: server.address().port,
          headers: {
            Origin: origin,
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
                cookie: res.headers['set-cookie']?.[0].split(';')[0],
                ...(data ? JSON.parse(data) : {}),
              }),
            )
        },
      )
      req.on('error', reject)
      req.end(body ? JSON.stringify(body) : undefined)
    })
  async function account(prefix, role) {
    const email = prefix + '-' + tag + '@example.test'
    const profile = { email, password, fullName: prefix + ' ' + short, phone: '0900000000' }
    const signup = await call('POST', '/auth/register', null, profile)
    users.push(signup.data.id)
    if (role !== 'BUYER') await db.user.update({ where: { id: signup.data.id }, data: { role } })
    const login = await call('POST', '/auth/login', null, { email, password })
    return { id: signup.data.id, cookie: login.cookie, fullName: profile.fullName }
  }
  const admin = await account('QuanLy', 'ADMIN'),
    buyer = await account('KhachMot', 'BUYER'),
    other = await account('KhachHai', 'BUYER'),
    artisan = await account('Tho', 'ARTISAN')
  async function addStudio(label) {
    const owner = await db.user.create({
      data: {
        email: label + tag + '@example.test',
        role: 'ARTISAN',
        passwordHash: 'unused',
        fullName: 'Chủ ' + label,
      },
    })
    users.push(owner.id)
    const row = await db.workshop.create({
      data: {
        ownerId: owner.id,
        name: 'Xưởng ' + label,
        slug: label + '-' + tag,
        address: 'Bát Tràng',
        status: 'APPROVED',
      },
    })
    studios.push(row.id)
    return row
  }
  async function addBatch(studio, n, isPublic) {
    const row = await db.productionBatch.create({
      data: {
        workshopId: studio.id,
        batchCode: 'LT-' + short + '-' + n,
        name: 'Lô ' + n,
        isPublic,
      },
    })
    batches.push(row.id)
    return row
  }
  const day = 86400000,
    yesterday = new Date(Date.now() - day),
    later = new Date(Date.now() + 30 * day)
  // Tạo thẳng RFQ → bid → phương án → đơn → nhiệm vụ; luồng duyệt phương án đã có test riêng.
  async function addOrder(n, owner, title, status, createdAt, tasks) {
    const quantity = tasks.reduce((sum, task) => sum + task.quantity, 0)
    const total = tasks.reduce((sum, task) => sum + task.quantity * task.price, 0)
    const rfq = await db.rfq.create({
      data: {
        code: 'RT-' + short + '-' + n,
        buyerId: owner.id,
        title,
        description: 'Đơn thử ' + n,
        quantity,
        contactName: owner.fullName,
        contactPhone: '0900000000',
        deliveryAddress: 'Số ' + n + ' Xuân Thủy, Hà Nội',
        requiredBy: later,
        status: status === 'DELIVERED' ? 'DELIVERED' : 'IN_PRODUCTION',
      },
    })
    rfqs.push(rfq.id)
    const plan = await db.allocationPlan.create({
      data: {
        rfqId: rfq.id,
        createdById: admin.id,
        status: 'ACCEPTED',
        totalQuantity: quantity,
        totalAmount: total,
      },
    })
    const order = await db.order.create({
      data: {
        code: 'OT-' + short + '-' + n,
        rfqId: rfq.id,
        planId: plan.id,
        buyerId: owner.id,
        totalAmount: total,
        status,
        createdAt,
      },
    })
    for (const task of tasks) {
      const bid = await db.bid.create({
        data: {
          rfqId: rfq.id,
          workshopId: task.studio.id,
          quantityOffered: task.quantity,
          unitPrice: task.price,
          leadTimeDays: 10,
          status: 'ACCEPTED',
          lockedAt: new Date(),
        },
      })
      const item = await db.allocationPlanItem.create({
        data: {
          planId: plan.id,
          bidId: bid.id,
          workshopId: task.studio.id,
          quantity: task.quantity,
          unitPrice: task.price,
          lineTotal: task.quantity * task.price,
          dueDate: task.due,
        },
      })
      await db.productionTask.create({
        data: {
          orderId: order.id,
          workshopId: task.studio.id,
          planItemId: item.id,
          quantity: task.quantity,
          completedQuantity: task.done,
          unitPrice: task.price,
          dueDate: task.due,
          status: task.status,
          batchId: task.batch?.id,
          handedOverAt: task.handedOver ? new Date() : null,
        },
      })
    }
    return order
  }
  const lam = await addStudio('lam'),
    nau = await addStudio('nau'),
    trang = await addStudio('trang')
  const hidden = await addBatch(lam, 1, false),
    shown = await addBatch(nau, 2, true)
  // Đơn 1: xưởng nâu đã bàn giao dù quá hạn nên đơn không trễ; lô của xưởng lam chưa công khai.
  const first = await addOrder(
    1,
    buyer,
    'Cốc men lam ' + short,
    'IN_PRODUCTION',
    new Date('2026-01-03T00:00:00Z'),
    [
      {
        studio: lam,
        quantity: 100,
        done: 40,
        price: 42000,
        due: later,
        status: 'IN_PROGRESS',
        batch: hidden,
      },
      {
        studio: nau,
        quantity: 50,
        done: 50,
        price: 30000,
        due: yesterday,
        status: 'COMPLETED',
        handedOver: true,
      },
    ],
  )
  // Đơn 2: xưởng nâu chưa bàn giao mà đã quá hạn.
  const second = await addOrder(
    2,
    other,
    'Bát ăn cơm ' + short,
    'IN_PRODUCTION',
    new Date('2026-01-02T00:00:00Z'),
    [
      {
        studio: nau,
        quantity: 80,
        done: 10,
        price: 25000,
        due: yesterday,
        status: 'IN_PROGRESS',
        batch: shown,
      },
    ],
  )
  const third = await addOrder(
    3,
    other,
    'Đĩa trang trí ' + short,
    'READY',
    new Date('2026-01-01T00:00:00Z'),
    [
      {
        studio: trang,
        quantity: 30,
        done: 30,
        price: 50000,
        due: later,
        status: 'COMPLETED',
        handedOver: true,
      },
    ],
  )
  const codes = (result) => result.data.map((row) => row.code)
  const list = (query, cookie = admin.cookie) => call('GET', '/orders?' + query, cookie)

  await t.test('Chỉ Admin dùng được bộ lọc đơn toàn làng', async () => {
    assert.equal((await list('')).status, 200)
    assert.equal((await list('', null)).status, 401)
    assert.equal((await list('', artisan.cookie)).status, 403)
    assert.equal((await call('GET', '/orders/' + first.id, artisan.cookie)).status, 403)
    for (const query of ['q=' + short, 'workshopId=' + lam.id]) {
      const refused = await list(query, buyer.cookie)
      assert.equal(refused.status, 400)
      assert.equal(refused.error.code, 'VALIDATION_ERROR')
    }
    const own = await list('pageSize=50', buyer.cookie)
    assert.equal(own.status, 200)
    assert.ok(codes(own).includes(first.code))
    assert.equal(codes(own).includes(second.code), false)
    assert.equal((await call('GET', '/orders/' + second.id, buyer.cookie)).status, 404)
  })
  await t.test('Lọc theo xưởng, trạng thái và từ khóa', async () => {
    assert.deepEqual(codes(await list('workshopId=' + nau.id)), [first.code, second.code])
    assert.deepEqual(codes(await list('workshopId=' + trang.id)), [third.code])
    assert.deepEqual(codes(await list('q=' + short + '&status=READY')), [third.code])
    assert.deepEqual(codes(await list('status=IN_PRODUCTION&workshopId=' + trang.id)), [])
    // Mã đơn, mã RFQ, tên RFQ và tên Buyer; không phân biệt hoa thường.
    assert.deepEqual(codes(await list('q=' + first.code.toLowerCase())), [first.code])
    assert.deepEqual(codes(await list('q=rt-' + short + '-2')), [second.code])
    assert.deepEqual(codes(await list('q=' + encodeURIComponent('BÁT ĂN CƠM ' + short))), [
      second.code,
    ])
    assert.deepEqual(codes(await list('q=' + encodeURIComponent(other.fullName))), [
      second.code,
      third.code,
    ])
    assert.equal((await list('q=khong-co-' + tag)).meta.total, 0)
    assert.equal((await list('workshopId=' + randomUUID())).meta.total, 0)
    assert.equal((await list('workshopId=abc')).status, 400)
    assert.equal((await list('q=' + 'x'.repeat(101))).status, 400)
    assert.equal((await list('status=ASSIGNED')).status, 400)
  })
  await t.test('Phân trang theo đơn mới nhất trước', async () => {
    const page1 = await list('q=' + short + '&pageSize=2')
    assert.deepEqual(codes(page1), [first.code, second.code])
    assert.deepEqual(page1.meta, { page: 1, limit: 2, total: 3, totalPages: 2 })
    assert.deepEqual(codes(await list('q=' + short + '&pageSize=2&page=2')), [third.code])
  })
  await t.test('Mỗi đơn có Buyer, từng xưởng, tiến độ do server tính và cờ trễ hạn', async () => {
    const [row] = (await list('q=' + first.code)).data
    assert.equal(row.buyer.fullName, buyer.fullName)
    assert.equal(row.rfq.title, 'Cốc men lam ' + short)
    assert.equal(row.totalAmount, '5700000.00')
    assert.deepEqual(row.progress, { quantity: 150, completedQuantity: 90 })
    assert.equal(row.overdue, false)
    assert.deepEqual(
      row.tasks.map((task) => [
        task.workshop.id,
        task.quantity,
        task.completedQuantity,
        task.status,
      ]),
      [
        [nau.id, 50, 50, 'HANDED_OVER'],
        [lam.id, 100, 40, 'IN_PROGRESS'],
      ],
    )
    assert.equal(row.tasks[0].dueDate, yesterday.toISOString().slice(0, 10))
    const [late] = (await list('q=' + second.code)).data
    assert.equal(late.overdue, true)
  })
  await t.test('Chi tiết đơn cho Admin: Buyer, địa chỉ giao, tiền và lô từng xưởng', async () => {
    const { status, data } = await call('GET', '/orders/' + first.id, admin.cookie)
    assert.equal(status, 200)
    assert.equal(data.planId, first.planId)
    assert.deepEqual(data.buyer, {
      fullName: buyer.fullName,
      email: 'khachmot-' + tag + '@example.test',
      phone: '0900000000',
    })
    assert.equal(data.rfq.deliveryAddress, 'Số 1 Xuân Thủy, Hà Nội')
    assert.equal(data.rfq.quantity, 150)
    assert.equal(data.rfq.requiredBy, later.toISOString().slice(0, 10))
    assert.deepEqual(data.progress, { quantity: 150, completedQuantity: 90 })
    assert.equal(data.overdue, false)
    const [handed, working] = data.tasks
    assert.equal(handed.status, 'HANDED_OVER')
    assert.equal(handed.overdue, false)
    assert.ok(handed.handedOverAt)
    assert.equal(working.workshop.id, lam.id)
    assert.equal(working.unitPrice, '42000.00')
    assert.equal(working.lineTotal, '4200000.00')
    assert.equal(working.batchCode, hidden.batchCode)
    assert.equal(working.batchPublic, false)
    const late = (await call('GET', '/orders/' + second.id, admin.cookie)).data
    assert.equal(late.overdue, true)
    assert.equal(late.tasks[0].overdue, true)
    assert.equal(late.tasks[0].batchPublic, true)
    assert.equal((await call('GET', '/orders/' + randomUUID(), admin.cookie)).status, 404)
    assert.equal((await call('GET', '/orders/khong-hop-le', admin.cookie)).status, 400)
  })
  await t.test('Buyer vẫn không thấy mã lô chưa công khai và dữ liệu riêng của Admin', async () => {
    const { data } = await call('GET', '/orders/' + first.id, buyer.cookie)
    const working = data.tasks.find((task) => task.workshopId === lam.id)
    assert.equal(working.batchCode, null)
    assert.equal(Object.hasOwn(working, 'lineTotal'), false)
    assert.equal(Object.hasOwn(data, 'buyer'), false)
  })
})
