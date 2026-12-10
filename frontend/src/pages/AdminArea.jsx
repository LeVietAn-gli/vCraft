import { useResource } from '../api/useResource.js'
import { Resource } from '../components/UI.jsx'
import { DashboardPage } from '../components/DashboardCard.jsx'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link, NavLink, Outlet } from 'react-router-dom'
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
  const state = useResource('/admin/dashboard')
  const stats = [
    ['pendingWorkshops', 'adminDashboard.pendingWorkshops', adminWorkshopPath + '?status=PENDING'],
    ['activeRfqs', 'adminDashboard.activeRfqs', adminRfqPath + '?status=ACTIVE'],
    [
      'ordersInProduction',
      'adminDashboard.ordersInProduction',
      adminOrderPath + '?status=IN_PRODUCTION',
    ],
  ]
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
    >
      <Resource state={state}>
        {(data) => (
          <ul className={styles.stats} aria-label={t('adminDashboard.overview')}>
            {stats.map(([key, title, path]) => (
              <li key={key}>
                <Link className={styles.stat} to={path}>
                  <span className={styles.value}>
                    {new Intl.NumberFormat(locale()).format(data[key])}
                  </span>
                  <span className={styles.label}>{t(title)}</span>
                  <span className="muted">
                    {t(data[key] ? 'adminDashboard.viewList' : 'adminDashboard.noPending')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Resource>
      <h2 className={styles.jobs}>{t('adminDashboard.tasks')}</h2>
    </DashboardPage>
  )
}
