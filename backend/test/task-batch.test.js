import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import express from 'express'
import qrcode from 'qrcode'
import { taskRoutes } from '../src/modules/tasks/tasks.routes.js'
import { requireArtisan } from '../src/app.js'
import { errorHandler } from '../src/errors.js'
import { batchRepository } from '../src/modules/production/batches.repository.js'
import { buyerRepository } from '../src/modules/buyer/buyer.repository.js'
import { ordersService } from '../src/modules/buyer/orders.service.js'
import { demoDataRoutes } from '../src/demo/routes.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

async function http(t, db, actors, withTrace = false) {
  const app = express()
  app.use(express.json(), (req, _res, next) => {
    req.user = actors[req.get('x-test-actor')]
    next()
  })
  app.use('/api', taskRoutes(db, requireArtisan))
  if (withTrace)
    app.use(
      '/api',
      demoDataRoutes({
        repository: workshopRepository(db),
        origin: 'https://vcraft.example.test',
        requireArtisan,
      }),
    )
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return async (path, actor, body) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method: body ? 'PATCH' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(actor && { 'x-test-actor': actor }) },
      ...(body && { body: JSON.stringify(body) }),
    })
    const bytes = Buffer.from(await response.arrayBuffer())
    return {
      status: response.status,
      bytes,
      ...(response.headers.get('content-type')?.includes('application/json')
        ? JSON.parse(bytes)
        : {}),
    }
  }
}

test('API gắn lô yêu cầu Artisan, UUID hợp lệ và expectedBatchId', async (t) => {
  const send = await http(t, {}, { artisan: { role: 'ARTISAN' }, buyer: { role: 'BUYER' } })
  const path = '/tasks/' + randomUUID() + '/batch'
  assert.equal((await send(path, null, { batchId: null, expectedBatchId: null })).status, 401)
  assert.equal((await send(path, 'buyer', { batchId: null, expectedBatchId: null })).status, 403)
  assert.equal(
    (await send(path, 'artisan', { batchId: 'not-a-uuid', expectedBatchId: null })).status,
    400,
  )
  assert.equal((await send(path, 'artisan', { batchId: null })).status, 400)
})

const url = process.env.VCRAFT_TEST_DATABASE_URL
test(
  'Gắn lô qua HTTP/PostgreSQL, quyền sở hữu, QR, xung đột và bàn giao hai xưởng',
  { skip: !url },
  async (t) => {
    const db = connectDatabase(url)
    const tag = randomUUID().slice(0, 8)
    const users = [],
      workshops = [],
      rfqs = []
    t.after(async () => {
      await db.order.deleteMany({ where: { rfqId: { in: rfqs } } })
      await db.allocationPlan.deleteMany({ where: { rfqId: { in: rfqs } } })
      await db.bid.deleteMany({ where: { rfqId: { in: rfqs } } })
      await db.rfq.deleteMany({ where: { id: { in: rfqs } } })
      await db.productionBatch.deleteMany({ where: { workshopId: { in: workshops } } })
      await db.workshop.deleteMany({ where: { id: { in: workshops } } })
      await db.user.deleteMany({ where: { id: { in: users } } })
      await db.$disconnect()
    })
    async function user(role) {
      const row = await db.user.create({
        data: {
          email: randomUUID() + '@example.test',
          fullName: 'Task batch test',
          passwordHash: 'test-only',
          role,
        },
      })
      users.push(row.id)
      return row
    }
    const buyer = await user('BUYER'),
      admin = await user('ADMIN'),
      artisan = await user('ARTISAN'),
      other = await user('ARTISAN')
    async function workshop(owner) {
      const row = await db.workshop.create({
        data: {
          ownerId: owner.id,
          slug: 'task-' + randomUUID(),
          name: 'Task workshop',
          address: 'Bat Trang',
          status: 'APPROVED',
        },
      })
      workshops.push(row.id)
      return row
    }
    const own = await workshop(artisan),
      foreign = await workshop(other)
    const rfq = await db.rfq.create({
      data: {
        code: 'RQ-' + tag,
        buyerId: buyer.id,
        title: 'Task batch RFQ',
        description: 'Test',
        quantity: 10,
        contactName: 'Buyer',
        deliveryAddress: 'Ha Noi',
        status: 'ACCEPTED',
      },
    })
    rfqs.push(rfq.id)
    const plan = await db.allocationPlan.create({
      data: {
        rfqId: rfq.id,
        createdById: admin.id,
        status: 'ACCEPTED',
        totalQuantity: 10,
        totalAmount: 1000,
      },
    })
    const order = await db.order.create({
      data: {
        code: 'OD-' + tag,
        rfqId: rfq.id,
        planId: plan.id,
        buyerId: buyer.id,
        totalAmount: 1000,
      },
    })
    const due = new Date(Date.now() + 86400000 * 10)
    async function task(studio) {
      const bid = await db.bid.create({
        data: {
          rfqId: rfq.id,
          workshopId: studio.id,
          quantityOffered: 5,
          unitPrice: 100,
          leadTimeDays: 1,
        },
      })
      const item = await db.allocationPlanItem.create({
        data: {
          planId: plan.id,
          bidId: bid.id,
          workshopId: studio.id,
          quantity: 5,
          unitPrice: 100,
          lineTotal: 500,
          dueDate: due,
        },
      })
      return db.productionTask.create({
        data: {
          orderId: order.id,
          workshopId: studio.id,
          planItemId: item.id,
          quantity: 5,
          unitPrice: 100,
          dueDate: due,
        },
      })
    }
    const assigned = await task(own),
      second = await task(foreign)
    async function batch(studio, name, isPublic = false, status = 'PLANNED') {
      return db.productionBatch.create({
        data: { workshopId: studio.id, batchCode: name + '-' + tag, name, isPublic, status },
      })
    }
    const privateBatch = await batch(own, 'PRIVATE'),
      publicA = await batch(own, 'PUBLIC-A', true),
      publicB = await batch(own, 'PUBLIC-B', true)
    const cancelled = await batch(own, 'CANCELLED', false, 'CANCELLED'),
      foreignBatch = await batch(foreign, 'FOREIGN')
    const send = await http(t, db, { artisan, other, buyer }, true)
    const path = '/tasks/' + assigned.id + '/batch'
    const link = (batchId, expectedBatchId = null, actor = 'artisan') =>
      send(path, actor, { batchId, expectedBatchId })
    const orders = ordersService(buyerRepository(db))
    assert.equal((await link(foreignBatch.id)).status, 404)
    assert.equal((await link(privateBatch.id, null, 'other')).status, 404)
    assert.equal((await link(cancelled.id)).status, 409)
    assert.equal((await link(privateBatch.id)).status, 200)
    assert.equal(
      (await orders.buyerDetail(buyer.id, order.id)).tasks.find((r) => r.id === assigned.id)
        .batchCode,
      null,
    )
    assert.equal((await send('/public/batches/' + privateBatch.batchCode + '/qr')).status, 404)
    await batchRepository(db).update(artisan.id, privateBatch.id, { isPublic: true })
    assert.equal(
      (await orders.buyerDetail(buyer.id, order.id)).tasks.find((r) => r.id === assigned.id)
        .batchCode,
      privateBatch.batchCode,
    )
    const image = await send('/public/batches/' + privateBatch.batchCode + '/qr')
    assert.equal(image.status, 200)
    assert.deepEqual(
      image.bytes,
      await qrcode.toBuffer('https://vcraft.example.test/truy-xuat/' + privateBatch.batchCode, {
        width: 320,
        margin: 4,
      }),
    )
    await db.workshop.update({ where: { id: own.id }, data: { status: 'PENDING' } })
    assert.equal((await link(publicA.id, privateBatch.id)).status, 403)
    assert.equal(
      (await orders.buyerDetail(buyer.id, order.id)).tasks.find((r) => r.id === assigned.id)
        .batchCode,
      null,
    )
    assert.equal((await send('/public/batches/' + privateBatch.batchCode + '/qr')).status, 404)
    await db.workshop.update({ where: { id: own.id }, data: { status: 'APPROVED' } })

    // Hai tab cùng sửa: một kết quả thành công, một nhận conflict.
    const responses = await Promise.all([
      link(publicA.id, privateBatch.id),
      link(publicB.id, privateBatch.id),
    ])
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
    const winner = responses.find((r) => r.status === 200).data.batch.id
    assert.equal((await link(winner, privateBatch.id)).status, 200)
    const unchanged = await db.productionTask.findUniqueOrThrow({ where: { id: assigned.id } })
    assert.equal(unchanged.status, 'ASSIGNED')
    assert.equal(unchanged.completedQuantity, 0)
    assert.equal((await link(null, winner)).status, 200)
    assert.equal((await link(privateBatch.id)).status, 200)
    assert.equal(
      (
        await send('/artisan/tasks/' + assigned.id, 'artisan', {
          event: 'PROGRESS',
          completedQuantity: 0,
        })
      ).status,
      200,
    )
    assert.equal(
      (
        await send('/artisan/tasks/' + assigned.id, 'artisan', {
          event: 'COMPLETE',
          completedQuantity: 5,
        })
      ).status,
      200,
    )
    assert.equal((await link(publicA.id, privateBatch.id)).status, 200)
    assert.equal(
      (await send('/artisan/tasks/' + assigned.id, 'artisan', { event: 'HAND_OVER' })).status,
      200,
    )
    assert.equal((await link(null, publicA.id)).status, 409)
    assert.equal((await link(publicA.id, privateBatch.id)).status, 200)

    assert.equal(
      (
        await send('/tasks/' + second.id + '/batch', 'other', {
          batchId: foreignBatch.id,
          expectedBatchId: null,
        })
      ).status,
      200,
    )
    for (const [event, completedQuantity] of [
      ['PROGRESS', 0],
      ['COMPLETE', 5],
      ['HAND_OVER', 5],
    ])
      assert.equal(
        (await send('/artisan/tasks/' + second.id, 'other', { event, completedQuantity })).status,
        200,
      )
    assert.equal((await db.order.findUniqueOrThrow({ where: { id: order.id } })).status, 'READY')
    await orders.receive(buyer.id, order.id)
    assert.equal(
      (await db.order.findUniqueOrThrow({ where: { id: order.id } })).status,
      'DELIVERED',
    )
    assert.equal((await link(publicB.id, publicA.id)).status, 409)
  },
)
