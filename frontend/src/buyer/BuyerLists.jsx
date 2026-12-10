import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { Badge, currency, labels, orderPath, orderStates, rfqPath, rfqStates } from './BuyerUI.jsx'

function nextStep(rfq) {
  if (rfq.order?.status === 'READY') return t('quotes.confirmReceipt')
  if (rfq.plan?.status === 'OFFERED') return t('quotes.reviewTheAllocationPlan')
  return {
    DRAFT: t('quotes.completeAndSendTheRequest'),
    SENT: t('quotes.awaitingWorkshopQuotes'),
    BIDDING: t('quotes.viewWorkshopQuotes'),
    BUYER_ACCEPTED: t('quotes.trackOrder'),
    IN_PRODUCTION: t('quotes.viewProductionProgress'),
    DELIVERED: t('quotes.reviewReceivedOrder'),
  }[rfq.status]
}
export function BuyerList({ orders = false }) {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const path = orders ? orderPath : rfqPath
  const query = new URLSearchParams(params)
  if (!query.has('pageSize') && !query.has('limit')) query.set('pageSize', '12')
  const state = useResource((orders ? '/buyer/orders?' : '/buyer/rfqs?') + query)
  return (
    <>
      <header className="actions">
        <h1>{localize(orders ? t('quotes.myOrders') : t('quotes.myQuoteRequests'))}</h1>
        {localize(!orders && <Button to="/buyer/moi">{t('quotes.createAQuoteRequest')}</Button>)}
      </header>
      <Field label={t('quotes.filterByStatus')}>
        {(props) => (
          <select
            {...props}
            value={params.get('status') || ''}
            onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
          >
            <option value="">{t('quotes.allStatuses')}</option>
            {localize(
              (orders ? orderStates : rfqStates).map((s) => (
                <option key={s} value={s}>
                  {localize(labels[s])}
                </option>
              )),
            )}
          </select>
        )}
      </Field>
      <Resource state={state}>
        {(rows) => (
          <>
            {localize(
              !rows.length && (
                <p>
                  {localize(
                    orders ? t('quotes.noMatchingOrders') : t('quotes.noMatchingQuoteRequests'),
                  )}
                </p>
              ),
            )}
            {localize(
              rows.map((row) => (
                <article className="panel buyerCard" key={row.id}>
                  <p>
                    {localize(row.code)} · <Badge status={row.status} />
                  </p>
                  <h2>
                    <Link to={path + '/' + row.id}>{localize(row.title || row.rfq.title)}</Link>
                  </h2>
                  <p>
                    {localize(
                      orders
                        ? currency(row.totalAmount)
                        : row.quantity.toLocaleString(locale()) + ' ' + localize(row.unit),
                    )}
                  </p>
                  {localize(
                    !orders && (
                      <Link to={row.order ? orderPath + '/' + row.order.id : path + '/' + row.id}>
                        {localize(nextStep(row))}
                      </Link>
                    ),
                  )}
                </article>
              )),
            )}
            <Pagination
              meta={state.meta}
              toPage={(page) => {
                const next = new URLSearchParams(params)
                next.set('page', page)
                return path + '?' + next
              }}
            />
          </>
        )}
      </Resource>
    </>
  )
}
