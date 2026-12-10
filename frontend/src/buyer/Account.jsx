import { createContext, useContext, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { adminPath } from '../pages/AdminArea.jsx'
import { PasswordField } from './PasswordField.jsx'

const Account = createContext(null)
export const useAccount = () => useContext(Account)

export function AccountProvider({ children }) {
  const state = useResource('/auth/me')
  const { reload } = state
  useEffect(() => {
    const expired = () => reload()
    window.addEventListener('vcraft-session-expired', expired)
    return () => window.removeEventListener('vcraft-session-expired', expired)
  }, [reload])
  return <Account.Provider value={{ user: state.data, state, reload }}>{children}</Account.Provider>
}

export function BuyerArea() {
  const { state, user } = useAccount()
  const location = useLocation()
  const next = location.pathname + location.search + location.hash
  if (state.error?.status === 401)
    return <Navigate replace to={'/dang-nhap?' + new URLSearchParams({ next })} />
  return (
    <div className="container section stack">
      <Resource state={state}>
        {() =>
          user.role === 'BUYER' ? (
            <>
              <nav className="buyerNav actions" aria-label="Khu vực người mua">
                <NavLink to="/buyer" end>
                  Tổng quan
                </NavLink>
                <NavLink to="/buyer/rfqs">Yêu cầu báo giá</NavLink>
                <NavLink to="/buyer/orders">Đơn hàng</NavLink>
                <NavLink to="/buyer/notifications">Thông báo</NavLink>
                <NavLink to="/buyer/profile">Hồ sơ cá nhân</NavLink>
              </nav>
              <Outlet />
            </>
          ) : (
            <section>
              <h1>Khu vực người mua</h1>
              <p>Vui lòng đăng nhập bằng tài khoản Buyer.</p>
              <Link to={'/dang-nhap?' + new URLSearchParams({ next })}>Đổi tài khoản</Link>
            </section>
          )
        }
      </Resource>
    </div>
  )
}

export function RoleArea({ role, title }) {
  const { state, user } = useAccount()
  const { pathname, search, hash } = useLocation()
  const login = '/dang-nhap?' + new URLSearchParams({ next: pathname + search + hash })
  if (state.error?.status === 401) return <Navigate replace to={login} />
  return (
    <div className="container section stack">
      <Resource state={state}>
        {() =>
          user.role === role ? (
            <Outlet />
          ) : (
            <section>
              <h1>{title}</h1>
              <p>Tài khoản hiện tại không có quyền truy cập khu vực này.</p>
              <Link to={login}>Đổi tài khoản</Link>
            </section>
          )
        }
      </Resource>
    </div>
  )
}

export function AccountMenu() {
  const { user, reload } = useAccount()
  const [error, setError] = useState('')
  const navigate = useNavigate()
  async function logout() {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
      setError('')
      reload()
      navigate('/')
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <>
      {user?.role === 'ARTISAN' && (
        <>
          <Link to="/nghe-nhan">Khu vực nghệ nhân</Link>
          <Link to="/nghe-nhan/san-pham">Quản lý sản phẩm</Link>
          <Link to="/nghe-nhan/lo-san-xuat">Lô sản xuất</Link>
          <Link to="/nghe-nhan/nhiem-vu">Nhiệm vụ</Link>
        </>
      )}
      {user?.role === 'ADMIN' && <Link to={adminPath}>Khu vực quản trị</Link>}
      {user?.role === 'BUYER' && (
        <>
          <Link to="/buyer/rfqs">Yêu cầu báo giá</Link>
          <Link to="/buyer/orders">Đơn hàng</Link>
        </>
      )}
      {user ? (
        <Button variant="secondary" onClick={logout}>
          Đăng xuất
        </Button>
      ) : (
        <Link to="/dang-nhap">Đăng nhập</Link>
      )}
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </>
  )
}

export function AccountForm({ register = false, demo = false }) {
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const [busy, setBusy] = useState(false)
  const { reload } = useAccount()
  const navigate = useNavigate()
  const { search, state } = useLocation()
  const [registeredEmail, setRegisteredEmail] = useState('')
  const [registrationRole, setRegistrationRole] = useState('BUYER')
  const next = new URLSearchParams(search).get('next')
  const destinations = { BUYER: '/buyer', ARTISAN: '/nghe-nhan', ADMIN: adminPath }
  if (next?.startsWith('/')) {
    try {
      const url = new URL(next, window.location.origin)
      if (url.origin === window.location.origin) {
        const roots = { BUYER: '/buyer', ARTISAN: '/nghe-nhan', ADMIN: adminPath }
        for (const [role, root] of Object.entries(roots)) {
          if (url.pathname === root || url.pathname.startsWith(root + '/'))
            destinations[role] = url.pathname + url.search + url.hash
        }
      }
    } catch {
      // Keep the default landing page for each role.
    }
  }
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const body = Object.fromEntries(new FormData(form))
    if (register && body.password !== body.confirmPassword) {
      setFields({ confirmPassword: 'Hai mật khẩu chưa khớp.' })
      setError('Kiểm tra lại trường được đánh dấu.')
      form.elements.confirmPassword.focus()
      return
    }
    delete body.confirmPassword
    if (!body.phone) delete body.phone
    setFields({})
    setBusy(true)
    setError('')
    try {
      if (register) {
        await apiFetch('/auth/register', { method: 'POST', body })
        setRegisteredEmail(body.email)
        return
      }
      const { data } = await apiFetch(demo ? '/demo/session' : '/auth/login', {
        method: 'POST',
        body: { email: body.email, password: body.password },
      })
      reload()
      navigate(destinations[data.role] ?? '/', { replace: true })
    } catch (e) {
      const messages = Object.fromEntries(
        (e.details ?? []).map(({ field, message }) => [field, message]),
      )
      if (e.code === 'EMAIL_TAKEN') messages.email = e.message
      setFields(messages)
      const first = Array.from(form.elements).find((input) => messages[input.name])
      first?.focus()
      setError(first ? 'Kiểm tra lại trường được đánh dấu.' : e.message)
    } finally {
      setBusy(false)
    }
  }
  if (register && registeredEmail) {
    return (
      <section className="container section stack">
        <h1>Đăng ký thành công</h1>
        <p role="status">
          {registrationRole === 'ARTISAN'
            ? 'Hồ sơ xưởng đang chờ Admin duyệt. Bạn có thể đăng nhập để bổ sung hồ sơ.'
            : 'Tài khoản Người mua đã sẵn sàng.'}
        </p>
        <Link
          to={
            '/dang-nhap' + (registrationRole === 'ARTISAN' ? '?next=%2Fnghe-nhan%2Fho-so' : search)
          }
          state={{ registeredEmail }}
        >
          Đăng nhập
        </Link>
      </section>
    )
  }
  return (
    <div className="container narrow section stack">
      <h1>{register ? 'Tạo tài khoản' : demo ? 'Đăng nhập tài khoản mẫu' : 'Đăng nhập'}</h1>
      {!register && state?.registeredEmail && (
        <p role="status">Tài khoản đã được tạo. Vui lòng đăng nhập để tiếp tục.</p>
      )}
      {state?.notice && <p role="status">{state.notice}</p>}
      <form onSubmit={submit} className="panel stack">
        {register && (
          <>
            <Field label="Loại tài khoản" error={fields.role}>
              {(props) => (
                <select
                  {...props}
                  name="role"
                  value={registrationRole}
                  onChange={(event) => setRegistrationRole(event.target.value)}
                  disabled={busy}
                >
                  <option value="BUYER">Người mua</option>
                  <option value="ARTISAN">Nghệ nhân</option>
                </select>
              )}
            </Field>
            <Field label="Họ và tên" error={fields.fullName}>
              {(props) => (
                <input
                  {...props}
                  name="fullName"
                  autoComplete="name"
                  minLength={2}
                  maxLength={120}
                  required
                />
              )}
            </Field>
            <Field label="Số điện thoại" error={fields.phone}>
              {(props) => (
                <input
                  {...props}
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  minLength={8}
                  maxLength={20}
                />
              )}
            </Field>
            {registrationRole === 'ARTISAN' && (
              <>
                <Field label="Tên xưởng" error={fields.workshopName}>
                  {(props) => <input {...props} name="workshopName" maxLength={255} required />}
                </Field>
                <Field label="Địa chỉ xưởng" error={fields.workshopAddress}>
                  {(props) => <input {...props} name="workshopAddress" maxLength={300} required />}
                </Field>
              </>
            )}
          </>
        )}
        <Field label="Email" error={fields.email}>
          {(props) => (
            <input
              {...props}
              name="email"
              type="email"
              autoComplete="username"
              defaultValue={state?.registeredEmail ?? ''}
              required
            />
          )}
        </Field>
        <PasswordField
          label="Mật khẩu"
          error={fields.password}
          name="password"
          minLength={register ? 12 : 1}
          maxLength={register ? 72 : 128}
          autoComplete={register ? 'new-password' : 'current-password'}
        />
        {register && (
          <PasswordField
            label="Xác nhận mật khẩu"
            error={fields.confirmPassword}
            name="confirmPassword"
            minLength={12}
            maxLength={72}
            autoComplete="new-password"
          />
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div>
          <Button disabled={busy} type="submit">
            {register ? 'Đăng ký' : 'Đăng nhập'}
          </Button>
        </div>
      </form>
      <div className="actions">
        {(register || demo) && <Link to={'/dang-nhap' + search}>Đăng nhập</Link>}
        {!register && <Link to={'/dang-ky' + search}>Tạo tài khoản</Link>}
        {!demo && import.meta.env.DEV && (
          <Link to={'/dang-nhap/demo' + search}>Tài khoản demo của nhóm</Link>
        )}
      </div>
    </div>
  )
}
