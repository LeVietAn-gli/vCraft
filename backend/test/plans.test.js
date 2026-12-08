import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { createApp, requireArtisan } from '../src/app.js'
import { installAuth } from '../src/modules/auth/auth.js'
import { rfqWorkflowRoutes } from '../src/modules/buyer/rfq-workflow.routes.js'
import { createMedia } from '../src/modules/media/media.service.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

const url = process.env.VCRAFT_TEST_DATABASE_URL
test('Admin điều phối RFQ và lưu phương án chia đơn', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID(),
    origin = 'http://plans.test',
    password = randomUUID()
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media: createMedia(tmpdir(), 1),
    origin,
    supplementalRoutes: [rfqWorkflowRoutes(db, requireArtisan)],
    installSession: (app) => {
      store = installAuth(app, { db, connectionString: url, secret: randomUUID(), secure: false })
    },
  }).listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
  const users = [],
    studios = [],
    rfqs = []
  const category = await db.category.create({ data: { name: 'Gốm ' + tag, slug: 'gom-' + tag } })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await store.close()
    await db.allocationPlan.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.bid.deleteMany({ where: { rfqId: { in: rfqs } } })
    await db.rfq.deleteMany({ where: { id: { in: rfqs } } })
    await db.workshop.deleteMany({ where: { id: { in: studios } } })
    await db.category.delete({ where: { id: category.id } })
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
    const profile = { email, password, fullName: prefix, phone: '0900000000' }
    const signup = await call('POST', '/auth/register', null, profile)
    users.push(signup.data.id)
    if (role !== 'BUYER') await db.user.update({ where: { id: signup.data.id }, data: { role } })
    const login = await call('POST', '/auth/login', null, { email, password })
    return { id: signup.data.id, cookie: login.cookie }
  }
  async function addStudio(label) {
    const owner = await db.user.create({
      data: {
        email: label + tag + '@example.test',
        role: 'ARTISAN',
        passwordHash: 'unused',
        fullName: label,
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
        categories: { create: { categoryId: category.id } },
      },
    })
    studios.push(row.id)
    return row
  }
  const admin = await account('QuanLy', 'ADMIN'),
    buyer = await account('Mua', 'BUYER'),
    artisan = await account('Tho', 'ARTISAN')
  const [first, second, third] = [
    await addStudio('mot'),
    await addStudio('hai'),
    await addStudio('ba'),
  ]
  const day = 86400000
  async function addRfq() {
    const row = await db.rfq.create({
      data: {
        code: 'T-' + randomUUID().slice(0, 8),
        buyerId: buyer.id,
        categoryId: category.id,
        title: 'Đặt bát men lam',
        description: 'Bát ăn cơm',
        quantity: 100,
        bidDeadline: new Date(Date.now() + day),
        requiredBy: new Date(Date.now() + 30 * day),
        contactName: 'Mua',
        deliveryAddress: 'Hà Nội',
        status: 'BIDDING',
        sentAt: new Date(),
      },
    })
    rfqs.push(row.id)
    return row
  }
  const addBid = (rfq, workshop, quantityOffered, settings = {}) =>
    db.bid.create({
      data: {
        rfqId: rfq.id,
        workshopId: workshop.id,
        quantityOffered,
        unitPrice: '12000.50',
        leadTimeDays: 10,
        completionAt: new Date(Date.now() + 10 * day),
        ...settings,
      },
    })
  const rfq = await addRfq()
  const other = await addRfq()
  const bidA = await addBid(rfq, first, 60)
  const bidB = await addBid(rfq, second, 50)
  const late = await addBid(rfq, third, 30, { completionAt: new Date(Date.now() - day) })
  const foreign = await addBid(other, first, 100)
  await db.rfqInvitation.createMany({
    data: [first, second, third].map(({ id }) => ({ rfqId: rfq.id, workshopId: id })),
  })
  await db.bid.update({ where: { id: bidB.id }, data: { unitPrice: '11000' } })
  const detailPath = '/admin/rfqs/' + rfq.id
  const path = detailPath + '/plan'
  const listed = async () =>
    (await call('GET', '/admin/rfqs?status=BIDDING&limit=50', admin.cookie)).data.find(
      (row) => row.id === rfq.id,
    )

  await t.test('Danh sách và chi tiết RFQ chỉ dành cho Admin', async () => {
    for (const cookie of [null, buyer.cookie, artisan.cookie]) {
      assert.notEqual((await call('GET', '/admin/rfqs', cookie)).status, 200)
      assert.notEqual((await call('GET', detailPath, cookie)).status, 200)
    }
  })
  await t.test('Danh sách RFQ có dữ liệu điều phối', async () => {
    const row = await listed()
    assert.equal(row.buyer.fullName, 'Mua')
    assert.equal(row.category.name, category.name)
    assert.equal(row.unit, 'chiếc')
    assert.ok(row.bidDeadline)
    assert.deepEqual(row._count, { invitations: 3, bids: 3 })
    assert.deepEqual(row.plans, [])
  })
  await t.test('Chi tiết RFQ: báo giá có thành tiền, lời mời có tên xưởng', async () => {
    const { status, data } = await call('GET', detailPath, admin.cookie)
    assert.equal(status, 200)
    assert.equal(data.buyer.fullName, 'Mua')
    assert.equal(data.category.id, category.id)
    assert.deepEqual(data.bids.map((bid) => bid.workshop.name).sort(), [
      'Xưởng ba',
      'Xưởng hai',
      'Xưởng mot',
    ])
    const cheapest = data.bids[0]
    assert.equal(cheapest.id, bidB.id)
    assert.equal(cheapest.unitPrice, '11000.00')
    assert.equal(cheapest.lineTotal, '550000.00')
    assert.equal(cheapest.leadTimeDays, 10)
    assert.equal(cheapest.lockedAt, null)
    assert.deepEqual(data.invitations.map((invitation) => invitation.workshop.name).sort(), [
      'Xưởng ba',
      'Xưởng hai',
      'Xưởng mot',
    ])
    assert.equal(data.invitations[0].status, 'INVITED')
    assert.deepEqual(data.plans, [])
  })
  const save = (allocations, cookie = admin.cookie) => call('PUT', path, cookie, { allocations })
  const plans = () => db.allocationPlan.count({ where: { rfqId: rfq.id } })

  await t.test('Chỉ Admin được lưu phương án', async () => {
    const valid = [{ bidId: bidA.id, quantity: 100 }]
    assert.equal((await save(valid, null)).status, 401)
    assert.equal((await save(valid, buyer.cookie)).status, 403)
    assert.equal((await save(valid, artisan.cookie)).status, 403)
  })
  await t.test('Số lượng 0, âm hoặc lẻ bị chặn ở đúng dòng', async () => {
    for (const quantity of [0, -5, 2.5]) {
      const response = await save([
        { bidId: bidA.id, quantity: 60 },
        { bidId: bidB.id, quantity },
      ])
      assert.equal(response.status, 400)
      assert.equal(response.error.code, 'VALIDATION_ERROR')
      assert.equal(response.error.details[0].field, 'allocations.1.quantity')
    }
  })
  await t.test('Một báo giá xuất hiện hai lần', async () => {
    const response = await save([
      { bidId: bidA.id, quantity: 50 },
      { bidId: bidB.id, quantity: 25 },
      { bidId: bidA.id, quantity: 25 },
    ])
    assert.equal(response.status, 400)
    assert.equal(response.error.code, 'DUPLICATE_BID')
    assert.deepEqual(
      response.error.details.map((detail) => detail.field),
      ['allocations.2.bidId'],
    )
  })
  await t.test('Báo giá của RFQ khác, không tồn tại hoặc hết hạn hoàn thành', async () => {
    const response = await save([
      { bidId: bidA.id, quantity: 40 },
      { bidId: foreign.id, quantity: 20 },
      { bidId: randomUUID(), quantity: 10 },
      { bidId: late.id, quantity: 30 },
    ])
    assert.equal(response.status, 409)
    assert.equal(response.error.code, 'BID_NOT_VALID_FOR_RFQ')
    assert.deepEqual(
      response.error.details.map((detail) => detail.field),
      ['allocations.1.bidId', 'allocations.2.bidId', 'allocations.3.bidId'],
    )
    assert.match(response.error.details[2].message, /Hạn hoàn thành/)
  })
  await t.test('Vượt số lượng xưởng nhận làm được báo ở mọi dòng vi phạm', async () => {
    const response = await save([
      { bidId: bidA.id, quantity: 61 },
      { bidId: bidB.id, quantity: 51 },
    ])
    assert.equal(response.status, 400)
    assert.equal(response.error.code, 'EXCEEDS_COMMITMENT')
    assert.deepEqual(
      response.error.details.map((detail) => [detail.field, detail.message]),
      [
        ['allocations.0.quantity', 'Vượt số lượng xưởng nhận làm (60).'],
        ['allocations.1.quantity', 'Vượt số lượng xưởng nhận làm (50).'],
      ],
    )
  })
  await t.test('Lỗi theo dòng được báo trước lỗi tổng số lượng', async () => {
    const response = await save([{ bidId: bidA.id, quantity: 70 }])
    assert.equal(response.error.code, 'EXCEEDS_COMMITMENT')
  })
  await t.test('Chia thiếu hoặc chia vượt tổng số lượng RFQ', async () => {
    const short = await save([
      { bidId: bidA.id, quantity: 40 },
      { bidId: bidB.id, quantity: 50 },
    ])
    assert.equal(short.status, 400)
    assert.equal(short.error.code, 'QUANTITY_SHORT')
    assert.equal(short.error.message, 'Còn thiếu 10 chiếc so với số lượng RFQ.')
    assert.deepEqual(short.error.details, [{ field: 'allocations', message: short.error.message }])
    const over = await save([
      { bidId: bidA.id, quantity: 60 },
      { bidId: bidB.id, quantity: 45 },
    ])
    assert.equal(over.status, 400)
    assert.equal(over.error.code, 'QUANTITY_OVER')
    assert.equal(over.error.message, 'Vượt 5 chiếc so với số lượng RFQ.')
    assert.equal(await plans(), 0)
  })
  await t.test('Lưu hợp lệ rồi lưu lỗi: bản nháp cũ giữ nguyên', async () => {
    const saved = await save([
      { bidId: bidA.id, quantity: 60 },
      { bidId: bidB.id, quantity: 40 },
    ])
    assert.equal(saved.status, 200)
    assert.equal(saved.data.status, 'DRAFT')
    assert.equal(saved.data.totalQuantity, 100)
    assert.equal(Number(saved.data.totalAmount), 1160030)
    const failed = await save([
      { bidId: bidA.id, quantity: 60 },
      { bidId: bidB.id, quantity: 39 },
    ])
    assert.equal(failed.error.code, 'QUANTITY_SHORT')
    assert.equal(await plans(), 1)
    const items = await db.allocationPlanItem.findMany({
      where: { planId: saved.data.id },
      orderBy: { quantity: 'desc' },
    })
    assert.deepEqual(
      items.map((item) => item.quantity),
      [60, 40],
    )
  })
  await t.test('Sau khi lưu: danh sách và chi tiết hiện phương án nháp', async () => {
    const row = await listed()
    assert.equal(row.plans[0].status, 'DRAFT')
    const { data } = await call('GET', detailPath, admin.cookie)
    const [plan] = data.plans
    assert.equal(plan.status, 'DRAFT')
    assert.equal(plan.totalAmount, '1160030.00')
    const item = plan.items.find(({ bidId }) => bidId === bidA.id)
    assert.equal(item.quantity, 60)
    assert.equal(item.unitPrice, '12000.50')
    assert.equal(item.lineTotal, '720030.00')
    assert.equal(item.workshop.name, 'Xưởng mot')
  })
})
