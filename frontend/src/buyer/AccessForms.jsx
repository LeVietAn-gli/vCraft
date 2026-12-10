import { canonicalArtisanPath } from '../routing/legacyArtisan.js'
import { ROUTES } from '../routing/paths.js'
import { localize, useLanguage } from '../i18n/index.js'
import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { usePreferences } from '../components/Preferences.jsx'
import { Button, Field } from '../components/UI.jsx'
import { useAccount } from './Account.jsx'
import { Turnstile } from './Turnstile.jsx'

const roots = { BUYER: '/buyer', ARTISAN: ROUTES.artisan.root, ADMIN: '/admin' }

function destination(role, next) {
  const root = roots[role]
  if (!root) return '/'
  if (!next) return role === 'ARTISAN' ? ROUTES.artisan.root : '/'
  if (!next.startsWith('/')) return '/'
  try {
    const url = new URL(next, window.location.origin)
    if (role === 'ARTISAN') url.pathname = canonicalArtisanPath(url.pathname)
    if (
      url.origin === window.location.origin &&
      (url.pathname === root || url.pathname.startsWith(root + '/'))
    )
      return url.pathname + url.search + url.hash
  } catch {
    return '/'
  }
  return '/'
}

function useForm() {
  const { t } = usePreferences()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const lock = useRef(false)
  async function run(event, action, onError) {
    event.preventDefault()
    if (lock.current) return
    const form = event.currentTarget
    lock.current = true
    setBusy(true)
    setError('')
    setFields({})
    try {
      await action(Object.fromEntries(new FormData(form)))
    } catch (e) {
      const messages = Object.fromEntries(
        (e.details ?? []).map(({ field, message }) => [field, localize(message)]),
      )
      if (e.code === 'EMAIL_TAKEN') messages.email = localize(e.message)
      setFields(messages)
      Array.from(form.elements)
        .find((input) => messages[input.name])
        ?.focus()
      setError(
        Object.keys(messages).length ? t('auth.checkTheHighlightedFields') : localize(e.message),
      )
      onError?.(e)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { run, error, fields, busy }
}

function Shell({ title, children }) {
  useLanguage()
  const { t } = usePreferences()
  return (
    <section className="container accessLayout">
      <div className="accessPhoto">
        <img src="/images/tho-gom.webp" alt="" width="1440" height="960" />
        <div>
          <p>{t('auth.bTTrNg')}</p>
          <h2>{localize(t('auth.bTTrNgCeramicsFromWheelToTable'))}</h2>
        </div>
      </div>
      <div className="accessCard stack">
        <h1>{localize(title)}</h1>
        {localize(children)}
      </div>
    </section>
  )
}

function Password({ fieldError, fresh, name = 'password', label }) {
  useLanguage()
  const { t } = usePreferences()
  const [visible, setVisible] = useState(false)
  return (
    <Field label={label || t('auth.password')} error={localize(fieldError)}>
      {(props) => (
        <div className="accountPassword">
          <input
            {...props}
            name={name}
            type={visible ? 'text' : 'password'}
            required
            autoComplete={fresh ? 'new-password' : 'current-password'}
            minLength={fresh ? 12 : 1}
            maxLength={fresh ? 72 : 128}
          />
          <button
            type="button"
            className="accountTextButton"
            aria-controls={props.id}
            onClick={() => setVisible(!visible)}
          >
            {localize(visible ? t('auth.hidePassword') : t('auth.showPassword'))}
          </button>
        </div>
      )}
    </Field>
  )
}

function TextField({ label, name, error, ...input }) {
  useLanguage()
  return (
    <Field label={localize(label)} error={localize(error)}>
      {(props) => <input {...props} {...input} name={name} />}
    </Field>
  )
}

export function AccountForm({ register = false, demo = false }) {
  useLanguage()
  const { t } = usePreferences()
  const { reload } = useAccount()
  const { search, state } = useLocation()
  const navigate = useNavigate()
  const query = new URLSearchParams(search)
  const next = query.get('next')
  const returnQuery = next ? '?' + new URLSearchParams({ next }) : ''
  const [role, setRole] = useState(() => (query.get('role') === 'artisan' ? 'ARTISAN' : 'BUYER'))
  const [remember, setRemember] = useState(false)
  const [registeredEmail, setRegisteredEmail] = useState('')
  const [challenge, setChallenge] = useState(false)
  const [captcha, setCaptcha] = useState('')
  const [attempt, setAttempt] = useState(0)
  const { data: settings } = useResource('/auth/options')
  const f = useForm()
  const showCaptcha = !demo && settings?.captchaSiteKey && (register || challenge)
  const google = !demo && (!register || role === 'BUYER')
  const registrationLink = (artisan) => {
    const params = new URLSearchParams(returnQuery)
    if (artisan) params.set('role', 'artisan')
    return '/dang-ky?' + params
  }
  const title = register
    ? role === 'ARTISAN'
      ? t('auth.registerAWorkshop')
      : t('auth.createABuyerAccount')
    : demo
      ? t('auth.signInWithADemoAccount')
      : t('auth.signIn')

  async function submit(body) {
    if (showCaptcha && captcha) body.captchaToken = captcha
    if (register) {
      if (body.password !== body.confirmPassword) {
        throw Object.assign(new Error(t('buyerUpgrade.passwordMismatch')), {
          details: [{ field: 'confirmPassword', message: t('buyerUpgrade.passwordMismatch') }],
        })
      }
      delete body.confirmPassword
      if (!body.phone) delete body.phone
      await apiFetch('/auth/register', { method: 'POST', body: { ...body, role } })
      setRegisteredEmail(body.email)
    } else {
      const { data } = await apiFetch(demo ? '/demo/session' : '/auth/login', {
        method: 'POST',
        body: demo ? body : { ...body, remember },
      })
      reload()
      navigate(destination(data.role, next), { replace: true })
    }
  }

  if (registeredEmail)
    return (
      <Shell title={localize(t('auth.accountCreated'))}>
        <p role="status">
          {localize(
            role === 'ARTISAN'
              ? t('auth.yourWorkshopAwaitsApprovalSignInToCompleteIts')
              : t('auth.yourBuyerAccountIsReady'),
          )}
        </p>
        <Link
          to={
            '/dang-nhap' +
            (role === 'ARTISAN'
              ? '?' + new URLSearchParams({ next: ROUTES.artisan.profile })
              : returnQuery)
          }
          state={{ registeredEmail }}
        >
          {localize(t('auth.signIn'))}
        </Link>
      </Shell>
    )

  return (
    <Shell title={localize(title)}>
      {state?.notice && <p role="status">{localize(state.notice)}</p>}
      {localize(
        state?.passwordReset && (
          <p role="status">{localize(t('auth.passwordUpdatedSignInAgain'))}</p>
        ),
      )}
      {localize(
        state?.registeredEmail && (
          <p role="status">{localize(t('auth.signInToContinueWithYourNewAccount'))}</p>
        ),
      )}
      {localize(
        query.has('google') && (
          <p className="error" role="alert">
            {localize(
              query.get('google') === 'existing'
                ? t('auth.thisEmailAlreadyHasAnAccountSignInWith')
                : t('auth.googleSignInCouldNotBeCompletedTryAgain'),
            )}
          </p>
        ),
      )}
      <form
        className="stack"
        aria-busy={f.busy}
        onSubmit={(event) =>
          f.run(event, submit, (error) => {
            if (error.code === 'CAPTCHA_REQUIRED') setChallenge(true)
            setAttempt((value) => value + 1)
            setCaptcha('')
          })
        }
      >
        {localize(
          register && (
            <>
              <Field label={localize(t('auth.accountType'))}>
                {(props) => (
                  <select
                    {...props}
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    disabled={f.busy}
                  >
                    <option value="BUYER">{localize(t('auth.buyer'))}</option>
                    <option value="ARTISAN">{localize(t('auth.workshop'))}</option>
                  </select>
                )}
              </Field>
              <TextField
                name="fullName"
                label={localize(t('auth.fullName'))}
                error={localize(f.fields.fullName)}
                autoComplete="name"
                minLength={2}
                maxLength={120}
                required
              />
              <TextField
                name="phone"
                label={localize(t('auth.phoneNumber'))}
                error={localize(f.fields.phone)}
                type="tel"
                autoComplete="tel"
                maxLength={20}
              />
              {localize(
                role === 'ARTISAN' && (
                  <>
                    <TextField
                      name="workshopName"
                      label={localize(t('auth.workshopName'))}
                      error={localize(f.fields.workshopName)}
                      maxLength={255}
                      required
                    />
                    <TextField
                      name="workshopAddress"
                      label={localize(t('auth.workshopAddress'))}
                      error={localize(f.fields.workshopAddress)}
                      maxLength={300}
                      required
                    />
                  </>
                ),
              )}
            </>
          ),
        )}
        <TextField
          name="email"
          label={t('auth.email')}
          error={localize(f.fields.email)}
          type="email"
          maxLength={255}
          autoComplete="username"
          defaultValue={state?.registeredEmail ?? ''}
          required
        />
        <Password fieldError={f.fields.password} fresh={register} />
        {register && (
          <Password
            name="confirmPassword"
            label={t('buyerUpgrade.confirmPassword')}
            fieldError={f.fields.confirmPassword}
            fresh
          />
        )}
        {localize(
          !register && !demo && (
            <div className="accountOptions">
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                {localize(' ')}
                {localize(t('auth.keepMeSignedIn'))}
              </label>
              <Link to="/quen-mat-khau">{localize(t('auth.forgotPassword'))}</Link>
            </div>
          ),
        )}
        {localize(
          showCaptcha && (
            <Turnstile
              siteKey={settings.captchaSiteKey}
              action={register ? 'register' : 'login'}
              onToken={setCaptcha}
              attempt={attempt}
            />
          ),
        )}
        {localize(
          f.error && (
            <p className="error" role="alert">
              {localize(f.error)}
            </p>
          ),
        )}
        <Button disabled={f.busy || Boolean(showCaptcha && !captcha)} type="submit">
          {localize(
            f.busy ? t('auth.pleaseWait') : register ? t('auth.register') : t('auth.signIn'),
          )}
        </Button>
      </form>
      {localize(
        google &&
          (settings?.google ? (
            <a
              className="accountGoogle"
              href={
                '/api/auth/google?' +
                new URLSearchParams({
                  ...(next && { next }),
                  remember: remember ? '1' : '0',
                })
              }
            >
              <b aria-hidden="true">{t('auth.g')}</b> {localize(t('auth.continueWithGoogle'))}
            </a>
          ) : (
            <div className="stack">
              <button
                type="button"
                className="accountGoogle"
                disabled
                aria-describedby="google-setup"
              >
                {t('common.googleButton')}
              </button>
              <p id="google-setup" role="status">
                {t('common.googleSetup')}
              </p>
            </div>
          )),
      )}
      {localize(
        register || demo ? (
          <Link to={'/dang-nhap' + returnQuery}>{localize(t('auth.signIn'))}</Link>
        ) : (
          <div className="accountLinks">
            <p>
              {localize(t('auth.newHere'))}
              {localize(' ')}
              <Link to={registrationLink(false)}>{localize(t('auth.createABuyerAccount'))}</Link>
            </p>
            <p>
              {localize(t('auth.runAWorkshop'))}
              {localize(' ')}
              <Link to={registrationLink(true)}>{localize(t('auth.applyToExhibit'))}</Link>
            </p>
          </div>
        ),
      )}
      {localize(
        !demo && import.meta.env.DEV && (
          <Link to={'/dang-nhap/demo' + returnQuery}>{localize(t('auth.demoAccounts'))}</Link>
        ),
      )}
    </Shell>
  )
}

export function RecoveryForm({ reset = false }) {
  useLanguage()
  const { t } = usePreferences()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { reload } = useAccount()
  const f = useForm()
  const [sent, setSent] = useState(false)
  const token = new URLSearchParams(hash.slice(1)).get('token')
  return (
    <Shell title={localize(reset ? t('auth.resetPassword') : t('auth.forgotPassword2'))}>
      {localize(
        sent ? (
          <p role="status">{localize(t('auth.ifAnEligibleAccountExistsWeWillSendA'))}</p>
        ) : reset && !token ? (
          <p role="alert" className="error">
            {localize(t('auth.theResetLinkIsInvalid'))}
          </p>
        ) : (
          <form
            className="stack"
            onSubmit={(event) =>
              f.run(event, async (body) => {
                await apiFetch(reset ? '/auth/reset-password' : '/auth/forgot-password', {
                  method: 'POST',
                  body: reset ? { ...body, token } : body,
                })
                if (reset) {
                  reload()
                  navigate('/dang-nhap', { replace: true, state: { passwordReset: true } })
                } else setSent(true)
              })
            }
          >
            {localize(
              reset ? (
                <Password fresh fieldError={f.fields.password} />
              ) : (
                <TextField
                  label={t('auth.email')}
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={255}
                  error={localize(f.fields.email)}
                  required
                />
              ),
            )}
            {localize(
              f.error && (
                <p className="error" role="alert">
                  {localize(f.error)}
                </p>
              ),
            )}
            <Button type="submit" disabled={f.busy}>
              {localize(
                f.busy
                  ? t('auth.pleaseWait')
                  : reset
                    ? t('auth.savePassword')
                    : t('auth.sendResetEmail'),
              )}
            </Button>
          </form>
        ),
      )}
      <Link to="/dang-nhap">{localize(t('auth.backToSignIn'))}</Link>
    </Shell>
  )
}

export function BuyerProfile() {
  useLanguage()
  const { t } = usePreferences()
  const { user, reload } = useAccount()
  const [updated, setUpdated] = useState(false)
  const f = useForm()
  return (
    <section className="narrow stack">
      <h1>{localize(t('auth.buyerProfile'))}</h1>
      <form
        className="panel stack"
        onSubmit={(event) => {
          setUpdated(false)
          void f.run(event, async ({ fullName, phone, address }) => {
            await apiFetch('/auth/me', {
              method: 'PATCH',
              body: {
                fullName,
                phone: phone.trim() || null,
                address: address.trim() || null,
              },
            })
            reload()
            setUpdated(true)
          })
        }}
      >
        <div>
          <strong>{t('auth.email')}</strong>
          <br />
          {localize(user.email)}
        </div>
        <TextField
          name="fullName"
          label={localize(t('auth.fullName'))}
          error={localize(f.fields.fullName)}
          defaultValue={user.fullName}
          autoComplete="name"
          minLength={2}
          maxLength={120}
          required
        />
        <TextField
          name="phone"
          label={localize(t('auth.phoneNumber'))}
          error={localize(f.fields.phone)}
          defaultValue={user.phone ?? ''}
          type="tel"
          autoComplete="tel"
          maxLength={20}
        />
        <TextField
          name="address"
          label={localize(t('auth.contactAddress'))}
          error={localize(f.fields.address)}
          defaultValue={user.address ?? ''}
          autoComplete="street-address"
          maxLength={300}
        />
        {localize(updated && <p role="status">{localize(t('auth.profileSaved'))}</p>)}
        {localize(
          f.error && (
            <p role="alert" className="error">
              {localize(f.error)}
            </p>
          ),
        )}
        <Button type="submit" disabled={f.busy}>
          {localize(t('auth.saveChanges'))}
        </Button>
      </form>
    </section>
  )
}
