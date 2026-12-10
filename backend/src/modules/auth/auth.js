import { phone } from './phone.js'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import session from 'express-session'
import connectPgSimple from 'connect-pg-simple'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'

const email = z.string().trim().toLowerCase().max(255).pipe(z.email())
const credentials = z.strictObject({ email, password: z.string().min(1).max(128) })
const newPassword = z
  .string()
  .min(12, 'Mật khẩu cần ít nhất 12 ký tự.')
  .max(72, 'Mật khẩu tối đa 72 ký tự.')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Mật khẩu tối đa 72 byte.')
const buyerProfile = z.strictObject({
  fullName: z.string().trim().min(2, 'Nhập ít nhất 2 ký tự.').max(120),
  phone: phone.nullable(),
})
const passwordChange = z
  .strictObject({
    currentPassword: credentials.shape.password,
    newPassword,
    confirmPassword: z.string().max(72),
  })
  .refine(({ newPassword, confirmPassword }) => newPassword === confirmPassword, {
    path: ['confirmPassword'],
    message: 'Hai mật khẩu mới chưa khớp.',
  })
const registration = credentials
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
const profile = { id: true, email: true, fullName: true, phone: true, role: true }
const loginRequired = () => new AppError(401, 'UNAUTHENTICATED', 'Vui lòng đăng nhập để tiếp tục.')
const dummyHash = bcrypt.hashSync('vcraft-invalid-account', 10)
const cookieName = 'vcraft.sid'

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

export function installAuth(app, { db, connectionString, secret, secure, demoPassword }) {
  const activeAccounts = {
    status: 'ACTIVE',
    ...(demoPassword ? {} : { NOT: { email: { endsWith: '@vcraft.local' } } }),
  }
  const demoBytes = demoPassword ? Buffer.from(demoPassword) : null
  const credentialVersion = (hash) => createHmac('sha256', secret).update(hash).digest('hex')
  const PgStore = connectPgSimple(session)
  const store = new PgStore({ conString: connectionString, tableName: 'session' })
  app.use(
    ['/api', '/uploads'],
    session({
      name: cookieName,
      secret,
      store,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', secure, maxAge: 86400000 },
    }),
    async (req, _res, next) => {
      if (req.session.userId) {
        const account = await db.user.findFirst({
          where: { id: req.session.userId, ...activeAccounts },
          select: { ...profile, passwordHash: true },
        })
        if (account) {
          const { passwordHash, ...user } = account
          if (
            !req.session.credentialVersion ||
            req.session.credentialVersion === credentialVersion(passwordHash)
          )
            req.user = user
        }
      }
      next()
    },
  )
  app.use('/api/auth', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })
  app.get('/api/auth/me', (req, res) => {
    if (!req.user) throw loginRequired()
    res.json({ data: req.user })
  })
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
          data: { passwordHash: replacement },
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
  app.post('/api/auth/register', validate(registration), async (req, res) => {
    const { password, workshopName, workshopAddress, ...account } = req.validated.body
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
  })
  const limiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => req.ip ?? 'local-socket',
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
    const { email, password } = req.validated.body
    const account = await db.user.findFirst({
      where: { email, ...activeAccounts },
      select: { ...profile, passwordHash: true },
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
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    )
    req.session.userId = account.id
    if (account.role === 'BUYER' && !legacyDemo)
      req.session.credentialVersion = credentialVersion(account.passwordHash)
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    )
    delete account.passwordHash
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
