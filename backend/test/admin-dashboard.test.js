import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { createApp, requireArtisan } from '../src/app.js'
import { adminRepository } from '../src/modules/admin/admin.repository.js'
import { adminRoutes } from '../src/modules/admin/admin.routes.js'
import { installAuth } from '../src/modules/auth/auth.js'
import { rfqWorkflowRoutes } from '../src/modules/buyer/rfq-workflow.routes.js'
import { createMedia } from '../src/modules/media/media.service.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

const url = process.env.VCRAFT_TEST_DATABASE_URL
test(
  'Dashboard Admin và bộ lọc RFQ đang xử lý qua HTTP và PostgreSQL',
  { skip: !url },
  async (t) => {
    const db = connectDatabase(url)
    const tag = randomUUID(),
      short = tag.slice(0, 8),
      origin = 'http://admin-dashboard.test',
      password = randomUUID()
    let store
    const server = createApp({
      repository: workshopRepository(db),
      media: createMedia(tmpdir(), 1),
      origin,
      supplementalRoutes: [adminRoutes(db), rfqWorkflowRoutes(db, requireArtisan)],
      installSession: (app) => {
        store = installAuth(app, { db, connectionString: url, secret: randomUUID(), secure: false })
      },
    }).listen(0, '127.0.0.1')
    await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
    const users = [],
      rfqs = []
    t.after(async () => {
      await new Promise((resolve) => server.close(resolve))
      await store.close()
      await db.rfq.deleteMany({ where: { id: { in: rfqs } } })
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
                  cacheControl: res.headers['cache-control'],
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
      buyer = await account('Khach', 'BUYER'),
      artisan = await account('Tho', 'ARTISAN')
    const later = new Date(Date.now() + 30 * 86400000)
    const rfqData = (n, status, extra) => ({
      code: 'RD-' + short + '-' + n,
      buyerId: buyer.id,
      title: 'RFQ dashboard ' + n,
      description: 'Yêu cầu thử ' + n,
      quantity: 100,
      contactName: buyer.fullName,
      contactPhone: '0900000000',
      deliveryAddress: 'Bát Tràng',
      requiredBy: later,
      status,
      ...extra,
    })

    await t.test('Chỉ Admin xem được số liệu tổng quan', async () => {
      assert.equal((await call('GET', '/admin/dashboard')).status, 401)
      assert.equal((await call('GET', '/admin/dashboard', buyer.cookie)).status, 403)
      assert.equal((await call('GET', '/admin/dashboard', artisan.cookie)).status, 403)
      const { status, cacheControl, data } = await call('GET', '/admin/dashboard', admin.cookie)
      assert.equal(status, 200)
      assert.equal(cacheControl, 'private, no-store')
      assert.deepEqual(Object.keys(data).sort(), [
        'activeRfqs',
        'ordersInProduction',
        'pendingWorkshops',
      ])
      for (const value of Object.values(data)) assert.ok(Number.isInteger(value) && value >= 0)
    })

    await t.test('Chỉ đếm xưởng PENDING, RFQ SENT/BIDDING và đơn IN_PRODUCTION', async () => {
      // Các file test chạy song song trên cùng CSDL: snapshot RepeatableRead chỉ thấy dữ liệu
      // của chính transaction này, rồi rollback để không để lại gì.
      const rollback = new Error('rollback')
      await assert.rejects(
        db.$transaction(
          async (tx) => {
            const repo = adminRepository(tx)
            const before = await repo.dashboard()
            for (const status of ['PENDING', 'APPROVED', 'REJECTED']) {
              const owner = await tx.user.create({
                data: {
                  email: status + '-' + tag + '@example.test',
                  role: 'ARTISAN',
                  passwordHash: 'unused',
                  fullName: 'Chủ ' + status,
                },
              })
              await tx.workshop.create({
                data: {
                  ownerId: owner.id,
                  name: 'Xưởng ' + status,
                  slug: status.toLowerCase() + '-' + tag,
                  address: 'Bát Tràng',
                  status,
                },
              })
            }
            const statuses = ['DRAFT', 'SENT', 'BIDDING', 'ACCEPTED', 'IN_PRODUCTION', 'DELIVERED']
            for (const [n, status] of statuses.entries())
              await tx.rfq.create({ data: rfqData(n, status) })
            for (const [n, status] of ['IN_PRODUCTION', 'READY', 'DELIVERED'].entries()) {
              const rfq = await tx.rfq.create({
                data: rfqData(10 + n, status === 'DELIVERED' ? 'DELIVERED' : 'IN_PRODUCTION'),
              })
              const plan = await tx.allocationPlan.create({
                data: {
                  rfqId: rfq.id,
                  createdById: admin.id,
                  status: 'ACCEPTED',
                  totalQuantity: 100,
                  totalAmount: 1000000,
                },
              })
              await tx.order.create({
                data: {
                  code: 'OD-' + short + '-' + n,
                  rfqId: rfq.id,
                  planId: plan.id,
                  buyerId: buyer.id,
                  totalAmount: 1000000,
                  status,
                },
              })
            }
            const after = await repo.dashboard()
            assert.deepEqual(
              {
                pendingWorkshops: after.pendingWorkshops - before.pendingWorkshops,
                activeRfqs: after.activeRfqs - before.activeRfqs,
                ordersInProduction: after.ordersInProduction - before.ordersInProduction,
              },
              { pendingWorkshops: 1, activeRfqs: 2, ordersInProduction: 1 },
            )
            throw rollback
          },
          { isolationLevel: 'RepeatableRead', timeout: 20000 },
        ),
        (error) => error === rollback,
      )
      assert.equal(await db.rfq.count({ where: { code: { startsWith: 'RD-' + short } } }), 0)
    })

    await t.test('Bộ lọc ACTIVE chỉ trả RFQ SENT và BIDDING', async () => {
      // createdAt ở tương lai để RFQ của test luôn nằm đầu danh sách (mới nhất trước).
      const createdAt = new Date(Date.now() + 365 * 86400000)
      const made = {}
      for (const [n, status] of ['DRAFT', 'SENT', 'BIDDING', 'ACCEPTED', 'DELIVERED'].entries()) {
        const row = await db.rfq.create({ data: rfqData(20 + n, status, { createdAt }) })
        rfqs.push(row.id)
        made[status] = row.code
      }
      const list = (query) => call('GET', '/admin/rfqs?' + query, admin.cookie)
      const active = await list('status=ACTIVE&pageSize=50')
      assert.equal(active.status, 200)
      assert.ok(active.data.every((row) => ['SENT', 'BIDDING'].includes(row.status)))
      const mine = active.data.filter((row) => row.code.startsWith('RD-' + short))
      assert.deepEqual(mine.map((row) => row.code).sort(), [made.SENT, made.BIDDING].sort())
      // Các giá trị cũ vẫn lọc đúng một trạng thái; DRAFT không thuộc danh sách Admin.
      const sent = await list('status=SENT&pageSize=50')
      assert.ok(sent.data.every((row) => row.status === 'SENT'))
      assert.ok(sent.data.some((row) => row.code === made.SENT))
      assert.equal((await list('status=DRAFT')).status, 400)
      assert.equal((await call('GET', '/admin/rfqs?status=ACTIVE', buyer.cookie)).status, 403)
    })
  },
)
