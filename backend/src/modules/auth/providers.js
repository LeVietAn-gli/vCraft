import { z } from 'zod'
import { AppError } from '../../errors.js'

export const email = z.string().trim().toLowerCase().max(255).pipe(z.email())
export const newPassword = z
  .string()
  .min(12)
  .max(72)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Mật khẩu tối đa 72 byte.')
export const captchaToken = z.string().min(1).max(2048).optional()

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
