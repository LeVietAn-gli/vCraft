import { SubNav } from '../components/SubNav.jsx'
import { adminTabs } from '../components/roleNavigation.js'
import subNavStyles from '../components/SubNav.module.css'
import { useResource } from '../api/useResource.js'
import { Resource } from '../components/UI.jsx'
import { DashboardPage } from '../components/DashboardCard.jsx'
import { t, useLanguage, locale } from '../i18n/index.js'
import { Link, Outlet } from 'react-router-dom'
import styles from './AdminArea.module.css'

export const adminPath = '/admin'
export const adminWorkshopPath = adminPath + '/duyet-xuong'
export const adminRfqPath = adminPath + '/yeu-cau'
export const adminOrderPath = adminPath + '/don-hang'
export const adminNewsPath = adminPath + '/tin-cong-dong'

export function AdminLayout() {
  useLanguage()
  return (
    <>
      <SubNav items={adminTabs} labelKey="auth.adminArea" />
      <div className={subNavStyles.content}>
        <Outlet />
      </div>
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
