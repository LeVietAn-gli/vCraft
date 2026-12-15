import { t, localize, useLanguage } from '../i18n/index.js'
import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { Button, Field } from '../components/UI.jsx'
import { useAccount } from './Account.jsx'
import { PasswordField } from './PasswordField.jsx'
import { useRfqErrors } from './RfqFormFields.jsx'

function ProfileForm({ user, onSaved }) {
  useLanguage()
  const form = useRef(null)
  const report = useRfqErrors(form)
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    report.clear()
    try {
      await apiFetch('/auth/buyer/profile', {
        method: 'PATCH',
        body: {
          fullName: fields.get('fullName').trim(),
          phone: fields.get('phone').trim() || null,
          address: fields.get('address').trim() || null,
        },
      })
      onSaved()
    } catch (error) {
      report.report(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form ref={form} className="panel stack" onSubmit={submit}>
      <h2>{t('buyerUpgrade.personalInformation')}</h2>
      <p>
        {t('buyerUpgrade.email')} {localize(user.email)}
      </p>
      <Field label={t('auth.fullName')} error={localize(report.errors.fullName)}>
        {(props) => (
          <input
            {...props}
            name="fullName"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            defaultValue={user.fullName}
          />
        )}
      </Field>
      <Field label={t('auth.phoneNumber')} error={localize(report.errors.phone)}>
        {(props) => (
          <input
            {...props}
            name="phone"
            type="tel"
            maxLength={20}
            autoComplete="tel"
            defaultValue={user.phone ?? ''}
          />
        )}
      </Field>
      <Field label={t('auth.contactAddress')} error={localize(report.errors.address)}>
        {(props) => (
          <input
            {...props}
            name="address"
            maxLength={300}
            autoComplete="street-address"
            defaultValue={user.address ?? ''}
          />
        )}
      </Field>
      {localize(
        report.message && (
          <p data-rfq-error role="alert" tabIndex={-1}>
            {localize(report.message)}
          </p>
        ),
      )}
      <div>
        <Button type="submit" disabled={busy}>
          {localize(busy ? t('common.saving') : t('craftVillage.saveProfile'))}
        </Button>
      </div>
    </form>
  )
}
function ChangePassword({ onSaved }) {
  useLanguage()
  const form = useRef(null)
  const report = useRfqErrors(form)
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const body = Object.fromEntries(new FormData(event.currentTarget))
    report.clear()
    if (body.newPassword !== body.confirmPassword) {
      report.report({
        message: t('buyerUpgrade.theNewPasswordsDoNotMatch'),
        details: [{ field: 'confirmPassword', message: t('buyerUpgrade.reEnterTheNewPassword') }],
      })
      return
    }
    setBusy(true)
    try {
      await apiFetch('/auth/buyer/password', { method: 'POST', body })
      onSaved()
    } catch (error) {
      report.report(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form ref={form} className="panel stack" onSubmit={submit}>
      <h2>{t('buyerUpgrade.changePassword')}</h2>
      <p>{t('buyerUpgrade.afterChangingYourPasswordSignInAgainOnYour')}</p>
      <PasswordField
        label={t('buyerUpgrade.currentPassword')}
        name="currentPassword"
        maxLength={128}
        autoComplete="current-password"
        error={localize(report.errors.currentPassword)}
      />
      <PasswordField
        label={t('buyerUpgrade.newPassword')}
        name="newPassword"
        minLength={12}
        maxLength={72}
        autoComplete="new-password"
        error={localize(report.errors.newPassword)}
      />
      <PasswordField
        label={t('buyerUpgrade.confirmNewPassword')}
        name="confirmPassword"
        minLength={12}
        maxLength={72}
        autoComplete="new-password"
        error={localize(report.errors.confirmPassword)}
      />
      {localize(
        report.message && (
          <p data-rfq-error role="alert" tabIndex={-1}>
            {localize(report.message)}
          </p>
        ),
      )}
      <div>
        <Button type="submit" disabled={busy}>
          {localize(busy ? t('auth.pleaseWait') : t('buyerUpgrade.changePassword'))}
        </Button>
      </div>
    </form>
  )
}
export function BuyerProfile() {
  useLanguage()
  const { user, reload } = useAccount()
  const navigate = useNavigate()
  const { state } = useLocation()
  return (
    <section className="narrow stack">
      <h1>{t('buyerUpgrade.personalProfile')}</h1>
      {localize(state?.notice && <p role="status">{localize(state.notice)}</p>)}
      <ProfileForm
        user={user}
        onSaved={() => {
          navigate('/buyer/profile', {
            replace: true,
            state: { notice: t('buyerUpgrade.profileUpdated') },
          })
          reload()
        }}
      />
      {localize(
        !user.email.endsWith('@vcraft.local') && (
          <ChangePassword
            onSaved={() => {
              navigate('/dang-nhap?next=%2Fbuyer%2Fprofile', {
                replace: true,
                state: { notice: t('buyerUpgrade.passwordChangedPleaseSignInAgain') },
              })
              reload()
            }}
          />
        ),
      )}
    </section>
  )
}
