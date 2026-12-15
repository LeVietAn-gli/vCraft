import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { OAuth2Client } from 'google-auth-library'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'

const selection = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  address: true,
  role: true,
  authVersion: true,
}
const query = z.object({
  role: z.enum(['BUYER', 'ARTISAN']).default('BUYER'),
  workshopName: z.string().trim().min(1).max(255).optional(),
  workshopAddress: z.string().trim().min(1).max(300).optional(),
  next: z.string().max(1500).optional(),
  remember: z.enum(['0', '1']).default('0'),
})
const token = () => randomBytes(32).toString('base64url')
const equal = (a, b) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b))
const save = (req) =>
  new Promise((resolve, reject) => req.session.save((error) => (error ? reject(error) : resolve())))
function destination(role, next, origin) {
  const root = { BUYER: '/buyer', ARTISAN: '/artisan', ADMIN: '/admin' }[role]
  const fallback = role === 'ARTISAN' ? '/artisan/ho-so' : role === 'ADMIN' ? '/admin' : '/'
  if (!next?.startsWith('/')) return fallback
  try {
    const url = new URL(next, origin)
    if (role === 'ARTISAN' && /^\/nghe-nhan(?:\/|$)/.test(url.pathname))
      url.pathname = url.pathname.replace('/nghe-nhan', '/artisan')
    if (url.origin === origin && (url.pathname === root || url.pathname.startsWith(root + '/')))
      return url.pathname + url.search + url.hash
  } catch {
    return fallback
  }
  return fallback
}

export function installGoogle(app, { db, google, publicUrl, login }) {
  const callback = google ? new URL('/api/auth/google/callback', publicUrl).href : null
  const client =
    google &&
    (google.client ??
      new OAuth2Client({
        clientId: google.clientId,
        clientSecret: google.secret,
        redirectUri: callback,
        transporterOptions: { timeout: 10000 },
      }))
  const fail = (res, reason) =>
    res.redirect('/dang-nhap?' + new URLSearchParams({ google: reason }))
  app.get('/api/auth/google', rateLimit({ windowMs: 15 * 60_000, limit: 25 }), async (req, res) => {
    if (!client) return fail(res, 'unavailable')
    const parsed = query.safeParse(req.query)
    if (!parsed.success) return fail(res, 'invalid')
    const input = parsed.data
    if (input.role === 'ARTISAN' && (!input.workshopName || !input.workshopAddress))
      return res.redirect('/dang-ky?role=artisan&google=workshop')
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync()
    req.session.google = {
      ...input,
      state: token(),
      nonce: token(),
      codeVerifier,
      createdAt: Date.now(),
    }
    await save(req)
    res.redirect(
      client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'],
        state: req.session.google.state,
        nonce: req.session.google.nonce,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        prompt: 'select_account',
      }),
    )
  })
  app.get('/api/auth/google/callback', async (req, res) => {
    const pending = req.session.google
    delete req.session.google
    await save(req)
    if (!client) return fail(res, 'unavailable')
    if (
      !pending ||
      !equal(req.query.state, pending.state) ||
      Date.now() - pending.createdAt > 10 * 60_000
    )
      return fail(res, 'expired')
    if (req.query.error || typeof req.query.code !== 'string') return fail(res, 'cancelled')
    try {
      const { tokens } = await client.getToken({
        code: req.query.code,
        codeVerifier: pending.codeVerifier,
        redirect_uri: callback,
      })
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: google.clientId,
      })
      const identity = ticket.getPayload()
      if (
        !identity?.sub ||
        identity.email_verified !== true ||
        !equal(identity.nonce, pending.nonce)
      )
        return fail(res, 'invalid')
      const email = identity.email?.trim().toLowerCase()
      if (!email || email.length > 255 || email.endsWith('@vcraft.local'))
        return fail(res, 'invalid')
      let account
      try {
        account = await db.$transaction(async (tx) => {
          const linked = await tx.user.findUnique({ where: { googleSubject: identity.sub } })
          if (linked)
            return linked.status === 'ACTIVE' && ['BUYER', 'ARTISAN'].includes(linked.role)
              ? linked
              : null
          const existing = await tx.user.findUnique({ where: { email } })
          if (existing) {
            if (
              existing.status !== 'ACTIVE' ||
              !['BUYER', 'ARTISAN'].includes(existing.role) ||
              existing.googleSubject
            )
              return null
            // Google quản lý địa chỉ Gmail hoặc Workspace đã xác minh.
            if (!email.endsWith('@gmail.com') && !identity.hd) throw new Error('LINK_REQUIRED')
            const updated = await tx.user.updateMany({
              where: { id: existing.id, googleSubject: null, status: 'ACTIVE' },
              data: { googleSubject: identity.sub },
            })
            if (updated.count !== 1) throw new Error('LINK_REQUIRED')
            return { ...existing, googleSubject: identity.sub }
          }
          return tx.user.create({
            data: {
              email,
              fullName: (identity.name?.trim() || email.split('@')[0]).slice(0, 120),
              googleSubject: identity.sub,
              passwordHash: 'GOOGLE_ONLY',
              role: pending.role,
              ...(pending.role === 'ARTISAN' && {
                workshop: {
                  create: {
                    name: pending.workshopName,
                    address: pending.workshopAddress,
                    slug: 'xuong-' + randomUUID(),
                    status: 'PENDING',
                  },
                },
              }),
            },
            select: selection,
          })
        })
      } catch (error) {
        if (error.message === 'LINK_REQUIRED') return fail(res, 'existing')
        if (error.code !== 'P2002') throw error
        account = await db.user.findUnique({
          where: { googleSubject: identity.sub },
          select: { ...selection, status: true },
        })
        if (account?.status !== 'ACTIVE') account = null
      }
      if (!account) return fail(res, 'blocked')
      await login(req, account, pending.remember === '1')
      res.redirect(destination(account.role, pending.next, publicUrl))
    } catch {
      return fail(res, 'failed')
    }
  })
}
