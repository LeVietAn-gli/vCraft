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
  { to: '/nghe-nhan', labelKey: 'common.overview', end: true },
  { to: '/nghe-nhan/ho-so', labelKey: 'common.workshopProfile' },
  { to: '/nghe-nhan/san-pham', labelKey: 'auth.manageProducts' },
  { to: '/nghe-nhan/lo-san-xuat', labelKey: 'common.productionBatchesAndQrCodes' },
  { to: '/nghe-nhan/anh-nhat-ky', labelKey: 'common.journalPhotos' },
  { to: '/nghe-nhan/loi-moi', labelKey: 'common.quoteInvitations' },
  { to: '/nghe-nhan/nhan-rfq', labelKey: 'common.quotePreferences' },
  { to: '/nghe-nhan/nhiem-vu', labelKey: 'common.productionTasks' },
]
