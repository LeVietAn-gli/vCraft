import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import sharp from 'sharp'
import { createApp } from '../src/app.js'
import { adminRoutes } from '../src/modules/admin/admin.routes.js'
import { installAuth } from '../src/modules/auth/auth.js'
import { buyerRoutes } from '../src/modules/buyer/buyer.routes.js'
import { createMedia } from '../src/modules/media/media.service.js'
import { newsRoutes } from '../src/modules/news/news.routes.js'
import { adminNewsQuery, newsInput, newsPatch } from '../src/modules/news/news.schema.js'
import {
  connectDatabase,
  workshopRepository,
} from '../src/modules/workshops/workshops.repository.js'

test('Tin cộng đồng chỉ thuộc đúng 3 nhóm, bộ lọc Admin dùng PUBLISHED/HIDDEN', () => {
  const post = { type: 'MATERIAL_PRICE', title: ' Giá đất sét ', body: 'Tăng 5%' }
  assert.deepEqual(newsInput.parse(post), { ...post, title: 'Giá đất sét' })
  assert.equal(newsInput.safeParse({ ...post, type: 'EVENT' }).success, false)
  assert.equal(newsInput.safeParse({ ...post, title: 'ab' }).success, false)
  assert.equal(newsInput.safeParse({ ...post, body: '   ' }).success, false)
  assert.equal(newsInput.safeParse({ ...post, published: true }).success, false)
  assert.equal(newsPatch.safeParse({}).success, false)
  assert.equal(newsPatch.safeParse({ type: 'POWER_OUTAGE' }).success, true)
  assert.deepEqual(adminNewsQuery.parse({ status: 'HIDDEN', pageSize: '5' }), {
    status: 'HIDDEN',
    page: 1,
    limit: 5,
  })
  assert.equal(adminNewsQuery.safeParse({ status: 'DRAFT' }).success, false)
})

const url = process.env.VCRAFT_TEST_DATABASE_URL
test('Admin quản lý tin cộng đồng qua HTTP và PostgreSQL', { skip: !url }, async (t) => {
  const db = connectDatabase(url)
  const tag = randomUUID().slice(0, 8),
    origin = 'http://admin-news.test',
    password = randomUUID()
  const uploads = await mkdtemp(join(tmpdir(), 'vcraft-news-'))
  const media = createMedia(uploads, 1)
  let store
  const server = createApp({
    repository: workshopRepository(db),
    media,
    origin,
    supplementalRoutes: [adminRoutes(db), newsRoutes(db, media), buyerRoutes(db)],
    installSession: (app) => {
      store = installAuth(app, { db, connectionString: url, secret: randomUUID(), secure: false })
    },
  }).listen(0, '127.0.0.1')
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject))
  const users = []
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await store.close()
    await db.news.deleteMany({ where: { authorId: { in: users } } })
    await db.session.deleteMany({
      where: { OR: users.map((userId) => ({ sess: { path: ['userId'], equals: userId } })) },
    })
    await db.user.deleteMany({ where: { id: { in: users } } })
    await db.$disconnect()
    await rm(uploads, { recursive: true, force: true })
  })
  const host = 'http://127.0.0.1:' + server.address().port
  async function call(method, path, cookie, body) {
    const res = await fetch(host + '/api' + path, {
      method,
      headers: {
        Origin: origin,
        ...(cookie && { Cookie: cookie }),
        ...(body && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
      },
      body: body instanceof FormData ? body : body && JSON.stringify(body),
    })
    const text = await res.text()
    return {
      status: res.status,
      cookie: res.headers.get('set-cookie')?.split(';')[0],
      ...(text ? JSON.parse(text) : {}),
    }
  }
  async function account(prefix, role) {
    const email = prefix + '-' + tag + '@example.test'
    const profile = { email, password, fullName: prefix + ' ' + tag, phone: '0900000000' }
    const signup = await call('POST', '/auth/register', null, profile)
    users.push(signup.data.id)
    if (role !== 'BUYER') await db.user.update({ where: { id: signup.data.id }, data: { role } })
    return (await call('POST', '/auth/login', null, { email, password })).cookie
  }
  const admin = await account('QuanLy', 'ADMIN'),
    buyer = await account('Khach', 'BUYER'),
    artisan = await account('Tho', 'ARTISAN')
  const create = (type, title) =>
    call('POST', '/admin/news', admin, { type, title: title + ' ' + tag, body: 'Nội dung' })
  const publicIds = async (path) => (await call('GET', path)).data.map(({ id }) => id)
  const photo = await sharp({
    create: { width: 40, height: 30, channels: 3, background: '#a33' },
  })
    .png()
    .toBuffer()
  const form = (files, altText = []) => {
    const body = new FormData()
    for (const file of files) body.append('images', new Blob([file]), 'anh.png')
    for (const text of altText) body.append('altText', text)
    return body
  }
  const image = async (path, cookie) =>
    (await fetch(host + path, { headers: cookie ? { Cookie: cookie } : {} })).status

  await t.test('Chỉ Admin được quản lý tin', async () => {
    const { data } = await create('POWER_OUTAGE', 'Quyền')
    for (const [cookie, status] of [
      [undefined, 401],
      [buyer, 403],
      [artisan, 403],
    ]) {
      assert.equal((await call('GET', '/admin/news', cookie)).status, status)
      assert.equal((await call('GET', '/admin/news/' + data.id, cookie)).status, status)
      const post = { type: 'POWER_OUTAGE', title: 'Không được', body: 'x' }
      assert.equal((await call('POST', '/admin/news', cookie, post)).status, status)
      assert.equal((await call('PATCH', '/admin/news/' + data.id, cookie, post)).status, status)
      assert.equal(
        (await call('POST', `/admin/news/${data.id}/publish`, cookie, {})).status,
        status,
      )
      assert.equal((await call('DELETE', '/admin/news/' + data.id, cookie)).status, status)
      const upload = await call('POST', `/admin/news/${data.id}/images`, cookie, form([photo]))
      assert.equal(upload.status, status)
    }
    assert.equal((await call('GET', '/admin/news/' + data.id, admin)).data.published, false)
  })

  await t.test('Dữ liệu gửi lên phải hợp lệ', async () => {
    const { data } = await create('POWER_OUTAGE', 'Hợp lệ')
    const invalid = { type: 'EVENT', title: 'Sai nhóm tin', body: 'x' }
    assert.equal((await call('POST', '/admin/news', admin, invalid)).status, 400)
    assert.equal((await call('PATCH', '/admin/news/' + data.id, admin, {})).status, 400)
    const forged = { published: true }
    assert.equal((await call('PATCH', '/admin/news/' + data.id, admin, forged)).status, 400)
    assert.equal((await call('GET', '/admin/news?status=DRAFT', admin)).status, 400)
    assert.equal((await call('GET', '/admin/news/khong-hop-le', admin)).status, 400)
    assert.equal((await call('GET', '/admin/news/' + randomUUID(), admin)).status, 404)
    assert.equal((await call('PATCH', '/admin/news/' + randomUUID(), admin, forged)).status, 400)
    const patch = { title: 'Đổi tên' }
    assert.equal((await call('PATCH', '/admin/news/' + randomUUID(), admin, patch)).status, 404)
  })

  await t.test('Bài mới ẩn; đăng thì công khai, ẩn thì biến mất', async () => {
    const created = await create('MATERIAL_PRICE', 'Giá men')
    assert.equal(created.status, 201)
    const { id } = created.data
    assert.equal(created.data.published, false)
    assert.equal(created.data.publishedAt, null)
    const listed = '/public/news?type=MATERIAL_PRICE&pageSize=100'
    assert.ok(!(await publicIds(listed)).includes(id))
    assert.equal((await call('GET', '/public/news/' + id)).status, 404)
    assert.equal((await call('GET', '/public/news/' + id, admin)).status, 404)
    assert.equal((await call('GET', '/public/news/khong-hop-le')).status, 400)

    const edited = await call('PATCH', '/admin/news/' + id, admin, { body: '  Giá mới  ' })
    assert.equal(edited.data.body, 'Giá mới')

    const published = await call('POST', `/admin/news/${id}/publish`, admin, {})
    assert.equal(published.data.published, true)
    assert.ok(published.data.publishedAt)
    const again = await call('POST', `/admin/news/${id}/publish`, admin, {})
    assert.equal(again.data.publishedAt, published.data.publishedAt)
    assert.ok((await publicIds(listed)).includes(id))
    assert.ok(!(await publicIds('/public/news?type=POWER_OUTAGE&pageSize=100')).includes(id))
    const home = await call('GET', '/public/home')
    assert.ok(home.data.news.some((n) => n.id === id))
    const shown = await call('GET', '/public/news/' + id)
    assert.equal(shown.status, 200)
    assert.equal(shown.data.body, 'Giá mới')
    assert.equal(shown.data.publishedAt, published.data.publishedAt)
    assert.equal(shown.data.author, undefined)

    const hidden = await call('POST', `/admin/news/${id}/hide`, admin, {})
    assert.equal(hidden.data.published, false)
    assert.equal(hidden.data.publishedAt, null)
    assert.ok(!(await publicIds(listed)).includes(id))
    assert.ok(!(await call('GET', '/public/home')).data.news.some((n) => n.id === id))
    assert.equal((await call('GET', '/public/news/' + id)).status, 404)
  })

  await t.test('Trang công khai xếp theo ngày đăng, không theo ngày tạo', async () => {
    const older = (await create('POWER_OUTAGE', 'Tạo trước')).data
    const newer = (await create('POWER_OUTAGE', 'Tạo sau')).data
    await call('POST', `/admin/news/${newer.id}/publish`, admin, {})
    await new Promise((resolve) => setTimeout(resolve, 10))
    await call('POST', `/admin/news/${older.id}/publish`, admin, {})
    const ours = async () =>
      (await call('GET', '/public/news?type=POWER_OUTAGE&pageSize=100')).data
        .filter(({ id }) => id === older.id || id === newer.id)
        .map(({ id }) => id)
    assert.deepEqual(await ours(), [older.id, newer.id])
    await call('POST', `/admin/news/${newer.id}/publish`, admin, {})
    assert.deepEqual(await ours(), [older.id, newer.id])
  })

  await t.test('Danh sách Admin gồm cả bài ẩn, lọc theo trạng thái và nhóm tin', async () => {
    const shown = (await create('SUPPORT_POLICY', 'Hỗ trợ vay')).data
    await call('POST', `/admin/news/${shown.id}/publish`, admin, {})
    const draft = (await create('SUPPORT_POLICY', 'Hỗ trợ thuế')).data
    const ids = async (query) =>
      (await call('GET', '/admin/news?pageSize=50&' + query, admin)).data.map(({ id }) => id)
    const all = await ids('type=SUPPORT_POLICY')
    assert.deepEqual(all.slice(0, 2), [draft.id, shown.id])
    assert.ok((await ids('type=SUPPORT_POLICY&status=PUBLISHED')).includes(shown.id))
    assert.ok(!(await ids('type=SUPPORT_POLICY&status=PUBLISHED')).includes(draft.id))
    assert.ok((await ids('type=SUPPORT_POLICY&status=HIDDEN')).includes(draft.id))
    assert.ok(!(await ids('type=POWER_OUTAGE')).includes(draft.id))

    const page = await call('GET', '/admin/news?type=SUPPORT_POLICY&pageSize=1', admin)
    assert.equal(page.data.length, 1)
    assert.equal(page.meta.limit, 1)
    assert.ok(page.meta.totalPages >= 2)
    assert.equal(page.data[0].body, undefined)
    assert.equal(page.data[0].author.fullName, 'QuanLy ' + tag)
  })

  await t.test('Ảnh tùy chọn: kiểm tra loại tệp, giới hạn 10 ảnh, ẩn theo bài', async () => {
    const { id, title } = (await create('POWER_OUTAGE', 'Cắt điện')).data
    const upload = (files, altText) =>
      call('POST', `/admin/news/${id}/images`, admin, form(files, altText))
    assert.equal((await upload([Buffer.from('không phải ảnh')])).status, 415)
    const missing = await call('POST', `/admin/news/${randomUUID()}/images`, admin, form([photo]))
    assert.equal(missing.status, 404)

    const added = await upload([photo, photo], ['Bản đồ khu vực', ''])
    assert.equal(added.status, 201)
    assert.deepEqual(
      added.data.map(({ sortOrder, altText }) => [sortOrder, altText]),
      [
        [0, 'Bản đồ khu vực'],
        [1, title],
      ],
    )
    const full = await upload(Array(9).fill(photo))
    assert.equal(full.status, 409)
    assert.equal(full.error.code, 'ALBUM_FULL')
    const detail = (await call('GET', '/admin/news/' + id, admin)).data
    assert.equal(detail.images.length, 2)
    assert.equal(detail.maxUploadMb, 1)
    const [first] = (await call('GET', '/admin/news?type=POWER_OUTAGE&pageSize=50', admin)).data
    assert.equal(first.id, id)
    assert.equal(first.images.length, 1)

    const { thumbUrl } = added.data[0]
    assert.equal(await image(thumbUrl), 404)
    assert.equal(await image(thumbUrl, buyer), 404)
    assert.equal(await image(thumbUrl, admin), 200)
    await call('POST', `/admin/news/${id}/publish`, admin, {})
    assert.equal(await image(thumbUrl), 200)
    const card = (await call('GET', '/public/news?type=POWER_OUTAGE&pageSize=100')).data.find(
      (post) => post.id === id,
    )
    assert.deepEqual(
      card.images.map(({ id }) => id),
      [added.data[0].id],
    )
    const album = (await call('GET', '/public/news/' + id)).data.images
    assert.deepEqual(
      album.map(({ id }) => id),
      added.data.map(({ id }) => id),
    )
    await call('POST', `/admin/news/${id}/hide`, admin, {})
    assert.equal(await image(thumbUrl), 404)
  })

  await t.test('Xóa ảnh và xóa bài dọn luôn file trên đĩa', async () => {
    const { id } = (await create('MATERIAL_PRICE', 'Giá củi')).data
    const [kept, removed] = (
      await call('POST', `/admin/news/${id}/images`, admin, form([photo, photo]))
    ).data
    const onDisk = ({ imageUrl, thumbUrl }) =>
      [imageUrl, thumbUrl].map((file) => existsSync(media.filename(file)))

    const other = (await create('MATERIAL_PRICE', 'Bài khác')).data
    const foreign = `/admin/news/${other.id}/images/${removed.id}`
    assert.equal((await call('DELETE', foreign, admin)).status, 404)
    assert.deepEqual(onDisk(removed), [true, true])

    const path = `/admin/news/${id}/images/${removed.id}`
    assert.equal((await call('DELETE', path, admin)).status, 204)
    assert.deepEqual(onDisk(removed), [false, false])
    assert.equal((await call('DELETE', path, admin)).status, 404)
    assert.deepEqual(
      (await call('GET', '/admin/news/' + id, admin)).data.images.map(({ id }) => id),
      [kept.id],
    )

    assert.equal((await call('DELETE', '/admin/news/' + id, admin)).status, 204)
    assert.deepEqual(onDisk(kept), [false, false])
    assert.equal((await call('GET', '/admin/news/' + id, admin)).status, 404)
    assert.equal((await call('DELETE', '/admin/news/' + id, admin)).status, 404)
    assert.equal((await call('POST', `/admin/news/${id}/publish`, admin, {})).status, 404)
  })

  await t.test('Thêm ảnh cùng lúc vẫn không vượt 10 ảnh và không trùng thứ tự', async () => {
    const { id } = (await create('SUPPORT_POLICY', 'Đồng thời')).data
    const results = await Promise.all(
      [4, 4, 4].map((n) =>
        call('POST', `/admin/news/${id}/images`, admin, form(Array(n).fill(photo))),
      ),
    )
    assert.deepEqual(results.map(({ status }) => status).sort(), [201, 201, 409])
    const orders = (await call('GET', '/admin/news/' + id, admin)).data.images.map(
      ({ sortOrder }) => sortOrder,
    )
    assert.deepEqual(orders, [0, 1, 2, 3, 4, 5, 6, 7])
  })
})
