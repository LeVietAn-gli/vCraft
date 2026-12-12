import { Router } from 'express'
import qrcode from 'qrcode'
import { z } from 'zod'
import { AppError, validate } from '../errors.js'
import { byId } from '../modules/workshops/workshops.schema.js'

export function demoDataRoutes({ repository, origin, requireArtisan }) {
  const router = Router()
  const code = z.string().regex(/^[A-Z0-9-]{1,100}$/i)
  const query = z.object({
    format: z.enum(['png', 'svg']).default('png'),
    download: z.literal('1').optional(),
    size: z.coerce.number().int().min(128).max(1024).default(320),
  })
  const missingBatch = () => new AppError(404, 'BATCH_NOT_FOUND', 'Không tìm thấy lô công khai.')
  router.get(['/trace/:batchCode', '/public/batches/:batchCode'], async (req, res) => {
    const parsed = code.safeParse(req.params.batchCode)
    if (!parsed.success) throw missingBatch()
    const batchCode = parsed.data
    const uppercase = batchCode.toUpperCase()
    const value =
      (await repository.trace(batchCode)) ??
      (batchCode !== uppercase ? await repository.trace(uppercase) : null)
    if (!value) throw missingBatch()
    const data = req.path.startsWith('/public/batches/')
      ? {
          ...value,
          products: value.products.map(({ quantity, ...product }) => ({ quantity, product })),
        }
      : value
    res.set('Cache-Control', 'no-store').json({ data })
  })
  // QR công khai dùng cùng điều kiện truy xuất với trang nhật ký lô.
  router.get('/public/batches/:batchCode/qr', async (req, res) => {
    const parsed = code.safeParse(req.params.batchCode)
    if (!parsed.success) throw missingBatch()
    const batchCode = parsed.data
    const uppercase = batchCode.toUpperCase()
    const batch =
      (await repository.trace(batchCode)) ??
      (batchCode !== uppercase ? await repository.trace(uppercase) : null)
    if (!batch) throw missingBatch()

    const url = new URL('/truy-xuat/' + encodeURIComponent(batch.batchCode), origin).href
    const image = await qrcode.toBuffer(url, { width: 320, margin: 4 })
    res.type('png').set('Cache-Control', 'no-store').send(image)
  })

  router.get(
    '/me/batches/:id/qr',
    requireArtisan,
    validate(byId, 'params'),
    validate(query, 'query'),
    async (req, res) => {
      const batch = await repository.ownedBatch(req.user.id, req.validated.params.id)
      if (!batch) throw new AppError(404, 'BATCH_NOT_FOUND', 'Không tìm thấy lô của xưởng.')
      const { format, size, download } = req.validated.query
      const url = origin + '/truy-xuat/' + encodeURIComponent(batch.batchCode)
      const file =
        format === 'svg'
          ? await qrcode.toString(url, { type: 'svg', width: size })
          : await qrcode.toBuffer(url, { width: size })
      if (download) res.attachment(batch.batchCode + '.' + format)
      res.type(format).set('Cache-Control', 'private, no-store').send(file)
    },
  )
  return router
}
