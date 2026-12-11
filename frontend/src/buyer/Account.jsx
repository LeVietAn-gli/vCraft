import { SubNav } from '../components/SubNav.jsx'
import { buyerTabs } from '../components/roleNavigation.js'
import subNavStyles from '../components/SubNav.module.css'
import headerStyles from '../components/Header.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
import { createContext, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { usePreferences } from '../components/Preferences.jsx'
import { roleAreaLinks } from '../components/roleAreaLinks.js'

const Account = createContext(null)
export const useAccount = () => useContext(Account)

export function AccountProvider({ children }) {
  useLanguage()

  const state = useResource('/auth/me')
  const { reload } = state
  const userId = state.data?.id

  useEffect(() => {
    const expired = () => reload()

    window.addEventListener('vcraft-session-expired', expired)

    return () => {
      window.removeEventListener('vcraft-session-expired', expired)
    }
  }, [reload])

  useEffect(() => {
    if (!userId) return

    let disposed = false
    let busy = false
    let lastHeartbeatAt = 0

    async function requestSession(activity = false) {
      if (disposed || busy || document.hidden) return

      busy = true

      try {
        await apiFetch(activity ? '/auth/activity' : '/auth/me', {
          method: activity ? 'POST' : 'GET',
        })
      } catch (error) {
        if (!disposed && error.status === 401) {
          reload()
        }
        // Mất mạng không được coi là phiên hết hạn.
      } finally {
        busy = false
      }
    }

    function recordActivity() {
      if (document.hidden || busy) return

      const now = Date.now()

      // Giới hạn tối đa một request ghi nhận hoạt động mỗi 30 giây.
      if (now - lastHeartbeatAt < 30_000) return

      lastHeartbeatAt = now
      void requestSession(true)
    }

    function checkSession() {
      void requestSession(false)
    }

    function onVisibilityChange() {
      if (!document.hidden) checkSession()
    }

    const events = [
      'pointerdown',
      'pointermove',
      'keydown',
      'scroll',
      'touchstart',
    ]

    for (const event of events) {
      window.addEventListener(event, recordActivity, {
        passive: true,
        capture: true,
      })
    }

    window.addEventListener('focus', checkSession)
    document.addEventListener('visibilitychange', onVisibilityChange)

    const interval = window.setInterval(checkSession, 30_000)

    checkSession()

    return () => {
      disposed = true
      window.clearInterval(interval)

      for (const event of events) {
        window.removeEventListener(event, recordActivity, true)
      }

      window.removeEventListener('focus', checkSession)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [userId, reload])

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
  const area = roleAreaLinks[user?.role]

  function visit() {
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

  return (
    <>
      {area && (
        <NavLink className={headerStyles.areaLink} to={area.to} onClick={visit}>
          {t(area.labelKey)}
        </NavLink>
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
