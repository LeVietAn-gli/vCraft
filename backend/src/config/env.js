/*
 * File này làm gì: Đọc và kiểm tra cấu hình backend.
 * Ai gọi file này: Điểm khởi động server và các lệnh cần đọc .env.
 */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

const backend = new URL('../../', import.meta.url)
const envPath = fileURLToPath(new URL('.env', backend))

const httpOrigin = z.url().refine((url) => /^https?:\/\//.test(url) && new URL(url).origin === url)

// Nạp cấu hình từ .env nếu bản chạy có file này.
export function loadEnv() {
  if (existsSync(envPath)) process.loadEnvFile(envPath)
}

// Kiểm tra kiểu và định dạng cấu hình trước khi mở cổng HTTP.
const configured = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().min(1).optional(),
)
const authSettings = {
  GOOGLE_CLIENT_ID: configured,
  GOOGLE_CLIENT_SECRET: configured,
  EMAIL_PROVIDER: z.enum(['resend', 'brevo']).default('resend'),
  RESEND_API_KEY: configured,
  RESEND_FROM_EMAIL: z.preprocess((value) => value || undefined, z.email().optional()),
  BREVO_API_KEY: configured,
  BREVO_FROM_EMAIL: z.preprocess((value) => value || undefined, z.email().optional()),
  TURNSTILE_SITE_KEY: configured,
  TURNSTILE_SECRET_KEY: configured,
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
}

export function readConfig() {
  loadEnv()
  const values = z
    .object({
      ...authSettings,
      DATABASE_URL: z.string().regex(/^postgres(?:ql)?:\/\//),
      CLOUDINARY_URL: z.preprocess(
        (value) => (value === '' ? undefined : value),
        z
          .string()
          .regex(/^cloudinary:\/\//)
          .optional(),
      ),
      APP_PUBLIC_URL: httpOrigin,
      CLIENT_ORIGIN: httpOrigin.optional(),
      UPLOAD_DIR: z.string().min(1).default('./uploads'),
      MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(20).default(5),
      PORT: z.coerce.number().int().min(1).max(65535).default(3000),
      HOST: z.ipv4().default('127.0.0.1'),
      NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
      VCRAFT_DEMO_PASSWORD: z.string().min(12).max(128).optional(),
      SESSION_SECRET: z.string().min(32).optional(),
    })
    .parse({
      ...process.env,
      CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || undefined,
      VCRAFT_DEMO_PASSWORD: process.env.VCRAFT_DEMO_PASSWORD || undefined,
      SESSION_SECRET: process.env.SESSION_SECRET || undefined,
    })
  for (const [first, second] of [
    ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'],
    ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    ['RESEND_API_KEY', 'RESEND_FROM_EMAIL'],
    ['BREVO_API_KEY', 'BREVO_FROM_EMAIL'],
  ]) {
    if (Boolean(values[first]) !== Boolean(values[second]))
      throw new Error('Cấu hình đồng thời ' + first + ' và ' + second)
  }
  return values
}
