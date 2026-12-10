import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { apiFetch } from '../api/client.js'
import { Button, Dialog, Field, Resource } from '../components/UI.jsx'
import {
  Badge,
  currency,
  date,
  instant,
  labels,
  orderPath,
  Progress,
  rfqPath,
  rfqStates,
} from './BuyerUI.jsx'

export function DataTable({ name, columns, rows }) {
  useLanguage()
  return (
    <div className="buyerScroll" role="region" aria-label={localize(name)} tabIndex={0}>
      <table className="buyerTable" aria-label={localize(name)}>
        <thead>
          <tr>
            {localize(
              columns.map((c) => (
                <th scope="col" key={c}>
                  {localize(c)}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {localize(
            rows.map(({ id, cells }) => (
              <tr key={id}>
                {localize(cells.map((value, i) => <td key={columns[i]}>{localize(value)}</td>))}
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  )
}
function BidTable({ invitations }) {
  useLanguage()
  const bids = invitations.flatMap((entry) => (entry.bid ? [entry.bid] : []))
  const quoted = new Set(bids.map((bid) => bid.workshop.slug))
  const waiting = invitations.filter(({ workshop }) => !quoted.has(workshop.slug))
  return (
    <section className="panel buyerCard">
      <h2>{t('quotes.compareQuotes')}</h2>
      {localize(
        bids.length || waiting.length ? (
          <DataTable
            name={t('quotes.compareQuotes')}
            columns={[
              t('quotes.workshop'),
              t('quotes.commitment'),
              t('quotes.unitPrice'),
              t('quotes.subtotal'),
              t('quotes.estimatedCompletion'),
              t('quotes.notes'),
            ]}
            rows={bids
              .map((b) => ({
                id: b.id,
                cells: [
                  b.workshop.name,
                  b.quantityOffered,
                  currency(b.unitPrice),
                  currency(b.lineTotal),
                  instant(b.completionAt),
                  b.note || '—',
                ],
              }))
              .concat(
                waiting.map(({ id, workshop }) => ({
                  id,
                  cells: [workshop.name, t('quotes.noQuoteYet'), '—', '—', '—', '—'],
                })),
              )}
          />
        ) : (
          <p>{t('quotes.noWorkshopQuotesYet')}</p>
        ),
      )}
    </section>
  )
}
function ActionFailure({ message, reload }) {
  useLanguage()
  return (
    <div role="alert">
      <p className="error">{localize(message)}</p>
      <Button variant="secondary" onClick={reload}>
        {' '}
        {t('quotes.refreshStatus')}{' '}
      </Button>
    </div>
  )
}
function Plan({ rfqId, plan, onChange }) {
  useLanguage()
  const [action, setAction] = useState('')
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  async function decide() {
    setBusy(true)
    setError('')
    try {
      const { data } = await apiFetch('/buyer/rfqs/' + rfqId + '/' + action, {
        method: 'POST',
        body: action === 'reject' ? { planId: plan.id, reason } : { planId: plan.id },
      })
      if (action === 'accept') navigate(orderPath + '/' + data.id)
      else {
        setAction('')
        onChange()
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel stack buyerCard">
      <h2>{t('quotes.orderAllocationPlan')}</h2>
      <p>
        <Badge status={plan.status} />
      </p>
      <DataTable
        name={t('quotes.allocationByWorkshop')}
        columns={[
          t('quotes.workshop'),
          t('quotes.quantity'),
          t('quotes.unitPrice'),
          t('quotes.subtotal'),
          t('quotes.completionDeadline'),
        ]}
        rows={plan.items.map((i) => ({
          id: i.id,
          cells: [
            i.workshop.name,
            i.quantity,
            currency(i.unitPrice),
            currency(i.lineTotal),
            i.completionAt ? instant(i.completionAt) : date(i.dueDate),
          ],
        }))}
      />
      <p>
        {' '}
        {t('quotes.totalQuantity')} <strong>{localize(plan.totalQuantity)}</strong>{' '}
        {t('quotes.totalAmount')}
        {localize(' ')}
        <strong>{localize(currency(plan.totalAmount))}</strong>
      </p>
      {localize(
        plan.rejectReason && (
          <p>
            {t('quotes.rejectionReason')} {localize(plan.rejectReason)}
          </p>
        ),
      )}
      {localize(
        plan.status === 'OFFERED' && (
          <div className="actions">
            <Button
              onClick={() => {
                setError('')
                setAction('accept')
              }}
            >
              {' '}
              {t('quotes.accept')}{' '}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setError('')
                setAction('reject')
              }}
            >
              {' '}
              {t('quotes.reject')}{' '}
            </Button>
          </div>
        ),
      )}
      {localize(
        action && (
          <Dialog
            title={localize(
              action === 'accept' ? t('quotes.acceptThisPlan') : t('quotes.rejectThisPlan'),
            )}
            close={(event) => {
              if (busy) event.preventDefault()
              else setAction('')
            }}
          >
            {localize(
              action === 'accept' ? (
                <p>
                  {' '}
                  {t('quotes.anOrderWillBeCreatedWithATotalValue')}{' '}
                  <strong>{localize(currency(plan.totalAmount))}</strong>.
                </p>
              ) : (
                <Field label={t('quotes.rejectionReasonOptional')}>
                  {(props) => (
                    <textarea
                      {...props}
                      maxLength={800}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  )}
                </Field>
              ),
            )}
            {localize(error && <ActionFailure message={error} reload={onChange} />)}
            <Button disabled={busy} onClick={decide}>
              {localize(
                action === 'accept' ? t('quotes.confirmOrder') : t('quotes.confirmRejection'),
              )}
            </Button>
          </Dialog>
        ),
      )}
    </section>
  )
}
function SendDraft({ id, reload }) {
  useLanguage()
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function send() {
    setBusy(true)
    setError('')
    try {
      await apiFetch('/buyer/rfqs/' + id + '/send', { method: 'POST' })
      reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Button onClick={send} disabled={busy}>
        {' '}
        {t('quotes.sendRequest')}{' '}
      </Button>
      {localize(error && <ActionFailure message={error} reload={reload} />)}
    </>
  )
}
export function RfqDetail() {
  useLanguage()
  const { id } = useParams(),
    state = useResource('/buyer/rfqs/' + id)
  return (
    <Resource state={state}>
      {(r) => (
        <>
          <Link to={rfqPath}>{t('quotes.myRequests')}</Link>
          <header>
            <p>
              {localize(r.code)} · <Badge status={r.status} />
            </p>
            <h1>{localize(r.title)}</h1>
            <ol aria-label={t('quotes.requestStages')} className="buyerSteps">
              {localize(
                rfqStates.map((s) => (
                  <li key={s} aria-current={s === r.status ? 'step' : undefined}>
                    {localize(labels[s])}
                  </li>
                )),
              )}
            </ol>
          </header>
          <section className="panel stack buyerCard">
            <h2>{t('quotes.requestInformation')}</h2>
            <p>{localize(r.description)}</p>
            <dl className="buyerInfo">
              {localize(
                Object.entries({
                  [t('quotes.category')]: r.category?.name || t('quotes.notSelected'),
                  [t('quotes.quantity')]: localize(r.quantity) + ' ' + localize(r.unit),
                  [t('common.budget')]:
                    r.budgetMax == null ? t('quotes.notSet') : currency(r.budgetMax),
                  [t('quotes.quoteDeadline')]: r.bidDeadline ? instant(r.bidDeadline) : '—',
                  [t('common.requiredDeliveryDate')]: date(r.requiredBy),
                  [t('common.contact')]: [r.contactName, r.contactPhone]
                    .filter(Boolean)
                    .join(' · '),
                  [t('quotes.deliveryAddress')]: r.deliveryAddress,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{localize(k)}</dt>
                    <dd>{localize(v)}</dd>
                  </div>
                )),
              )}
            </dl>
            {localize(
              r.referenceProduct && (
                <Link to={'/san-pham/' + r.referenceProduct.slug}>
                  {localize(r.referenceProduct.name)}
                </Link>
              ),
            )}
            <div className="actions">
              {localize(
                r.status === 'DRAFT' && (
                  <Button variant="secondary" to={rfqPath + '/' + id + '/sua'}>
                    {' '}
                    {t('quotes.editDraft')}{' '}
                  </Button>
                ),
              )}
              {localize(r.status === 'DRAFT' && <SendDraft id={id} reload={state.reload} />)}
              {localize(
                r.order && (
                  <Button to={orderPath + '/' + r.order.id}>{t('quotes.viewOrder')}</Button>
                ),
              )}
            </div>
          </section>
          {localize(
            r.status !== 'DRAFT' && (
              <>
                <section className="panel">
                  <h2>{t('quotes.invitedWorkshops')}</h2>
                  <ul>
                    {localize(
                      r.invitations.map((i) => (
                        <li key={i.id}>
                          <Link to={'/xuong/' + i.workshop.slug}>{localize(i.workshop.name)}</Link>{' '}
                          ·{localize(' ')}
                          {localize(labels[i.status])}
                        </li>
                      )),
                    )}
                  </ul>
                </section>
                <BidTable invitations={r.invitations} />
                {localize(
                  r.plan ? (
                    <Plan rfqId={r.id} plan={r.plan} onChange={state.reload} />
                  ) : (
                    <p>{t('quotes.noAllocationPlanHasBeenSubmittedYet')}</p>
                  ),
                )}
              </>
            ),
          )}
        </>
      )}
    </Resource>
  )
}
function Receipt({ order, reload }) {
  useLanguage()
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function receive() {
    setBusy(true)
    setError('')
    try {
      await apiFetch('/buyer/orders/' + order.id + '/receive', { method: 'POST' })
      setOpen(false)
      reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <Button disabled={order.status !== 'READY'} onClick={() => setOpen(true)}>
        {' '}
        {t('quotes.confirmReceipt')}{' '}
      </Button>
      {localize(
        open && (
          <Dialog
            title={t('quotes.haveYouReceivedAllItems')}
            close={(event) => {
              if (busy) event.preventDefault()
              else setOpen(false)
            }}
          >
            <p>
              {t('quotes.completeOrder')} {localize(order.code)}.
            </p>
            {localize(error && <ActionFailure message={error} reload={reload} />)}
            <Button onClick={receive} disabled={busy}>
              {' '}
              {t('quotes.allItemsReceived')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </div>
  )
}
export function OrderDetail() {
  useLanguage()
  const { id } = useParams(),
    state = useResource('/buyer/orders/' + id)
  return (
    <Resource state={state}>
      {(order) => (
        <>
          <Link to={orderPath}>{t('quotes.myOrders')}</Link>
          <header>
            <p>
              {localize(order.code)} · <Badge status={order.status} />
            </p>
            <h1>{localize(order.rfq.title)}</h1>
            <Link to={rfqPath + '/' + order.rfq.id}>
              {t('quotes.request')} {localize(order.rfq.code)}
            </Link>
          </header>
          <section className="panel buyerCard">
            <h2>{t('quotes.overallProgress')}</h2>
            <Progress {...order.progress} unit={localize(order.rfq.unit)} />
            <p>
              {' '}
              {t('quotes.totalAmount2')} <strong>{localize(currency(order.totalAmount))}</strong>
            </p>
            {localize(
              order.deliveredAt && (
                <p>
                  {t('quotes.receivedAt')} {localize(instant(order.deliveredAt))}
                </p>
              ),
            )}
            {localize(!order.deliveredAt && <Receipt order={order} reload={state.reload} />)}
          </section>
          <h2>{t('quotes.progressByWorkshop')}</h2>
          {localize(
            order.tasks.map((t) => (
              <article key={t.id} className="panel buyerCard">
                <h3>
                  <Link to={'/xuong/' + t.workshop.slug}>{localize(t.workshop.name)}</Link>
                </h3>
                <p>
                  <Badge status={t.status} /> {t('quotes.deliveryDeadline')}{' '}
                  {localize(date(t.dueDate))}
                </p>
                <Progress
                  completedQuantity={t.completedQuantity}
                  quantity={t.quantity}
                  unit={localize(order.rfq.unit)}
                />
                {localize(t.progressNote && <p>{localize(t.progressNote)}</p>)}
                {localize(
                  t.batchCode && (
                    <Link to={'/truy-xuat/' + t.batchCode}>
                      {t('quotes.batchJournal')} {localize(t.batchCode)}
                    </Link>
                  ),
                )}
              </article>
            )),
          )}
        </>
      )}
    </Resource>
  )
}
