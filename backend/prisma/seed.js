import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readConfig } from '../src/config/env.js'
import { createMedia } from '../src/modules/media/media.service.js'
import { connectDatabase } from '../src/modules/workshops/workshops.repository.js'
import { batches, categories, studios } from './artisan-demo-data.js'
import { seedBuyers } from './buyer-seed.js'
import { seedAdminOrders } from './admin-order-seed.js'
import { seedNews } from './news-seed.js'

const config = readConfig()
if (config.NODE_ENV === 'production') throw new Error('Seed chỉ dành cho database demo.')
const db = connectDatabase(config.DATABASE_URL)
const directory = resolve(fileURLToPath(new URL('../', import.meta.url)), config.UPLOAD_DIR)
const media = createMedia(directory, config.MAX_UPLOAD_MB)
const photos = ['ve-men-lam', 'gom-men-lam', 'tho-gom']

function image(name, persist) {
  const path = fileURLToPath(
    new URL('../../frontend/public/images/' + name + '.webp', import.meta.url),
  )
  return media.upload([{ path }], {}, ([files]) => persist(files))
}

async function user(account, fullName, role) {
  const email = account + '@vcraft.local'
  const row = await db.user.upsert({
    where: { email },
    update: {},
    create: { email, fullName, role, passwordHash: 'DEMO_SESSION_ONLY' },
  })
  if (row.role !== role) throw new Error('Tài khoản demo có vai trò khác: ' + email)
  return row
}

async function seedBatch(spec, workshopId, ownerId, products) {
  const batch = await db.productionBatch.upsert({
    where: { batchCode: spec.code },
    update: {},
    create: {
      batchCode: spec.code,
      name: spec.name,
      workshopId,
      status: 'COMPLETED',
      isPublic: true,
      startedAt: new Date(spec.start),
      completedAt: new Date(spec.end),
      products: {
        create: products.map((productId, index) => ({ productId, quantity: index ? 4 : 10 })),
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

async function seedStudio(spec, categoryIds, adminId) {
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
      address: 'Bát Tràng, Hà Nội (vị trí minh họa)',
      description: 'Hồ sơ mẫu giới thiệu sản phẩm và công đoạn làm gốm.',
      history: 'Gia đình truyền nghề vuốt dáng, trang trí men và nung gốm qua các thế hệ.',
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
    await image('tho-gom', (files) =>
      db.workshopImage.create({
        data: { ...files, workshopId: workshop.id, altText: 'Ảnh minh họa người thợ vuốt gốm' },
      }),
    )
  }
  if (
    spec.certificate &&
    !(await db.workshopCertificate.count({ where: { workshopId: workshop.id } }))
  ) {
    const { photo, issuedAt, ...certificate } = spec.certificate
    const path = fileURLToPath(
      new URL('../../frontend/public/images/' + photo + '.webp', import.meta.url),
    )
    await media.upload([{ path }], { certificate: true }, ([{ imageUrl }]) =>
      db.workshopCertificate.create({
        data: {
          ...certificate,
          issuedAt: new Date(issuedAt),
          fileUrl: imageUrl,
          workshopId: workshop.id,
        },
      }),
    )
  }

  const links = await db.workshopCategory.findMany({
    where: { workshopId: workshop.id },
    select: { categoryId: true },
  })
  const linked = new Set(links.map(({ categoryId }) => categoryId))
  const products = []
  for (const [index, name] of spec.products.entries()) {
    const legacy =
      spec.slug === 'men-lam' ? ['bat-ve-men-lam', 'bo-chen-men-lam'][index] : undefined
    const slug = legacy ?? spec.slug + '-mau-' + (index + 1)
    const categoryId = categoryIds[spec.categories[legacy ? 0 : index % spec.categories.length]]
    let product = await db.product.findUnique({ where: { slug } })
    if (!product) {
      const assigned = linked.has(categoryId) ? categoryId : links[0]?.categoryId
      if (!assigned) throw new Error('Xưởng demo cần ít nhất một danh mục: ' + spec.slug)
      await image(photos[index % photos.length], async (files) => {
        product = await db.product.create({
          data: {
            slug,
            name,
            workshopId: workshop.id,
            categoryId: assigned,
            price: legacy ? [120000, 420000][index] : 95000 + index * 35000,
            status: 'VISIBLE',
            images: { create: { ...files, altText: 'Ảnh gốm minh họa', isPrimary: true } },
          },
        })
      })
    }
    if (product.workshopId !== workshop.id)
      throw new Error('Slug sản phẩm demo đã được dùng: ' + slug)
    if (!(await db.productImage.count({ where: { productId: product.id } }))) {
      await image(photos[index % photos.length], (files) =>
        db.productImage.create({
          data: { ...files, productId: product.id, altText: 'Ảnh gốm minh họa', isPrimary: true },
        }),
      )
    }
    products.push(product.id)
  }
  if (spec.slug === 'men-lam') {
    for (const batch of batches) await seedBatch(batch, workshop.id, owner.id, products.slice(0, 2))
  }
}

try {
  await mkdir(directory, { recursive: true })
  const admin = await user('admin', 'Ban quản lý demo', 'ADMIN')
  await user('buyer1', 'Người mua demo', 'BUYER')
  const categoryIds = []
  for (const [slug, name] of categories) {
    const row = await db.category.upsert({ where: { slug }, update: {}, create: { slug, name } })
    categoryIds.push(row.id)
  }
  for (const studio of studios) await seedStudio(studio, categoryIds, admin.id)
  await seedBuyers(db, config.VCRAFT_DEMO_PASSWORD)
  await seedAdminOrders(db)
  const news = await seedNews(db, image, admin.id)
  console.info(
    'Đã nạp ' + studios.length + ' hồ sơ xưởng, 30 sản phẩm, ba lô, đơn mẫu, ' + news,
    'tin cộng đồng và tài khoản demo.',
    'Trạng thái duyệt của các xưởng mẫu đã được đặt lại.',
  )
} finally {
  await db.$disconnect()
}
