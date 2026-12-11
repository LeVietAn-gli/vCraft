import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { OAuth2Client } from 'google-auth-library'
import { Resend } from 'resend'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'

export const email = z.string().trim().toLowerCase().max(255).pipe(z.email())
export const newPassword = z
  .string()
  .min(12)
  .max(72)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Mật khẩu tối đa 72 byte.')
export const captchaToken = z.string().min(1).max(2048).optional()

const randomToken = () => randomBytes(32).toString('base64url')
const digest = (token) => createHash('sha256').update(token).digest('hex')

export async function verifyCaptcha(config, token, action, origin) {
  if (!config) return
  const error = () =>
    new AppError(428, 'CAPTCHA_REQUIRED', 'Hoàn tất kiểm tra bảo mật để tiếp tục.')
  if (!token) throw error()
  let result
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: config.secret, response: token }),
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error('Turnstile unavailable')
    result = await response.json()
  } catch {
    throw new AppError(503, 'CAPTCHA_UNAVAILABLE', 'Kiểm tra bảo mật tạm gián đoạn. Hãy thử lại.')
  }
  if (!result.success || result.action !== action || result.hostname !== new URL(origin).hostname)
    throw error()
}

const forgot = z.strictObject({ email })
const reset = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: newPassword,
})

const accessLimit = (limit) =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'TOO_MANY_ATTEMPTS', message: 'Vui lòng thử lại sau.' } },
  })


export function installPasswordReset(app, { db, mail, publicUrl, secure, cookieName }) {
  const resend = mail?.apiKey ? new Resend(mail.apiKey) : null

  const resetEnabled = () => {
    if (!resend || !mail?.from) {
      throw new AppError(
        503,
        'RESET_UNAVAILABLE',
        'Chưa cấu hình email khôi phục.',
      )
    }
  }

  app.post('/api/auth/forgot-password', accessLimit(8), validate(forgot), async (req, res) => {
    resetEnabled()
    res.sendStatus(204)

    try {
      const token = randomToken()

      const changed = await db.user.updateMany({
        where: {
          email: req.validated.body.email,
          status: 'ACTIVE',
          googleSubject: null,
          NOT: { email: { endsWith: '@vcraft.local' } },
        },
        data: {
          resetDigest: digest(token),
          resetExpiresAt: new Date(Date.now() + 30 * 60_000),
        },
      })

      if (!changed.count) return

      const link = new URL('/dat-lai-mat-khau', publicUrl)
      link.hash = new URLSearchParams({ token }).toString()

      const { error } = await resend.emails.send({
        from: mail.from,
        to: req.validated.body.email,
        subject: 'Đặt lại mật khẩu vCraft',
        text:
          'Mở liên kết trong 30 phút để đặt lại mật khẩu vCraft:\n' +
          link.href +
          '\n\nNếu bạn không gửi yêu cầu, hãy bỏ qua email này.',
      })

      if (error) throw error
    } catch (error) {
      console.error('vCraft: lỗi gửi email khôi phục qua Resend.', {
        name: error?.name,
        statusCode: error?.statusCode,
        message: error?.message,
      })
    }
  })

  app.post('/api/auth/reset-password', accessLimit(12), validate(reset), async (req, res) => {
    resetEnabled()
    const { token, password } = req.validated.body
    const where = {
      resetDigest: digest(token),
      resetExpiresAt: { gt: new Date() },
      status: 'ACTIVE',
    }
    const invalid = () =>
      new AppError(400, 'RESET_INVALID', 'Liên kết đã hết hạn hoặc đã được dùng.')
    if (!(await db.user.findFirst({ where, select: { id: true } }))) throw invalid()
    const passwordHash = await bcrypt.hash(password, 12)
    const updated = await db.user.updateMany({
      where: { ...where, resetExpiresAt: { gt: new Date() } },
      data: {
        resetDigest: null,
        resetExpiresAt: null,
        passwordHash,
        authVersion: { increment: 1 },
      },
    })
    if (!updated.count) throw invalid()
    await new Promise((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve())),
    )
    res
      .clearCookie(cookieName, { path: '/', httpOnly: true, sameSite: 'lax', secure })
      .sendStatus(204)
  })
}

function buyerReturn(value, origin) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.length > 1500) return '/'
  try {
    const target = new URL(value, origin)
    if (target.origin === origin && /^\/buyer(?:\/|$)/.test(target.pathname))
      return target.pathname + target.search + target.hash
  } catch {
    return '/'
  }
  return '/'
}

export function installGoogle(app, { db, google, publicUrl, login }) {
  if (!google) return
  const callback = publicUrl + '/api/auth/google/callback'
  const client = new OAuth2Client(google.clientId, google.secret, callback)
  app.get('/api/auth/google', accessLimit(25), async (req, res) => {
    const state = randomToken(),
      nonce = randomToken()
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync()
    req.session.google = {
      state,
      nonce,
      codeVerifier,
      createdAt: Date.now(),
      next: buyerReturn(req.query.next, publicUrl),
      remember: req.query.remember === '1',
    }
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    )
    const url = new URL(
      client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'],
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      }),
    )
    url.searchParams.set('nonce', nonce)
    res.redirect(url.href)
  })
  app.get('/api/auth/google/callback', accessLimit(25), async (req, res) => {
    const pending = req.session.google
    const failed = (code = 'failed') => {
      const query = new URLSearchParams({ google: code })
      if (pending?.next && pending.next !== '/') query.set('next', pending.next)
      res.redirect('/dang-nhap?' + query)
    }
    if (!pending || req.query.state !== pending.state) return failed()
    delete req.session.google
    await new Promise((resolve, reject) =>
      req.session.save((error) => (error ? reject(error) : resolve())),
    )
    if (Date.now() - pending.createdAt > 10 * 60_000 || typeof req.query.code !== 'string')
      return failed()
    let payload
    try {
      const { tokens } = await client.getToken({
        code: req.query.code,
        codeVerifier: pending.codeVerifier,
      })
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: google.clientId,
      })
      payload = ticket.getPayload()
    } catch {
      return failed()
    }
    const address = email.safeParse(payload?.email)
    if (
      !address.success ||
      address.data.endsWith('@vcraft.local') ||
      !payload?.email_verified ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      payload.nonce !== pending.nonce
    )
      return failed()
    let user = await db.user.findUnique({ where: { googleSubject: payload.sub } })
    if (!user) {
      if (await db.user.findUnique({ where: { email: address.data } })) return failed('existing')
      try {
        user = await db.user.create({
          data: {
            email: address.data,
            fullName: (payload.name?.trim() || address.data).slice(0, 120),
            passwordHash: 'GOOGLE_ONLY',
            googleSubject: payload.sub,
            role: 'BUYER',
          },
        })
      } catch (error) {
        if (error.code !== 'P2002') throw error
        user = await db.user.findUnique({ where: { googleSubject: payload.sub } })
        if (!user) return failed('existing')
      }
    }
    if (user.role !== 'BUYER' || user.status !== 'ACTIVE') return failed()
    await login(req, user, pending.remember)
    res.redirect(pending.next)
  })
}
