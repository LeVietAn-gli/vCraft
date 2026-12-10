import { SubNav } from '../components/SubNav.jsx'
import { buyerTabs } from '../components/roleNavigation.js'
import subNavStyles from '../components/SubNav.module.css'
import { ChevronDown } from 'lucide-react'
import headerStyles from '../components/Header.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
import { createContext, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { usePreferences } from '../components/Preferences.jsx'
import { adminPath } from '../pages/AdminArea.jsx'

const Account = createContext(null)
export const useAccount = () => useContext(Account)

export function AccountProvider({ children }) {
  useLanguage()
  const state = useResource('/auth/me')
  const { reload } = state
  useEffect(() => {
    const expired = () => reload()
    window.addEventListener('vcraft-session-expired', expired)
    return () => window.removeEventListener('vcraft-session-expired', expired)
  }, [reload])
  return (
    <Account.Provider value={{ user: state.data, state, reload }}>
      {localize(children)}
    </Account.Provider>
  )
}

export function BuyerDashboard() {
  useLanguage()
  const { user } = useAccount()
  const { t } = usePreferences()
  return (
    <section className="stack">
      <h1>{localize(t('auth.buyer'))}</h1>
      <p>
        {localize(user.fullName)} · {localize(user.email)}
      </p>
      <div className="actions">
        <Button to="/buyer/rfqs">{localize(t('auth.quoteRequests'))}</Button>
        <Button variant="secondary" to="/buyer/orders">
          {localize(t('auth.wholesaleOrders'))}
        </Button>
      </div>
    </section>
  )
}

export function BuyerArea() {
  useLanguage()
  const { state, user } = useAccount()
  const location = useLocation()
  const next = location.pathname + location.search + location.hash
  if (state.error?.status === 401)
    return <Navigate replace to={'/dang-nhap?' + new URLSearchParams({ next })} />
  return (
    <div className={subNavStyles.shell}>
      <Resource state={state}>
        {() =>
          user.role === 'BUYER' ? (
            <>
              <SubNav items={buyerTabs} labelKey="auth.buyerArea" />
              <div className={subNavStyles.content}>
                <Outlet />
              </div>
            </>
          ) : (
            <section>
              <h1>{t('auth.buyerArea')}</h1>
              <p>{t('auth.pleaseSignInWithABuyerAccount')}</p>
              <Link to={'/dang-nhap?' + new URLSearchParams({ next })}>
                {t('auth.switchAccount')}
              </Link>
            </section>
          )
        }
      </Resource>
    </div>
  )
}

export function RoleArea({ role, title }) {
  useLanguage()
  const { state, user } = useAccount()
  const { pathname, search, hash } = useLocation()
  const login = '/dang-nhap?' + new URLSearchParams({ next: pathname + search + hash })
  if (state.error?.status === 401) return <Navigate replace to={login} />
  return (
    <div className={role === 'ADMIN' ? subNavStyles.shell : 'container section stack'}>
      <Resource state={state}>
        {() =>
          user.role === role ? (
            <Outlet />
          ) : (
            <section>
              <h1>{localize(title)}</h1>
              <p>{t('auth.thisAccountDoesNotHaveAccessToThisArea')}</p>
              <Link to={login}>{t('auth.switchAccount')}</Link>
            </section>
          )
        }
      </Resource>
    </div>
  )
}

export function AccountMenu({ children, closeMenu }) {
  useLanguage()
  const { t } = usePreferences()
  const { user, reload } = useAccount()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const roleLinks =
    user?.role === 'ARTISAN'
      ? [
          ['/nghe-nhan', t('auth.workshopArea')],
          ['/nghe-nhan/san-pham', t('auth.manageProducts')],
          ['/nghe-nhan/lo-san-xuat', t('auth.productionBatches')],
          ['/nghe-nhan/nhiem-vu', t('auth.tasks')],
        ]
      : user?.role === 'ADMIN'
        ? [[adminPath, t('auth.adminArea')]]
        : user?.role === 'BUYER'
          ? [
              ['/buyer/profile', t('auth.profile')],
              ['/buyer/notifications', t('buyerUpgrade.notifications')],
              ['/buyer/orders', t('auth.orders')],
            ]
          : []

  function visit(event) {
    event.currentTarget.closest('details')?.removeAttribute('open')
    closeMenu?.()
  }

  async function logout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
      setError('')
      reload()
      closeMenu?.()
      navigate('/')
    } catch (error) {
      setError(error.message)
    }
  }

  const links = roleLinks.map(([path, title]) => (
    <Link key={path} to={path} onClick={visit}>
      {title}
    </Link>
  ))

  return (
    <>
      {roleLinks.length > 0 && (
        <>
          <div className={headerStyles.roleLinks}>{links}</div>
          <details className={headerStyles.management}>
            <summary>
              {t('nav.managementMenu')}
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className={headerStyles.dropdown}>{links}</div>
          </details>
        </>
      )}
      <div className={headerStyles.preferenceControls}>{children}</div>
      <div className={headerStyles.sessionLinks}>
        {user ? (
          <button className={headerStyles.logout} type="button" onClick={logout}>
            {t('auth.signOut')}
          </button>
        ) : (
          <>
            <Link to="/dang-nhap" onClick={visit}>
              {t('auth.signIn')}
            </Link>
            <Link to="/dang-ky" onClick={visit}>
              {t('auth.register')}
            </Link>
          </>
        )}
      </div>
      {error && (
        <p className={headerStyles.error} role="alert">
          {localize(error)}
        </p>
      )}
    </>
  )
}
