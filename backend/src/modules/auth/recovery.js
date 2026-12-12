import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'
import { email, newPassword } from './providers.js'
import { sendRecoveryEmail } from './mail.js'

const eligible = {
  status: 'ACTIVE',
  role: { in: ['BUYER', 'ARTISAN'] },
  NOT: { email: { endsWith: '@vcraft.local' } },
}
const digest = (token) => createHash('sha256').update(token).digest('hex')
const forgot = z.strictObject({ email, language: z.enum(['vi', 'en']).default('vi') })
const reset = z
  .strictObject({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    password: newPassword,
    confirmPassword: z.string().max(72),
  })
  .refine((body) => body.password === body.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Hai mật khẩu mới chưa khớp.',
  })
const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Vui lòng thử lại sau.' } },
  })

export function installPasswordRecovery(
  app,
  { db, mail, publicUrl, secure, cookieName, sendEmail = sendRecoveryEmail },
) {
  const available = () => {
    if (!mail) throw new AppError(503, 'RESET_UNAVAILABLE', 'Chưa cấu hình email khôi phục.')
  }
  app.post('/api/auth/forgot-password', limiter(8), validate(forgot), async (req, res) => {
    available()
    const { email, language } = req.validated.body
    // Mỗi tài khoản chỉ phát hành tối đa một liên kết mới mỗi phút.
    const canIssue = {
      ...eligible,
      email,
      OR: [
        { resetExpiresAt: null },
        { resetExpiresAt: { lte: new Date(Date.now() + 29 * 60_000) } },
      ],
    }
    const token = randomBytes(32).toString('base64url')
    const resetDigest = digest(token)
    const { count } = await db.user.updateMany({
      where: canIssue,
      data: { resetDigest, resetExpiresAt: new Date(Date.now() + 30 * 60_000) },
    })
    if (count) {
      const link = new URL('/dat-lai-mat-khau', publicUrl)
      link.hash = new URLSearchParams({ token, lang: language }).toString()
      try {
        await sendEmail(mail, { to: email, url: link.href, language })
      } catch (error) {
        await db.user.updateMany({
          where: { email, resetDigest },
          data: { resetDigest: null, resetExpiresAt: null },
        })
        console.error('vCraft: gửi email khôi phục thất bại.', {
          provider: mail.provider,
          status: error.status ?? null,
        })
      }
    }
    // Cùng phản hồi cho email không tồn tại, bị khóa, demo và tài khoản hợp lệ.
    res.sendStatus(204)
  })
  app.post('/api/auth/reset-password', limiter(12), validate(reset), async (req, res) => {
    available()
    const { token, password } = req.validated.body
    const invalid = () =>
      new AppError(400, 'RESET_INVALID', 'Liên kết đã hết hạn hoặc đã được dùng.')
    const where = { ...eligible, resetDigest: digest(token), resetExpiresAt: { gt: new Date() } }
    const user = await db.user.findFirst({ where, select: { id: true } })
    if (!user) throw invalid()
    const passwordHash = await bcrypt.hash(password, 12)
    await db.$transaction(async (tx) => {
      // Điều kiện update nguyên tử chỉ cho phép một request tiêu thụ token.
      const { count } = await tx.user.updateMany({
        where: { ...where, id: user.id, resetExpiresAt: { gt: new Date() } },
        data: {
          passwordHash,
          resetDigest: null,
          resetExpiresAt: null,
          authVersion: { increment: 1 },
        },
      })
      if (count !== 1) throw invalid()
      await tx.session.deleteMany({ where: { sess: { path: ['userId'], equals: user.id } } })
    })
    await new Promise((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve())),
    )
    res
      .clearCookie(cookieName, { path: '/', httpOnly: true, sameSite: 'lax', secure })
      .sendStatus(204)
  })
}
