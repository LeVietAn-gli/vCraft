import { useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Menu, X, Moon, Sun } from 'lucide-react'
import { AccountMenu, useAccount } from '../buyer/Account.jsx'
import { usePreferences } from './Preferences.jsx'
import styles from './Header.module.css'

export default function SiteHeader() {
  const { user } = useAccount()
  const { theme, setTheme, language, setLanguage, t } = usePreferences()
  const location = useLocation()
  const [openFor, setOpenFor] = useState(null)
  const toggle = useRef(null)
  const open = openFor === location.key
  const close = () => setOpenFor(null)

  function escape(event) {
    if (event.key !== 'Escape') return
    event.currentTarget
      .querySelectorAll('details[open]')
      .forEach((details) => details.removeAttribute('open'))
    close()
    toggle.current?.focus()
  }

  return (
    <>
      <a className="skip" href="#content">
        {t('nav.skipToContent')}
      </a>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label={t('nav.mainNavigation')} onKeyDown={escape}>
          <Link to="/" className={styles.logo} aria-label={t('nav.vcraftHomepage')} onClick={close}>
            <img src="/brand/logo.svg" alt="" width="145" height="40" />
          </Link>
          <button
            className={styles.mobileToggle}
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls="vcraft-navigation"
            aria-label={t(open ? 'nav.closeMenu' : 'nav.openMenu')}
            onClick={() => setOpenFor(open ? null : location.key)}
          >
            {open ? <X aria-hidden="true" size={22} /> : <Menu aria-hidden="true" size={22} />}
          </button>
          <div id="vcraft-navigation" className={styles.content} data-open={open}>
            <div className={styles.mainLinks}>
              <NavLink to="/" end onClick={close}>
                {t('nav.home')}
              </NavLink>
              <NavLink to="/kham-pha" onClick={close}>
                {t('nav.products')}
              </NavLink>
              <NavLink to="/lang-nghe" onClick={close}>
                {t('nav.craftVillage')}
              </NavLink>
              <NavLink to="/cong-dong" onClick={close}>
                {t('nav.community')}
              </NavLink>
              {!user && (
                <Link className={styles.quoteLink} to="/dang-nhap" onClick={close}>
                  {t('nav.quotes')}
                </Link>
              )}
              {user?.role === 'BUYER' && (
                <NavLink className={styles.quoteLink} to="/buyer/rfqs" onClick={close}>
                  {t('nav.quotes')}
                </NavLink>
              )}
            </div>
            <div className={styles.tools}>
              <AccountMenu closeMenu={close}>
                <button
                  className={styles.control}
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  aria-pressed={theme === 'dark'}
                  aria-label={t(theme === 'dark' ? 'common.themeLight' : 'common.themeDark')}
                >
                  {theme === 'dark' ? (
                    <Sun size={18} aria-hidden="true" />
                  ) : (
                    <Moon size={18} aria-hidden="true" />
                  )}
                </button>
                <button
                  className={styles.control}
                  type="button"
                  onClick={() => setLanguage(language === 'vi' ? 'en' : 'vi')}
                  aria-label={t('common.language')}
                >
                  {language.toUpperCase()}
                </button>
              </AccountMenu>
            </div>
          </div>
        </nav>
      </header>
    </>
  )
}
