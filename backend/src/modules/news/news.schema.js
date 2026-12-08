import { z } from 'zod'
import { catalogQuery } from '../workshops/workshops.schema.js'

export const newsTypes = z.enum(['MATERIAL_PRICE', 'POWER_OUTAGE', 'SUPPORT_POLICY'])
export const adminNewsQuery = catalogQuery
  .pick({ page: true, limit: true })
  .extend({
    status: z.enum(['PUBLISHED', 'HIDDEN']).optional(),
    type: newsTypes.optional(),
    pageSize: z.coerce.number().int().min(1).max(50).optional(),
  })
  .transform(({ pageSize, ...query }) => ({ ...query, limit: pageSize ?? query.limit }))
const fields = z.strictObject({
  type: newsTypes,
  title: z.string().trim().min(3, 'Tiêu đề cần ít nhất 3 ký tự.').max(250),
  body: z.string().trim().min(1, 'Nhập nội dung bài viết.').max(20000),
})
export const newsInput = fields
export const newsPatch = fields
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Nhập ít nhất một trường cần lưu.')
