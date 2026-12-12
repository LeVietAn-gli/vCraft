import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage } from '../i18n/index.js'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Badge, currency, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { RfqImages } from '../buyer/RfqImages.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { invitationPath } from './ArtisanArea.jsx'

const statuses = ['INVITED', 'VIEWED', 'BID_SUBMITTED']

export function ArtisanInvitationList() {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const state = useResource('/invitations?' + params)
  return (
    <FilteredPage>
      <h1>{t('common.quoteInvitations')}</h1>
      <FilterBar>
        <Field label={t('quotes.filterInvitationsByStatus')}>
          {(props) => (
            <select
              {...props}
              value={params.get('status') ?? ''}
              onChange={(event) =>
                setParams(event.target.value ? { status: event.target.value } : {})
              }
            >
              <option value="">{t('quotes.allStatuses')}</option>
              {localize(
                statuses.map((status) => (
                  <option key={status} value={status}>
                    {localize(status === 'INVITED' ? t('quotes.new') : labels[status])}
                  </option>
                )),
              )}
            </select>
          )}
        </Field>
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(!rows.length && <p>{t('quotes.noMatchingInvitations')}</p>)}
              {localize(
                rows.map(({ id, status, rfq }) => (
                  <article className="panel stack" key={id}>
                    <p>
                      {localize(rfq.code)} ·{localize(' ')}
                      {localize(
                        status === 'INVITED' ? (
                          <span className="buyerBadge">{t('quotes.new')}</span>
                        ) : (
                          <Badge status={status} />
                        ),
                      )}
                    </p>
                    <h2>
                      <Link className={linkStyles.title} to={invitationPath + '/' + id}>
                        {localize(rfq.title)}
                      </Link>
                    </h2>
                    <p>
                      {localize(rfq.quantity)} {localize(rfq.unit)} {t('quotes.quoteDeadline2')}{' '}
                      {localize(instant(rfq.bidDeadline))}
                    </p>
                  </article>
                )),
              )}
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return invitationPath + '?' + next
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}

// Lý do không cho gửi hoặc sửa báo giá; chuỗi rỗng nghĩa là form đang mở.
function closedReason(rfq, bid) {
  if (!['SENT', 'BIDDING'].includes(rfq.status))
    return t('quotes.thisRequestIsNoLongerAcceptingQuotes')
  if (new Date(rfq.bidDeadline) < new Date()) return t('quotes.theQuoteDeadlineHasPassed')
  if (bid?.lockedAt) return t('quotes.thisQuoteBelongsToAPlanSubmittedToThe')
  return ''
}

const outcome = {
  ACCEPTED: t('quotes.quoteSelectedForTheOrder'),
  REJECTED: t('quotes.quoteNotSelectedInTheApprovedPlan'),
}

// Giá trị cho ô datetime-local theo giờ của máy người dùng (YYYY-MM-DDTHH:mm).
function localInput(value) {
  const time = new Date(value)
  return new Date(time - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function BidForm({ rfq, bid, onSaved }) {
  useLanguage()
  const [values, setValues] = useState({
    quantityOffered: bid?.quantityOffered ?? '',
    unitPrice: bid?.unitPrice ?? '',
    completionAt: bid?.completionAt ? localInput(bid.completionAt) : '',
    note: bid?.note ?? '',
  })
  // Server chỉ nhận hạn hoàn thành ở tương lai và không muộn hơn hạn giao của RFQ.
  const due = rfq.dueAt ?? rfq.requiredBy
  const [earliest] = useState(() => localInput(Date.now()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const closed = closedReason(rfq, bid)
  const change = (name) => (event) => setValues((old) => ({ ...old, [name]: event.target.value }))
  const estimate = Number(values.quantityOffered) * Number(values.unitPrice)

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setError('')
    setFields({})
    try {
      await apiFetch('/rfqs/' + rfq.id + '/bids/mine', {
        method: 'PUT',
        body: {
          quantityOffered: Number(values.quantityOffered),
          unitPrice: values.unitPrice,
          completionAt: new Date(values.completionAt).toISOString(),
          note: values.note,
        },
      })
      onSaved({ text: bid ? t('quotes.quoteUpdated') : t('quotes.quoteSentToTheBuyer') })
    } catch (e) {
      // Hết hạn, RFQ đã đóng hoặc báo giá vừa bị khóa: tải lại để form hiện đúng trạng thái.
      if (e.status === 409) {
        onSaved({ text: e.message, failed: true })
        return
      }
      const messages = Object.fromEntries(
        (e.details ?? []).map(({ field, message }) => [field, message]),
      )
      setFields(messages)
      const first = Array.from(form.elements).find((input) => messages[input.name])
      first?.focus()
      setError(first ? t('quotes.checkTheHighlightedField') : e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel stack">
      <h2>{t('quotes.workshopQuote')}</h2>
      {localize(
        bid ? (
          <>
            <p>
              {' '}
              {t('quotes.quoteSubmitted')} {localize(bid.quantityOffered)} {localize(rfq.unit)}{' '}
              {t('quotes.symbol2')} {localize(currency(bid.unitPrice))} ={localize(' ')}
              <strong>{localize(currency(bid.lineTotal))}</strong> ·{localize(' ')}
              {localize(
                bid.completionAt
                  ? t('quotes.completion') + instant(bid.completionAt)
                  : t('quotes.productionTime') + bid.leadTimeDays + t('quotes.days'),
              )}
            </p>
            {localize(
              bid.note && (
                <p>
                  {t('quotes.notes2')} {localize(bid.note)}
                </p>
              ),
            )}
            <p className="muted">
              {t('quotes.updatedAt')} {localize(instant(bid.updatedAt))}
            </p>
            {localize(outcome[bid.status] && <p>{localize(outcome[bid.status])}</p>)}
          </>
        ) : (
          <p>{t('quotes.theWorkshopHasNotQuotedForThisRequestYet')}</p>
        ),
      )}
      {localize(
        closed ? (
          <p>{localize(closed)}</p>
        ) : (
          <form className="stack" onSubmit={submit}>
            <Field
              label={localize(
                t('quotes.quantityOfferedMaximum') + rfq.quantity + ' ' + rfq.unit + ')',
              )}
              error={localize(fields.quantityOffered)}
            >
              {(props) => (
                <input
                  {...props}
                  name="quantityOffered"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={rfq.quantity}
                  step={1}
                  required
                  value={values.quantityOffered}
                  onChange={change('quantityOffered')}
                />
              )}
            </Field>
            <Field label={t('quotes.unitPriceVndItem')} error={localize(fields.unitPrice)}>
              {(props) => (
                <input
                  {...props}
                  name="unitPrice"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step={0.01}
                  required
                  value={values.unitPrice}
                  onChange={change('unitPrice')}
                />
              )}
            </Field>
            <Field
              label={localize(
                t('quotes.committedCompletionDeadline') +
                  (due ? t('quotes.noLaterThan') + instant(due) + ')' : ''),
              )}
              error={localize(fields.completionAt)}
            >
              {(props) => (
                <input
                  {...props}
                  name="completionAt"
                  type="datetime-local"
                  min={earliest}
                  max={due ? localInput(due) : undefined}
                  required
                  value={values.completionAt}
                  onChange={change('completionAt')}
                />
              )}
            </Field>
            <Field label={t('quotes.notesToBuyerOptional')} error={localize(fields.note)}>
              {(props) => (
                <textarea
                  {...props}
                  name="note"
                  maxLength={2000}
                  rows={3}
                  value={values.note}
                  onChange={change('note')}
                />
              )}
            </Field>
            <p>
              {' '}
              {t('quotes.estimatedSubtotal')}
              {localize(' ')}
              <strong>
                {localize(Number.isFinite(estimate) && estimate > 0 ? currency(estimate) : '—')}
              </strong>
            </p>
            {localize(
              error && (
                <p role="alert" className="error">
                  {localize(error)}
                </p>
              ),
            )}
            <div>
              <Button type="submit" disabled={busy}>
                {localize(
                  busy
                    ? t('craftVillage.sending')
                    : bid
                      ? t('quotes.updateQuote')
                      : t('quotes.sendQuote'),
                )}
              </Button>
            </div>
          </form>
        ),
      )}
    </section>
  )
}

function Invitation({ initial, onSaved }) {
  useLanguage()
  const [viewed, setViewed] = useState(null)
  const [failure, setFailure] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (initial.status !== 'INVITED') return
    const controller = new AbortController()
    apiFetch('/invitations/' + initial.id + '/view', {
      method: 'PATCH',
      signal: controller.signal,
    }).then(
      ({ data }) => {
        if (!controller.signal.aborted) setViewed(data)
      },
      (error) => {
        if (!controller.signal.aborted) setFailure(error)
      },
    )
    return () => controller.abort()
  }, [initial.id, initial.status, attempt])

  // Sau khi tải lại, dữ liệu mới từ server được ưu tiên hơn kết quả đánh dấu đã xem.
  const { status, rfq, bid } = initial.status === 'INVITED' && viewed ? viewed : initial
  return (
    <>
      <Link className={linkStyles.back} to={invitationPath}>
        {t('quotes.backToInvitationList')}
      </Link>
      <header>
        <p>
          {localize(rfq.code)} · <Badge status={status} />
        </p>
        <h1>{localize(rfq.title)}</h1>
      </header>
      <section className="panel stack">
        <h2>{t('quotes.buyerRequest')}</h2>
        <p>{localize(rfq.description)}</p>
        <p>
          {t('quotes.category')} {localize(rfq.category.name)}
        </p>
        <p>
          {' '}
          {t('quotes.quantity')} {localize(rfq.quantity)} {localize(rfq.unit)}
        </p>
        <p>
          {' '}
          {t('quotes.quoteDeadline')} {localize(instant(rfq.bidDeadline))}{' '}
          {t('quotes.requiredDeliveryDate')} {localize(date(rfq.requiredBy))}
        </p>
        <p>
          {' '}
          {t('quotes.requestStatus')} <Badge status={rfq.status} />
        </p>
        {localize(
          failure && (
            <div role="alert">
              <p>
                {t('quotes.unableToSaveTheViewedStatus')} {localize(failure.message)}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  setFailure(null)
                  setAttempt((old) => old + 1)
                }}
              >
                {' '}
                {t('auth.retry')}{' '}
              </Button>
            </div>
          ),
        )}
      </section>
      <RfqImages rfqId={rfq.id} />
      <BidForm
        key={[bid?.updatedAt, bid?.lockedAt, rfq.status].join('|')}
        rfq={rfq}
        bid={bid}
        onSaved={onSaved}
      />
    </>
  )
}

export function ArtisanInvitationDetail() {
  useLanguage()
  const { id } = useParams()
  const state = useResource('/invitations/' + encodeURIComponent(id))
  // Thông báo nằm ngoài Resource để vẫn còn sau khi tải lại lời mời.
  const [notice, setNotice] = useState(null)
  const { reload } = state
  return (
    <>
      {localize(
        notice?.id === id && (
          <p
            role={notice.failed ? 'alert' : 'status'}
            className={'panel' + (notice.failed ? ' error' : '')}
          >
            {localize(notice.text)}
          </p>
        ),
      )}
      <Resource state={state}>
        {(entry) => (
          <Invitation
            key={entry.id}
            initial={entry}
            onSaved={(next) => {
              setNotice({ ...next, id })
              reload()
            }}
          />
        )}
      </Resource>
    </>
  )
}
