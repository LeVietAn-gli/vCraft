import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readConfig } from '../src/config/env.js'
import { createMedia } from '../src/modules/media/media.service.js'
import { connectDatabase } from '../src/modules/workshops/workshops.repository.js'

const count = 200
const config = readConfig()
if (config.NODE_ENV === 'production') throw new Error('Seed hiệu năng chỉ dành cho database thử.')

const db = connectDatabase(config.DATABASE_URL)
const directory = resolve(fileURLToPath(new URL('../', import.meta.url)), config.UPLOAD_DIR)
const source = fileURLToPath(
  new URL('../../frontend/public/images/ve-men-lam.webp', import.meta.url),
)
const media = createMedia(directory, config.MAX_UPLOAD_MB)

try {
  const studio = await db.workshop.findUnique({
    where: { slug: 'men-lam' },
    select: {
      id: true,
      status: true,
      categories: {
        where: { category: { slug: 'gom-gia-dung' } },
        select: { categoryId: true },
      },
    },
  })
  if (studio?.status !== 'APPROVED' || !studio.categories.length)
    throw new Error('Chạy npm run seed trước để tạo xưởng và danh mục thử hiệu năng.')

  await mkdir(directory, { recursive: true })
  let created = 0
  for (let index = 1; index <= count; index++) {
    const suffix = String(index).padStart(3, '0')
    const slug = 't5-hieu-nang-' + suffix
    const name = 'Hiệu năng Tuần 5 · ' + suffix
    const existing = await db.product.findUnique({
      where: { slug },
      select: {
        workshopId: true,
        name: true,
        status: true,
        images: { select: { isPrimary: true } },
      },
    })
    if (existing) {
      if (
        existing.workshopId !== studio.id ||
        existing.name !== name ||
        existing.status !== 'VISIBLE' ||
        !existing.images.some(({ isPrimary }) => isPrimary)
      )
        throw new Error('Dữ liệu thử hiệu năng đã bị chỉnh sửa cho slug ' + slug + '.')
      continue
    }
    try {
      await media.upload([{ path: source }], {}, ([files]) =>
        db.product.create({
          data: {
            slug,
            name,
            workshopId: studio.id,
            categoryId: studio.categories[0].categoryId,
            price: 90000 + index * 500,
            status: 'VISIBLE',
            images: { create: { ...files, isPrimary: true, altText: 'Ảnh gốm thử hiệu năng' } },
          },
        }),
      )
      created++
    } catch (error) {
      if (error.code !== 'P2002') throw error
      throw new Error('Slug thử hiệu năng vừa được dùng. Chạy lại seed để kiểm tra dữ liệu.', {
        cause: error,
      })
    }
  }
  console.info(`Bộ thử hiệu năng có ${count} sản phẩm, thêm mới ${created}.`)
} finally {
  await db.$disconnect()
}
