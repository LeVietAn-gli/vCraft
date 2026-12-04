import { Link } from 'react-router-dom'

export const artisanPath = '/nghe-nhan'
export const invitationPath = artisanPath + '/loi-moi'
export const taskPath = artisanPath + '/nhiem-vu'

export function ArtisanHome() {
  return (
    <>
      <h1>Khu vực nghệ nhân</h1>
      <nav className="stack" aria-label="Công việc của nghệ nhân">
        {[
          ['ho-so', 'Hồ sơ xưởng'],
          ['san-pham', 'Quản lý sản phẩm'],
          ['lo-san-xuat', 'Lô sản xuất và mã QR'],
          ['anh-nhat-ky', 'Ảnh nhật ký'],
          ['loi-moi', 'Lời mời báo giá'],
          ['nhan-rfq', 'Cấu hình nhận báo giá'],
          ['nhiem-vu', 'Nhiệm vụ sản xuất'],
        ].map(([path, title]) => (
          <Link key={path} className="panel" to={artisanPath + '/' + path}>
            {title}
          </Link>
        ))}
      </nav>
    </>
  )
}
