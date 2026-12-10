import { ROUTES } from '../routing/paths.js'
import { t, useLanguage } from '../i18n/index.js'
import { DashboardPage } from '../components/DashboardCard.jsx'

export const artisanPath = ROUTES.artisan.root
export const invitationPath = artisanPath + '/loi-moi'
export const taskPath = artisanPath + '/nhiem-vu'

export function ArtisanHome() {
  useLanguage()
  const items = [
    {
      path: 'ho-so',
      title: 'common.workshopProfile',
      description: 'dashboard.workshopDescription',
      icon: 'workshop',
      tone: 'blue',
    },
    {
      path: 'san-pham',
      title: 'auth.manageProducts',
      description: 'dashboard.productsDescription',
      icon: 'products',
      tone: 'clay',
    },
    {
      path: 'lo-san-xuat',
      title: 'common.productionBatchesAndQrCodes',
      description: 'dashboard.batchesDescription',
      icon: 'batches',
      tone: 'jade',
    },
    {
      path: 'anh-nhat-ky',
      title: 'common.journalPhotos',
      description: 'dashboard.journalDescription',
      icon: 'journal',
      tone: 'sand',
    },
    {
      path: 'loi-moi',
      title: 'common.quoteInvitations',
      description: 'dashboard.invitationsDescription',
      icon: 'invitations',
      tone: 'ink',
    },
    {
      path: 'nhan-rfq',
      title: 'common.quotePreferences',
      description: 'dashboard.preferencesDescription',
      icon: 'preferences',
      tone: 'mist',
    },
    {
      path: 'nhiem-vu',
      title: 'common.productionTasks',
      description: 'dashboard.tasksDescription',
      icon: 'tasks',
      tone: 'copper',
    },
  ].map((item) => ({
    to: artisanPath + '/' + item.path,
    title: t(item.title),
    description: t(item.description),
    icon: item.icon,
    tone: item.tone,
  }))

  return (
    <DashboardPage title={t('auth.workshopArea')} label={t('common.artisanTasks')} items={items} />
  )
}
