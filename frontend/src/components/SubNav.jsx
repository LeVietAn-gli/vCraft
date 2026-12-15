import { useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { t, useLanguage } from '../i18n/index.js'
import styles from './SubNav.module.css'

const containsPath = (pathname, path, end) =>
  pathname === path || (!end && pathname.startsWith(path + '/'))

export function SubNav({ items, labelKey }) {
  const language = useLanguage()
  const { pathname } = useLocation()
  const scroller = useRef(null)
  const list = useRef(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useLayoutEffect(() => {
    const node = scroller.current
    const links = list.current
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame
    let disposed = false
    function measure() {
      const left = node.scrollLeft > 1
      const right = node.scrollLeft + node.clientWidth < node.scrollWidth - 1
      setEdges((previous) =>
        previous.left === left && previous.right === right ? previous : { left, right },
      )
    }
    function revealActive() {
      const active = links.querySelector('[aria-current="page"]')
      if (active) {
        const viewport = node.getBoundingClientRect()
        const tab = active.getBoundingClientRect()
        const inset = 24
        let offset = 0
        if (tab.left < viewport.left + inset) offset = tab.left - viewport.left - inset
        else if (tab.right > viewport.right - inset) offset = tab.right - viewport.right + inset
        // Scroll only the tab row, so changing routes never moves the page vertically.
        if (offset)
          node.scrollTo({
            left: node.scrollLeft + offset,
            behavior: reduced.matches ? 'instant' : 'smooth',
          })
      }
      measure()
    }
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(revealActive)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(node)
    observer.observe(links)
    node.addEventListener('scroll', measure, { passive: true })
    document.fonts?.ready.then(() => {
      if (!disposed && node.isConnected) schedule()
    })
    schedule()
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      node.removeEventListener('scroll', measure)
    }
  }, [pathname, language])

  return (
    <nav
      className={styles.frame}
      aria-label={t(labelKey)}
      data-subnav
      data-left={edges.left}
      data-right={edges.right}
    >
      <div className={styles.scroller} ref={scroller}>
        <div className={styles.list} ref={list}>
          {items.map(({ to, labelKey: key, icon, end = false, aliases = [] }) => {
            const target = aliases.find((path) => containsPath(pathname, path, end)) ?? to
            return (
              <NavLink
                key={to}
                to={target}
                end={end && pathname !== target + '/'}
                className={styles.link}
              >
                {icon && (
                  <span className={styles.icon} aria-hidden="true">
                    {icon}
                  </span>
                )}
                <span>{t(key)}</span>
              </NavLink>
            )
          })}
        </div>
      </div>
    </nav>
  )
}
