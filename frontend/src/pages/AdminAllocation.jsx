import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { DataTable } from '../buyer/BuyerDetails.jsx'
import { RfqImages } from '../buyer/RfqImages.jsx'
import { Badge, currency, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { adminRfqPath } from './AdminArea.jsx'
import { nextStep, planLabels } from './AdminRfqs.jsx'
import { InviteWorkshops } from './RfqWorkflow.jsx'
import styles from './AdminAllocation.module.css'

const invitationLabels = { INVITED: t('quotes.notViewed'), VIEWED: t('quotes.viewedNoQuoteYet') }

function Overview({ rfq }) {
  useLanguage()
  const due = rfq.dueAt ?? rfq.requiredBy
  return (
    <section className="panel stack">
      <h2>{t('quotes.buyerRequest')}</h2>
      <p>{localize(rfq.description)}</p>
      <p>
        {localize(rfq.quantity.toLocaleString(locale()))} {localize(rfq.unit)}
        {localize(rfq.category && ' · ' + rfq.category.name)}
        {localize(rfq.budgetMax && t('quotes.maximumBudget') + currency(rfq.budgetMax))}
      </p>
      <p>
        {' '}
        {t('quotes.quoteDeadline')} {localize(rfq.bidDeadline ? instant(rfq.bidDeadline) : '—')}{' '}
        {t('quotes.deliveryDeadline')}
        {localize(' ')}
        {localize(rfq.dueAt ? instant(due) : date(due))}
      </p>
      <p>
        {localize(rfq.buyer.fullName)} · {localize(rfq.buyer.email)}
        {localize(rfq.buyer.phone && ' · ' + rfq.buyer.phone)} {t('quotes.deliverTo')}{' '}
        {localize(rfq.deliveryAddress)}
      </p>
    </section>
  )
}

function Bids({ rfq }) {
  useLanguage()
  const quoted = new Set(rfq.bids.map((bid) => bid.workshop.id))
  const waiting = rfq.invitations.filter(({ workshopId }) => !quoted.has(workshopId))
  return (
    <section className="panel stack">
      <h2>{t('quotes.workshopQuotes')}</h2>
      {localize(
        rfq.bids.length ? (
          <DataTable
            name={t('quotes.workshopQuotes')}
            columns={[
              t('quotes.workshop'),
              t('quotes.acceptedQuantity'),
              t('quotes.unitPrice'),
              t('quotes.completeBefore'),
              t('quotes.ifAcceptingAll'),
            ]}
            rows={rfq.bids.map((bid) => ({
              id: bid.id,
              cells: [
                <>
                  {localize(bid.workshop.name)}
                  {localize(bid.notes && <span className="muted"> · {localize(bid.notes)}</span>)}
                </>,
                bid.quantity.toLocaleString(locale()) + ' ' + rfq.unit,
                currency(bid.unitPrice),
                bid.completionAt ? instant(bid.completionAt) : bid.leadTimeDays + t('quotes.days'),
                currency(bid.lineTotal),
              ],
            }))}
          />
        ) : (
          <p>{t('quotes.noWorkshopHasSubmittedAQuote')}</p>
        ),
      )}
      {localize(
        waiting.length > 0 && (
          <p className="muted">
            {' '}
            {t('quotes.noQuote')}
            {localize(' ')}
            {localize(
              waiting
                .map(
                  ({ workshop, status }) => workshop.name + ' (' + invitationLabels[status] + ')',
                )
                .join(', '),
            )}
          </p>
        ),
      )}
    </section>
  )
}

function PlanSummary({ rfq, plan }) {
  useLanguage()
  return (
    <section className="panel stack">
      <h2>
        {' '}
        {t('quotes.latestPlan')}{' '}
        <span className="buyerBadge">{localize(planLabels[plan.status])}</span>
      </h2>
      <DataTable
        name={t('quotes.orderAllocationPlan')}
        columns={[
          t('quotes.workshop'),
          t('quotes.quantity'),
          t('quotes.unitPrice'),
          t('quotes.subtotal'),
        ]}
        rows={plan.items.map((item) => ({
          id: item.id,
          cells: [
            item.workshop.name,
            item.quantity.toLocaleString(locale()) + ' ' + rfq.unit,
            currency(item.unitPrice),
            currency(item.lineTotal),
          ],
        }))}
      />
      <p>
        {' '}
        {t('quotes.total')} <strong>{localize(plan.totalQuantity.toLocaleString(locale()))}</strong>{' '}
        {localize(rfq.unit)} ·{localize(' ')}
        <strong>{localize(currency(plan.totalAmount))}</strong>
      </p>
      {localize(
        plan.sentAt && (
          <p className="muted">
            {t('quotes.sentToBuyerAt')} {localize(instant(plan.sentAt))}
          </p>
        ),
      )}
      {localize(
        plan.status === 'REJECTED' && (
          <p>
            {' '}
            {t('quotes.buyerRejected')}
            {localize(plan.decidedAt && t('quotes.at') + instant(plan.decidedAt))}
            {localize(plan.rejectReason ? ': ' + plan.rejectReason : t('quotes.noReasonGiven'))}
          </p>
        ),
      )}
    </section>
  )
}

// Server details point at allocations.<i>.<field>; map them back to the bid of that row.
function rowErrors(details, sent) {
  const errors = {}
  for (const { field, message } of details ?? []) {
    const [, index] = field.split('.')
    const bidId = sent[Number(index)]?.bidId
    if (bidId) errors[bidId] = message
  }
  return errors
}

function Allocation({ rfq, plan, path, notify }) {
  useLanguage()
  const draft = plan && ['DRAFT', 'REJECTED'].includes(plan.status) ? plan : null
  const saved = Object.fromEntries((draft?.items ?? []).map((i) => [i.bidId, String(i.quantity)]))
  const [values, setValues] = useState(() =>
    Object.fromEntries(rfq.bids.map((bid) => [bid.id, saved[bid.id] ?? ''])),
  )
  const [errors, setErrors] = useState({})
  const [totalError, setTotalError] = useState('')
  const [busy, setBusy] = useState(false)

  const rows = rfq.bids.map((bid) => ({ bid, quantity: Number(values[bid.id]) || 0 }))
  const allocated = rows.reduce((sum, { quantity }) => sum + quantity, 0)
  const amount = rows.reduce((sum, { bid, quantity }) => sum + quantity * Number(bid.unitPrice), 0)
  const gap = rfq.quantity - allocated
  const state = gap === 0 ? styles.match : gap < 0 ? styles.over : ''
  const progress =
    gap === 0
      ? t('quotes.fullyAllocated')
      : gap > 0
        ? t('quotes.remaining') + gap.toLocaleString(locale()) + ' ' + rfq.unit + '.'
        : t('quotes.overallocatedBy') + (-gap).toLocaleString(locale()) + ' ' + rfq.unit + '.'
  const unchanged =
    plan?.status === 'DRAFT' &&
    rows.every(({ bid, quantity }) => quantity === (Number(saved[bid.id]) || 0))
  const canSend = unchanged && gap === 0
  const sendHint =
    !plan || plan.status !== 'DRAFT'
      ? t('quotes.saveADraftPlanBeforeSending')
      : !unchanged
        ? t('quotes.youHaveUnsavedChanges')
        : gap !== 0
          ? t('quotes.theAllocatedQuantityDoesNotMatchTheRequestedQuantity')
          : ''

  async function save(event) {
    event.preventDefault()
    const allocations = rows
      .filter(({ quantity }) => quantity > 0)
      .map(({ bid, quantity }) => ({ bidId: bid.id, quantity }))
    setErrors({})
    setTotalError('')
    notify(null)
    if (!allocations.length) {
      setTotalError(t('quotes.enterAQuantityForAtLeastOneWorkshop'))
      return
    }
    setBusy(true)
    try {
      await apiFetch(path + '/plan', { method: 'PUT', body: { allocations } })
      notify({ text: t('quotes.draftPlanSaved') }, true)
    } catch (e) {
      const byRow = rowErrors(e.details, allocations)
      setErrors(byRow)
      const total = e.details?.find(({ field }) => field === 'allocations')
      if (total || !Object.keys(byRow).length) setTotalError(total?.message ?? e.message)
      if (e.status === 409 && !Object.keys(byRow).length)
        notify({ text: e.message, failed: true }, true)
    } finally {
      setBusy(false)
    }
  }

  async function send() {
    notify(null)
    setBusy(true)
    try {
      await apiFetch(path + '/offer', { method: 'POST', body: { planId: plan.id } })
      notify({ text: t('quotes.planSentToTheBuyerItsQuotesHaveBeen') }, true)
    } catch (e) {
      notify(
        {
          text:
            e.code === 'PLAN_STALE'
              ? t('quotes.quotesHaveChangedSinceThePlanWasSavedReview')
              : e.message,
          failed: true,
        },
        true,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={save}>
      <h2>{t('quotes.allocateQuantity')}</h2>
      {localize(
        rows.map(({ bid, quantity }) => (
          <div className={styles.row} key={bid.id}>
            <Field
              label={localize(
                bid.workshop.name +
                  t('quotes.maximum') +
                  bid.quantity.toLocaleString(locale()) +
                  ')',
              )}
              error={localize(errors[bid.id])}
            >
              {(props) => (
                <input
                  {...props}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={bid.quantity}
                  step={1}
                  value={values[bid.id]}
                  onChange={(e) => setValues((old) => ({ ...old, [bid.id]: e.target.value }))}
                />
              )}
            </Field>
            <span className="muted">
              {localize(
                quantity > 0
                  ? quantity.toLocaleString(locale()) +
                      t('quotes.symbol') +
                      currency(bid.unitPrice) +
                      ' = ' +
                      currency(quantity * Number(bid.unitPrice))
                  : t('quotes.notAllocated'),
              )}
            </span>
          </div>
        )),
      )}
      <div className={'stack ' + state} role="status">
        <p>
          {' '}
          {t('quotes.allocated')} <strong>{localize(allocated.toLocaleString(locale()))}</strong> /
          {localize(' ')}
          {localize(rfq.quantity.toLocaleString(locale()))} {localize(rfq.unit)} ·{' '}
          {localize(progress)}
        </p>
        <div className={styles.bar} aria-hidden="true">
          <div
            className={styles.fill}
            style={{ width: Math.min(100, (allocated / rfq.quantity) * 100) + '%' }}
          />
        </div>
        <p>
          {t('quotes.estimatedTotal')} {localize(currency(amount))}
        </p>
      </div>
      {localize(
        totalError && (
          <p role="alert" className="error">
            {localize(totalError)}
          </p>
        ),
      )}
      <div className="actions">
        <Button type="submit" variant="secondary" disabled={busy}>
          {localize(busy ? t('auth.pleaseWait') : t('quotes.saveDraftPlan'))}
        </Button>
        <Button disabled={busy || !canSend} onClick={send}>
          {' '}
          {t('quotes.sendToBuyer')}{' '}
        </Button>
      </div>
      {localize(sendHint && <p className="muted">{localize(sendHint)}</p>)}
    </form>
  )
}

function Detail({ rfq, path, notify, reload }) {
  useLanguage()
  const plan = rfq.plans[0]
  const editable = rfq.status === 'BIDDING' && plan?.status !== 'PENDING_BUYER'
  return (
    <>
      <p>
        <Link className={linkStyles.back} to={adminRfqPath}>
          {t('quotes.requestList')}
        </Link>
      </p>
      <header className="stack">
        <p>
          {localize(rfq.code)} · <Badge status={rfq.status} />
        </p>
        <h1>{localize(rfq.title)}</h1>
        <p>
          {' '}
          {t('quotes.nextAction')}{' '}
          <strong>{localize(nextStep({ ...rfq, _count: { bids: rfq.bids.length } }))}</strong>
        </p>
      </header>
      <Overview rfq={rfq} />
      <RfqImages rfqId={rfq.id} />
      {localize(
        plan && (plan.status !== 'DRAFT' || !editable) && <PlanSummary rfq={rfq} plan={plan} />,
      )}
      <div className={styles.columns}>
        <Bids rfq={rfq} />
        {localize(
          editable && rfq.bids.length > 0 && (
            <Allocation
              key={[plan?.id, plan?.updatedAt].join('|')}
              rfq={rfq}
              plan={plan}
              path={path}
              notify={notify}
            />
          ),
        )}
      </div>
      {localize(
        ['SENT', 'BIDDING'].includes(rfq.status) && plan?.status !== 'PENDING_BUYER' && (
          <section className="stack">
            <h2>{t('quotes.inviteMoreWorkshops')}</h2>
            <InviteWorkshops path={path} rfq={rfq} reload={reload} />
          </section>
        ),
      )}
      {localize(
        !['SENT', 'BIDDING'].includes(rfq.status) && (
          <p className="muted">
            {t('quotes.requestStatusIs')} {localize(labels[rfq.status])}
            {t('quotes.allocationIsNoLongerAvailable')}
          </p>
        ),
      )}
    </>
  )
}

export function AdminRfqDetail() {
  useLanguage()
  const { id } = useParams()
  const path = '/admin/rfqs/' + id
  const state = useResource(path)
  // Kept outside Resource so the message survives the reload after saving or sending.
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
        {(rfq) => (
          <Detail
            rfq={rfq}
            path={path}
            reload={reload}
            notify={(next, refresh) => {
              setNotice(next && { ...next, id })
              if (refresh) reload()
            }}
          />
        )}
      </Resource>
    </>
  )
}
