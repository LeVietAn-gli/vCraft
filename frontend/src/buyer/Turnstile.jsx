import { localize, useLanguage } from '../i18n/index.js'
import { useEffect, useRef, useState } from 'react'
import { usePreferences } from '../components/Preferences.jsx'

let turnstileScript
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (!turnstileScript) {
    turnstileScript = new Promise((resolve, reject) => {
      const tag = document.createElement('script')
      tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      tag.async = true
      tag.onload = () => resolve(window.turnstile)
      tag.onerror = () => {
        tag.remove()
        turnstileScript = undefined
        reject(new Error('Turnstile unavailable'))
      }
      document.head.append(tag)
    })
  }
  return turnstileScript
}

export function Turnstile({ siteKey, action, onToken, attempt }) {
  useLanguage()
  const container = useRef(null)
  const { theme, language, t } = usePreferences()
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    let widget
    onToken('')
    loadTurnstile()
      .then((api) => {
        if (!active) return
        widget = api.render(container.current, {
          sitekey: siteKey,
          action,
          theme,
          language,
          size: 'flexible',
          'response-field': false,
          callback: (token) => {
            if (active) {
              setError(false)
              onToken(token)
            }
          },
          'expired-callback': () => {
            if (active) onToken('')
          },
          'error-callback': () => {
            if (active) {
              onToken('')
              setError(true)
            }
          },
        })
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
      if (widget !== undefined) window.turnstile?.remove(widget)
    }
  }, [siteKey, action, onToken, attempt, theme, language, retry])
  return (
    <div className="stack">
      <div ref={container} />
      {localize(
        error && (
          <div role="alert">
            {localize(t('auth.securityCheckCouldNotLoad'))}
            {localize(' ')}
            <button
              type="button"
              className="accountTextButton"
              onClick={() => {
                setError(false)
                setRetry(retry + 1)
              }}
            >
              {localize(t('auth.retry'))}
            </button>
          </div>
        ),
      )}
    </div>
  )
}
