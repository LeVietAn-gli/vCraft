import { ROUTES } from '../routing/paths.js'
import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, CircleDot, Paintbrush, Check } from 'lucide-react'
import { t, localize, locale, useLanguage } from '../i18n/index.js'
import { Button } from './UI.jsx'
import { CeramicPattern } from './PotteryIcon.jsx'
import { MilestoneArtwork } from './MilestoneArtwork.jsx'
import {
  groupJournalItems,
  journalTimestamp,
  matchesJournalSearch,
  photoCount,
  stageAppearance,
  stageKey,
} from './journal.js'
import styles from './MilestoneJournal.module.css'

const icons = { forming: CircleDot, painting: Paintbrush, inspection: Check, other: Camera }
const base = ROUTES.artisan.journal

function MilestoneCard({ item }) {
  const [failed, setFailed] = useState(null)
  const kind = stageAppearance(item)
  const Icon = icons[kind]
  const title = localize(item.title) || t('journal.untitledStage')
  const batch = localize(item.batch?.name) || t('journal.unknownBatch')
  const photo = item.latestImage ?? item.images?.[0]
  const src = photo?.thumbUrl || photo?.imageUrl
  const count = photoCount(item)
  const updated = journalTimestamp(item)
  return (
    <Link to={base + '/' + encodeURIComponent(item.id)} className={styles.card} data-stage={kind}>
      <div className={styles.media}>
        {src && failed !== src ? (
          <img
            src={src}
            alt={localize(photo.altText) || t('journal.photoAlt', { stage: title, batch })}
            width="600"
            height="450"
            loading="lazy"
            onError={() => setFailed(src)}
          />
        ) : (
          <MilestoneArtwork kind={kind} className={styles.artwork} />
        )}
        <span className={styles.stageBadge}>
          <Icon size={15} aria-hidden="true" />
          {title}
        </span>
        {count !== null && (
          <span className={styles.countBadge}>
            <Camera size={15} aria-hidden="true" />
            {t(count === 1 ? 'journal.photoCountOne' : 'journal.photoCountOther', {
              count: new Intl.NumberFormat(locale()).format(count),
            })}
          </span>
        )}
      </div>
      <div className={styles.cardBody}>
        <h3>{title}</h3>
        <p>{batch}</p>
        {updated && (
          <time className={styles.updated} dateTime={updated.toISOString()}>
            {t('journal.updatedOn', {
              date: new Intl.DateTimeFormat(locale(), {
                timeZone: 'Asia/Ho_Chi_Minh',
                dateStyle: 'medium',
              }).format(updated),
            })}
          </time>
        )}
        <span className={styles.arrow} aria-hidden="true">
          →
        </span>
      </div>
    </Link>
  )
}

function JournalGroup({ group }) {
  const heading = useId()
  const count = group.items.length
  return (
    <section className={styles.group} aria-labelledby={heading}>
      <div className={styles.groupHeading}>
        <h2 id={heading}>{localize(group.batch?.name) || t('journal.unknownBatch')}</h2>
        <span>
          {t(count === 1 ? 'journal.stageCountOne' : 'journal.stageCountOther', {
            count: new Intl.NumberFormat(locale()).format(count),
          })}
        </span>
      </div>
      <CeramicPattern className={styles.wave} />
      <div className={styles.grid}>
        {group.items.map((item) => (
          <MilestoneCard key={item.id} item={item} />
        ))}
      </div>
    </section>
  )
}

function JournalSkeleton() {
  return (
    <div role="status" aria-live="polite" className={styles.loading}>
      <span className={styles.loadingLabel}>{t('journal.loading')}</span>
      <div className={styles.grid} aria-hidden="true">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={styles.skeleton}>
            <div className={styles.skeletonPhoto} />
            <div className={styles.skeletonLine} />
            <div className={styles.skeletonLine} />
          </div>
        ))}
      </div>
    </div>
  )
}

function JournalEmpty({ filtered, clear }) {
  return (
    <div className={styles.empty} role="status">
      <MilestoneArtwork kind="empty" className={styles.emptyArt} />
      <h2>{t(filtered ? 'journal.noResults' : 'journal.empty')}</h2>
      {filtered ? (
        <Button variant="secondary" onClick={clear}>
          {t('products.clearFilters')}
        </Button>
      ) : (
        <Button to={ROUTES.artisan.batches}>{t('auth.productionBatches')}</Button>
      )}
    </div>
  )
}

function JournalItems({ items }) {
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState('')
  const searchId = useId()
  const searchInput = useRef(null)
  const filterId = useId()
  const options = [
    ...new Map(
      items.map((item) => [stageKey(item), localize(item.title) || t('journal.untitledStage')]),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], locale()))
  const filtered = items.filter(
    (item) => (!stage || stageKey(item) === stage) && matchesJournalSearch(item, query),
  )
  const groups = groupJournalItems(filtered)
  const clear = () => {
    setQuery('')
    setStage('')
    searchInput.current?.focus()
  }
  if (!items.length) return <JournalEmpty />

  return (
    <div className={styles.list}>
      <div className={styles.filters} role="search" aria-label={t('journal.searchLabel')}>
        <label htmlFor={searchId}>
          {t('journal.searchLabel')}
          <input
            id={searchId}
            ref={searchInput}
            type="search"
            value={query}
            placeholder={t('journal.searchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label htmlFor={filterId}>
          {t('journal.stageFilter')}
          <select id={filterId} value={stage} onChange={(event) => setStage(event.target.value)}>
            <option value="">{t('journal.allStages')}</option>
            {options.map(([key, title]) => (
              <option value={key} key={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {groups.length ? (
        <>
          <p className={styles.results} role="status" aria-live="polite">
            {t(filtered.length === 1 ? 'journal.resultCountOne' : 'journal.resultCountOther', {
              count: new Intl.NumberFormat(locale()).format(filtered.length),
            })}
          </p>
          {groups.map((group) => (
            <JournalGroup key={group.key} group={group} />
          ))}
        </>
      ) : (
        <JournalEmpty filtered clear={clear} />
      )}
    </div>
  )
}

export function MilestoneJournal({ state }) {
  useLanguage()
  if (state.error)
    return (
      <div className={styles.error} role="alert">
        <h2>{t('journal.loadError')}</h2>
        <p>{localize(state.error.message)}</p>
        <div className="actions">
          <Button variant="secondary" onClick={state.reload}>
            {t('auth.retry')}
          </Button>
          {state.error.status === 401 && (
            <Button to={'/dang-nhap?' + new URLSearchParams({ next: base })}>
              {t('auth.signIn')}
            </Button>
          )}
        </div>
      </div>
    )
  if (state.data === undefined) return <JournalSkeleton />
  return <JournalItems items={state.data} />
}
