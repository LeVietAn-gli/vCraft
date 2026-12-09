import { Router } from 'express'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'
import { workshopRepository } from '../workshops/workshops.repository.js'
import { productRepository } from '../products/products.repository.js'
import { newsTypes } from '../news/news.schema.js'
import { byId } from '../workshops/workshops.schema.js'

const slug = z
  .string()
  .max(255)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const search = z.object({
  q: z.string().trim().max(100).optional(),
  category: slug.optional(),
  workshop: slug.optional(),
})
const paging = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}
const sorts = {
  newest: '-createdAt',
  'price-asc': 'price',
  'price-desc': '-price',
  'name-asc': 'name',
}
const bySlug = validate(z.object({ slug }), 'params')
const newsFields = {
  id: true,
  title: true,
  body: true,
  type: true,
  createdAt: true,
  publishedAt: true,
  images: {
    select: { id: true, imageUrl: true, thumbUrl: true, altText: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
}

export function buyerPublicRoutes(db) {
  const router = Router()
  const workshops = workshopRepository(db)
  const products = productRepository(db)
  router.get('/public/products/:slug', bySlug, async (req, res) => {
    res.json({ data: await products.detail(req.params.slug) })
  })
  router.get('/public/workshops/:slug', bySlug, async (req, res) => {
    const data = await workshops.detail(req.params.slug)
    if (!data) throw new AppError(404, 'WORKSHOP_NOT_FOUND', 'Không tìm thấy xưởng.')
    res.json({ data })
  })
  router.get(
    '/public/workshops',
    validate(search.pick({ q: true }).extend(paging), 'query'),
    async (req, res) => {
      const { q, page, pageSize } = req.validated.query
      const { data, meta } = await workshops.list({ q, page, limit: pageSize })
      res.json({ data, meta: { ...meta, pageSize } })
    },
  )
  router.get(
    '/public/map',
    validate(z.object({ accepting: z.enum(['0', '1']).optional() }), 'query'),
    async (req, res) => {
      const pins = await workshops.map()
      const available = await db.workshop.findMany({
        where: {
          status: 'APPROVED',
          latitude: { not: null },
          longitude: { not: null },
          OR: [
            { rfqIntake: { is: { accepting: true } } },
            { rfqIntake: null, acceptsOrders: true },
          ],
        },
        select: { slug: true },
      })
      const accepting = new Set(available.map(({ slug }) => slug))
      const data = pins.map((pin) => ({ ...pin, accepting: accepting.has(pin.slug) }))
      res.json({
        data: req.validated.query.accepting === '1' ? data.filter((pin) => pin.accepting) : data,
      })
    },
  )
  router.get('/public/categories', async (_req, res) => {
    res.json({
      data: await db.category.findMany({
        select: { id: true, slug: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
    })
  })
  router.get('/public/suggestions', validate(search, 'query'), async (req, res) => {
    const { q, category, workshop } = req.validated.query
    const term = q
      ? { OR: ['name', 'slug'].map((field) => ({ [field]: { contains: q, mode: 'insensitive' } })) }
      : {}
    const select = { id: true, name: true, slug: true }
    const orderBy = [{ name: 'asc' }, { id: 'asc' }]
    const published = { status: 'APPROVED', owner: { status: 'ACTIVE' } }
    const [workshops, categories, selectedWorkshop, selectedCategory] = await Promise.all([
      db.workshop.findMany({ where: { ...published, ...term }, select, orderBy, take: 8 }),
      db.category.findMany({ where: term, select, orderBy, take: 8 }),
      workshop ? db.workshop.findFirst({ where: { ...published, slug: workshop }, select }) : null,
      category ? db.category.findUnique({ where: { slug: category }, select }) : null,
    ])
    res.json({ data: { workshops, categories, selectedWorkshop, selectedCategory } })
  })
  router.get(
    '/public/products',
    validate(
      search.extend({
        ...paging,
        sort: z.enum(Object.keys(sorts)).default('newest'),
      }),
      'query',
    ),
    async (req, res) => {
      const { q, category, workshop, sort, page, pageSize } = req.validated.query
      const selected =
        category &&
        (await db.category.findUnique({ where: { slug: category }, select: { id: true } }))
      if (category && !selected)
        return res.json({ data: [], meta: { page, pageSize, total: 0, totalPages: 0 } })
      const { data, meta } = await products.catalog({
        q,
        categoryId: selected?.id,
        workshop,
        sort: sorts[sort],
        page,
        limit: pageSize,
      })
      res.json({ data, meta: { ...meta, pageSize } })
    },
  )
  router.get(
    '/public/news',
    validate(z.object({ ...paging, type: newsTypes.optional() }), 'query'),
    async (req, res) => {
      const { page, pageSize, type } = req.validated.query
      const where = { published: true, type }
      const [data, total] = await db.$transaction(
        [
          db.news.findMany({
            where,
            skip: (page - 1) * pageSize,
            take: pageSize,
            orderBy: [{ publishedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
            // Thẻ tin chỉ cần ảnh đại diện; trang chi tiết mới tải cả album.
            select: { ...newsFields, images: { ...newsFields.images, take: 1 } },
          }),
          db.news.count({ where }),
        ],
        { isolationLevel: 'RepeatableRead' },
      )
      res.json({ data, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } })
    },
  )
  router.get('/public/news/:id', validate(byId, 'params'), async (req, res) => {
    const data = await db.news.findFirst({
      where: { id: req.validated.params.id, published: true },
      select: newsFields,
    })
    if (!data) throw new AppError(404, 'NEWS_NOT_FOUND', 'Không tìm thấy bài viết.')
    res.json({ data })
  })
  return router
}
