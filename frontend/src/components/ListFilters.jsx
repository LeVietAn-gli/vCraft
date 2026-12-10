import { createElement } from 'react'
import styles from './ListFilters.module.css'

export function FilteredPage({ children, className = '', ...props }) {
  return (
    <section className={[styles.page, className].filter(Boolean).join(' ')} {...props}>
      {children}
    </section>
  )
}

export function FilterBar({ as = 'div', children, className = '', ...props }) {
  return createElement(
    as,
    {
      ...props,
      'data-filter-bar': true,
      className: [styles.bar, className].filter(Boolean).join(' '),
    },
    children,
  )
}

export function FilterResults({ children }) {
  return (
    <div className={styles.results} data-filter-results>
      {children}
    </div>
  )
}
