import { installAuth } from './modules/auth/auth.js'
import { invitationRoutes } from './modules/invitations/invitations.routes.js'
import { taskRoutes } from './modules/tasks/tasks.routes.js'
import { rfqWorkflowRoutes } from './modules/buyer/rfq-workflow.routes.js'
import { buyerRoutes } from './modules/buyer/buyer.routes.js'
import { adminRoutes } from './modules/admin/admin.routes.js'
import { bidRoutes } from './modules/bids/bids.routes.js'
import { newsRoutes } from './modules/news/news.routes.js'
import { batchRepository } from './modules/production/batches.repository.js'
import { milestoneRepository } from './modules/production/milestones.repository.js'
import { productRepository } from './modules/products/products.repository.js'
import { milestoneImageRepository } from './modules/production/milestone-images.repository.js'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { createApp, requireArtisan } from './app.js'
import { readConfig } from './config/env.js'
import { installDemoSession } from './demo/session.js'
import { demoDataRoutes } from './demo/routes.js'
import { createMedia } from './modules/media/media.service.js'
import { connectDatabase, workshopRepository } from './modules/workshops/workshops.repository.js'

const config = readConfig()
const demo = config.NODE_ENV !== 'production' && config.VCRAFT_DEMO_PASSWORD
if (demo && !config.SESSION_SECRET)
  throw new Error('Cần cấu hình SESSION_SECRET để chạy phiên demo.')
if (demo && config.HOST !== '127.0.0.1') throw new Error('Chạy đăng nhập demo trên 127.0.0.1.')
const database = connectDatabase(config.DATABASE_URL)
const repository = workshopRepository(database)
const uploadDirectory = resolve(fileURLToPath(new URL('../', import.meta.url)), config.UPLOAD_DIR)
const media = createMedia(uploadDirectory, config.MAX_UPLOAD_MB, {
  cloudinaryUrl: config.CLOUDINARY_URL,
})

const rfqMedia = createMedia(resolve(uploadDirectory, '.rfq'), config.MAX_UPLOAD_MB, {
  cloudinaryUrl: config.CLOUDINARY_URL,
})
const app = createApp({
  repository,
  trustProxy: config.TRUST_PROXY_HOPS,
  products: productRepository(database),
  milestones: milestoneImageRepository(database),
  batches: batchRepository(database),
  journal: milestoneRepository(database),
  media,
  origin: config.CLIENT_ORIGIN ?? config.APP_PUBLIC_URL,
  frontend: fileURLToPath(new URL('../../frontend/dist/', import.meta.url)),
  supplementalRoutes: [
    buyerRoutes(database, rfqMedia),
    adminRoutes(database),
    newsRoutes(database, media),
    rfqWorkflowRoutes(database, requireArtisan),
    taskRoutes(database, requireArtisan),
    invitationRoutes(database, requireArtisan),
    bidRoutes(database, requireArtisan),
    demoDataRoutes({ repository, origin: config.APP_PUBLIC_URL, requireArtisan }),
  ],
  installSession(app) {
    if (config.SESSION_SECRET)
      installAuth(app, {
        db: database,
        connectionString: config.DATABASE_URL,
        secret: config.SESSION_SECRET,
        demoPassword: config.VCRAFT_DEMO_PASSWORD,
        secure: (config.CLIENT_ORIGIN ?? config.APP_PUBLIC_URL).startsWith('https://'),
        publicUrl: config.CLIENT_ORIGIN ?? config.APP_PUBLIC_URL,
        google: config.GOOGLE_CLIENT_ID && {
          clientId: config.GOOGLE_CLIENT_ID,
          secret: config.GOOGLE_CLIENT_SECRET,
        },
        mail:
          config.EMAIL_PROVIDER === 'brevo'
            ? config.BREVO_API_KEY && {
                provider: 'brevo',
                apiKey: config.BREVO_API_KEY,
                from: config.BREVO_FROM_EMAIL,
              }
            : config.RESEND_API_KEY && {
                provider: 'resend',
                apiKey: config.RESEND_API_KEY,
                from: config.RESEND_FROM_EMAIL,
              },
        turnstile: config.TURNSTILE_SITE_KEY && {
          siteKey: config.TURNSTILE_SITE_KEY,
          secret: config.TURNSTILE_SECRET_KEY,
        },
      })
    else {
      app.get('/api/auth/me', (_req, res) =>
        res
          .status(401)
          .json({ error: { code: 'UNAUTHENTICATED', message: 'Vui lòng đăng nhập.' } }),
      )
      app.use('/api/auth', (_req, res) =>
        res.status(503).json({
          error: { code: 'AUTH_UNAVAILABLE', message: 'Máy chủ chưa cấu hình phiên đăng nhập.' },
        }),
      )
    }
    if (demo)
      installDemoSession(app, {
        password: demo,
        secret: config.SESSION_SECRET,
        lookupUser: repository.lookupUser,
        shared: true,
      })
  },
})
const server = app.listen(config.PORT, '0.0.0.0', () =>
  console.info('vCraft API cổng', config.PORT),
)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => database.$disconnect()))
}
