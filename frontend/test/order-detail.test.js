import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath, URL } from 'node:url'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

test('Chi tiết đơn có nhiệm vụ render được bằng VI/EN, giữ phiếu in và link truy xuất', async () => {
  const previousWindow = globalThis.window
  const previousDocument = globalThis.document
  globalThis.window = { addEventListener() {} }
  globalThis.document = { documentElement: {} }
  const server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('..', import.meta.url)),
    plugins: [
      react(),
      {
        name: 'order-fixture',
        enforce: 'pre',
        load(id) {
          if (id.endsWith('/api/useResource.js'))
            return 'export const useResource = () => ({ data: globalThis.__vcraftOrder, reload() {} })'
        },
      },
    ],
    server: { middlewareMode: true, watch: null },
  })
  try {
    const time = '2026-12-01T10:00:00Z'
    globalThis.__vcraftOrder = {
      id: '1',
      code: 'ORD-TEST',
      status: 'DELIVERED',
      createdAt: time,
      deliveredAt: time,
      totalAmount: '200000',
      buyer: { fullName: 'Buyer', email: 'buyer@example.test' },
      rfq: {
        id: '1',
        code: 'RFQ-TEST',
        title: 'Đơn thử',
        quantity: 10,
        unit: 'cái',
        requiredBy: time,
      },
      progress: { quantity: 10, completedQuantity: 10 },
      handoverProgress: { quantity: 10, completedQuantity: 10 },
      tasks: [
        {
          id: '1',
          workshop: { slug: 'xuong-thu', name: 'Xưởng thử' },
          status: 'COMPLETED',
          completedQuantity: 10,
          quantity: 10,
          unitPrice: '20000',
          lineTotal: '200000',
          dueDate: time,
          completedAt: time,
          handedOverAt: time,
          batchCode: 'BATCH-TEST',
          productionOverdue: true,
          handoverTiming: 'LATE',
          progressNote: 'Ghi chú thử',
        },
      ],
    }
    const { OrderDetail } = await server.ssrLoadModule('/src/buyer/BuyerDetails.jsx')
    const { setLanguage } = await server.ssrLoadModule('/src/i18n/index.js')
    for (const language of ['vi', 'en']) {
      setLanguage(language)
      const html = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(OrderDetail)),
      )
      assert.ok(html.includes('ORD-TEST'))
      assert.ok(html.includes('Xưởng thử'))
      assert.ok(html.includes('/truy-xuat/BATCH-TEST'))
      assert.ok(html.includes('buyerOrderPrint'))
      assert.ok(!html.includes('buyerUpgrade.'))
      assert.ok(html.includes(language === 'vi' ? 'Xem mã QR' : 'View QR code'))
      globalThis.__vcraftOrder.tasks[0].batchCode = null
      const privateHtml = renderToStaticMarkup(
        createElement(MemoryRouter, null, createElement(OrderDetail)),
      )
      assert.ok(!privateHtml.includes(language === 'vi' ? 'Xem mã QR' : 'View QR code'))
      globalThis.__vcraftOrder.tasks[0].batchCode = 'BATCH-TEST'
    }
  } finally {
    await server.close()
    globalThis.window = previousWindow
    globalThis.document = previousDocument
    delete globalThis.__vcraftOrder
  }
})
