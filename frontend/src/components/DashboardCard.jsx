import { useId } from 'react'
import { Link } from 'react-router-dom'
import { CeramicPattern, PotteryIcon } from './PotteryIcon.jsx'
import styles from './DashboardCard.module.css'

export function DashboardCard({ icon, image, title, description, to, tone = 'blue' }) {
  return (
    <Link to={to} className={styles.card} data-tone={tone}>
      <div className={styles.visual}>
        {image && <img src={image} alt="" loading="lazy" />}
        <PotteryIcon variant={icon} className={styles.icon} />
        <span className={styles.cornerMark} aria-hidden="true" />
      </div>
      <div className={styles.body}>
        <h2>{title}</h2>
        <p title={description}>{description}</p>
        <span className={styles.arrow} aria-hidden="true">
          →
        </span>
      </div>
    </Link>
  )
}

export function DashboardGrid({ items, label }) {
  return (
    <nav className={styles.grid} aria-label={label}>
      {items.map((item) => (
        <DashboardCard key={item.to} {...item} />
      ))}
    </nav>
  )
}

export function DashboardPage({ title, label, items, children }) {
  const heading = useId()
  return (
    <section className={styles.page} aria-labelledby={heading}>
      <CeramicPattern watermark className={styles.watermark} />
      <div className={styles.heading}>
        <h1 id={heading}>{title}</h1>
        <CeramicPattern className={styles.wave} />
      </div>
      {children}
      <DashboardGrid label={label} items={items} />
    </section>
  )
}
