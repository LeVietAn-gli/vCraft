import linkStyles from './Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import styles from './UI.module.css'

export function Button({ to, variant = 'primary', children, ...props }) {
  useLanguage()
  const className = [styles.button, styles[variant]].filter(Boolean).join(' ')
  return to ? (
    <Link to={to} className={className} {...props}>
      {localize(children)}
    </Link>
  ) : (
    <button type="button" className={className} {...props}>
      {localize(children)}
    </button>
  )
}

export function Field({ label, error, children }) {
  useLanguage()
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{localize(label)}</label>
      {localize(
        children({
          id,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? id + '-error' : undefined,
        }),
      )}
      {localize(
        error && (
          <p className="error" id={id + '-error'} role="alert">
            {localize(error)}
          </p>
        ),
      )}
    </div>
  )
}

export function Resource({ state, children }) {
  useLanguage()
  if (state.error)
    return (
      <div className="panel" role="alert">
        <p className="error">{localize(state.error.message)}</p>
        {localize(
          state.error.status === 401 ? (
            <Button to="/dang-nhap">{t('auth.signIn')}</Button>
          ) : (
            <Button variant="secondary" onClick={state.reload}>
              {' '}
              {t('auth.retry')}{' '}
            </Button>
          ),
        )}
      </div>
    )
  if (state.data === undefined) return <p role="status">{t('common.loadingContent')}</p>
  return children(state.data)
}

export function Picture({ src, alt = '', ...props }) {
  useLanguage()
  const [failed, setFailed] = useState(null)
  return src && failed !== src ? (
    <img src={src} alt={localize(alt)} {...props} onError={() => setFailed(src)} />
  ) : (
    <div className={styles.placeholder}>
      <img src="/brand/logo.svg" alt="" width="116" height="32" />
      <span>{localize(alt || t('common.noImageYet'))}</span>
    </div>
  )
}

export function Dialog({ title, children, close }) {
  useLanguage()
  const ref = useRef(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      trigger?.focus()
    }
  }, [])
  return (
    <dialog className={styles.dialog} ref={ref} aria-labelledby={heading} onCancel={close}>
      <div className="actions">
        <h2 id={heading}>{localize(title)}</h2>
        <Button variant="secondary" onClick={close}>
          {' '}
          {t('common.close')}{' '}
        </Button>
      </div>
      {localize(children)}
    </dialog>
  )
}

export function Gallery({ images }) {
  useLanguage()
  const [selected, setSelected] = useState(null)
  return (
    <>
      <div className={styles.gallery}>
        {localize(
          images.map((image) => (
            <figure key={image.id ?? image.imageUrl}>
              <button
                className={styles.photoButton}
                type="button"
                aria-label={localize(
                  t('common.openImage') + (image.altText || t('common.potteryWorkshop')),
                )}
                onClick={() => setSelected(image)}
              >
                <Picture
                  src={image.thumbUrl}
                  alt={localize(image.altText)}
                  loading="lazy"
                  width="400"
                  height="300"
                />
              </button>
              {localize(image.altText && <figcaption>{localize(image.altText)}</figcaption>)}
            </figure>
          )),
        )}
      </div>
      {localize(
        selected && (
          <Dialog
            title={localize(selected.altText || t('common.exhibitionPhoto'))}
            close={() => setSelected(null)}
          >
            <Picture src={selected.imageUrl} alt={localize(selected.altText)} />
          </Dialog>
        ),
      )}
    </>
  )
}

export function CardGrid({ entries, type }) {
  useLanguage()
  if (!entries.length) return <p className="muted">{t('common.noPublicContentYet')}</p>
  return (
    <div className={styles.grid}>
      {localize(
        entries.map((entry) => (
          <article key={entry.slug} className={styles.card}>
            <Picture
              src={entry.thumbUrl ?? entry.images?.[0]?.thumbUrl}
              alt={localize(entry.images?.[0]?.altText || entry.name)}
              loading="lazy"
              width="400"
              height="500"
            />
            <h3>
              {localize(
                type === 'workshop' ? (
                  <Link className={linkStyles.title} to={'/xuong/' + entry.slug}>
                    {localize(entry.name)}
                  </Link>
                ) : type === 'product' ? (
                  <Link className={linkStyles.title} to={'/san-pham/' + entry.slug}>
                    {localize(entry.name)}
                  </Link>
                ) : (
                  entry.name
                ),
              )}
            </h3>
            {localize(entry.address && <p className="muted">{localize(entry.address)}</p>)}
            {localize(entry.workshop && <p className="muted">{localize(entry.workshop.name)}</p>)}
            {localize(
              type === 'product' && (
                <p>
                  {localize(
                    entry.price == null
                      ? t('common.contactForAQuote')
                      : new Intl.NumberFormat(locale(), {
                          style: 'currency',
                          currency: 'VND',
                          maximumFractionDigits: 2,
                        }).format(entry.price),
                  )}
                </p>
              ),
            )}
            {localize(
              type === 'product' && (
                <Button
                  to={'/san-pham/' + entry.slug}
                  variant="secondary"
                  aria-label={localize(t('common.viewDetails') + entry.name)}
                >
                  {' '}
                  {t('common.viewDetails2')}{' '}
                </Button>
              ),
            )}
          </article>
        )),
      )}
    </div>
  )
}
