import { Link, NavLink, Outlet } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Resource } from '../components/UI.jsx'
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

// Mỗi chỉ số dẫn tới đúng danh sách đã lọc, nên số trên thẻ khớp với số dòng ở đó.
const stats = [
  ['pendingWorkshops', 'Xưởng chờ duyệt', adminWorkshopPath + '?status=PENDING'],
  ['activeRfqs', 'RFQ đang xử lý', adminRfqPath + '?status=ACTIVE'],
  ['ordersInProduction', 'Đơn đang sản xuất', adminOrderPath + '?status=IN_PRODUCTION'],
]

export function AdminHome() {
  const state = useResource('/admin/dashboard')
  return (
    <>
      <h1>Ban quản lý làng nghề</h1>
      <Resource state={state}>
        {(data) => (
          <ul className={styles.stats} aria-label="Số liệu tổng quan">
            {stats.map(([key, title, path]) => (
              <li key={key}>
                <Link className={styles.stat} to={path}>
                  <span className={styles.value}>{data[key].toLocaleString('vi-VN')}</span>
                  <span className={styles.label}>{title}</span>
                  <span className="muted">{data[key] ? 'Xem danh sách' : 'Không có việc chờ'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Resource>
      <h2>Công việc</h2>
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
