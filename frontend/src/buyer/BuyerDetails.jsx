import { BatchQrButton } from '../components/BatchQrButton.jsx'
import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { apiFetch } from '../api/client.js'
import { Button, Dialog, Field, Resource } from '../components/UI.jsx'
import { RfqActions } from './RfqActions.jsx'
import { RfqImages } from './RfqImages.jsx'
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
const compareBids = {
  price: (a, b) => Number(a.unitPrice) - Number(b.unitPrice),
  quantity: (a, b) => b.quantityOffered - a.quantityOffered,
  completion: (a, b) => Date.parse(a.completionAt) - Date.parse(b.completionAt),
}
function BidTable({ rfq }) {
  useLanguage()
  const [sort, setSort] = useState('price')
  const { invitations, workflow, quantity, unit, plan } = rfq
  const chosen = new Set(plan?.status === 'ACCEPTED' ? plan.items.map(({ bidId }) => bidId) : [])
  const quoted = invitations.filter(({ bid }) => bid)
  const waiting = invitations.filter(({ bid }) => !bid)
  const sorted = [...quoted].sort((a, b) => compareBids[sort](a.bid, b.bid))
  const committed = workflow?.committedQuantity ?? 0
  return (
    <section className="panel buyerCard">
      <h2>{t('quotes.compareQuotes')}</h2>
      <p>
        {localize(invitations.length)} {t('quotes.workshopsInvited')} {localize(quoted.length)}{' '}
        {t('buyerUpgrade.responded')} {localize(waiting.length)}{' '}
        {t('buyerUpgrade.notYetResponded')}{' '}
      </p>
      {localize(
        workflow && (
          <p>
            {' '}
            {t('buyerUpgrade.validCommitments')} {localize(committed)}/{localize(quantity)}{' '}
            {localize(unit)} ({localize(Math.round((committed / quantity) * 100))}
            %).
          </p>
        ),
      )}
      {localize(
        quoted.length > 0 && (
          <Field label={t('buyerUpgrade.sortQuotes')}>
            {(props) => (
              <select {...props} value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="price">{t('buyerUpgrade.lowestUnitPrice')}</option>
                <option value="quantity">{t('buyerUpgrade.largestCommittedQuantity')}</option>
                <option value="completion">{t('buyerUpgrade.earliestCompletionDeadline')}</option>
              </select>
            )}
          </Field>
        ),
      )}
      {localize(
        invitations.length ? (
          <DataTable
            name={t('quotes.compareQuotes')}
            columns={[
              t('quotes.workshop'),
              t('buyerUpgrade.invitation'),
              t('nav.quotes'),
              t('quotes.commitment'),
              t('quotes.unitPrice'),
              t('quotes.subtotal'),
              t('quotes.estimatedCompletion'),
              t('quotes.notes'),
            ]}
            rows={[...sorted, ...waiting].map(({ id, status, workshop, bid }) => ({
              id,
              cells: [
                <Link className={linkStyles.entity} to={'/xuong/' + workshop.slug}>
                  {localize(workshop.name)}
                </Link>,
                labels[status],
                !bid
                  ? t('quotes.noQuoteYet')
                  : chosen.size
                    ? chosen.has(bid.id)
                      ? t('buyerUpgrade.selected')
                      : t('buyerUpgrade.notSelected')
                    : bid.countsTowardCapacity
                      ? t('buyerUpgrade.valid')
                      : t('buyerUpgrade.excludedFromCurrentCapacity'),
                bid?.quantityOffered ?? '—',
                bid ? currency(bid.unitPrice) : '—',
                bid ? currency(bid.lineTotal) : '—',
                bid ? instant(bid.completionAt) : '—',
                bid?.note || '—',
              ],
            }))}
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
function PlanAllocations({ plan }) {
  useLanguage()
  return (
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
  )
}
function PlanHistory({ rfqId, currentId }) {
  useLanguage()
  const state = useResource('/buyer/rfqs/' + rfqId + '/plans')
  return (
    <Resource state={state}>
      {(plans) => {
        const history = plans.filter(({ id }) => id !== currentId)
        if (!history.length) return <p>{t('buyerUpgrade.noPreviousPlans')}</p>
        return history.map((plan) => (
          <details className="panel" key={plan.id}>
            <summary>
              {localize(instant(plan.sentAt))} · {localize(labels[plan.status])} ·{' '}
              {localize(currency(plan.totalAmount))}
            </summary>
            <p>
              {' '}
              {t('buyerUpgrade.created')} {localize(instant(plan.createdAt))}{' '}
              {t('buyerUpgrade.sent')} {localize(instant(plan.sentAt))} {t('buyerUpgrade.decision')}
              {localize(' ')}
              {localize(plan.decidedAt ? instant(plan.decidedAt) : '—')}
            </p>
            <p>
              {t('buyerUpgrade.totalQuantity')} {localize(plan.totalQuantity)}
            </p>
            {localize(
              plan.rejectReason && (
                <p>
                  {t('craftVillage.rejectionReason')} {localize(plan.rejectReason)}
                </p>
              ),
            )}
            <PlanAllocations plan={plan} />
          </details>
        ))
      }}
    </Resource>
  )
}
function Plan({ rfqId, plan, budget, issue, onChange }) {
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
      <PlanAllocations plan={plan} />
      <p>
        {' '}
        {t('quotes.totalQuantity')} <strong>{localize(plan.totalQuantity)}</strong>{' '}
        {t('quotes.totalAmount')}
        {localize(' ')}
        <strong>{localize(currency(plan.totalAmount))}</strong>
      </p>
      {localize(
        plan.sentAt && (
          <p>
            {' '}
            {t('buyerUpgrade.created')} {localize(instant(plan.createdAt))} {t('buyerUpgrade.sent')}{' '}
            {localize(instant(plan.sentAt))}
            {localize(plan.decidedAt && t('buyerUpgrade.decision2') + instant(plan.decidedAt))}
          </p>
        ),
      )}
      {localize(
        budget ? (
          <p>
            {' '}
            {t('buyerUpgrade.budget')} {localize(currency(budget.amount))}.{' '}
            {localize(
              budget.overBudget ? t('buyerUpgrade.overBudgetBy') : t('buyerUpgrade.remaining'),
            )}
            {localize(' ')}
            {localize(currency(budget.difference))}.
            {localize(
              budget.usedPercent !== null &&
                t('buyerUpgrade.used') +
                  Number(budget.usedPercent).toLocaleString(locale()) +
                  t('buyerUpgrade.ofTheBudget'),
            )}
          </p>
        ) : (
          <p>{t('buyerUpgrade.noBudgetHasBeenSetForThisRFQ')}</p>
        ),
      )}
      {localize(
        plan.rejectReason && (
          <p>
            {t('quotes.rejectionReason')} {localize(plan.rejectReason)}
          </p>
        ),
      )}
      {localize(
        issue && (
          <p role="status">
            {t('buyerUpgrade.thePlanIsNoLongerValid')} {localize(issue)}
          </p>
        ),
      )}
      {localize(
        plan.status === 'OFFERED' && (
          <div className="actions">
            <Button
              disabled={Boolean(issue)}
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
                <>
                  <p>
                    {' '}
                    {t('quotes.anOrderWillBeCreatedWithATotalValue')}{' '}
                    <strong>{localize(currency(plan.totalAmount))}</strong>.
                  </p>
                  {localize(
                    budget?.overBudget && (
                      <p role="alert">
                        {t('buyerUpgrade.thePlanExceedsTheBudget')}{' '}
                        {localize(currency(budget.difference))}.
                      </p>
                    ),
                  )}
                </>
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
function SendDraft({ id, reload, onSent }) {
  useLanguage()
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function send() {
    setBusy(true)
    setError('')
    try {
      await apiFetch('/buyer/rfqs/' + id + '/send', { method: 'POST' })
      onSent()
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
function RfqWorkflowStatus({ rfq }) {
  useLanguage()
  const { workflow, invitations, plan, quantity, unit } = rfq
  if (!workflow) return null
  const quoted = invitations.filter(({ bid }) => bid).length
  return (
    <section className="panel stack">
      <h2>{t('buyerUpgrade.quoteStatus')}</h2>
      {localize(
        !invitations.length && (
          <p>
            {localize(
              workflow.noMatchingWorkshops
                ? t('buyerUpgrade.noSuitableWorkshopsYet')
                : t('buyerUpgrade.noWorkshopsHaveBeenInvitedYet'),
            )}
            {localize(' ')} {t('buyerUpgrade.villageManagementCanInviteAdditionalWorkshops')}{' '}
          </p>
        ),
      )}
      {localize(
        invitations.length > 0 && quoted === 0 && (
          <p>{t('buyerUpgrade.noWorkshopsHaveRespondedYet')}</p>
        ),
      )}
      {localize(
        quoted > 0 && quoted < invitations.length && (
          <p>
            {' '}
            {t('buyerUpgrade.thereAre')} {localize(quoted)}/{localize(invitations.length)}{' '}
            {t('buyerUpgrade.workshopResponses')}{' '}
          </p>
        ),
      )}
      {localize(
        quoted > 0 && workflow.committedQuantity < quantity && (
          <p>
            {' '}
            {t('buyerUpgrade.validCommitmentsCurrentlyCover')}{' '}
            {localize(workflow.committedQuantity)}/{localize(quantity)} {localize(unit)}.
          </p>
        ),
      )}
      {localize(workflow.bidClosed && <p>{t('buyerUpgrade.theQuoteDeadlineHasPassed')}</p>)}
      {localize(
        plan?.status === 'REJECTED' && (
          <p>{t('buyerUpgrade.thePlanWasRejectedWaitingForVillageManagementTo')}</p>
        ),
      )}
      {localize(
        !plan && quoted > 0 && workflow.committedQuantity >= quantity && (
          <p>{t('buyerUpgrade.waitingForVillageManagementToPrepareAnAllocationPlan')}</p>
        ),
      )}
    </section>
  )
}
export function RfqDetail() {
  useLanguage()
  const { id } = useParams(),
    state = useResource('/buyer/rfqs/' + id)
  const location = useLocation()
  const [notice, setNotice] = useState(null)
  return (
    <Resource state={state}>
      {(r) => (
        <>
          <Link className={linkStyles.back} to={rfqPath}>
            {t('quotes.myRequests')}
          </Link>
          {localize(
            (notice?.id === id || location.state?.notice) && (
              <p role="status">
                {localize(notice?.id === id ? notice.message : location.state.notice)}
              </p>
            ),
          )}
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
                  [t('quotes.quantity')]: r.quantity + ' ' + r.unit,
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
                <Link className={linkStyles.entity} to={'/san-pham/' + r.referenceProduct.slug}>
                  {localize(r.referenceProduct.name)}
                </Link>
              ),
            )}
            {localize(
              r.workshop && (
                <Link className={linkStyles.entity} to={'/xuong/' + r.workshop.slug}>
                  {t('buyerUpgrade.referenceWorkshop')} {localize(r.workshop.name)}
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
              {localize(
                r.status === 'DRAFT' && (
                  <SendDraft
                    id={id}
                    reload={state.reload}
                    onSent={() => setNotice({ id, message: t('buyerUpgrade.quoteRequestSent') })}
                  />
                ),
              )}
              <RfqActions
                rfq={r}
                onContactSaved={() => {
                  setNotice({ id, message: t('buyerUpgrade.contactDetailsSaved') })
                  state.reload()
                }}
              />
              {localize(
                r.order && (
                  <Button to={orderPath + '/' + r.order.id}>{t('quotes.viewOrder')}</Button>
                ),
              )}
            </div>
          </section>
          <RfqImages key={r.id} rfqId={r.id} editable={r.status === 'DRAFT'} />
          {localize(
            r.status !== 'DRAFT' && (
              <>
                <RfqWorkflowStatus rfq={r} />
                <section className="panel">
                  <h2>{t('quotes.invitedWorkshops')}</h2>
                  {localize(
                    r.invitations.length > 0 && (
                      <ul>
                        {localize(
                          r.invitations.map((i) => (
                            <li key={i.id}>
                              <Link className={linkStyles.title} to={'/xuong/' + i.workshop.slug}>
                                {localize(i.workshop.name)}
                              </Link>{' '}
                              ·{localize(' ')}
                              {localize(labels[i.status])}
                            </li>
                          )),
                        )}
                      </ul>
                    ),
                  )}
                </section>
                <BidTable rfq={r} />
                {localize(
                  r.plan ? (
                    <Plan
                      key={r.plan.id}
                      rfqId={r.id}
                      plan={r.plan}
                      budget={r.budgetAnalysis}
                      issue={r.workflow?.planIssue}
                      onChange={state.reload}
                    />
                  ) : (
                    <p>{t('quotes.noAllocationPlanHasBeenSubmittedYet')}</p>
                  ),
                )}
                <section className="stack" aria-label={t('buyerUpgrade.planHistory')}>
                  <h2>{t('buyerUpgrade.planHistory')}</h2>
                  <PlanHistory rfqId={r.id} currentId={r.plan?.id} />
                </section>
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
      <Button disabled={!order.canReceive} onClick={() => setOpen(true)}>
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
function OrderFacts({ order }) {
  useLanguage()
  return (
    <dl className="buyerInfo">
      {localize(
        Object.entries({
          [t('buyerUpgrade.orderCode')]: order.code,
          [t('buyerUpgrade.rfqCode')]: order.rfq.code,
          [t('community.status')]: labels[order.status],
          [t('buyerUpgrade.createdOn')]: instant(order.createdAt),
          [t('quotes.deliveryDeadline2')]: order.rfq.dueAt
            ? instant(order.rfq.dueAt)
            : date(order.rfq.requiredBy),
          [t('quotes.quantity')]: order.rfq.quantity + ' ' + order.rfq.unit,
          [t('quotes.totalAmount2')]: currency(order.totalAmount),
          [t('auth.buyer')]: order.buyer.fullName + ' · ' + order.buyer.email,
          [t('buyerUpgrade.recipient')]: order.rfq.contactName,
          [t('buyerUpgrade.phone')]: order.rfq.contactPhone || '—',
          [t('quotes.deliveryAddress')]: order.rfq.deliveryAddress || '—',
          [t('quotes.receivedAt')]: order.deliveredAt ? instant(order.deliveredAt) : '—',
        }).map(([name, value]) => (
          <div key={name}>
            <dt>{localize(name)}</dt>
            <dd>{localize(value)}</dd>
          </div>
        )),
      )}
    </dl>
  )
}
function OrderPrint({ order }) {
  useLanguage()
  return (
    <article className="buyerOrderPrint">
      <img src="/brand/logo.svg" alt="vCraft" width="145" height="40" />
      <h1>
        {t('buyerUpgrade.orderSlip')} {localize(order.code)}
      </h1>
      <p>{localize(order.rfq.title)}</p>
      <OrderFacts order={order} />
      <h2>{t('quotes.allocationByWorkshop')}</h2>
      <DataTable
        name={t('buyerUpgrade.orderAllocation')}
        columns={[
          t('quotes.workshop'),
          t('quotes.quantity'),
          t('quotes.unitPrice'),
          t('quotes.subtotal'),
        ]}
        rows={order.tasks.map((task) => ({
          id: task.id,
          cells: [
            task.workshop.name,
            task.quantity,
            currency(task.unitPrice),
            currency(task.lineTotal),
          ],
        }))}
      />
    </article>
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
          <div className="stack buyerOrderScreen">
            <Link className={linkStyles.back} to={orderPath}>
              {t('quotes.myOrders')}
            </Link>
            <header>
              <p>
                {localize(order.code)} · <Badge status={order.status} />
              </p>
              <h1>{localize(order.rfq.title)}</h1>
              <Link className={linkStyles.text} to={rfqPath + '/' + order.rfq.id}>
                {t('quotes.request')} {localize(order.rfq.code)}
              </Link>
            </header>
            <section className="panel stack">
              <h2>{t('buyerUpgrade.orderAndDeliveryInformation')}</h2>
              <OrderFacts order={order} />
              {localize(
                order.deliveryWarning && (
                  <p role="status">
                    {localize(
                      order.deliveryWarning === 'OVERDUE'
                        ? t('buyerUpgrade.thisOrderIsPastItsDeliveryDeadline')
                        : t('buyerUpgrade.thisOrderIsApproachingItsDeliveryDeadline'),
                    )}
                  </p>
                ),
              )}
              <div>
                <Button variant="secondary" onClick={() => window.print()}>
                  {' '}
                  {t('buyerUpgrade.printOrderSlip')}{' '}
                </Button>
              </div>
            </section>
            <section className="panel buyerCard">
              <h2>{t('quotes.overallProgress')}</h2>
              <p>{t('buyerUpgrade.production')}</p>
              <Progress
                {...order.progress}
                unit={order.rfq.unit}
                label={t('buyerUpgrade.overallProductionProgress')}
              />
              <p>{t('quotes.handover')}</p>
              <Progress
                {...order.handoverProgress}
                unit={order.rfq.unit}
                label={t('buyerUpgrade.overallHandoverProgress')}
              />
              {localize(!order.deliveredAt && <Receipt order={order} reload={state.reload} />)}
            </section>
            <h2>{t('quotes.progressByWorkshop')}</h2>
            {localize(
              order.tasks.map((task) => (
                <article key={task.id} className="panel buyerCard">
                  <h3>
                    <Link className={linkStyles.title} to={'/xuong/' + task.workshop.slug}>
                      {localize(task.workshop.name)}
                    </Link>
                  </h3>
                  <p>
                    <Badge status={task.status} /> {t('buyerUpgrade.productionDeadline')}
                    {localize(' ')}
                    {localize(task.completionAt ? instant(task.completionAt) : date(task.dueDate))}
                  </p>
                  <Progress
                    completedQuantity={task.completedQuantity}
                    quantity={task.quantity}
                    unit={order.rfq.unit}
                    label={localize(t('buyerUpgrade.productionProgress') + task.workshop.name)}
                  />
                  <dl className="buyerInfo">
                    {localize(
                      Object.entries({
                        [t('quotes.unitPrice')]: currency(task.unitPrice),
                        [t('quotes.subtotal')]: currency(task.lineTotal),
                        [t('quotes.started')]: task.startedAt ? instant(task.startedAt) : '—',
                        [t('quotes.completed2')]: task.completedAt
                          ? instant(task.completedAt)
                          : '—',
                        [t('quotes.handover')]: task.handedOverAt
                          ? instant(task.handedOverAt)
                          : '—',
                      }).map(([name, value]) => (
                        <div key={name}>
                          <dt>{localize(name)}</dt>
                          <dd>{localize(value)}</dd>
                        </div>
                      )),
                    )}
                  </dl>
                  {localize(
                    task.productionOverdue && (
                      <p>{t('buyerUpgrade.theProductionDeadlineHasPassed')}</p>
                    ),
                  )}
                  {localize(
                    task.status === 'COMPLETED' && (
                      <p>{t('buyerUpgrade.productionIsCompleteAwaitingHandover')}</p>
                    ),
                  )}
                  {localize(
                    task.handoverTiming && (
                      <p>
                        {localize(
                          task.handoverTiming === 'LATE'
                            ? t('buyerUpgrade.handedOverAfterTheDeliveryDeadline')
                            : t('buyerUpgrade.handedOverByTheDeliveryDeadline'),
                        )}
                      </p>
                    ),
                  )}
                  {localize(task.progressNote && <p>{localize(task.progressNote)}</p>)}
                  {localize(
                    task.batchCode && (
                      <div className="actions">
                        <Link className={linkStyles.trace} to={'/truy-xuat/' + task.batchCode}>
                          {t('quotes.batchJournal')} {localize(task.batchCode)}
                        </Link>
                        <BatchQrButton batchCode={task.batchCode} />
                      </div>
                    ),
                  )}
                </article>
              )),
            )}
          </div>
          <OrderPrint order={order} />
        </>
      )}
    </Resource>
  )
}
