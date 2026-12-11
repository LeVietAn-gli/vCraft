import bcrypt from 'bcryptjs'
import { access, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readConfig } from '../src/config/env.js'
import { createMedia } from '../src/modules/media/media.service.js'
import { connectDatabase } from '../src/modules/workshops/workshops.repository.js'
import { batches, categories, studios } from './artisan-demo-data.js'
import { seedBuyers } from './buyer-seed.js'
import { seedAdminOrders } from './admin-order-seed.js'
import { newsPhotos, seedNews } from './news-seed.js'

const config = readConfig()
if (
  config.NODE_ENV === 'production' &&
  process.env.ALLOW_PRODUCTION_SEED !== 'YES_I_UNDERSTAND'
) {
  throw new Error(
    'Seed production cần xác nhận ALLOW_PRODUCTION_SEED.',
  )
}
const db = connectDatabase(config.DATABASE_URL)
const directory = resolve(fileURLToPath(new URL('../', import.meta.url)), config.UPLOAD_DIR)
const media = createMedia(
  directory,
  config.MAX_UPLOAD_MB,
  { cloudinaryUrl: config.CLOUDINARY_URL },
)
function imagePath(name) {
  return fileURLToPath(new URL('../../frontend/public/images/' + name + '.webp', import.meta.url))
}

function image(name, persist) {
  return media.upload([{ path: imagePath(name) }], {}, ([files]) => persist(files))
}


async function user(account, fullName, role) {
  const email = account + '@vcraft.local'
  const password = config.VCRAFT_DEMO_PASSWORD
  if (
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'VCRAFT_DEMO_PASSWORD phải có ít nhất 12 ký tự và không vượt quá 72 byte.',
    )
  }

  const passwordHash = await bcrypt.hash(password, 12)

  const row = await db.user.upsert({
    where: { email },
    update: {
      passwordHash,
    },
    create: {
      email,
      fullName,
      role,
      passwordHash,
    },
  })

  if (row.role !== role) {
    throw new Error('Tài khoản demo có vai trò khác: ' + email)
  }

  return row
}


async function seedBatch(spec, workshopId, ownerId, products) {
  const batch = await db.productionBatch.upsert({
    where: { batchCode: spec.code },
    update: {},
    create: {
      batchCode: spec.code,
      name: spec.name,
      description: spec.description,
      workshopId,
      status: 'COMPLETED',
      isPublic: true,
      startedAt: new Date(spec.start),
      completedAt: new Date(spec.end),
      products: {
        create: spec.productIndexes.map((index, offset) => ({
          productId: products[index],
          quantity: offset ? 8 : 12,
        })),
      },
    },
  })
  if (batch.workshopId !== workshopId) throw new Error('Mã lô demo đã được dùng: ' + spec.code)
  for (const [orderIndex, [title, description, occurredAt, photo]] of spec.milestones.entries()) {
    const marker = await db.productionMilestone.upsert({
      where: { batchId_orderIndex: { batchId: batch.id, orderIndex } },
      update: {},
      create: {
        batchId: batch.id,
        orderIndex,
        title,
        description,
        occurredAt: new Date(occurredAt),
        updatedById: ownerId,
      },
    })
    if (
      marker.title === title &&
      !(await db.milestoneImage.count({ where: { milestoneId: marker.id } }))
    ) {
      await image(photo, (files) =>
        db.milestoneImage.create({
          data: {
            ...files,
            milestoneId: marker.id,
            altText: 'Ảnh minh họa công đoạn ' + title.toLowerCase(),
          },
        }),
      )
    }
  }
}

// Review state is reset on every run so approve/reject can be demoed again after `npm run seed`.
function reviewState(spec, adminId) {
  if (spec.pending)
    return { status: 'PENDING', rejectionReason: null, reviewedById: null, reviewedAt: null }
  return {
    status: spec.rejected ? 'REJECTED' : 'APPROVED',
    rejectionReason: spec.rejected ?? null,
    reviewedById: adminId,
    reviewedAt: new Date('2026-11-01T02:00:00Z'),
  }
}

async function seedStudio(spec, studioIndex, categoryIds, adminId) {
  const owner = await user(spec.account, 'Nghệ nhân xưởng ' + spec.name, 'ARTISAN')
  const [latitude, longitude] = spec.position
  const review = reviewState(spec, adminId)
  const workshop = await db.workshop.upsert({
    where: { ownerId: owner.id },
    update: review,
    create: {
      ownerId: owner.id,
      slug: spec.slug,
      name: 'Xưởng gốm ' + spec.name,
      ...review,
      address: 'Bát Tràng, Hà Nội (tọa độ minh họa)',
      description: spec.description,
      history: spec.history,
      latitude,
      longitude,
      isOpenForVisit: spec.visits,
      acceptsOrders: spec.orders,
      openingHours: spec.visits ? { sat: [['08:00', '16:30']], sun: [['08:00', '16:30']] } : {},
      categories: { create: spec.categories.map((index) => ({ categoryId: categoryIds[index] })) },
    },
  })
  if (workshop.slug !== spec.slug)
    throw new Error('Tài khoản demo gắn với xưởng khác: ' + spec.account)
  if (!(await db.workshopImage.count({ where: { workshopId: workshop.id } }))) {
    await image(spec.photo, (files) =>
      db.workshopImage.create({
        data: { ...files, workshopId: workshop.id, altText: spec.photoAlt },
      }),
    )
  }

  const links = await db.workshopCategory.findMany({
    where: { workshopId: workshop.id },
    select: { categoryId: true },
  })
  const linked = new Set(links.map(({ categoryId }) => categoryId))
  const products = []
  for (const [index, item] of spec.products.entries()) {
    const { slug, name, category, price, description, specifications } = item
    const categoryId = categoryIds[category]
    let product = await db.product.findUnique({ where: { slug } })
    if (!product) {
      if (!linked.has(categoryId)) throw new Error('Xưởng chưa đăng ký danh mục của: ' + slug)
      await image(slug, async (files) => {
        product = await db.product.create({
          data: {
            slug,
            name,
            workshopId: workshop.id,
            categoryId,
            price,
            description,
            specifications,
            status: 'VISIBLE',
            // Xen kẽ xưởng trong danh mục khi sắp theo mới nhất.
            createdAt: new Date(
              Date.UTC(2026, 11, 1) - (index * studios.length + studioIndex) * 60000,
            ),
            images: { create: { ...files, altText: name, isPrimary: true } },
          },
        })
      })
    }
    if (product.workshopId !== workshop.id) throw new Error('Slug sản phẩm đã được dùng: ' + slug)
    if (!(await db.productImage.count({ where: { productId: product.id } }))) {
      await image(slug, (files) =>
        db.productImage.create({
          data: { ...files, productId: product.id, altText: name, isPrimary: true },
        }),
      )
    }
    products.push(product.id)
  }
  for (const batch of batches.filter(({ workshop: slug }) => slug === spec.slug))
    await seedBatch(batch, workshop.id, owner.id, products)
}

try {
  const oldCatalog = await db.product.findFirst({
    where: {
      slug: { in: ['bat-ve-men-lam', 'bo-chen-men-lam'] },
      workshop: { slug: 'men-lam', owner: { email: 'xuong1@vcraft.local' } },
    },
    select: { id: true },
  })
  if (oldCatalog) throw new Error('Database còn bộ seed cũ. Xem docs/THAY_DU_LIEU_VCRAFT.md.')

  const photos = [
    ...studios.flatMap(({ photo, products }) => [photo, ...products.map(({ slug }) => slug)]),
    ...batches.flatMap(({ milestones }) => milestones.map(([, , , photo]) => photo)),
    ...newsPhotos,
  ]
  if (new Set(photos).size !== photos.length) throw new Error('Bộ seed có ảnh bị dùng lại.')
  await Promise.all(photos.map((photo) => access(imagePath(photo))))
  await mkdir(directory, { recursive: true })
  const admin = await user('admin', 'Ban quản lý demo', 'ADMIN')
  await user('buyer1', 'Người mua demo', 'BUYER')
  const categoryIds = []
  for (const [slug, name] of categories) {
    const row = await db.category.upsert({ where: { slug }, update: {}, create: { slug, name } })
    categoryIds.push(row.id)
  }
  for (const [index, studio] of studios.entries())
    await seedStudio(studio, index, categoryIds, admin.id)
  await seedBuyers(db, config.VCRAFT_DEMO_PASSWORD)
  await seedAdminOrders(db)
  const news = await seedNews(db, image, admin.id)
  console.info(
    'Đã nạp hoặc kiểm tra ' +
      studios.length +
      ' hồ sơ xưởng, ' +
      studios.reduce((sum, studio) => sum + studio.products.length, 0) +
      ' sản phẩm, ' +
      batches.length +
      ' lô công khai, đơn và lô nội bộ, ' +
      news,
    'tin cộng đồng và tài khoản demo.',
    'Trạng thái duyệt của các xưởng mẫu đã được đặt lại.',
  )
} finally {
  await db.$disconnect()
}
