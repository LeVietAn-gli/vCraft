import test from 'node:test'
import assert from 'node:assert/strict'
import { ROUTES } from '../src/routing/paths.js'
import {
  LEGACY_ARTISAN_PREFIX,
  canonicalArtisanPath,
  replacePathPrefix,
} from '../src/routing/legacyArtisan.js'

test('legacy root, suffix, trailing slash and encoded segments keep their structure', () => {
  for (const suffix of ['', '/', '/anh-nhat-ky/m1', '/lo-san-xuat/b1/qr', '/san-pham/a%20b']) {
    assert.equal(canonicalArtisanPath(LEGACY_ARTISAN_PREFIX + suffix), ROUTES.artisan.root + suffix)
  }
})
test('similar names and other role paths are not redirected', () => {
  for (const path of [
    LEGACY_ARTISAN_PREFIX + '-extra',
    '/buyer/orders',
    '/admin',
    ROUTES.artisan.root,
  ]) {
    assert.equal(canonicalArtisanPath(path), path)
  }
})
test('prefix helper preserves explicit suffix without translation', () => {
  assert.equal(
    replacePathPrefix('/old/nhan-rfq', '/old', ROUTES.artisan.root),
    ROUTES.artisan.intake,
  )
})
