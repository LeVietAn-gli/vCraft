import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Điều hướng danh sách theo dữ liệu phân trang từ API.
// Ai gọi file này: Catalog công khai và trang quản lý sản phẩm.
import { Button } from './UI.jsx'

// Nếu số trang vượt quá kết quả, đưa người dùng về một trang còn dữ liệu.
export function Pagination({ meta, toPage }) {
  useLanguage()
  if (!meta || (meta.totalPages <= 1 && meta.page === 1)) return null
  if (meta.page > meta.totalPages) {
    const target = Math.max(meta.totalPages, 1)
    return (
      <nav className="actions" aria-label={t('common.pagination')}>
        <Button variant="secondary" to={toPage(target)}>
          {localize(target === 1 ? t('common.firstPage') : t('common.lastPage'))}
        </Button>
      </nav>
    )
  }
  return (
    <nav className="actions" aria-label={t('common.pagination')}>
      {localize(
        meta.page > 1 && (
          <Button variant="secondary" to={toPage(meta.page - 1)}>
            {' '}
            {t('common.previousPage')}{' '}
          </Button>
        ),
      )}
      <span>
        {' '}
        {t('common.page')} {localize(meta.page)}
        {localize(meta.totalPages > 0 ? ' / ' + meta.totalPages : '')}
      </span>
      {localize(
        meta.page < meta.totalPages && (
          <Button variant="secondary" to={toPage(meta.page + 1)}>
            {' '}
            {t('common.nextPage')}{' '}
          </Button>
        ),
      )}
    </nav>
  )
}
