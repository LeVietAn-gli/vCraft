import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import test from 'node:test'
import { createApp } from '../src/app.js'
import { adminRoutes } from '../src/modules/admin/admin.routes.js'
import { installAuth, requireAdmin } from '../src/modules/auth/auth.js'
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
test('Admin xem hồ sơ xưởng qua HTTP và PostgreSQL', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID(),
    origin = 'http://admin.test',
    password = randomUUID()
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media: createMedia(tmpdir(), 1),
    origin,
    supplementalRoutes: [adminRoutes(db)],
    installSession: (app) => {
      store = installAuth(app, { db, connectionString: url, secret: randomUUID(), secure: false })
    },
  }).listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
  const users = [],
    studios = []
  const category = await db.category.create({ data: { name: 'Gốm ' + tag, slug: 'gom-' + tag } })
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await store.close()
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
  await addStudio('ba', { createdAt: new Date('2000-01-03T00:00:00Z') })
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
})
