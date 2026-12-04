import { z } from 'zod'
import { money } from '../products/products.schema.js'

export const bidBody = z.strictObject({
  quantityOffered: z.number().int().min(1).max(2147483647),
  unitPrice: money.refine((value) => Number(value) > 0, 'Đơn giá phải lớn hơn 0.'),
  leadTimeDays: z.number().int().min(1).max(3650),
  note: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((value) => value || null),
})
