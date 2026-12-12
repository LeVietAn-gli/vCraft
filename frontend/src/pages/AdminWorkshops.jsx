import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage } from '../i18n/index.js'
import { useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { date, instant } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Dialog, Field, Gallery, Resource } from '../components/UI.jsx'
import { CoordinateMap, coordinates } from '../components/WorkshopMap.jsx'
import { adminWorkshopPath } from './AdminArea.jsx'
import { week } from './WorkshopEditor.jsx'

const workshopStates = {
  PENDING: t('craftVillage.pendingApproval'),
  APPROVED: t('craftVillage.approved'),
  REJECTED: t('quotes.rejected'),
}

function StatusBadge({ status }) {
  useLanguage()
  return <span className="buyerBadge">{localize(workshopStates[status] ?? status)}</span>
}

function Review({ workshop }) {
  useLanguage()
  return (
    <>
      <p>
        {t('craftVillage.submittedAt')} {localize(instant(workshop.createdAt))}
      </p>
      {localize(
        workshop.reviewedAt && (
          <p>
            {localize(workshopStates[workshop.status])} {t('craftVillage.at')}{' '}
            {localize(instant(workshop.reviewedAt))}
            {localize(workshop.reviewedBy && t('craftVillage.by') + workshop.reviewedBy.fullName)}
          </p>
        ),
      )}
      {localize(
        workshop.rejectionReason && (
          <p>
            {t('craftVillage.rejectionReason')} {localize(workshop.rejectionReason)}
          </p>
        ),
      )}
    </>
  )
}

const decisions = {
  approve: {
    title: t('craftVillage.approveWorkshopProfile'),
    confirm: t('craftVillage.confirmApproval'),
    done: t('craftVillage.profileApprovedTheWorkshopIsNowPublicAndCan'),
  },
  reject: {
    title: t('craftVillage.rejectWorkshopProfile'),
    confirm: t('quotes.confirmRejection'),
    done: t('craftVillage.profileRejectedTheArtisanWillSeeTheReasonOn'),
  },
}

function Decision({ workshop, onDone }) {
  useLanguage()
  const [action, setAction] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reasonError, setReasonError] = useState('')
  const reasonInput = useRef(null)
  function open(next) {
    setError('')
    setReasonError('')
    setAction(next)
  }
  async function decide() {
    if (action === 'reject' && !reason.trim()) {
      setReasonError(t('craftVillage.enterARejectionReason'))
      reasonInput.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    setReasonError('')
    try {
      await apiFetch('/admin/workshops/' + workshop.id + '/' + action, {
        method: 'POST',
        body: action === 'reject' ? { reason } : undefined,
      })
      setAction('')
      onDone(decisions[action].done)
    } catch (e) {
      if (e.status === 409) {
        setAction('')
        onDone(t('craftVillage.thisProfileHasAlreadyBeenProcessedTheLatestStatus'))
        return
      }
      const field = e.details?.find((detail) => detail.field === 'reason')
      if (field) setReasonError(field.message)
      else setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="actions">
        <Button onClick={() => open('approve')}>{t('craftVillage.approve')}</Button>
        <Button variant="secondary" onClick={() => open('reject')}>
          {' '}
          {t('quotes.reject')}{' '}
        </Button>
      </div>
      {localize(
        action && (
          <Dialog
            title={localize(decisions[action].title)}
            close={(event) => {
              if (busy) event.preventDefault()
              else setAction('')
            }}
          >
            {localize(
              action === 'approve' ? (
                <p>
                  <strong>{localize(workshop.name)}</strong>{' '}
                  {t('craftVillage.willBePublicAndAbleToPublishProductsAnd')}{' '}
                </p>
              ) : (
                <Field
                  label={t('craftVillage.rejectionReasonRequired')}
                  error={localize(reasonError)}
                >
                  {(props) => (
                    <textarea
                      {...props}
                      ref={reasonInput}
                      required
                      maxLength={2000}
                      rows={4}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  )}
                </Field>
              ),
            )}
            {localize(
              error && (
                <p role="alert" className="error">
                  {localize(error)}
                </p>
              ),
            )}
            <div>
              <Button disabled={busy} onClick={decide}>
                {localize(busy ? t('craftVillage.sending') : decisions[action].confirm)}
              </Button>
            </div>
          </Dialog>
        ),
      )}
    </>
  )
}

export function AdminWorkshopList() {
  useLanguage()
  const [params] = useSearchParams()
  const status = params.get('status') ?? 'PENDING'
  const state = useResource('/admin/workshops?' + params)
  return (
    <FilteredPage>
      <h1>{t('craftVillage.reviewWorkshopProfiles')}</h1>
      <FilterBar as="nav" aria-label={t('craftVillage.filterProfileStatus')}>
        {localize(
          Object.entries(workshopStates).map(([value, label]) => (
            <Button
              key={value}
              variant="secondary"
              to={adminWorkshopPath + '?status=' + value}
              aria-current={status === value ? 'page' : undefined}
            >
              {localize(label)}
            </Button>
          )),
        )}
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(!rows.length && <p>{t('craftVillage.noProfilesHaveThisStatus')}</p>)}
              {localize(
                rows.map((row) => (
                  <article className="panel buyerCard" key={row.id}>
                    <p>
                      <StatusBadge status={row.status} />
                    </p>
                    <h2>
                      <Link className={linkStyles.title} to={adminWorkshopPath + '/' + row.id}>
                        {localize(row.name)}
                      </Link>
                    </h2>
                    <p>
                      {localize(row.owner.fullName)} · {localize(row.address)}
                    </p>
                    <p className="muted">
                      {localize(
                        row.categories.map((category) => category.name).join(', ') ||
                          t('craftVillage.noCategorySelected'),
                      )}
                      {localize(' ')}· {localize(row._count.images)} {t('craftVillage.photos')}{' '}
                      {localize(row._count.certificates)} {t('craftVillage.certificates')}{' '}
                    </p>
                    <Review workshop={row} />
                  </article>
                )),
              )}
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return adminWorkshopPath + '?' + next
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}

export function AdminWorkshopDetail() {
  useLanguage()
  const { id } = useParams()
  const state = useResource('/admin/workshops/' + encodeURIComponent(id))
  const [notice, setNotice] = useState('')
  const { reload } = state
  return (
    <Resource state={state}>
      {(data) => (
        <article className="stack">
          <p>
            <Link className={linkStyles.back} to={adminWorkshopPath + '?status=' + data.status}>
              {t('craftVillage.profileList')}
            </Link>
          </p>
          <header className="stack">
            <h1>{localize(data.name)}</h1>
            <div className="panel">
              <p>
                <StatusBadge status={data.status} />
              </p>
              <Review workshop={data} />
              {localize(
                data.status === 'PENDING' && (
                  <Decision
                    workshop={data}
                    onDone={(message) => {
                      setNotice(message)
                      reload()
                    }}
                  />
                ),
              )}
            </div>
            {localize(
              notice && (
                <p role="status" className="panel">
                  {localize(notice)}
                </p>
              ),
            )}
          </header>
          <section>
            <h2>{t('craftVillage.workshopOwner')}</h2>
            <p>{localize(data.owner.fullName)}</p>
            <p>
              <a className={linkStyles.contact} href={'mailto:' + data.owner.email}>
                {localize(data.owner.email)}
              </a>
              {localize(
                data.owner.phone && (
                  <>
                    {localize(' · ')}
                    <a className={linkStyles.contact} href={'tel:' + data.owner.phone}>
                      {localize(data.owner.phone)}
                    </a>
                  </>
                ),
              )}
            </p>
          </section>
          <section>
            <h2>{t('craftVillage.about')}</h2>
            <p>
              {localize(data.description || t('craftVillage.theWorkshopHasNotAddedAnIntroduction'))}
            </p>
            <p className="muted">
              {' '}
              {t('craftVillage.category')}{' '}
              {localize(
                data.categories.map((category) => category.name).join(', ') ||
                  t('craftVillage.notSelected'),
              )}
              {localize(' ')}·{' '}
              {localize(
                data.acceptsOrders
                  ? t('craftVillage.acceptingWholesaleOrders')
                  : t('craftVillage.wholesaleOrdersPaused'),
              )}
            </p>
          </section>
          <section>
            <h2>{t('craftVillage.familyStory')}</h2>
            <p>
              {localize(data.history || t('craftVillage.theWorkshopHasNotAddedItsFamilyHistory'))}
            </p>
          </section>
          <section>
            <h2>{t('craftVillage.workshopPhotos')}</h2>
            {localize(
              data.images.length ? (
                <Gallery images={data.images} />
              ) : (
                <p>{t('craftVillage.noWorkshopPhotosUploadedYet')}</p>
              ),
            )}
          </section>
          <section>
            <h2>{t('craftVillage.certificates2')}</h2>
            {localize(
              data.certificates.length ? (
                <ul>
                  {localize(
                    data.certificates.map((entry) => (
                      <li key={entry.id}>
                        <a
                          className={linkStyles.document}
                          href={entry.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {localize(entry.title)} · {localize(entry.issuer)}
                        </a>
                        {localize(
                          entry.issuedAt && t('craftVillage.issuedOn') + date(entry.issuedAt),
                        )}
                      </li>
                    )),
                  )}
                </ul>
              ) : (
                <p>{t('craftVillage.noCertificatesUploadedYet')}</p>
              ),
            )}
          </section>
          <section className="stack">
            <h2>{t('craftVillage.location')}</h2>
            <p>{localize(data.address)}</p>
            {localize(
              coordinates(data.latitude, data.longitude) ? (
                <CoordinateMap latitude={data.latitude} longitude={data.longitude} disabled />
              ) : (
                <p>{t('craftVillage.theWorkshopHasNotSelectedMapCoordinates')}</p>
              ),
            )}
          </section>
          <section>
            <h2>{t('craftVillage.visitingHours')}</h2>
            {localize(
              data.isOpenForVisit ? (
                <ul>
                  {localize(
                    week.flatMap(([key, title]) =>
                      (data.openingHours[key] ?? []).map(([start, end]) => (
                        <li key={key + start}>
                          {localize(title)} · {localize(start)}–{localize(end)}
                        </li>
                      )),
                    ),
                  )}
                </ul>
              ) : (
                <p>{t('craftVillage.theWorkshopIsNotReceivingVisitorsYet')}</p>
              ),
            )}
          </section>
        </article>
      )}
    </Resource>
  )
}
