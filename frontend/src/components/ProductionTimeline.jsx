import { t, localize, useLanguage, locale } from '../i18n/index.js'
// File này làm gì: Hiển thị nhật ký lô theo thứ tự cùng ảnh và ngày ghi nhận.
// Ai gọi file này: Trang truy xuất công khai và màn theo dõi lô của nghệ nhân.
import { Gallery } from './UI.jsx'
import styles from './ProductionTimeline.module.css'

const dateFormat = () =>
  new Intl.DateTimeFormat(locale(), {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  })

// Ngày thiếu được hiển thị rõ để người xem không hiểu nhầm là ngày tạo bản ghi.
function MilestoneTime({ value }) {
  useLanguage()
  if (!value) return <span>{t('products.timeNotRecorded')}</span>
  return <time dateTime={value}>{localize(dateFormat().format(new Date(value)))}</time>
}

// Sắp theo orderIndex vì thứ tự diễn tiến có thể khác thứ tự theo ngày.
export function ProductionTimeline({ milestones = [] }) {
  useLanguage()
  const ordered = [...milestones].sort((a, b) => a.orderIndex - b.orderIndex)
  if (!ordered.length) return <p>{t('products.noJournalMilestonesYet')}</p>
  return (
    <ol className={styles.timeline}>
      {localize(
        ordered.map((entry) => (
          <li key={entry.id ?? entry.orderIndex} className={styles.entry}>
            <p className="muted">
              <MilestoneTime value={entry.occurredAt} />
            </p>
            <h3>{localize(entry.title)}</h3>
            <p>{localize(entry.description || t('products.noDescriptionYet'))}</p>
            {localize(
              entry.images.length ? (
                <Gallery images={entry.images} />
              ) : (
                <p className="muted">{t('products.noPhotosYet')}</p>
              ),
            )}
          </li>
        )),
      )}
    </ol>
  )
}
