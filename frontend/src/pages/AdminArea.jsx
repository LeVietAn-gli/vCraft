import { DashboardPage } from '../components/DashboardCard.jsx'
import { t, localize, useLanguage } from '../i18n/index.js'
import { NavLink, Outlet } from 'react-router-dom'
import styles from './AdminArea.module.css'

export const adminPath = '/admin'
export const adminWorkshopPath = adminPath + '/duyet-xuong'
export const adminRfqPath = adminPath + '/yeu-cau'
export const adminOrderPath = adminPath + '/don-hang'
export const adminNewsPath = adminPath + '/tin-cong-dong'

const sections = [
  [adminPath, t('common.overview')],
  [adminWorkshopPath, t('common.reviewWorkshops')],
  [adminRfqPath, t('common.requestsAndAllocation')],
  [adminOrderPath, t('common.villageOrders')],
  [adminNewsPath, t('common.communityNews')],
]

export function AdminLayout() {
  useLanguage()
  return (
    <>
      <nav className={styles.menu} aria-label={t('auth.adminArea')}>
        {localize(
          sections.map(([path, title]) => (
            <NavLink key={path} to={path} end={path === adminPath} className={styles.link}>
              {localize(title)}
            </NavLink>
          )),
        )}
      </nav>
      <Outlet />
    </>
  )
}

export function AdminHome() {
  useLanguage()
  const items = [
    {
      to: adminWorkshopPath,
      title: 'common.reviewWorkshops',
      description: 'dashboard.approvalDescription',
      icon: 'approval',
      tone: 'jade',
    },
    {
      to: adminRfqPath,
      title: 'common.requestsAndAllocation',
      description: 'dashboard.allocationDescription',
      icon: 'allocation',
      tone: 'blue',
    },
    {
      to: adminOrderPath,
      title: 'common.villageOrders',
      description: 'dashboard.ordersDescription',
      icon: 'orders',
      tone: 'clay',
    },
    {
      to: adminNewsPath,
      title: 'common.communityNews',
      description: 'dashboard.communityDescription',
      icon: 'community',
      tone: 'copper',
    },
  ].map((item) => ({ ...item, title: t(item.title), description: t(item.description) }))

  return (
    <DashboardPage
      title={t('common.craftVillageManagement')}
      label={t('common.managementTasks')}
      items={items}
    />
  )
}
