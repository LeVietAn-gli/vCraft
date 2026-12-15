import { ROUTES } from '../routing/paths.js'
export const roleAreaLinks = {
  ARTISAN: { to: ROUTES.artisan.root, labelKey: 'nav.artisanArea' },
  BUYER: { to: '/buyer', labelKey: 'nav.buyerArea' },
  ADMIN: { to: '/admin', labelKey: 'nav.adminArea' },
}
