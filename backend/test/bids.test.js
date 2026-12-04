import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { createApp, requireArtisan } from '../src/app.js'
import { installAuth } from '../src/modules/auth/auth.js'
import { bidRoutes } from '../src/modules/bids/bids.routes.js'
import { bidBody } from '../src/modules/bids/bids.schema.js'
import { invitationRoutes } from '../src/modules/invitations/invitations.routes.js'
import { createMedia } from '../src/modules/media/media.service.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

const offer = { quantityOffered: 40, unitPrice: '12500.50', leadTimeDays: 14, note: 'Men lam' }

test('Báo giá kiểm tra dữ liệu đầu vào', () => {
  assert.deepEqual(bidBody.parse(offer), offer)
  assert.equal(bidBody.parse({ ...offer, unitPrice: 42000 }).unitPrice, '42000')
  assert.equal(bidBody.parse({ ...offer, note: '   ' }).note, null)
  assert.equal(bidBody.parse({ ...offer, note: undefined }).note, null)
  for (const invalid of [
    { quantityOffered: 0 },
    { quantityOffered: 1.5 },
    { quantityOffered: '40' },
    { unitPrice: '0' },
    { unitPrice: '-5' },
    { unitPrice: '1.234' },
    { leadTimeDays: 0 },
    { leadTimeDays: 2.5 },
    { note: 'x'.repeat(2001) },
    { status: 'ACCEPTED' },
    { lockedAt: null },
  ]) {
    assert.equal(
      bidBody.safeParse({ ...offer, ...invalid }).success,
      false,
      JSON.stringify(invalid),
    )
  }
  assert.equal(bidBody.safeParse({ quantityOffered: 1, unitPrice: '1' }).success, false)
})

const url = process.env.VCRAFT_TEST_DATABASE_URL
test('Artisan gửi, sửa và xem lại báo giá qua HTTP và PostgreSQL', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID(),
    origin = 'http://bids.test',
    password = randomUUID()
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media: createMedia(tmpdir(), 1),
    origin,
    supplementalRoutes: [bidRoutes(db, requireArtisan), invitationRoutes(db, requireArtisan)],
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
                cacheControl: res.headers['cache-control'],
                cookie: res.headers['set-cookie']?.[0].split(';')[0],
                ...(data ? JSON.parse(data) : {}),
              }),
            )
        },
      )
      req.on('error', reject)
      req.end(body ? JSON.stringify(body) : undefined)
    })
  async function account(prefix, role, workshop) {
    const email = prefix + '-' + tag + '@example.test'
    const profile = { email, password, fullName: prefix, phone: '0900000000' }
    const signup = await call('POST', '/auth/register', null, profile)
    users.push(signup.data.id)
    if (role !== 'BUYER') await db.user.update({ where: { id: signup.data.id }, data: { role } })
    if (workshop) {
      const row = await db.workshop.create({
        data: {
          ownerId: signup.data.id,
          name: 'Xưởng ' + prefix,
          slug: prefix.toLowerCase() + '-' + tag,
          address: 'Bát Tràng',
          status: workshop,
          categories: { create: { categoryId: category.id } },
        },
      })
      studios.push(row.id)
    }
    const login = await call('POST', '/auth/login', null, { email, password })
    return { id: signup.data.id, cookie: login.cookie, workshopId: studios.at(-1) }
  }
  const buyer = await account('Mua', 'BUYER'),
    admin = await account('QuanLy', 'ADMIN'),
    invited = await account('Moi', 'ARTISAN', 'APPROVED'),
    second = await account('Hai', 'ARTISAN', 'APPROVED'),
    outsider = await account('Ngoai', 'ARTISAN', 'APPROVED'),
    pending = await account('Cho', 'ARTISAN', 'PENDING')
  const day = 86400000
  async function addRfq(settings = {}, guests = [invited, second, pending]) {
    const row = await db.rfq.create({
      data: {
        code: 'T-' + randomUUID().slice(0, 8),
        buyerId: buyer.id,
        categoryId: category.id,
        title: 'Đặt bát men lam',
        description: 'Bát ăn cơm',
        quantity: 100,
        bidDeadline: new Date(Date.now() + day),
        requiredBy: new Date(Date.now() + 7 * day),
        contactName: 'Mua',
        deliveryAddress: 'Hà Nội',
        status: 'SENT',
        sentAt: new Date(),
        invitations: { create: guests.map(({ workshopId }) => ({ workshopId })) },
        ...settings,
      },
    })
    rfqs.push(row.id)
    return row
  }
  const bid = (rfq, cookie, body = offer) =>
    call('PUT', '/rfqs/' + rfq.id + '/bids/mine', cookie, body)
  const rfq = await addRfq()

  await t.test('Chỉ Artisan có xưởng đã duyệt và được mời mới báo giá được', async () => {
    assert.equal((await bid(rfq, null)).status, 401)
    assert.equal((await bid(rfq, buyer.cookie)).status, 403)
    assert.equal((await bid(rfq, admin.cookie)).status, 403)
    const notApproved = await bid(rfq, pending.cookie)
    assert.equal(notApproved.status, 403)
    assert.equal(notApproved.error.code, 'WORKSHOP_NOT_APPROVED')
    const notInvited = await bid(rfq, outsider.cookie)
    assert.equal(notInvited.status, 404)
    assert.equal(notInvited.error.code, 'RFQ_NOT_FOUND')
    assert.equal((await bid({ id: randomUUID() }, invited.cookie)).status, 404)
    assert.equal((await bid({ id: 'khong-hop-le' }, invited.cookie)).status, 400)
    assert.equal(await db.bid.count({ where: { rfqId: rfq.id } }), 0)
  })
  await t.test('Dữ liệu không hợp lệ hoặc vượt số lượng RFQ thì không lưu', async () => {
    assert.equal((await bid(rfq, invited.cookie, { ...offer, unitPrice: '0' })).status, 400)
    assert.equal((await bid(rfq, invited.cookie, { ...offer, extra: 1 })).status, 400)
    const over = await bid(rfq, invited.cookie, { ...offer, quantityOffered: 101 })
    assert.equal(over.status, 400)
    assert.equal(over.error.code, 'VALIDATION_ERROR')
    assert.equal(over.error.details[0].field, 'quantityOffered')
    assert.equal(await db.bid.count({ where: { rfqId: rfq.id } }), 0)
    assert.equal((await db.rfq.findUniqueOrThrow({ where: { id: rfq.id } })).status, 'SENT')
  })
  await t.test(
    'Báo giá lần đầu: tạo bid, RFQ sang BIDDING, lời mời sang BID_SUBMITTED',
    async () => {
      const created = await bid(rfq, invited.cookie, { ...offer, quantityOffered: 100 })
      assert.equal(created.status, 201)
      assert.equal(created.cacheControl, 'private, no-store')
      assert.equal(created.data.rfqId, rfq.id)
      assert.equal(created.data.status, 'SUBMITTED')
      assert.equal(created.data.unitPrice, '12500.50')
      assert.equal(created.data.lineTotal, '1250050.00')
      assert.equal(created.data.lockedAt, null)
      assert.equal((await db.rfq.findUniqueOrThrow({ where: { id: rfq.id } })).status, 'BIDDING')
      const invitation = await db.rfqInvitation.findFirstOrThrow({
        where: { rfqId: rfq.id, workshopId: invited.workshopId },
      })
      assert.equal(invitation.status, 'BID_SUBMITTED')
      const other = await db.rfqInvitation.findFirstOrThrow({
        where: { rfqId: rfq.id, workshopId: second.workshopId },
      })
      assert.equal(other.status, 'INVITED')
    },
  )
  await t.test(
    'Gửi lại thì sửa đúng bid cũ; xưởng thứ hai báo giá khi RFQ đã BIDDING',
    async () => {
      const edited = await bid(rfq, invited.cookie, {
        quantityOffered: 60,
        unitPrice: 42000,
        leadTimeDays: 21,
        note: '  ',
      })
      assert.equal(edited.status, 200)
      assert.equal(edited.data.quantityOffered, 60)
      assert.equal(edited.data.unitPrice, '42000.00')
      assert.equal(edited.data.lineTotal, '2520000.00')
      assert.equal(edited.data.note, null)
      assert.equal(
        await db.bid.count({ where: { rfqId: rfq.id, workshopId: invited.workshopId } }),
        1,
      )
      const secondBid = await bid(rfq, second.cookie)
      assert.equal(secondBid.status, 201)
      assert.equal((await db.rfq.findUniqueOrThrow({ where: { id: rfq.id } })).status, 'BIDDING')
    },
  )
  await t.test('Chi tiết lời mời trả RFQ id và đúng báo giá của xưởng mình', async () => {
    const invitationOf = async (artisan) =>
      (
        await db.rfqInvitation.findFirstOrThrow({
          where: { rfqId: rfq.id, workshopId: artisan.workshopId },
        })
      ).id
    const mine = await call('GET', '/invitations/' + (await invitationOf(invited)), invited.cookie)
    assert.equal(mine.status, 200)
    assert.equal(mine.data.rfq.id, rfq.id)
    assert.equal(mine.data.bid.quantityOffered, 60)
    assert.equal(mine.data.bid.unitPrice, '42000.00')
    assert.equal(mine.data.bid.lineTotal, '2520000.00')
    assert.equal(mine.data.bid.lockedAt, null)
    assert.equal(Object.hasOwn(mine.data.bid, 'workshopId'), false)
    const theirs = await call('GET', '/invitations/' + (await invitationOf(second)), second.cookie)
    assert.equal(theirs.data.bid.quantityOffered, offer.quantityOffered)
    assert.notEqual(theirs.data.bid.id, mine.data.bid.id)
    const list = await call('GET', '/invitations', invited.cookie)
    assert.ok(list.data.some((row) => row.rfq.id === rfq.id))
    const fresh = await addRfq()
    const unanswered = await db.rfqInvitation.findFirstOrThrow({
      where: { rfqId: fresh.id, workshopId: invited.workshopId },
    })
    const viewed = await call('PATCH', '/invitations/' + unanswered.id + '/view', invited.cookie)
    assert.equal(viewed.data.rfq.id, fresh.id)
    assert.equal(viewed.data.bid, null)
  })
  await t.test('Bid đã khóa trong phương án thì không sửa được', async () => {
    const lockedAt = new Date()
    await db.bid.updateMany({
      where: { rfqId: rfq.id, workshopId: invited.workshopId },
      data: { lockedAt },
    })
    const locked = await bid(rfq, invited.cookie, { ...offer, unitPrice: '1' })
    assert.equal(locked.status, 409)
    assert.equal(locked.error.code, 'BID_LOCKED')
    const row = await db.bid.findFirstOrThrow({
      where: { rfqId: rfq.id, workshopId: invited.workshopId },
    })
    assert.equal(row.unitPrice.toFixed(2), '42000.00')
    await db.bid.updateMany({ where: { id: row.id }, data: { lockedAt: null } })
    assert.equal((await bid(rfq, invited.cookie)).status, 200)
  })
  await t.test('Quá hạn báo giá hoặc RFQ đã đóng thì từ chối', async () => {
    const late = await addRfq({ bidDeadline: new Date(Date.now() - 60000) })
    const expired = await bid(late, invited.cookie)
    assert.equal(expired.status, 409)
    assert.equal(expired.error.code, 'BID_DEADLINE_PASSED')
    const closed = await addRfq({ status: 'ACCEPTED' })
    const notOpen = await bid(closed, invited.cookie)
    assert.equal(notOpen.status, 409)
    assert.equal(notOpen.error.code, 'RFQ_NOT_OPEN')
    assert.equal(await db.bid.count({ where: { rfqId: { in: [late.id, closed.id] } } }), 0)
  })
  await t.test('Gửi báo giá lần đầu hai lần cùng lúc chỉ tạo một bid', async () => {
    const fresh = await addRfq()
    const responses = await Promise.all([
      bid(fresh, invited.cookie, { ...offer, quantityOffered: 10 }),
      bid(fresh, invited.cookie, { ...offer, quantityOffered: 20 }),
    ])
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 201])
    assert.equal(await db.bid.count({ where: { rfqId: fresh.id } }), 1)
  })
})
