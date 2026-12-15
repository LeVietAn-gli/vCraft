import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import bcrypt from 'bcryptjs'
import express from 'express'
import session from 'express-session'
import { installGoogle } from '../src/modules/auth/google.js'
import { installPasswordRecovery } from '../src/modules/auth/recovery.js'
import { sendRecoveryEmail } from '../src/modules/auth/mail.js'
import { errorHandler } from '../src/errors.js'

function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some((clause) => matches(row, clause))
    if (key === 'NOT') return !matches(row, value)
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      return Object.entries(value).every(([op, expected]) => {
        if (op === 'in') return expected.includes(row[key])
        if (op === 'endsWith') return row[key].endsWith(expected)
        if (op === 'gt') return row[key] != null && row[key] > expected
        if (op === 'lte') return row[key] != null && row[key] <= expected
        throw new Error('Unhandled test operator: ' + op)
      })
    }
    return (row[key] ?? null) === value
  })
}
async function fixture(t) {
  const rows = []
  const removed = []
  const db = {
    user: {
      findUnique: async ({ where }) => rows.find((r) => matches(r, where)) ?? null,
      findFirst: async ({ where }) => rows.find((r) => matches(r, where)) ?? null,
      create: async ({ data }) => {
        const row = {
          id: String(rows.length + 1),
          authVersion: 0,
          status: 'ACTIVE',
          googleSubject: null,
          resetDigest: null,
          resetExpiresAt: null,
          ...data,
        }
        rows.push(row)
        return row
      },
      updateMany: async ({ where, data }) => {
        const targets = rows.filter((r) => matches(r, where))
        for (const row of targets)
          for (const [key, value] of Object.entries(data))
            row[key] = value?.increment ? row[key] + value.increment : value
        return { count: targets.length }
      },
    },
    session: {
      deleteMany: async ({ where }) => {
        removed.push(where)
        return { count: 1 }
      },
    },
    $transaction: async (callback) => callback(db),
  }
  const delivered = []
  let failMail = false
  const app = express()
  app.use(
    express.json(),
    session({
      secret: 'external-auth-test-secret-with-32-chars',
      resave: false,
      saveUninitialized: false,
    }),
  )
  const oauth = {
    pending: null,
    identity: null,
    generateCodeVerifierAsync: async () => ({
      codeVerifier: 'verifier-test',
      codeChallenge: 'challenge-test',
    }),
    generateAuthUrl(options) {
      this.pending = options
      return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(options)
    },
    async getToken(options) {
      assert.equal(options.codeVerifier, 'verifier-test')
      return { tokens: { id_token: 'test-token' } }
    },
    async verifyIdToken(options) {
      assert.equal(options.audience, 'client-test')
      return { getPayload: () => this.identity }
    },
  }
  installGoogle(app, {
    db,
    publicUrl: 'http://localhost',
    google: { clientId: 'client-test', client: oauth },
    login: async (req, account, remember) => {
      await new Promise((resolve) => req.session.regenerate(resolve))
      req.session.userId = account.id
      req.session.authVersion = account.authVersion
      req.session.lastActivityAt = Date.now()
      req.session.remember = remember
      await new Promise((resolve) => req.session.save(resolve))
    },
  })
  installPasswordRecovery(app, {
    db,
    publicUrl: 'https://vcraft.example.test',
    secure: false,
    cookieName: 'test.sid',
    mail: { provider: 'resend', apiKey: 'test-only', from: 'sender@example.test' },
    sendEmail: async (_config, email) => {
      if (failMail) throw Object.assign(new Error('test'), { status: 503 })
      delivered.push(email)
    },
  })
  app.get('/test/session', (req, res) => res.json(req.session))
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  let cookie = ''
  async function send(path, body) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      redirect: 'manual',
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      ...(body && { body: JSON.stringify(body) }),
    })
    const next = response.headers.get('set-cookie')
    if (next) cookie = next.split(';')[0]
    return response
  }
  async function begin(suffix = '', identity = {}) {
    const response = await send('/api/auth/google' + suffix)
    assert.equal(response.status, 302)
    const state = new URL(response.headers.get('location')).searchParams.get('state')
    oauth.identity = {
      sub: 'google-user-1',
      email: 'user@gmail.com',
      email_verified: true,
      name: 'User',
      nonce: oauth.pending.nonce,
      ...identity,
    }
    return '/api/auth/google/callback?' + new URLSearchParams({ state, code: 'auth-code' })
  }
  return {
    db,
    rows,
    removed,
    delivered,
    send,
    oauth,
    begin,
    setFail: (value) => {
      failMail = value
    },
  }
}

test('Google tạo Buyer, PKCE/nonce và return URL không ra ngoài site', async (t) => {
  const f = await fixture(t)
  const callback = await f.begin('?next=https://outside.example')
  assert.equal(f.oauth.pending.code_challenge_method, 'S256')
  const response = await f.send(callback)
  assert.equal(response.headers.get('location'), '/')
  assert.equal(f.rows[0].role, 'BUYER')
  assert.equal(f.rows[0].passwordHash, 'GOOGLE_ONLY')
  assert.ok((await (await f.send('/test/session')).json()).lastActivityAt)
  assert.match((await f.send(callback)).headers.get('location'), /expired/)
})

test('Google tạo Artisan với xưởng PENDING và giữ vai trò khi đăng nhập lại', async (t) => {
  const f = await fixture(t)
  const callback = await f.begin(
    '?role=ARTISAN&workshopName=Xuong&workshopAddress=BatTrang&remember=1',
  )
  assert.equal((await f.send(callback)).headers.get('location'), '/artisan/ho-so')
  assert.equal(f.rows[0].role, 'ARTISAN')
  assert.equal(f.rows[0].workshop.create.status, 'PENDING')
  assert.equal(f.rows[0].workshop.create.name, 'Xuong')
  const again = await f.begin('?role=BUYER&next=/buyer')
  assert.equal((await f.send(again)).headers.get('location'), '/artisan/ho-so')
  assert.equal(f.rows.length, 1)
})

test('Google từ chối state/nonce sai và không tạo Artisan thiếu thông tin xưởng', async (t) => {
  const f = await fixture(t)
  const invalid = await f.begin()
  assert.match(
    (await f.send(invalid.replace('state=', 'state=wrong'))).headers.get('location'),
    /expired/,
  )
  const nonce = await f.begin('', { nonce: 'wrong' })
  assert.match((await f.send(nonce)).headers.get('location'), /invalid/)
  assert.match(
    (await f.send('/api/auth/google?role=ARTISAN')).headers.get('location'),
    /role=artisan/,
  )
  assert.equal(f.rows.length, 0)
})

test('Google Gmail có sẵn giữ mật khẩu/vai trò, tài khoản khóa bị từ chối', async (t) => {
  const f = await fixture(t)
  const row = await f.db.user.create({
    data: { email: 'user@gmail.com', role: 'ARTISAN', passwordHash: 'existing-hash' },
  })
  assert.equal((await f.send(await f.begin())).headers.get('location'), '/artisan/ho-so')
  assert.equal(row.passwordHash, 'existing-hash')
  assert.equal(row.role, 'ARTISAN')
  row.status = 'DISABLED'
  assert.match((await f.send(await f.begin())).headers.get('location'), /blocked/)
})

test('Email ngoài Google không tự liên kết vào tài khoản có sẵn', async (t) => {
  const f = await fixture(t)
  await f.db.user.create({ data: { email: 'person@example.test', role: 'BUYER' } })
  const response = await f.send(await f.begin('', { email: 'person@example.test' }))
  assert.match(response.headers.get('location'), /existing/)
  assert.equal(f.rows[0].googleSubject, null)
})

test('Khôi phục Buyer/Artisan lưu hash, token dùng một lần và vô hiệu hóa phiên', async (t) => {
  for (const role of ['BUYER', 'ARTISAN']) {
    const f = await fixture(t)
    const user = await f.db.user.create({
      data: { email: 'reset@example.test', role, passwordHash: 'old' },
    })
    assert.equal(
      (await f.send('/api/auth/forgot-password', { email: user.email, language: 'en' })).status,
      204,
    )
    assert.equal(f.delivered.length, 1)
    const link = new URL(f.delivered[0].url)
    assert.equal(link.origin, 'https://vcraft.example.test')
    const token = new URLSearchParams(link.hash.slice(1)).get('token')
    assert.equal(user.resetDigest, createHash('sha256').update(token).digest('hex'))
    assert.notEqual(user.resetDigest, token)
    const payload = { token, password: 'new-password-12345', confirmPassword: 'new-password-12345' }
    assert.equal(
      (await f.send('/api/auth/reset-password', { ...payload, confirmPassword: 'wrong' })).status,
      400,
    )
    assert.equal((await f.send('/api/auth/reset-password', payload)).status, 204)
    assert.ok(await bcrypt.compare(payload.password, user.passwordHash))
    assert.equal(user.authVersion, 1)
    assert.equal(user.resetDigest, null)
    assert.equal(f.removed.length, 1)
    assert.equal((await f.send('/api/auth/reset-password', payload)).status, 400)
  }
})

test('Email không tồn tại, demo, admin và khóa có cùng phản hồi, không gửi thư', async (t) => {
  const f = await fixture(t)
  for (const [email, role, status] of [
    ['demo@vcraft.local', 'BUYER', 'ACTIVE'],
    ['admin@example.test', 'ADMIN', 'ACTIVE'],
    ['locked@example.test', 'ARTISAN', 'DISABLED'],
  ])
    await f.db.user.create({ data: { email, role, status } })
  for (const email of ['none@example.test', ...f.rows.map((r) => r.email)])
    assert.equal((await f.send('/api/auth/forgot-password', { email })).status, 204)
  assert.equal(f.delivered.length, 0)
})

test('Cooldown, hết hạn, gửi lỗi và hai request reset đồng thời', async (t) => {
  const f = await fixture(t)
  const user = await f.db.user.create({
    data: { email: 'reset@example.test', role: 'BUYER', passwordHash: 'old' },
  })
  const forgot = () => f.send('/api/auth/forgot-password', { email: user.email })
  await forgot()
  await forgot()
  assert.equal(f.delivered.length, 1)
  let token = new URLSearchParams(new URL(f.delivered[0].url).hash.slice(1)).get('token')
  user.resetExpiresAt = new Date(Date.now() - 1)
  const reset = () =>
    f.send('/api/auth/reset-password', {
      token,
      password: 'new-password-12345',
      confirmPassword: 'new-password-12345',
    })
  assert.equal((await reset()).status, 400)
  f.setFail(true)
  await forgot()
  assert.equal(user.resetDigest, null)
  f.setFail(false)
  await forgot()
  token = new URLSearchParams(new URL(f.delivered[1].url).hash.slice(1)).get('token')
  const responses = await Promise.all([reset(), reset()])
  assert.deepEqual(responses.map((r) => r.status).sort(), [204, 400])
})

test('Resend/Brevo dùng HTTPS và không lộ token khi nhà cung cấp trả lỗi', async (t) => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, ...options })
    return { ok: true }
  })
  for (const provider of ['resend', 'brevo'])
    await sendRecoveryEmail(
      { provider, apiKey: 'test', from: 'sender@example.test' },
      { to: 'user@example.test', url: 'https://site.test/#token=test' },
    )
  assert.equal(requests[0].url, 'https://api.resend.com/emails')
  assert.equal(requests[1].url, 'https://api.brevo.com/v3/smtp/email')
  assert.deepEqual(JSON.parse(requests[1].body).sender, {
    name: 'vCraft',
    email: 'sender@example.test',
  })
  globalThis.fetch = async () => ({ ok: false, status: 403 })
  await assert.rejects(
    sendRecoveryEmail(
      { provider: 'resend', apiKey: 'secret', from: 'sender@example.test' },
      { to: 'user@example.test', url: 'sensitive' },
    ),
    (e) => e.status === 403 && !e.message.includes('sensitive'),
  )
})
