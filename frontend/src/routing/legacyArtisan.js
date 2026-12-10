import { ROUTES } from './paths.js'

// The only legacy prefix retained, for backward-compatible redirects and login links.
export const LEGACY_ARTISAN_PREFIX = '/nghe-nhan'

export function replacePathPrefix(pathname, from, to) {
  return pathname === from || pathname.startsWith(from + '/')
    ? to + pathname.slice(from.length)
    : pathname
}

export function canonicalArtisanPath(pathname) {
  return replacePathPrefix(pathname, LEGACY_ARTISAN_PREFIX, ROUTES.artisan.root)
}
