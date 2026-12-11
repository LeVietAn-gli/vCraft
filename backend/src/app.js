
import { batchRoutes } from './modules/production/batches.routes.js'
import { productRoutes } from './modules/products/products.routes.js'
import { milestoneImageRoutes } from './modules/production/milestone-images.routes.js'
import express from 'express'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { AppError, errorHandler } from './errors.js'
import { imageName } from './modules/media/media.service.js'
import { createWorkshopService } from './modules/workshops/workshops.service.js'
import { workshopRoutes } from './modules/workshops/workshops.routes.js'

export function requireArtisan(req, _res, next) {
  if (!req.user)
    throw new AppError(
      401,
      'UNAUTHENTICATED',
      'Đăng nhập bằng tài khoản nghệ nhân.',
    )

  if (req.user.role !== 'ARTISAN')
    throw new AppError(
      403,
      'FORBIDDEN',
      'Trang này dành cho nghệ nhân.',
    )

  next()
}

export function createApp({
  repository,
  products,
  milestones,
  batches,
  journal,
  media,
  origin,
  frontend,
  installSession,
  trustProxy = 0,
  supplementalRoutes,
}) {
  const app = express()

  app.disable('x-powered-by')

  if (trustProxy) {
    app.set('trust proxy', trustProxy)
  }

  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    next()
  })

  app.use(
    '/api',
    (req, _res, next) => {
      if (
        ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) &&
        req.get('Origin') !== origin
      ) {
        throw new AppError(
          403,
          'CSRF_REJECTED',
          'Địa chỉ trang gửi yêu cầu không hợp lệ.',
        )
      }

      next()
    },
    express.json({ limit: '96kb' }),
  )

  installSession?.(app)

  const service = createWorkshopService(repository, media)

  app.use(
    '/api',
    workshopRoutes({
      service,
      media,
      requireArtisan,
    }),
  )

  if (products) {
    app.use(
      '/api',
      productRoutes({
        products,
        media,
        requireArtisan,
      }),
    )
  }

  if (milestones) {
    app.use(
      '/api',
      milestoneImageRoutes({
        milestones,
        media,
        requireArtisan,
      }),
    )
  }

  if (batches && journal) {
    app.use(
      '/api',
      batchRoutes({
        batches,
        journal,
        media,
        requireArtisan,
      }),
    )
  }

  if (supplementalRoutes) {
    app.use('/api', supplementalRoutes)
  }

  const missing = () =>
    new AppError(
      404,
      'NOT_FOUND',
      'Không tìm thấy nội dung.',
    )

  // Đọc ảnh từ Cloudinary hoặc ổ đĩa local.
  // Giữ nguyên việc kiểm tra quyền trước khi gửi ảnh.
  app.get('/uploads/:name', async (req, res, next) => {
    try {
      const name = req.params.name
      const url = '/uploads/' + name

      if (!imageName.test(name)) {
        throw missing()
      }

      const canRead = await repository.canReadMedia(
        url,
        req.user,
      )

      if (!canRead) {
        throw missing()
      }

      res.set('Cache-Control', 'private, no-store')

      await media.send(url, res)
    } catch (error) {
      if (res.headersSent) {
        res.destroy(error)
        return
      }

      if (error.code === 'ENOENT') {
        return next(missing())
      }

      next(error)
    }
  })

  app.use(['/api', '/uploads'], () => {
    throw missing()
  })

  if (
    frontend &&
    existsSync(join(frontend, 'index.html'))
  ) {
    app.use(express.static(frontend))

    app.get('/{*path}', (req, res) => {
      if (
        !req.accepts('html') ||
        /\.[a-z0-9]+$/i.test(req.path)
      ) {
        throw missing()
      }

      res.sendFile(join(frontend, 'index.html'))
    })
  }

  app.use(() => {
    throw missing()
  })

  app.use(errorHandler)

  return app
}
