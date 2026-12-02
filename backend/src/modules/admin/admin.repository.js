import { AppError } from '../../errors.js'
import { publicFields } from '../workshops/workshops.repository.js'

const owner = { select: { fullName: true, email: true, phone: true } }
const review = {
  status: true,
  rejectionReason: true,
  reviewedAt: true,
  reviewedBy: { select: { fullName: true } },
}
const summaryFields = {
  id: true,
  name: true,
  slug: true,
  address: true,
  createdAt: true,
  owner,
  categories: publicFields.categories,
  _count: { select: { images: true, certificates: true } },
  ...review,
}
const detailFields = {
  id: true,
  name: true,
  slug: true,
  description: true,
  history: true,
  address: true,
  latitude: true,
  longitude: true,
  isOpenForVisit: true,
  openingHours: true,
  acceptsOrders: true,
  createdAt: true,
  updatedAt: true,
  owner,
  images: publicFields.images,
  certificates: publicFields.certificates,
  categories: publicFields.categories,
  ...review,
}
const notFound = () => new AppError(404, 'WORKSHOP_NOT_FOUND', 'Không tìm thấy hồ sơ xưởng.')
const flatten = ({ categories, ...row }) => ({
  ...row,
  categories: categories.map(({ category }) => category),
})

export function adminRepository(db) {
  return {
    async listWorkshops({ status, page, limit }) {
      const where = { status }
      // Pending profiles are reviewed first-come first-served; reviewed ones show the latest first.
      const orderBy =
        status === 'PENDING'
          ? [{ createdAt: 'asc' }, { id: 'asc' }]
          : [{ reviewedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }]
      const [rows, total] = await Promise.all([
        db.workshop.findMany({
          where,
          select: summaryFields,
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        db.workshop.count({ where }),
      ])
      return {
        data: rows.map(flatten),
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      }
    },
    async workshop(id) {
      const row = await db.workshop.findUnique({ where: { id }, select: detailFields })
      if (!row) throw notFound()
      return flatten(row)
    },
  }
}
