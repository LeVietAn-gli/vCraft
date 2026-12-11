  import { phone } from './phone.js'
  import { randomUUID, timingSafeEqual } from 'node:crypto'
  import bcrypt from 'bcryptjs'
  import session from 'express-session'
  import connectPgSimple from 'connect-pg-simple'
  import { rateLimit } from 'express-rate-limit'
  import { z } from 'zod'
  import { AppError, validate } from '../../errors.js'

  import {
    captchaToken,
    email,
    installGoogle,
    installPasswordReset,
    newPassword,
    verifyCaptcha,
  } from './providers.js'

  const credentials = z.strictObject({
    email,
    password: z.string().min(1).max(128),
    remember: z.boolean().default(false),
    captchaToken,
  })
  const registration = credentials
    .omit({ remember: true })
    .extend({
      password: newPassword,
      fullName: z.string().trim().min(2).max(120),
      phone: phone.optional(),
      role: z.enum(['BUYER', 'ARTISAN']).default('BUYER'),
      workshopName: z.string().trim().min(1).max(255).optional(),
      workshopAddress: z.string().trim().min(1).max(300).optional(),
    })
    .superRefine((value, context) => {
      if (value.role !== 'ARTISAN') return
      if (!value.workshopName)
        context.addIssue({ code: 'custom', path: ['workshopName'], message: 'Nhập tên xưởng.' })
      if (!value.workshopAddress)
        context.addIssue({
          code: 'custom',
          path: ['workshopAddress'],
          message: 'Nhập địa chỉ xưởng.',
        })
    })
  const buyerProfile = z.strictObject({
    fullName: z.string().trim().min(2, 'Nhập ít nhất 2 ký tự.').max(120),
    phone: phone.nullable(),
    address: z.string().trim().min(1).max(300).nullable().optional(),
  })
  const passwordChange = z
    .strictObject({
      currentPassword: z.string().min(1).max(128),
      newPassword,
      confirmPassword: z.string().max(72),
    })
    .refine(({ newPassword, confirmPassword }) => newPassword === confirmPassword, {
      path: ['confirmPassword'],
      message: 'Hai mật khẩu mới chưa khớp.',
    })

  const profile = { id: true, email: true, fullName: true, phone: true, address: true, role: true }
  const loginRequired = () => new AppError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập để tiếp tục.')
  const dummyHash = bcrypt.hashSync('vcraft-invalid-account', 10)
  const cookieName = 'vcraft.sid'
  const IDLE_TIMEOUT_MS = 30 * 60 * 1000

  export function requireBuyer(req, res, next) {
    res.set('Cache-Control', 'private, no-store')
    if (!req.user) throw loginRequired()
    if (req.user.role !== 'BUYER')
      throw new AppError(403, 'FORBIDDEN', 'Chức năng dành cho người mua.')
    next()
  }

  export function requireAdmin(req, res, next) {
    res.set('Cache-Control', 'private, no-store')
    if (!req.user) throw loginRequired()
    if (req.user.role !== 'ADMIN')
      throw new AppError(403, 'FORBIDDEN', 'Chức năng dành cho Ban quản lý làng nghề.')
    next()
  }

  export function installAuth(
    app,
    { db, connectionString, secret, secure, demoPassword, publicUrl, google, turnstile, mail },
  ) {
    const activeAccounts = {
      status: 'ACTIVE',
      ...(demoPassword ? {} : { NOT: { email: { endsWith: '@vcraft.local' } } }),
    }
    const demoBytes = demoPassword ? Buffer.from(demoPassword) : null
    const PgStore = connectPgSimple(session)
    const store = new PgStore({ conString: connectionString, tableName: 'session' })
    app.use(
      session({
        name: cookieName,
        secret,
        store,
        resave: false,
        saveUninitialized: false,
        cookie: { httpOnly: true, sameSite: 'lax', secure },
      }),
    )
    app.use(async (req, res, next) => {
      if (!req.session.userId) return next()

      const lastActivityAt = req.session.lastActivityAt
      const expired =
        !Number.isFinite(lastActivityAt) ||
        Date.now() - lastActivityAt >= IDLE_TIMEOUT_MS

      if (expired) {
        await new Promise((resolve, reject) =>
          req.session.destroy((error) => {
            if (error) reject(error)
            else resolve()
          }),
        )

        res.clearCookie(cookieName, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure,
        })

        // Trang công khai vẫn xem được; API được bảo vệ sẽ yêu cầu đăng nhập.
        return next()
      }

      req.user = await db.user.findFirst({
        where: {
          id: req.session.userId,
          authVersion: req.session.authVersion ?? 0,
          ...activeAccounts,
        },
        select: profile,
      })

      next()
    })
    app.use('/api/auth', (_req, res, next) => {
      res.set('Cache-Control', 'private, no-store')
      next()
    })
    async function login(req, account, remember) {
      await new Promise((resolve, reject) =>
        req.session.regenerate((error) => (error ? reject(error) : resolve())),
      )
      req.session.userId = account.id
      req.session.authVersion = account.authVersion
      req.session.lastActivityAt = Date.now()
      if (remember) req.session.cookie.maxAge = 30 * 86400000
      await new Promise((resolve, reject) =>
        req.session.save((error) => (error ? reject(error) : resolve())),
      )
    }
    app.get('/api/auth/options', (_req, res) =>
      res.json({
        data: {
          google: Boolean(google),
          reset: Boolean(mail),
          captchaSiteKey: turnstile?.siteKey ?? null,
        },
      }),
    )
    installGoogle(app, { db, google, publicUrl, login })
    installPasswordReset(app, { db, mail, publicUrl, secure, cookieName })
    app.get('/api/auth/me', (req, res) => {
      if (!req.user) throw loginRequired()
      res.json({ data: req.user })
    })
    app.post('/api/auth/activity', (req, res) => {
      if (!req.user) throw loginRequired()

      req.session.lastActivityAt = Date.now()
      res.sendStatus(204)
    })
    app.patch(
      '/api/auth/me',
      requireBuyer,
      validate(
        z.strictObject({
          fullName: z.string().trim().min(2).max(120),
          phone: phone.nullable(),
          address: z.string().trim().min(1).max(300).nullable(),
        }),
      ),
      async (req, res) => {
        const data = await db.user.update({
          where: { id: req.user.id },
          data: req.validated.body,
          select: profile,
        })
        res.json({ data })
      },
    )
    app.patch('/api/auth/buyer/profile', requireBuyer, validate(buyerProfile), async (req, res) => {
      const user = await db.user.update({
        where: { id: req.user.id },
        data: req.validated.body,
        select: profile,
      })
      res.json({ data: user })
    })
    const passwordLimiter = rateLimit({
      windowMs: 15 * 60_000,
      limit: 5,
      skipSuccessfulRequests: true,
      keyGenerator: (req) => req.user.id,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: {
        error: {
          code: 'TOO_MANY_ATTEMPTS',
          message: 'Thử mật khẩu quá nhiều lần. Vui lòng thử lại sau.',
        },
      },
    })
    app.post(
      '/api/auth/buyer/password',
      requireBuyer,
      passwordLimiter,
      validate(passwordChange),
      async (req, res) => {
        if (req.user.email.endsWith('@vcraft.local'))
          throw new AppError(403, 'DEMO_ACCOUNT', 'Tài khoản demo dùng mật khẩu do nhóm cấu hình.')
        const { currentPassword, newPassword } = req.validated.body
        const { id } = req.user
        const { passwordHash } = await db.user.findUniqueOrThrow({
          where: { id },
          select: { passwordHash: true },
        })
        if (
          Buffer.byteLength(currentPassword) > 72 ||
          !(await bcrypt.compare(currentPassword, passwordHash))
        )
          throw new AppError(400, 'INVALID_CURRENT_PASSWORD', 'Mật khẩu hiện tại chưa đúng.', [
            { field: 'currentPassword', message: 'Mật khẩu hiện tại chưa đúng.' },
          ])
        const replacement = await bcrypt.hash(newPassword, 12)
        await db.$transaction(async (tx) => {
          const { count } = await tx.user.updateMany({
            where: { id, passwordHash },
            data: { passwordHash: replacement, authVersion: { increment: 1 } },
          })
          if (count !== 1)
            throw new AppError(409, 'PASSWORD_CHANGED', 'Mật khẩu đã thay đổi. Hãy đăng nhập lại.')
          await tx.session.deleteMany({ where: { sess: { path: ['userId'], equals: id } } })
        })
        await new Promise((resolve, reject) =>
          req.session.destroy((error) => (error ? reject(error) : resolve())),
        )
        res
          .clearCookie(cookieName, { path: '/', httpOnly: true, sameSite: 'lax', secure })
          .sendStatus(204)
      },
    )
    app.post(
      '/api/auth/register',
      rateLimit({
        windowMs: 15 * 60_000,
        limit: 20,
        legacyHeaders: false,
        message: {
          error: { code: 'TOO_MANY_ATTEMPTS', message: 'Vui lòng thử lại sau.' },
        },
      }),
      validate(registration),
      async (req, res) => {
        const { password, workshopName, workshopAddress, captchaToken, ...account } =
          req.validated.body
        await verifyCaptcha(turnstile, captchaToken, 'register', publicUrl)
        if (account.email.endsWith('@vcraft.local'))
          throw new AppError(400, 'VALIDATION_ERROR', 'Tên miền này dành cho tài khoản demo.')
        try {
          const user = await db.user.create({
            data: {
              ...account,
              passwordHash: await bcrypt.hash(password, 12),
              ...(account.role === 'ARTISAN' && {
                workshop: {
                  create: {
                    name: workshopName,
                    address: workshopAddress,
                    slug: 'xuong-' + randomUUID(),
                    status: 'PENDING',
                  },
                },
              }),
            },
            select: profile,
          })
          res.status(201).json({ data: user })
        } catch (error) {
          if (error.code === 'P2002') throw new AppError(409, 'EMAIL_TAKEN', 'Email đã được đăng ký.')
          throw error
        }
      },
    )
    const limiter = rateLimit({
      windowMs: 15 * 60_000,
      limit: 10,
      skipSuccessfulRequests: true,
      requestWasSuccessful: (_req, res) =>
        res.statusCode < 400 || [428, 503].includes(res.statusCode),
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: {
        error: {
          code: 'TOO_MANY_ATTEMPTS',
          message: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau.',
        },
      },
    })
    app.post('/api/auth/login', limiter, validate(credentials), async (req, res) => {
      const { email, password, remember, captchaToken } = req.validated.body
      if (req.rateLimit.used > 5) await verifyCaptcha(turnstile, captchaToken, 'login', publicUrl)
      const account = await db.user.findFirst({
        where: { email, ...activeAccounts },
        select: { ...profile, passwordHash: true, authVersion: true },
      })
      const legacyDemo =
        demoBytes &&
        account?.email.endsWith('@vcraft.local') &&
        account.passwordHash === 'DEMO_SESSION_ONLY'
      const bytes = Buffer.from(password)
      const valid = legacyDemo
        ? bytes.length === demoBytes.length && timingSafeEqual(bytes, demoBytes)
        : bytes.length <= 72 && (await bcrypt.compare(password, account?.passwordHash ?? dummyHash))
      if (!valid || !account)
        throw new AppError(401, 'UNAUTHENTICATED', 'Email hoặc mật khẩu chưa đúng.')
      await login(req, account, remember)
      delete account.passwordHash
      delete account.authVersion
      res.json({ data: account })
    })
    app.post('/api/auth/logout', async (req, res) => {
      if (!req.user) throw loginRequired()
      await new Promise((resolve, reject) =>
        req.session.destroy((error) => (error ? reject(error) : resolve())),
      )
      res
        .clearCookie(cookieName, { path: '/', httpOnly: true, sameSite: 'lax', secure })
        .sendStatus(204)
    })
    return store
  }
