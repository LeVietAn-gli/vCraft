import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { Button, Field } from '../components/UI.jsx'
import { useAccount } from './Account.jsx'
import { PasswordField } from './PasswordField.jsx'
import { useRfqErrors } from './RfqFormFields.jsx'

function ProfileForm({ user, onSaved }) {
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
      <h2>Thông tin cá nhân</h2>
      <p>Email: {user.email}</p>
      <Field label="Họ và tên" error={report.errors.fullName}>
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
      <Field label="Số điện thoại" error={report.errors.phone}>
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
      {report.message && (
        <p data-rfq-error role="alert" tabIndex={-1}>
          {report.message}
        </p>
      )}
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang lưu…' : 'Lưu hồ sơ'}
        </Button>
      </div>
    </form>
  )
}
function ChangePassword({ onSaved }) {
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
        message: 'Hai mật khẩu mới chưa khớp.',
        details: [{ field: 'confirmPassword', message: 'Nhập lại mật khẩu mới.' }],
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
      <h2>Đổi mật khẩu</h2>
      <p>Sau khi đổi, bạn cần đăng nhập lại trên các thiết bị đang sử dụng.</p>
      <PasswordField
        label="Mật khẩu hiện tại"
        name="currentPassword"
        maxLength={128}
        autoComplete="current-password"
        error={report.errors.currentPassword}
      />
      <PasswordField
        label="Mật khẩu mới"
        name="newPassword"
        minLength={12}
        maxLength={72}
        autoComplete="new-password"
        error={report.errors.newPassword}
      />
      <PasswordField
        label="Xác nhận mật khẩu mới"
        name="confirmPassword"
        minLength={12}
        maxLength={72}
        autoComplete="new-password"
        error={report.errors.confirmPassword}
      />
      {report.message && (
        <p data-rfq-error role="alert" tabIndex={-1}>
          {report.message}
        </p>
      )}
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Đang xử lý…' : 'Đổi mật khẩu'}
        </Button>
      </div>
    </form>
  )
}
export function BuyerProfile() {
  const { user, reload } = useAccount()
  const navigate = useNavigate()
  const { state } = useLocation()
  return (
    <section className="narrow stack">
      <h1>Hồ sơ cá nhân</h1>
      {state?.notice && <p role="status">{state.notice}</p>}
      <ProfileForm
        user={user}
        onSaved={() => {
          navigate('/buyer/profile', { replace: true, state: { notice: 'Đã cập nhật hồ sơ.' } })
          reload()
        }}
      />
      {!user.email.endsWith('@vcraft.local') && (
        <ChangePassword
          onSaved={() => {
            navigate('/dang-nhap?next=%2Fbuyer%2Fprofile', {
              replace: true,
              state: { notice: 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.' },
            })
            reload()
          }}
        />
      )}
    </section>
  )
}
