import { createContext, useContext, useEffect, useState } from 'react'
import { useLanguage, setLanguage, t } from '../i18n/index.js'

const Preferences = createContext(null)
export const usePreferences = () => useContext(Preferences)

export function PreferencesProvider({ children }) {
  const [theme, updateTheme] = useState(() => document.documentElement.dataset.theme || 'light')
  const language = useLanguage()
  const [systemTheme, setSystemTheme] = useState(() => {
    try {
      return !localStorage.getItem('vcraft-theme')
    } catch {
      return true
    }
  })
  const setTheme = (value) => {
    setSystemTheme(false)
    updateTheme(value)
    try {
      localStorage.setItem('vcraft-theme', value)
    } catch {
      /* Storage may be disabled. */
    }
  }
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      if (systemTheme) updateTheme(media.matches ? 'dark' : 'light')
    }
    media.addEventListener('change', sync)
    const storage = (event) => {
      if (event.key !== 'vcraft-theme') return
      setSystemTheme(!event.newValue)
      updateTheme(
        event.newValue === 'dark' || (!event.newValue && media.matches) ? 'dark' : 'light',
      )
    }
    window.addEventListener('storage', storage)
    return () => {
      media.removeEventListener('change', sync)
      window.removeEventListener('storage', storage)
    }
  }, [systemTheme])
  useEffect(() => {
    document.documentElement.lang = language
    document.title = t('common.pageTitle')
  }, [language])
  return (
    <Preferences.Provider value={{ theme, setTheme, language, setLanguage, t }}>
      {children}
    </Preferences.Provider>
  )
}
