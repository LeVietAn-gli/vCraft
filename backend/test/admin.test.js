import assert from 'node:assert/strict'
import test from 'node:test'
import { requireAdmin } from '../src/modules/auth/auth.js'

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
