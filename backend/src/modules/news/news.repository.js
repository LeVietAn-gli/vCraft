import { AppError } from '../../errors.js'

const images = {
  select: { id: true, imageUrl: true, thumbUrl: true, altText: true, sortOrder: true },
  orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
}
const fields = {
  id: true,
  type: true,
  title: true,
  body: true,
  published: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  author: { select: { fullName: true } },
  images,
}
const notFound = () => new AppError(404, 'NEWS_NOT_FOUND', 'Không tìm thấy bài viết.')

export function newsRepository(db) {
  async function get(id) {
    const row = await db.news.findUnique({ where: { id }, select: fields })
    if (!row) throw notFound()
    return row
  }
  // The guard only matches posts in the opposite state, so publishing twice keeps the original
  // date; get() then reports 404 for an unknown id.
  async function toggle(id, published) {
    await db.news.updateMany({
      where: { id, published: !published },
      data: { published, publishedAt: published ? new Date() : null },
    })
    return get(id)
  }
  return {
    async list({ status, type, page, limit }) {
      const where = { type, ...(status && { published: status === 'PUBLISHED' }) }
      const [rows, total] = await Promise.all([
        db.news.findMany({
          where,
          select: { ...fields, body: false, images: { ...images, take: 1 } },
          orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
          skip: (page - 1) * limit,
          take: limit,
        }),
        db.news.count({ where }),
      ])
      return { data: rows, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } }
    },
    get,
    async create(authorId, data) {
      const { id } = await db.news.create({ data: { ...data, authorId }, select: { id: true } })
      return get(id)
    },
    async update(id, data) {
      const { count } = await db.news.updateMany({ where: { id }, data })
      if (!count) throw notFound()
      return get(id)
    },
    publish: (id) => toggle(id, true),
    hide: (id) => toggle(id, false),
    // Returns the deleted post's image files so the caller can remove them from disk.
    async remove(id) {
      return db.$transaction(async (tx) => {
        const row = await tx.news.findUnique({
          where: { id },
          select: { images: { select: { imageUrl: true, thumbUrl: true } } },
        })
        if (!row) throw notFound()
        await tx.news.delete({ where: { id } })
        return row.images.flatMap(({ imageUrl, thumbUrl }) => [imageUrl, thumbUrl])
      })
    },
  }
}
