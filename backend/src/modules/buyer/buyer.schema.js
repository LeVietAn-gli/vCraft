import { phone } from '../auth/phone.js'
import { z } from 'zod'
import { money } from '../products/products.schema.js'
import { catalogQuery } from '../workshops/workshops.schema.js'
import { deliveryDeadline } from './buyer.dates.js'

const nonempty = (max) => z.string().trim().min(1).max(max)
export const contact = z.strictObject({
  contactName: nonempty(150),
  contactPhone: phone.nullable(),
  deliveryAddress: z.string().trim().max(300),
})
const fields = contact.extend({
  contactName: contact.shape.contactName.optional(),
  contactPhone: contact.shape.contactPhone.optional(),
  categoryId: z.uuid().nullish(),
  referenceWorkshopSlug: z.string().trim().min(1).max(200).nullish(),
  referenceProductId: z.uuid().nullable().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(3).max(5000),
  quantity: z.number().int().positive().max(1000000),
  unit: nonempty(30),
  budgetMax: money.nullable().optional(),
  bidDeadline: z.iso.datetime({ offset: true }).nullish(),
  requiredBy: z.iso.date().nullish(),
})
export const draft = fields.extend({
  deliveryAddress: fields.shape.deliveryAddress.default(''),
  unit: fields.shape.unit.default('chiếc'),
})
const buyerAliases = {
  productSlug: z.string().trim().min(1).max(200).nullish(),
  workshopSlug: z.string().trim().min(1).max(200).nullish(),
  dueAt: z.iso.datetime({ offset: true }).nullish(),
  budget: money.nullish(),
}
export const buyerDraft = draft.extend(buyerAliases)
export const buyerPatch = fields
  .extend(buyerAliases)
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nhập ít nhất một trường cần lưu.')
export const patch = fields
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nhập ít nhất một trường cần lưu.')
export function checkDates(value, now = new Date()) {
  if (!value.bidDeadline) return
  const bid = new Date(value.bidDeadline)
  const delivery = deliveryDeadline(value)
  if (bid <= now)
    throw new z.ZodError([
      { code: 'custom', path: ['bidDeadline'], message: 'Hạn nhận báo giá phải ở tương lai.' },
    ])
  if (delivery && delivery <= bid)
    throw new z.ZodError([
      { code: 'custom', path: ['requiredBy'], message: 'Ngày cần hàng phải sau hạn báo giá.' },
    ])
}
const listFields = (statuses) =>
  catalogQuery.pick({ page: true, limit: true }).extend({
    status: z.enum(statuses).optional(),
    pageSize: z.coerce.number().int().min(1).max(50).optional(),
  })
const paged = (fields) =>
  fields.transform(({ pageSize, ...query }) => ({ ...query, limit: pageSize ?? query.limit }))
export const listQuery = (statuses) => paged(listFields(statuses))
export const rfqQuery = listQuery([
  'DRAFT',
  'SENT',
  'BIDDING',
  'ACCEPTED',
  'BUYER_ACCEPTED',
  'IN_PRODUCTION',
  'DELIVERED',
]).transform((q) => ({ ...q, status: q.status === 'BUYER_ACCEPTED' ? 'ACCEPTED' : q.status }))
export const buyerRfqQuery = rfqQuery
  .and(
    z.object({
      q: catalogQuery.shape.q,
      from: z.iso.date().optional(),
      to: z.iso.date().optional(),
      sort: z.enum(['newest', 'oldest', 'delivery']).default('newest'),
    }),
  )
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    message: 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.',
  })
const orderFields = listFields(['IN_PRODUCTION', 'READY', 'DELIVERED'])
export const orderQuery = paged(orderFields)
// GET /orders dùng chung cho hai vai trò: Buyer gửi bộ lọc của Admin (workshopId, q) sẽ nhận 400.
export const buyerOrderQuery = paged(orderFields.strict())
export const adminOrderQuery = paged(
  orderFields.extend({ q: catalogQuery.shape.q, workshopId: z.uuid().optional() }),
)
export const reason = z.strictObject({ reason: z.string().trim().max(2000).optional() })
