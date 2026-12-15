import { AppError } from '../../errors.js'
import { checkDates, contact, draft } from './buyer.schema.js'
import { deliveryDeadline, endOfVietnamDay, storedDay, vietnamDay } from './buyer.dates.js'

const weekMs = 7 * 24 * 60 * 60 * 1000
const validation = (field, message) =>
  new AppError(400, 'VALIDATION_ERROR', message, [{ field, message }])

export const transition = () =>
  new AppError(409, 'INVALID_TRANSITION', 'Trạng thái hiện tại không cho phép thao tác này.')
// RFQ Ban quản lý còn phải xử lý: chờ xưởng báo giá hoặc chờ lập/gửi phương án.
export const activeRfqStatuses = ['SENT', 'BIDDING']
async function checkReference(repo, { categoryId, referenceProductId, referenceWorkshopSlug }) {
  if (referenceWorkshopSlug && !(await repo.checkWorkshop(referenceWorkshopSlug)))
    throw validation('workshopSlug', 'Xưởng tham khảo không còn công khai.')
  if (categoryId && !(await repo.checkCategory(categoryId)))
    throw validation('categoryId', 'Danh mục không tồn tại.')
  if (referenceProductId && !(await repo.checkProduct(referenceProductId, categoryId)))
    throw validation('productSlug', 'Sản phẩm tham khảo phải đang trưng bày và cùng danh mục.')
}
async function draftFields(tx, input) {
  const { productSlug, workshopSlug, dueAt, budget, ...fields } = input
  if (productSlug !== undefined) {
    const product = productSlug ? await tx.referenceProduct(productSlug) : null
    if (productSlug && !product)
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.', [
        { field: 'productSlug', message: 'Sản phẩm tham khảo không còn công khai.' },
      ])
    fields.referenceProductId = product?.id ?? null
    if (product && !fields.categoryId) fields.categoryId = product.categoryId
  }
  if (workshopSlug !== undefined) fields.referenceWorkshopSlug = workshopSlug
  if (budget !== undefined) fields.budgetMax = budget
  if (dueAt !== undefined) {
    fields.dueAt = dueAt ? new Date(dueAt) : null
    fields.requiredBy = fields.dueAt ? vietnamDay(fields.dueAt) : null
  } else if (fields.requiredBy !== undefined) {
    fields.dueAt = fields.requiredBy ? endOfVietnamDay(fields.requiredBy) : null
  }
  return fields
}
function dates(value) {
  return {
    ...value,
    ...(value.bidDeadline !== undefined && {
      bidDeadline: value.bidDeadline ? new Date(value.bidDeadline) : null,
    }),
    ...(value.requiredBy !== undefined && {
      requiredBy: value.requiredBy ? new Date(value.requiredBy) : null,
    }),
  }
}
function storedDraft(row) {
  const fields = Object.fromEntries(Object.keys(draft.shape).map((key) => [key, row[key]]))
  return {
    ...fields,
    budgetMax: row.budgetMax?.toString() ?? null,
    bidDeadline: row.bidDeadline?.toISOString() ?? null,
    requiredBy: row.requiredBy ? storedDay(row.requiredBy) : null,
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
export function rfqService(repo, media) {
  return {
    list: repo.listRfqs,
    detail: repo.rfqDetail,
    async hasMatches(row) {
      return (await matchWorkshops(repo, row)).length > 0
    },
    bids: repo.bids,
    currentPlan: repo.currentPlan,
    planHistory: repo.planHistory,
    listAdmin: repo.listAdminRfqs,
    detailAdmin: repo.adminRfq,
    bidsAdmin: repo.adminBids,
    currentPlanAdmin: repo.adminPlan,
    create(buyerId, input) {
      return repo.transaction(async (tx) => {
        const body = await draftFields(tx, input)
        await checkReference(tx, body)
        const user = await tx.contact(buyerId)
        return tx.createRfq({
          ...dates(body),
          buyerId,
          contactName: body.contactName ?? user.fullName,
          contactPhone: body.contactPhone === undefined ? user.phone : body.contactPhone,
          deliveryAddress: body.deliveryAddress || user.address || '',
        })
      })
    },
    edit(buyerId, id, input) {
      return repo.transaction(async (tx) => {
        const row = await tx.lockRfq(buyerId, id)
        if (row.status === 'DRAFT') {
          const changes = await draftFields(tx, input)
          const merged = { ...storedDraft(row), ...changes }
          await checkReference(tx, merged)
          return tx.updateRfq(id, dates(changes))
        }
        if (
          !['SENT', 'BIDDING'].includes(row.status) ||
          Object.keys(input).some((key) => !Object.hasOwn(contact.shape, key))
        )
          throw transition()
        return tx.updateRfq(id, input)
      })
    },
    async deleteDraft(buyerId, id) {
      const images = await repo.transaction(async (tx) => {
        const row = await tx.lockRfq(buyerId, id)
        if (row.status !== 'DRAFT') throw transition()
        const attachments = media ? await tx.rfqImages(id) : []
        if ((await tx.deleteDraft(id, buyerId)).count !== 1) throw transition()
        return attachments
      })
      if (images.length)
        await media.clean(images.flatMap(({ imageUrl, thumbUrl }) => [imageUrl, thumbUrl]))
    },
    copyDraft(buyerId, id) {
      return repo.transaction(async (tx) => {
        const row = await tx.lockRfq(buyerId, id)
        const copy = storedDraft(row)
        const now = new Date()
        const due = deliveryDeadline(row)
        if (!due || due <= now) copy.requiredBy = null
        if (!row.bidDeadline || row.bidDeadline <= now || (due && row.bidDeadline >= due))
          copy.bidDeadline = null
        if (
          copy.referenceProductId &&
          !(await tx.checkProduct(copy.referenceProductId, copy.categoryId))
        )
          copy.referenceProductId = null
        if (copy.referenceWorkshopSlug && !(await tx.checkWorkshop(copy.referenceWorkshopSlug)))
          copy.referenceWorkshopSlug = null
        return tx.createRfq({
          ...dates(copy),
          buyerId,
          dueAt: copy.requiredBy ? row.dueAt : null,
        })
      })
    },
    send(buyerId, id, buyerRoute = false) {
      return repo.transaction(async (tx) => {
        const row = await tx.lockRfq(buyerId, id)
        if (buyerRoute && row.sentAt) return { id, status: row.status }
        if (row.status !== 'DRAFT') throw transition()
        const now = new Date()
        const due = deliveryDeadline(row)
        if (!row.categoryId || !due || due <= now) {
          const details = []
          if (!row.categoryId) details.push({ field: 'categoryId', message: 'Chọn danh mục.' })
          if (!due || due <= now)
            details.push({ field: 'dueAt', message: 'Chọn hạn giao trong tương lai.' })
          throw new AppError(
            422,
            'INCOMPLETE_DRAFT',
            'Chọn danh mục và hạn giao trong tương lai trước khi gửi.',
            details,
          )
        }
        const value = storedDraft(row)
        const remaining = due - now
        const bidDeadline =
          row.bidDeadline ??
          new Date(+now + (remaining > weekMs ? weekMs : Math.floor(remaining / 2)))
        if (!row.bidDeadline && bidDeadline <= now)
          throw new AppError(
            422,
            'INCOMPLETE_DRAFT',
            'Hạn giao quá gần để tạo hạn nhận báo giá. Hãy chọn hạn giao muộn hơn.',
            [{ field: 'dueAt', message: 'Chọn hạn giao muộn hơn.' }],
          )
        checkDates({ ...row, bidDeadline }, now)
        await checkReference(tx, value)
        const matches = await matchWorkshops(tx, row)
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
            sentAt: now,
            bidDeadline,
          })),
          invitedCount: matches.length,
        }
      })
    },
  }
}
