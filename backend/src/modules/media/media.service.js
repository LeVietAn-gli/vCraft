
import { randomUUID } from 'node:crypto'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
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

const missingImage = () =>
  new AppError(404, 'NOT_FOUND', 'Không tìm thấy ảnh.')

export const imageName = /^[a-f0-9-]{36}(?:_thumb)?\.webp$/

function configureCloudinary(connectionString) {
  if (!connectionString) return false

  const url = new URL(connectionString)

  if (
    url.protocol !== 'cloudinary:' ||
    !url.username ||
    !url.password ||
    !url.hostname
  ) {
    throw new Error('CLOUDINARY_URL không hợp lệ.')
  }

  cloudinary.config({
    cloud_name: url.hostname,
    api_key: decodeURIComponent(url.username),
    api_secret: decodeURIComponent(url.password),
    secure: true,
  })

  return true
}

function getPublicId(url) {
  if (
    typeof url !== 'string' ||
    !url.startsWith('/uploads/')
  ) {
    return null
  }

  const name = url.slice('/uploads/'.length)
  if (!imageName.test(name)) return null

  return 'vcraft/' + name.slice(0, -'.webp'.length)
}

function uploadToCloudinary(buffer, publicId) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'image',
        type: 'authenticated',
        public_id: publicId,
        format: 'webp',
        overwrite: false,
      },
      (error, result) => {
        if (error) return reject(error)
        if (!result) {
          return reject(new Error('Cloudinary không trả kết quả upload.'))
        }
        resolve(result)
      },
    )

    stream.on('error', reject)
    Readable.from([buffer]).pipe(stream)
  })
}

export function createMedia(directory, maxMb, options = {}) {
  const useCloudinary = configureCloudinary(options.cloudinaryUrl)
  const staging = join(directory, '.staging')

  const uploader = multer({
    storage: multer.diskStorage({
      destination: (req, _file, done) => done(null, req.staging),
      filename: (_req, _file, done) => done(null, randomUUID()),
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
      await mkdir(staging, { recursive: true, mode: 0o700 })
      req.staging = await mkdtemp(join(staging, 'request-'))

      try {
        await new Promise((resolve, reject) => {
          parse(req, res, (error) =>
            error ? reject(error) : resolve(),
          )
        })

        await handler(req, res)
      } finally {
        await rm(req.staging, {
          recursive: true,
          force: true,
        }).catch((error) => {
          console.error({ code: error.code })
        })
      }
    }
  }

  const filename = (url) =>
    join(directory, url.slice('/uploads/'.length))

  async function clean(urls) {
    for (const url of urls) {
      const publicId = getPublicId(url)
      if (!publicId) continue

      try {
        if (useCloudinary) {
          await cloudinary.uploader.destroy(publicId, {
            resource_type: 'image',
            type: 'authenticated',
            invalidate: true,
          })
        } else {
          await rm(filename(url), { force: true })
        }
      } catch (error) {
        console.error('MEDIA_CLEAN_FAILED', {
          code: error.code ?? 'CLOUDINARY_ERROR',
        })
      }
    }
  }

  async function upload(files, { certificate = false } = {}, persist) {
    if (!files.length) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Chọn ít nhất một ảnh.',
      )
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

        const metadata = await source.metadata().catch(() => null)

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
              .webp({ quality: width === 400 ? 75 : 84 })
              .timeout({ seconds: 20 })
              .toBuffer()
          } catch (error) {
            if (['ENOSPC', 'EACCES', 'EIO'].includes(error.code)) {
              throw error
            }
            throw invalidImage()
          }

          written.push(url)

          if (useCloudinary) {
            await uploadToCloudinary(
              buffer,
              getPublicId(url),
            )
          } else {
            await sharp(buffer).toFile(filename(url))
          }
        }

        output.push({ imageUrl, thumbUrl })
      }

      return await persist(output)
    } catch (error) {
      await clean(written)
      throw error
    }
  }

  async function send(url, res) {
    const publicId = getPublicId(url)
    if (!publicId) throw missingImage()

    if (!useCloudinary) {
      await new Promise((resolve, reject) => {
        res.sendFile(
          filename(url),
          { cacheControl: false },
          (error) => {
            if (!error) return resolve()
            if (error.code === 'ENOENT') {
              return reject(missingImage())
            }
            reject(error)
          },
        )
      })
      return
    }

    const signedUrl = cloudinary.url(publicId, {
      resource_type: 'image',
      type: 'authenticated',
      sign_url: true,
      secure: true,
      format: 'webp',
    })

    let response

    try {
      response = await fetch(signedUrl, {
        signal: AbortSignal.timeout(20000),
      })
    } catch {
      throw new AppError(
        502,
        'MEDIA_UNAVAILABLE',
        'Không thể kết nối dịch vụ lưu trữ ảnh.',
      )
    }

    if (response.status === 404 || response.status === 401) {
      await response.body?.cancel()
      throw missingImage()
    }

    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new AppError(
        502,
        'MEDIA_UNAVAILABLE',
        'Không thể tải ảnh từ dịch vụ lưu trữ.',
      )
    }

    res.set('Content-Type', 'image/webp')
    res.set('Cache-Control', 'private, no-store')
    res.set('X-Content-Type-Options', 'nosniff')

    await pipeline(Readable.fromWeb(response.body), res)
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
