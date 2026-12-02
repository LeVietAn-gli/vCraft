import { Link, NavLink, Outlet } from 'react-router-dom'
import styles from './AdminArea.module.css'

export const adminPath = '/admin'
export const adminWorkshopPath = adminPath + '/duyet-xuong'
export const adminRfqPath = adminPath + '/yeu-cau'
export const adminOrderPath = adminPath + '/don-hang'
export const adminNewsPath = adminPath + '/tin-cong-dong'

const sections = [
  [adminPath, 'Tổng quan'],
  [adminWorkshopPath, 'Duyệt xưởng'],
  [adminRfqPath, 'Yêu cầu và chia đơn'],
  [adminOrderPath, 'Đơn toàn làng'],
  [adminNewsPath, 'Tin cộng đồng'],
]

export function AdminLayout() {
  return (
    <>
      <nav className={styles.menu} aria-label="Khu vực quản trị">
        {sections.map(([path, title]) => (
          <NavLink key={path} to={path} end={path === adminPath} className={styles.link}>
            {title}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  )
}

export function AdminHome() {
  return (
    <>
      <h1>Ban quản lý làng nghề</h1>
      <nav className="stack" aria-label="Công việc của Ban quản lý">
        {sections.slice(1).map(([path, title]) => (
          <Link key={path} className="panel" to={path}>
            {title}
          </Link>
        ))}
      </nav>
    </>
  )
}

export function AdminPending({ title }) {
  return (
    <section className="stack">
      <h1>{title}</h1>
      <p className="muted">Chức năng này đang được xây dựng.</p>
    </section>
  )
}
