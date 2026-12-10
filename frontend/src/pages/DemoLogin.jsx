import { ROUTES } from '../routing/paths.js'
import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { Button, Field } from '../components/UI.jsx'

export default function DemoLogin() {
  useLanguage()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { data } = await apiFetch('/demo/session', {
        method: 'POST',
        body: Object.fromEntries(new FormData(event.currentTarget)),
      })
      navigate(data.role === 'ARTISAN' ? ROUTES.artisan.profile : '/')
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="container narrow section">
      <h1>{t('auth.demoSignIn')}</h1>
      <form className="panel stack" onSubmit={submit}>
        <Field label={t('auth.email')}>
          {(props) => (
            <input {...props} name="email" type="email" autoComplete="username" required />
          )}
        </Field>
        <Field label={t('auth.password')}>
          {(props) => (
            <input
              {...props}
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          )}
        </Field>
        {localize(
          error && (
            <p className="error" role="alert">
              {localize(error)}
            </p>
          ),
        )}
        <div>
          <Button type="submit" disabled={busy}>
            {' '}
            {t('auth.signIn')}{' '}
          </Button>
        </div>
      </form>
    </div>
  )
}
