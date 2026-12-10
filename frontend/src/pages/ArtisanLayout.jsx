import { Outlet } from 'react-router-dom'
import { useAccount } from '../buyer/Account.jsx'
import { SubNav } from '../components/SubNav.jsx'
import { artisanTabs } from '../components/roleNavigation.js'
import styles from '../components/SubNav.module.css'

export function ArtisanLayout() {
  const { user } = useAccount()
  // Keep each existing page's authentication and pending-workshop behavior.
  if (user?.role !== 'ARTISAN') return <Outlet />
  return (
    <div className={styles.shell}>
      <SubNav items={artisanTabs} labelKey="auth.workshopArea" />
      <div className={styles.content}>
        <Outlet />
      </div>
    </div>
  )
}
