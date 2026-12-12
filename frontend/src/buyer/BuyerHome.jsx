import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { Badge, date, instant, orderPath, Progress, rfqPath } from './BuyerUI.jsx'

const summaries = {
  rfqs: t('auth.quoteRequests'),
  drafts: t('quotes.draft'),
  bidding: t('quotes.quoting'),
  pending: t('buyerUpgrade.awaitingPlanApproval'),
  production: t('quotes.inProduction'),
  ready: t('quotes.awaitingReceipt'),
  delivered: t('quotes.completed'),
}
function WorkLinks({ rows, label, orders }) {
  useLanguage()
  if (!rows.length) return null
  return (
    <div>
      <h3>{localize(label)}</h3>
      <ul>
        {localize(
          rows.map((row) => (
            <li key={row.id}>
              <Link className={linkStyles.title} to={(orders ? orderPath : rfqPath) + '/' + row.id}>
                {localize(row.code)} · {localize(row.rfq?.title ?? row.title)}
              </Link>
            </li>
          )),
        )}
      </ul>
    </div>
  )
}
export function BuyerDashboard() {
  useLanguage()
  const state = useResource('/buyer/dashboard')
  return (
    <section className="stack">
      <div className="actions">
        <h1>{t('common.overview')}</h1>
        <Button to="/buyer/moi">{t('quotes.createAQuoteRequest')}</Button>
      </div>
      <Resource state={state}>
        {(data) => {
          const hasWork = [
            data.drafts,
            data.pendingRfqs,
            data.dueRfqs,
            data.dueOrders,
            data.readyOrders,
          ].some(({ length }) => length > 0)
          return (
            <>
              <dl className="buyerInfo buyerMetrics">
                {localize(
                  Object.entries(summaries).map(([key, label]) => (
                    <div key={key} className="panel">
                      <dt>{localize(label)}</dt>
                      <dd>{localize(data.counts[key].toLocaleString(locale()))}</dd>
                    </div>
                  )),
                )}
              </dl>
              <section className="panel stack">
                <h2>{t('buyerUpgrade.actionsNeeded')}</h2>
                {localize(!hasWork && <p>{t('buyerUpgrade.noPendingActions')}</p>)}
                <WorkLinks rows={data.drafts} label={t('buyerUpgrade.completeDraft')} />
                <WorkLinks rows={data.pendingRfqs} label={t('buyerUpgrade.reviewPlan')} />
                <WorkLinks rows={data.dueRfqs} label={t('buyerUpgrade.quoteDeadlineApproaching')} />
                <WorkLinks
                  rows={data.dueOrders}
                  label={t('buyerUpgrade.ordersApproachingDelivery')}
                  orders
                />
                <WorkLinks rows={data.readyOrders} label={t('quotes.confirmReceipt')} orders />
              </section>
              <section className="panel stack">
                <h2>{t('buyerUpgrade.recentRequests')}</h2>
                {localize(!data.recentRfqs.length && <p>{t('buyerUpgrade.noQuoteRequestsYet')}</p>)}
                {localize(
                  data.recentRfqs.map((row) => (
                    <div key={row.id} className="actions">
                      <Link className={linkStyles.title} to={rfqPath + '/' + row.id}>
                        {localize(row.code)} · {localize(row.title)}
                      </Link>
                      <Badge status={row.status} />
                    </div>
                  )),
                )}
              </section>
              <section className="stack">
                <h2>{t('buyerUpgrade.activeOrders')}</h2>
                {localize(
                  !data.activeOrders.length && <p>{t('buyerUpgrade.noActiveOrdersYet')}</p>,
                )}
                {localize(
                  data.activeOrders.map((order) => (
                    <article key={order.id} className="panel">
                      <h3>
                        <Link className={linkStyles.title} to={orderPath + '/' + order.id}>
                          {localize(order.code)} · {localize(order.rfq.title)}
                        </Link>
                      </h3>
                      <p>
                        <Badge status={order.status} /> {t('quotes.deliveryDeadline')}
                        {localize(' ')}
                        {localize(
                          order.rfq.dueAt ? instant(order.rfq.dueAt) : date(order.rfq.requiredBy),
                        )}
                      </p>
                      <div className="buyerInfo">
                        <div>
                          {' '}
                          {t('buyerUpgrade.production')}
                          {localize(' ')}
                          <Progress
                            {...order.production}
                            unit={order.rfq.unit}
                            label={localize(t('buyerUpgrade.productionProgress') + order.code)}
                          />
                        </div>
                        <div>
                          {' '}
                          {t('quotes.handover')}
                          {localize(' ')}
                          <Progress
                            {...order.handover}
                            unit={order.rfq.unit}
                            label={localize(t('buyerUpgrade.handoverProgress') + order.code)}
                          />
                        </div>
                      </div>
                    </article>
                  )),
                )}
              </section>
            </>
          )
        }}
      </Resource>
    </section>
  )
}

const eventLabels = {
  BID: t('buyerUpgrade.workshopSubmittedAQuote'),
  PLAN_PENDING: t('buyerUpgrade.newPlanAwaitingApproval'),
  PLAN: t('buyerUpgrade.villageManagementSubmittedAPlan'),
  PRODUCTION_STARTED: t('buyerUpgrade.productionStarted'),
  TASK_COMPLETED: t('buyerUpgrade.workshopCompletedProduction'),
  TASK_HANDED_OVER: t('buyerUpgrade.workshopHandedOver'),
  ORDER_READY: t('buyerUpgrade.allWorkshopsHandedOver'),
}
export function BuyerNotifications() {
  useLanguage()
  const state = useResource('/buyer/notifications')
  return (
    <section className="stack">
      <div className="actions">
        <h1>{t('buyerUpgrade.notifications')}</h1>
        <Button onClick={state.reload} variant="secondary">
          {' '}
          {t('buyerUpgrade.update')}{' '}
        </Button>
      </div>
      <Resource state={state}>
        {({ events, dueRfqs, dueOrders }) => (
          <>
            {localize(
              (dueRfqs.length > 0 || dueOrders.length > 0) && (
                <section className="panel stack">
                  <h2>{t('buyerUpgrade.upcomingDeadlines')}</h2>
                  <WorkLinks rows={dueRfqs} label={t('buyerUpgrade.rfqDeadlineApproaching')} />
                  <WorkLinks
                    rows={dueOrders}
                    label={t('buyerUpgrade.ordersApproachingDelivery')}
                    orders
                  />
                </section>
              ),
            )}
            {localize(!events.length && <p>{t('buyerUpgrade.noActivityNotificationsYet')}</p>)}
            {localize(
              events.map(({ id, kind, at, rfq, order, workshop }) => (
                <article key={id} className="panel">
                  <h2>
                    {localize(eventLabels[kind])}
                    {localize(
                      kind === 'ORDER_READY' && order.status === 'READY'
                        ? t('buyerUpgrade.awaitingReceiptConfirmation')
                        : '',
                    )}
                  </h2>
                  <p>
                    <time dateTime={at}>{localize(instant(at))}</time>
                    {localize(workshop && ' · ' + workshop)}
                  </p>
                  <Link
                    className={linkStyles.title}
                    to={order ? orderPath + '/' + order.id : rfqPath + '/' + rfq.id}
                  >
                    {localize(
                      order ? order.code + ' · ' + order.rfq.title : rfq.code + ' · ' + rfq.title,
                    )}
                  </Link>
                </article>
              )),
            )}
          </>
        )}
      </Resource>
    </section>
  )
}
