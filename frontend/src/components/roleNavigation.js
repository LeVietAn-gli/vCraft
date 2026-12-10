import { ROUTES } from '../routing/paths.js'
export const buyerTabs = [
  { to: '/buyer', labelKey: 'common.overview', end: true },
  {
    to: '/buyer/rfqs',
    labelKey: 'auth.quoteRequests',
    aliases: ['/buyer/rfq', '/buyer/nhap', '/buyer/moi'],
  },
  { to: '/buyer/orders', labelKey: 'auth.orders', aliases: ['/buyer/don-hang'] },
  { to: '/buyer/notifications', labelKey: 'buyerUpgrade.notifications' },
  { to: '/buyer/profile', labelKey: 'buyerUpgrade.personalProfile', aliases: ['/buyer/ho-so'] },
]

export const adminTabs = [
  { to: '/admin', labelKey: 'common.overview', end: true },
  { to: '/admin/duyet-xuong', labelKey: 'common.reviewWorkshops' },
  { to: '/admin/yeu-cau', labelKey: 'common.requestsAndAllocation' },
  { to: '/admin/don-hang', labelKey: 'common.villageOrders' },
  { to: '/admin/tin-cong-dong', labelKey: 'common.communityNews' },
]

export const artisanTabs = [
  { to: ROUTES.artisan.root, labelKey: 'common.overview', end: true },
  { to: ROUTES.artisan.profile, labelKey: 'common.workshopProfile' },
  { to: ROUTES.artisan.products, labelKey: 'auth.manageProducts' },
  { to: ROUTES.artisan.batches, labelKey: 'common.productionBatchesAndQrCodes' },
  { to: ROUTES.artisan.journal, labelKey: 'common.journalPhotos' },
  { to: ROUTES.artisan.invitations, labelKey: 'common.quoteInvitations' },
  { to: ROUTES.artisan.intake, labelKey: 'common.quotePreferences' },
  { to: ROUTES.artisan.tasks, labelKey: 'common.productionTasks' },
]
