
import { Router } from 'express'
import { z } from 'zod'
import { AppError, validate } from '../../errors.js'
import { requireBuyer } from '../auth/auth.js'
import { uploadGallery } from '../media/gallery.js'
import { byId } from '../workshops/workshops.schema.js'
import { buyerRepository } from './buyer.repository.js'
import { transition } from './rfq.service.js'

const maxImages = 10

const notFound = () =>
  new AppError(
    404,
    'RFQ_IMAGE_NOT_FOUND',
    'Không tìm thấy ảnh mẫu RFQ.',
  )

const basePath = '/rfqs/:id/images'

const imageParams = validate(
  byId.extend({ imageId: z.uuid() }),
  'params',
)

const rfqParams = validate(byId, 'params')

const rendition = validate(
  z.object({
    thumbnail: z.literal('1').optional(),
  }),
  'query',
)

function readableRfq(id, user) {
  if (!user) {
    throw new AppError(
      401,
      'UNAUTHENTICATED',
      'Vui lòng đăng nhập để tiếp tục.',
    )
  }

  if (user.role === 'BUYER') {
    return {
      id,
      buyerId: user.id,
    }
  }

  const sent = {
    id,
    status: { not: 'DRAFT' },
    sentAt: { not: null },
  }

  if (user.role === 'ADMIN') {
    return sent
  }

  if (user.role === 'ARTISAN') {
    return {
      ...sent,
      invitations: {
        some: {
          workshop: {
            ownerId: user.id,
            status: 'APPROVED',
          },
        },
      },
    }
  }

  throw notFound()
}

const imageUrls = ({ id, rfqId, altText }) => {
  const src =
    '/api/rfqs/' + rfqId + '/images/' + id + '/content'

  return {
    id,
    altText,
    imageUrl: src,
    thumbUrl: src + '?thumbnail=1',
  }
}

export function rfqMediaRoutes(db, media) {
  const router = Router()

  router.use(basePath, (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })

  router.get(basePath, rfqParams, async (req, res) => {
    const rfq = await db.rfq.findFirst({
      where: readableRfq(req.params.id, req.user),
      select: {
        images: {
          select: {
            id: true,
            rfqId: true,
            altText: true,
          },
          orderBy: [
            { createdAt: 'asc' },
            { id: 'asc' },
          ],
        },
      },
    })

    if (!rfq) {
      throw notFound()
    }

    res.json({
      data: rfq.images.map(imageUrls),
      meta: {
        maxUploadMb: media.maxUploadMb,
      },
    })
  })

  // Đọc ảnh RFQ từ Cloudinary hoặc local.
  // Kiểm tra quyền xem RFQ trước khi gửi ảnh.
  router.get(
    basePath + '/:imageId/content',
    imageParams,
    rendition,
    async (req, res, next) => {
      try {
        const image = await db.rfqImage.findFirst({
          where: {
            id: req.params.imageId,
            rfq: readableRfq(
              req.params.id,
              req.user,
            ),
          },
          select: {
            imageUrl: true,
            thumbUrl: true,
          },
        })

        if (!image) {
          throw notFound()
        }

        const url = req.validated.query.thumbnail
          ? image.thumbUrl
          : image.imageUrl

        if (!url) {
          throw notFound()
        }

        await media.send(url, res)
      } catch (error) {
        if (res.headersSent) {
          res.destroy(error)
          return
        }

        if (error.code === 'ENOENT') {
          return next(notFound())
        }

        next(error)
      }
    },
  )

  router.post(
    basePath,
    requireBuyer,
    rfqParams,
    media.receive(false, async (req, res) => {
      const entries = await uploadGallery(
        media,
        req.files,
        req.body,
        (variants) =>
          db.$transaction(async (tx) => {
            const rfq = await buyerRepository(tx)
              .lockRfq(req.user.id, req.params.id)

            if (rfq.status !== 'DRAFT') {
              throw transition()
            }

            const count = await tx.rfqImage.count({
              where: { rfqId: rfq.id },
            })

            if (count + variants.length > maxImages) {
              throw new AppError(
                409,
                'RFQ_IMAGE_LIMIT',
                'Mỗi yêu cầu có tối đa 10 ảnh mẫu.',
              )
            }

            return tx.rfqImage.createManyAndReturn({
              data: variants.map((entry) => ({
                ...entry,
                rfqId: rfq.id,
              })),
            })
          }),
      )

      res.status(201).json({
        data: entries.map(imageUrls),
      })
    }),
  )

  router.delete(
    basePath + '/:imageId',
    requireBuyer,
    imageParams,
    async (req, res) => {
      const row = await db.$transaction(async (tx) => {
        const rfq = await buyerRepository(tx)
          .lockRfq(req.user.id, req.params.id)

        if (rfq.status !== 'DRAFT') {
          throw transition()
        }

        const image = await tx.rfqImage.findFirst({
          where: {
            id: req.params.imageId,
            rfqId: rfq.id,
          },
        })

        if (!image) {
          throw notFound()
        }

        return tx.rfqImage.delete({
          where: { id: image.id },
        })
      })

      await media.clean([
        row.imageUrl,
        row.thumbUrl,
      ])

      res.status(204).end()
    },
  )

  return router
}
