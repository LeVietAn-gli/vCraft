import { AppError } from '../../errors.js'
import { checkDates, contact, draft } from './buyer.schema.js'

export const transition = () =>
  new AppError(409, 'INVALID_TRANSITION', 'Trạng thái hiện tại không cho phép thao tác này.')
// RFQ Ban quản lý còn phải xử lý: chờ xưởng báo giá hoặc chờ lập/gửi phương án.
export const activeRfqStatuses = ['SENT', 'BIDDING']
async function checkReference(repo, { categoryId, referenceProductId, referenceWorkshopSlug }) {
  if (referenceWorkshopSlug && !(await repo.checkWorkshop(referenceWorkshopSlug)))
    throw new AppError(400, 'VALIDATION_ERROR', 'Xưởng tham khảo không tồn tại.')
  if (categoryId && !(await repo.checkCategory(categoryId)))
    throw new AppError(400, 'VALIDATION_ERROR', 'Danh mục không tồn tại.')
  if (referenceProductId && !(await repo.checkProduct(referenceProductId, categoryId)))
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Sản phẩm tham khảo phải đang trưng bày và cùng danh mục.',
    )
}
const vietnamDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
async function draftFields(tx, input) {
  const { productSlug, workshopSlug, dueAt, budget, ...fields } = input
  if (productSlug !== undefined) {
    const product = productSlug ? await tx.referenceProduct(productSlug) : null
    if (productSlug && !product)
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.')
    fields.referenceProductId = product?.id ?? null
    if (product && !fields.categoryId) fields.categoryId = product.categoryId
  }
  if (workshopSlug !== undefined) fields.referenceWorkshopSlug = workshopSlug
  if (budget !== undefined) fields.budgetMax = budget
  if (dueAt !== undefined) {
    fields.dueAt = dueAt ? new Date(dueAt) : null
    fields.requiredBy = fields.dueAt ? vietnamDay.format(fields.dueAt) : null
  } else if (fields.requiredBy !== undefined) {
    fields.dueAt = fields.requiredBy ? new Date(fields.requiredBy + 'T23:59:59+07:00') : null
  }
  return fields
}
function dates(value) {
  return {
    ...value,
    bidDeadline: value.bidDeadline ? new Date(value.bidDeadline) : null,
    requiredBy: value.requiredBy ? new Date(value.requiredBy) : null,
  }
}
function storedDraft(row) {
  const fields = Object.fromEntries(Object.keys(draft.shape).map((key) => [key, row[key]]))
  return {
    ...fields,
    budgetMax: row.budgetMax?.toString() ?? null,
    bidDeadline: row.bidDeadline?.toISOString() ?? null,
    requiredBy: row.requiredBy?.toISOString().slice(0, 10) ?? null,
  }
}
// vCraft-09 permits partial quotes and prioritizes the referenced workshop.
export async function matchWorkshops(repo, rfq) {
  if (!rfq.categoryId) return []
  const candidates = await repo.candidates(rfq.categoryId)
  return candidates.sort(
    (a, b) =>
      Number(b.slug === rfq.referenceWorkshopSlug) - Number(a.slug === rfq.referenceWorkshopSlug) ||
      a.id.localeCompare(b.id),
  )
}
export function rfqService(repo) {
  return {
    list: repo.listRfqs,
    detail: repo.rfqDetail,
    bids: repo.bids,
    currentPlan: repo.currentPlan,
    listAdmin: repo.listAdminRfqs,
    detailAdmin: repo.adminRfq,
    bidsAdmin: repo.adminBids,
    currentPlanAdmin: repo.adminPlan,
    create(buyerId, input) {
      return repo.transaction(async (tx) => {
        const body = await draftFields(tx, input)
        checkDates(body)
        await checkReference(tx, body)
        const user = await tx.contact(buyerId)
        return tx.createRfq({
          ...dates(body),
          buyerId,
          contactName: body.contactName ?? user.fullName,
          contactPhone: body.contactPhone ?? user.phone,
        })
      })
    },
    edit(buyerId, id, input, draftsOnly = false) {
      return repo.transaction(async (tx) => {
        const row = await tx.lockRfq(buyerId, id)
        if (draftsOnly && row.status !== 'DRAFT') throw transition()
        const changes = await draftFields(tx, input)
        if (row.status === 'DRAFT') {
          const merged = { ...storedDraft(row), ...changes }
          checkDates(merged)
          await checkReference(tx, merged)
          return tx.updateRfq(id, dates(merged))
        }
        if (
          !['SENT', 'BIDDING'].includes(row.status) ||
          Object.keys(changes).some((key) => !Object.hasOwn(contact.shape, key))
        )
          throw transition()
        return tx.updateRfq(id, changes)
      })
    },
    send(buyerId, id, buyerRoute = false) {
      return repo.transaction(async (tx) => {
        const row = await tx.lockRfq(buyerId, id)
        if (buyerRoute && row.sentAt) return { id, status: row.status }
        if (row.status !== 'DRAFT') throw transition()
        const due = row.dueAt ?? row.requiredBy
        if (!row.categoryId || !due || due <= new Date())
          throw new AppError(
            422,
            'INCOMPLETE_DRAFT',
            'Chọn danh mục và hạn giao trong tương lai trước khi gửi.',
          )
        const value = storedDraft(row)
        checkDates(value)
        await checkReference(tx, value)
        const matches = buyerRoute
          ? await matchWorkshops(tx, row)
          : await tx.matches(value.categoryId)
        if (!buyerRoute && !matches.length)
          throw new AppError(
            422,
            'NO_MATCHING_WORKSHOP',
            'Chưa có xưởng phù hợp. Hãy chọn lại danh mục trong bản nháp.',
          )
        if (matches.length) await tx.invite(id, matches)
        return {
          ...(await tx.updateRfq(id, {
            status: buyerRoute && matches.length ? 'BIDDING' : 'SENT',
            sentAt: new Date(),
            bidDeadline: row.bidDeadline ?? new Date(Math.min(+due, Date.now() + 7 * 86400000)),
          })),
          invitedCount: matches.length,
        }
      })
    },
  }
}
