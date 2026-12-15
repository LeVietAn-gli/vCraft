import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import qrcode from 'qrcode'
import { demoDataRoutes } from '../src/demo/routes.js'
import { AppError, errorHandler } from '../src/errors.js'

async function fixture(t) {
  const calls = []
  const repository = {
    trace: async (code) => {
      calls.push(code)
      return code === 'PUBLIC-1' ? { batchCode: code } : null
    },
    ownedBatch: async () => {
      throw new Error('Must require Artisan first')
    },
  }
  const app = express()
  app.use(
    '/api',
    demoDataRoutes({
      repository,
      origin: 'https://vcraft.example.test',
      requireArtisan: () => {
        throw new AppError(403, 'FORBIDDEN', 'Artisan only')
      },
    }),
  )
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return {
    calls,
    get: (path) => fetch('http://127.0.0.1:' + server.address().port + '/api' + path),
  }
}

test('QR công khai chứa URL truy xuất đúng theo batchCode và public origin', async (t) => {
  const { get } = await fixture(t)
  const expected = await qrcode.toBuffer('https://vcraft.example.test/truy-xuat/PUBLIC-1', {
    width: 320,
    margin: 4,
  })
  for (const code of ['PUBLIC-1', 'public-1']) {
    const response = await get('/public/batches/' + code + '/qr')
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /image\/png/)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected)
  }
})

test('Lô không được repository cho truy xuất và mã sai định dạng không có QR', async (t) => {
  const { get, calls } = await fixture(t)
  assert.equal((await get('/public/batches/PRIVATE-1/qr')).status, 404)
  assert.equal((await get('/public/batches/UNAPPROVED-1/qr')).status, 404)
  const count = calls.length
  assert.equal((await get('/public/batches/bad%20code/qr')).status, 404)
  assert.equal(calls.length, count)
})

test('API QR riêng của Artisan vẫn yêu cầu quyền', async (t) => {
  const { get } = await fixture(t)
  assert.equal((await get('/me/batches/1/qr')).status, 403)
})
