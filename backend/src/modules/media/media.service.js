
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { v2 as cloudinary } from 'cloudinary'
import multer from 'multer'
import sharp from 'sharp'
import { AppError } from '../../errors.js'

const imageFormat = new Set(['jpeg', 'png', 'webp'])

const invalidImage = () =>
  new AppError(
    415,
    'UNSUPPORTED_FILE',
    'Chọn ảnh JPEG, PNG hoặc WebP tĩnh hợp lệ.',
  )

export const imageName = /^[a-f0-9-]{36}(?:_thumb)?\.webp$/

export function createMedia(directory, maxMb, { cloudinaryUrl } = {}) {
  const staging = join(directory, '.staging')
  const useCloudinary = Boolean(cloudinaryUrl)

  if (useCloudinary) {
    const url = new URL(cloudinaryUrl)

    if (url.protocol !== 'cloudinary:') {
      throw new Error('CLOUDINARY_URL không hợp lệ.')
    }

    cloudinary.config({
      cloud_name: url.hostname,
      api_key: decodeURIComponent(url.username),
      api_secret: decodeURIComponent(url.password),
      secure: true,
    })
  }

  const uploader = multer({
    storage: multer.diskStorage({
      destination: (req, _file, done) =>
        done(null, req.staging),

      filename: (_req, _file, done) =>
        done(null, randomUUID()),
    }),
    limits: {
      fileSize: maxMb * 1024 * 1024,
      files: 10,
      fields: 12,
      fieldSize: 4096,
      parts: 24,
    },
  })

  function receive(certificate, handler) {
    const parse = certificate
      ? uploader.single('file')
      : uploader.array('images', 10)

    return async (req, res) => {
      await mkdir(staging, {
        recursive: true,
        mode: 0o700,
      })

      req.staging = await mkdtemp(
        join(staging, 'request-'),
      )

      try {
        await new Promise((resolve, reject) =>
          parse(req, res, (error) =>
            error ? reject(error) : resolve(),
          ),
        )

        await handler(req, res)
      } finally {
        await rm(req.staging, {
          recursive: true,
          force: true,
        }).catch((error) =>
          console.error({ code: error.code }),
        )
      }
    }
  }

  function validateUrl(url) {
    return (
      typeof url === 'string' &&
      url.startsWith('/uploads/') &&
      imageName.test(url.slice('/uploads/'.length))
    )
  }

  function filename(url) {
    if (!validateUrl(url)) {
      throw new AppError(
        400,
        'INVALID_IMAGE_URL',
        'Đường dẫn ảnh không hợp lệ.',
      )
    }

    return join(
      directory,
      url.slice('/uploads/'.length),
    )
  }

  function publicId(url) {
    if (!validateUrl(url)) {
      throw new AppError(
        400,
        'INVALID_IMAGE_URL',
        'Đường dẫn ảnh không hợp lệ.',
      )
    }

    const name = url.slice('/uploads/'.length)
    return 'vcraft/' + name.slice(0, -'.webp'.length)
  }

  async function uploadCloudinary(buffer, url) {
    const id = publicId(url)

    return await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          public_id: id,
          resource_type: 'image',
          type: 'authenticated',
          format: 'webp',
          overwrite: false,
          unique_filename: false,
        },
        (error, result) => {
          if (error) reject(error)
          else resolve(result)
        },
      )

      stream.end(buffer)
    })
  }

  async function clean(urls) {
    for (const url of urls) {
      if (!validateUrl(url)) continue

      try {
        if (useCloudinary) {
          await cloudinary.uploader.destroy(
            publicId(url),
            {
              resource_type: 'image',
              type: 'authenticated',
              invalidate: true,
            },
          )
        } else {
          await rm(filename(url), {
            force: true,
          })
        }
      } catch (error) {
        console.error('Không thể xóa ảnh:', {
          url,
          message: error.message,
        })
      }
    }
  }

  async function upload(
    files,
    { certificate = false } = {},
    persist,
  ) {
    if (!files.length) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Chọn ít nhất một ảnh.',
      )
    }

    if (typeof persist !== 'function') {
      throw new Error('Thiếu hàm lưu dữ liệu ảnh.')
    }

    if (!useCloudinary) {
      await mkdir(directory, {
        recursive: true,
      })
    }

    const written = []
    const output = []

    try {
      if (!useCloudinary) {
        await mkdir(directory, { recursive: true })
      }

      for (const file of files) {
        const source = sharp(file.path, {
          failOn: 'warning',
          limitInputPixels: 24_000_000,
        })

        const metadata = await source
          .metadata()
          .catch(() => null)

        if (
          !metadata ||
          !imageFormat.has(metadata.format) ||
          (metadata.pages ?? 1) !== 1
        ) {
          throw invalidImage()
        }

        const stem = '/uploads/' + randomUUID()
        const imageUrl = stem + '.webp'
        const thumbUrl = certificate
          ? null
          : stem + '_thumb.webp'

        for (const [url, width] of [
          [imageUrl, 1600],
          [thumbUrl, 400],
        ]) {
          if (!url) continue

          let buffer

          try {
            buffer = await source
              .clone()
              .rotate()
              .resize({
                width,
                height: width,
                fit: 'inside',
                withoutEnlargement: true,
              })
              .webp({
                quality: width === 400 ? 75 : 84,
              })
              .timeout({ seconds: 20 })
              .toBuffer()
          } catch (error) {
            if (
              ['ENOSPC', 'EACCES', 'EIO'].includes(
                error.code,
              )
            ) {
              throw error
            }

            throw invalidImage()
          }

          if (useCloudinary) {
            await uploadCloudinary(buffer, url)
          } else {
            await sharp(buffer).toFile(
              filename(url),
            )
          }

          written.push(url)
        }

        output.push({
          imageUrl,
          thumbUrl,
        })
      }

      return await persist(output)
    } catch (error) {
      await clean(written)
      throw error
    }
  }

  async function send(url, res) {
    if (!validateUrl(url)) {
      throw new AppError(
        404,
        'NOT_FOUND',
        'Không tìm thấy ảnh.',
      )
    }

    res.setHeader('Content-Type', 'image/webp')
    res.setHeader('X-Content-Type-Options', 'nosniff')

    if (!useCloudinary) {
      await pipeline(
        createReadStream(filename(url)),
        res,
      )
      return
    }

    const signedUrl = cloudinary.url(
      publicId(url),
      {
        resource_type: 'image',
        type: 'authenticated',
        format: 'webp',
        sign_url: true,
        secure: true,
      },
    )

    const response = await fetch(signedUrl, {
      signal: AbortSignal.timeout(30000),
    })

    if (!response.ok || !response.body) {
      throw new AppError(
        502,
        'IMAGE_DELIVERY_FAILED',
        'Không thể tải ảnh từ Cloudinary.',
      )
    }

    await pipeline(
      Readable.fromWeb(response.body),
      res,
    )
  }

  return {
    receive,
    upload,
    clean,
    send,
    filename,
    maxUploadMb: maxMb,
  }
}
