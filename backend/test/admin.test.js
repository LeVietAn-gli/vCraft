import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { createApp, requireArtisan } from '../src/app.js'
import { adminRoutes } from '../src/modules/admin/admin.routes.js'
import { installAuth, requireAdmin } from '../src/modules/auth/auth.js'
import { buyerRoutes } from '../src/modules/buyer/buyer.routes.js'
import { invitationRoutes } from '../src/modules/invitations/invitations.routes.js'
import { createMedia } from '../src/modules/media/media.service.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

test('requireAdmin chỉ cho tài khoản ADMIN đi tiếp và không cho cache', () => {
  const run = (user) => {
    const headers = {}
    let passed = false
    const res = { set: (name, value) => (headers[name] = value) }
    try {
      requireAdmin({ user }, res, () => (passed = true))
    } catch (error) {
      return { status: error.status, headers }
    }
    return { passed, headers }
  }
  assert.equal(run(undefined).status, 401)
  assert.equal(run({ role: 'BUYER' }).status, 403)
  assert.equal(run({ role: 'ARTISAN' }).status, 403)
  const admitted = run({ role: 'ADMIN' })
  assert.equal(admitted.passed, true)
  assert.equal(admitted.headers['Cache-Control'], 'private, no-store')
})

const url = process.env.VCRAFT_TEST_DATABASE_URL
test('Admin xem và duyệt hồ sơ xưởng qua HTTP và PostgreSQL', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID(),
    origin = 'http://admin.test',
    password = randomUUID()
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media: createMedia(tmpdir(), 1),
    origin,
    supplementalRoutes: [adminRoutes(db), buyerRoutes(db), invitationRoutes(db, requireArtisan)],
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
  async function account(prefix, role) {
    const email = prefix + '-' + tag + '@example.test'
    const profile = { email, password, fullName: prefix, phone: '0900000000' }
    const signup = await call('POST', '/auth/register', null, profile)
    users.push(signup.data.id)
    if (role !== 'BUYER') await db.user.update({ where: { id: signup.data.id }, data: { role } })
    const login = await call('POST', '/auth/login', null, { email, password })
    return { id: signup.data.id, cookie: login.cookie }
  }
  const admin = await account('QuanLy', 'ADMIN'),
    buyer = await account('Mua', 'BUYER'),
    artisan = await account('Tho', 'ARTISAN')
  const reviewedAt = new Date('2026-01-10T00:00:00Z')
  async function addStudio(label, settings = {}) {
    const ownerUser = await db.user.create({
      data: {
        email: label + tag + '@example.test',
        role: 'ARTISAN',
        passwordHash: 'unused',
        fullName: 'Chủ ' + label,
        phone: '0911111111',
      },
    })
    users.push(ownerUser.id)
    const row = await db.workshop.create({
      data: {
        ownerId: ownerUser.id,
        name: 'Xưởng ' + label,
        slug: label + '-' + tag,
        address: 'Bát Tràng',
        categories: { create: { categoryId: category.id } },
        ...settings,
      },
    })
    studios.push(row.id)
    return row
  }
  // Old submission dates keep these profiles at the head of the pending queue.
  const first = await addStudio('mot', {
    createdAt: new Date('2000-01-01T00:00:00Z'),
    description: 'Xưởng gốm ba đời',
    history: 'Lập từ năm 1960',
    latitude: '21.002000',
    longitude: '105.913000',
    images: {
      create: [
        { imageUrl: '/uploads/b.webp', thumbUrl: '/uploads/b-t.webp', sortOrder: 1 },
        { imageUrl: '/uploads/a.webp', thumbUrl: '/uploads/a-t.webp', sortOrder: 0 },
      ],
    },
    certificates: {
      create: { title: 'Nghệ nhân ưu tú', issuer: 'Hội làng nghề', fileUrl: '/uploads/c.pdf' },
    },
  })
  const second = await addStudio('hai', { createdAt: new Date('2000-01-02T00:00:00Z') })
  const third = await addStudio('ba', { createdAt: new Date('2000-01-03T00:00:00Z') })
  const approved = await addStudio('duyet', {
    status: 'APPROVED',
    reviewedById: admin.id,
    reviewedAt,
  })
  const rejected = await addStudio('tuchoi', {
    status: 'REJECTED',
    rejectionReason: 'Thiếu ảnh xưởng',
    reviewedById: admin.id,
    reviewedAt,
  })

  await t.test('Chỉ Admin được xem hồ sơ xưởng', async () => {
    assert.equal((await call('GET', '/admin/workshops')).status, 401)
    assert.equal((await call('GET', '/admin/workshops', buyer.cookie)).status, 403)
    assert.equal((await call('GET', '/admin/workshops', artisan.cookie)).status, 403)
    assert.equal((await call('GET', '/admin/workshops/' + first.id, artisan.cookie)).status, 403)
    const allowed = await call('GET', '/admin/workshops', admin.cookie)
    assert.equal(allowed.status, 200)
    assert.equal(allowed.cacheControl, 'private, no-store')
  })
  await t.test('Danh sách mặc định là hồ sơ chờ duyệt, nộp trước đứng trước', async () => {
    const listed = await call('GET', '/admin/workshops?limit=2', admin.cookie)
    assert.deepEqual(
      listed.data.map((row) => row.id),
      [first.id, second.id],
    )
    assert.ok(listed.meta.total >= 3)
    assert.equal(listed.meta.totalPages, Math.ceil(listed.meta.total / 2))
    const [row] = listed.data
    assert.equal(row.status, 'PENDING')
    assert.equal(row.owner.fullName, 'Chủ mot')
    assert.deepEqual(row.categories, [
      { id: category.id, name: category.name, slug: category.slug },
    ])
    assert.deepEqual(row._count, { images: 2, certificates: 1 })
    const next = await call('GET', '/admin/workshops?limit=2&page=2', admin.cookie)
    assert.equal(next.data[0].name, 'Xưởng ba')
  })
  await t.test('Lọc hồ sơ đã duyệt và đã từ chối, kèm người duyệt', async () => {
    const done = await call('GET', '/admin/workshops?status=APPROVED&limit=50', admin.cookie)
    const ids = done.data.map((row) => row.id)
    assert.ok(ids.includes(approved.id))
    assert.equal(ids.includes(first.id), false)
    const refused = await call('GET', '/admin/workshops?status=REJECTED&limit=50', admin.cookie)
    const row = refused.data.find((entry) => entry.id === rejected.id)
    assert.equal(row.rejectionReason, 'Thiếu ảnh xưởng')
    assert.equal(row.reviewedBy.fullName, 'QuanLy')
    assert.equal(row.reviewedAt, reviewedAt.toISOString())
    assert.equal((await call('GET', '/admin/workshops?status=DRAFT', admin.cookie)).status, 400)
    assert.equal((await call('GET', '/admin/workshops?limit=0', admin.cookie)).status, 400)
  })
  await t.test('Chi tiết gồm ảnh, chứng nhận, câu chuyện và vị trí', async () => {
    const { status, data } = await call('GET', '/admin/workshops/' + first.id, admin.cookie)
    assert.equal(status, 200)
    assert.equal(data.description, 'Xưởng gốm ba đời')
    assert.equal(data.history, 'Lập từ năm 1960')
    assert.equal(data.latitude, '21.002')
    assert.equal(data.longitude, '105.913')
    assert.deepEqual(
      data.images.map((image) => image.imageUrl),
      ['/uploads/a.webp', '/uploads/b.webp'],
    )
    assert.equal(data.certificates[0].issuer, 'Hội làng nghề')
    assert.equal(data.owner.email, 'mot' + tag + '@example.test')
    assert.equal(data.reviewedBy, null)
    assert.equal(Object.hasOwn(data.owner, 'passwordHash'), false)
    assert.equal((await call('GET', '/admin/workshops/' + randomUUID(), admin.cookie)).status, 404)
    assert.equal((await call('GET', '/admin/workshops/khong-hop-le', admin.cookie)).status, 400)
  })
  const approve = (workshop, cookie = admin.cookie, body) =>
    call('POST', '/admin/workshops/' + workshop.id + '/approve', cookie, body)
  const reject = (workshop, body, cookie = admin.cookie) =>
    call('POST', '/admin/workshops/' + workshop.id + '/reject', cookie, body)
  await t.test('Chỉ Admin được duyệt hoặc từ chối, dữ liệu gửi lên phải hợp lệ', async () => {
    assert.equal((await approve(first, null)).status, 401)
    assert.equal((await approve(first, buyer.cookie)).status, 403)
    assert.equal((await approve(first, artisan.cookie)).status, 403)
    assert.equal((await reject(first, { reason: 'Không rõ' }, artisan.cookie)).status, 403)
    assert.equal((await approve(first, admin.cookie, { status: 'APPROVED' })).status, 400)
    for (const body of [undefined, {}, { reason: '   ' }, { reason: 'x'.repeat(2001) }]) {
      assert.equal((await reject(first, body)).status, 400)
    }
    assert.equal((await reject(first, { reason: 'Thiếu ảnh', extra: true })).status, 400)
    assert.equal((await approve({ id: randomUUID() })).status, 404)
    assert.equal((await reject({ id: randomUUID() }, { reason: 'Không rõ' })).status, 404)
    const row = await db.workshop.findUniqueOrThrow({ where: { id: first.id } })
    assert.equal(row.status, 'PENDING')
    assert.equal(row.reviewedAt, null)
  })
  await t.test('Duyệt hồ sơ: công khai xưởng và đưa vào matching RFQ', async () => {
    const day = 86400000
    const rfq = {
      title: 'Đặt bát men lam',
      description: 'Bát ăn cơm',
      categoryId: category.id,
      quantity: 100,
      deliveryAddress: 'Hà Nội',
      bidDeadline: new Date(Date.now() + day).toISOString(),
      requiredBy: new Date(Date.now() + 7 * day).toISOString().slice(0, 10),
    }
    const send = async () => {
      const created = await call('POST', '/rfqs', buyer.cookie, rfq)
      rfqs.push(created.data.id)
      return call('POST', '/rfqs/' + created.data.id + '/send', buyer.cookie)
    }
    assert.equal((await call('GET', '/workshops/' + first.slug)).status, 404)
    assert.equal((await send()).data.invitedCount, 1)
    const approved = await approve(first)
    assert.equal(approved.status, 200)
    assert.equal(approved.data.status, 'APPROVED')
    assert.equal(approved.data.rejectionReason, null)
    assert.equal(approved.data.reviewedBy.fullName, 'QuanLy')
    assert.ok(Date.now() - new Date(approved.data.reviewedAt) < 60000)
    assert.equal((await call('GET', '/workshops/' + first.slug)).status, 200)
    assert.equal((await send()).data.invitedCount, 2)
    const again = await approve(first)
    assert.equal(again.status, 409)
    assert.equal(again.error.code, 'INVALID_TRANSITION')
    assert.equal((await reject(first, { reason: 'Đổi ý' })).status, 409)
  })
  await t.test('Từ chối hồ sơ: lưu lý do đã cắt khoảng trắng, không duyệt lại được', async () => {
    const refused = await reject(second, { reason: '  Ảnh xưởng chưa rõ  ' })
    assert.equal(refused.status, 200)
    assert.equal(refused.data.status, 'REJECTED')
    assert.equal(refused.data.rejectionReason, 'Ảnh xưởng chưa rõ')
    assert.equal(refused.data.reviewedBy.fullName, 'QuanLy')
    assert.equal((await approve(second)).status, 409)
    assert.equal((await call('GET', '/workshops/' + second.slug)).status, 404)
    const listed = await call('GET', '/admin/workshops?status=REJECTED&limit=50', admin.cookie)
    assert.ok(listed.data.some((row) => row.id === second.id))
  })
  await t.test('Duyệt và từ chối cùng lúc: chỉ một thao tác thành công', async () => {
    const responses = await Promise.all([approve(third), reject(third, { reason: 'Trùng hồ sơ' })])
    assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
    const winner = responses.find((r) => r.status === 200).data
    const row = await db.workshop.findUniqueOrThrow({ where: { id: third.id } })
    assert.equal(row.status, winner.status)
    assert.equal(row.rejectionReason, winner.rejectionReason)
  })
  await t.test('Nghệ nhân tự đăng ký, đăng nhập và chờ Admin duyệt xưởng', async () => {
    const input = {
      role: 'ARTISAN',
      fullName: 'Nghệ nhân mới',
      email: 'tu-dang-ky-' + tag + '@example.test',
      password,
      workshopName: 'Xưởng mới',
      workshopAddress: 'Bát Tràng, Hà Nội',
    }
    const invalid = await call('POST', '/auth/register', undefined, {
      ...input,
      workshopAddress: undefined,
    })
    assert.equal(invalid.status, 400)
    assert.ok(invalid.error.details.some(({ field }) => field === 'workshopAddress'))
    assert.equal(
      (await call('POST', '/auth/register', undefined, { ...input, role: 'ADMIN' })).status,
      400,
    )
    const created = await call('POST', '/auth/register', undefined, input)
    assert.equal(created.status, 201)
    users.push(created.data.id)
    const workshop = await db.workshop.findUniqueOrThrow({ where: { ownerId: created.data.id } })
    studios.push(workshop.id)
    assert.equal(created.data.role, 'ARTISAN')
    assert.equal(workshop.status, 'PENDING')
    assert.equal(workshop.name, input.workshopName)
    assert.equal(workshop.address, input.workshopAddress)
    assert.equal((await call('POST', '/auth/register', undefined, input)).status, 409)

    const session = await call('POST', '/auth/login', undefined, { email: input.email, password })
    assert.equal(session.status, 200)
    assert.equal(session.data.role, 'ARTISAN')
    assert.equal((await call('GET', '/me/workshop', session.cookie)).data.status, 'PENDING')
    assert.equal((await call('GET', '/invitations', session.cookie)).status, 403)
    assert.equal((await call('GET', '/workshops/' + workshop.slug)).status, 404)
    assert.equal((await approve(workshop)).status, 200)
    assert.equal((await call('GET', '/me/workshop', session.cookie)).data.status, 'APPROVED')
    assert.equal((await call('GET', '/invitations', session.cookie)).status, 200)
    assert.equal((await call('GET', '/workshops/' + workshop.slug)).status, 200)
  })
})
