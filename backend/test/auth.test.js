// HTTP thật với kho phiên và dữ liệu tài khoản giả lập; không thay thế test PostgreSQL.
import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import bcrypt from 'bcryptjs'
import { installAuth } from '../src/modules/auth/auth.js'
import { errorHandler } from '../src/errors.js'

async function fixture(t) {
  const password = 'ordinary-demo-password'
  const passwordHash = await bcrypt.hash(password, 4)
  const accounts = ['BUYER', 'ARTISAN', 'ADMIN'].map((role, index) => ({
    id: String(index + 1),
    email: role.toLowerCase() + '@vcraft.local',
    fullName: role,
    role,
    authVersion: 0,
    passwordHash,
  }))
  accounts.push({
    ...accounts[0],
    id: '4',
    email: 'legacy@vcraft.local',
    passwordHash: 'DEMO_SESSION_ONLY',
  })
  const app = express()
  app.use(express.json())
  const store = installAuth(app, {
    db: {
      user: {
        findFirst: async ({ where }) => {
          const account = accounts.find(
            (candidate) =>
              (!where.email || candidate.email === where.email) &&
              (!where.id || candidate.id === where.id) &&
              (where.authVersion === undefined || candidate.authVersion === where.authVersion),
          )
          return account ? { ...account } : null
        },
      },
    },
    connectionString: 'postgresql://unused:unused@127.0.0.1:1/unused',
    secret: 'test-session-secret-with-at-least-32-characters',
    secure: false,
    demoPassword: password,
    publicUrl: 'http://localhost',
  })
  const sessions = new Map()
  store.get = (id, cb) => cb(null, sessions.get(id) ? structuredClone(sessions.get(id)) : null)
  store.set = (id, value, cb) => {
    sessions.set(id, JSON.parse(JSON.stringify(value)))
    cb?.()
  }
  store.destroy = (id, cb) => {
    sessions.delete(id)
    cb?.()
  }
  store.touch = (_id, _value, cb) => cb?.()
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    await store.close()
  })
  let cookie = ''
  async function send(path, body) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/auth' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      ...(body && { body: JSON.stringify(body) }),
    })
    const next = response.headers.get('set-cookie')
    if (next) cookie = next.split(';')[0]
    return response
  }
  return { send, sessions, accounts, password }
}

test('Tài khoản mẫu ba vai trò và tài khoản legacy đăng nhập bằng form thường', async (t) => {
  const { send, accounts, password } = await fixture(t)
  for (const account of accounts) {
    const response = await send('/login', { email: account.email, password, remember: true })
    assert.equal(response.status, 200)
    const { data } = await response.json()
    assert.equal(data.role, account.role)
    assert.equal(data.passwordHash, undefined)
    assert.equal((await send('/me')).status, 200)
    assert.equal((await send('/logout', {})).status, 204)
  }
  assert.equal((await send('/login', { email: accounts[0].email, password: 'wrong' })).status, 401)
})

test('Phiên quá 30 phút cho phép đăng nhập lại ngay; /me không gia hạn, /activity có gia hạn', async (t) => {
  const { send, sessions, accounts, password } = await fixture(t)
  const login = () => send('/login', { email: accounts[0].email, password, remember: true })
  assert.equal((await login()).status, 200)
  let session = [...sessions.values()][0]
  const timestamp = (session.lastActivityAt = Date.now() - 60_000)
  assert.equal((await send('/me')).status, 200)
  assert.equal([...sessions.values()][0].lastActivityAt, timestamp)
  assert.equal((await send('/activity', {})).status, 204)
  assert.ok([...sessions.values()][0].lastActivityAt > timestamp)
  session = [...sessions.values()][0]
  session.lastActivityAt = Date.now() - 31 * 60_000
  assert.equal((await login()).status, 200)
  session = [...sessions.values()][0]
  session.lastActivityAt = Date.now() - 31 * 60_000
  assert.equal((await send('/me')).status, 401)
})

test('Chưa cấu hình dịch vụ ngoài vẫn dùng được xác thực thường', async (t) => {
  const { send } = await fixture(t)
  assert.deepEqual(await (await send('/options')).json(), {
    data: { captchaSiteKey: null, google: false, reset: false },
  })
  assert.equal((await send('/google')).status, 404)
  assert.equal((await send('/google/callback')).status, 404)
  assert.equal((await send('/forgot-password', { email: 'buyer@vcraft.local' })).status, 503)
  assert.equal(
    (await send('/reset-password', { token: 'unused', password: 'password' })).status,
    400,
  )
})
