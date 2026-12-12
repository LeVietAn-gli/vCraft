import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import {
  Badge,
  currency,
  date,
  labels,
  orderPath,
  orderStates,
  rfqPath,
  rfqStates,
} from './BuyerUI.jsx'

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
function RfqFilters({ params, setParams }) {
  useLanguage()
  const filters = new URLSearchParams(params)
  filters.delete('page')
  return (
    <form
      key={filters.toString()}
      className="panel stack"
      onSubmit={(event) => {
        event.preventDefault()
        const next = new URLSearchParams(filters)
        for (const [key, value] of new FormData(event.currentTarget)) {
          if (value.trim()) next.set(key, value.trim())
          else next.delete(key)
        }
        setParams(next)
      }}
    >
      <div className="buyerInfo">
        <Field label={t('buyerUpgrade.requestCodeOrTitle')}>
          {(props) => (
            <input
              {...props}
              name="q"
              type="search"
              maxLength={100}
              defaultValue={params.get('q') ?? ''}
            />
          )}
        </Field>
        <Field label={t('community.status')}>
          {(props) => (
            <select {...props} name="status" defaultValue={params.get('status') ?? ''}>
              <option value="">{t('quotes.allStatuses')}</option>
              {localize(
                rfqStates.map((status) => (
                  <option key={status} value={status}>
                    {localize(labels[status])}
                  </option>
                )),
              )}
            </select>
          )}
        </Field>
        <Field label={t('buyerUpgrade.createdFrom')}>
          {(props) => (
            <input {...props} name="from" type="date" defaultValue={params.get('from') ?? ''} />
          )}
        </Field>
        <Field label={t('buyerUpgrade.createdTo')}>
          {(props) => (
            <input {...props} name="to" type="date" defaultValue={params.get('to') ?? ''} />
          )}
        </Field>
        <Field label={t('products.sortBy')}>
          {(props) => (
            <select {...props} name="sort" defaultValue={params.get('sort') ?? ''}>
              <option value="">{t('products.newest')}</option>
              <option value="oldest">{t('buyerUpgrade.oldestFirst')}</option>
              <option value="delivery">{t('buyerUpgrade.earliestDeliveryDeadline')}</option>
            </select>
          )}
        </Field>
      </div>
      <div className="actions">
        <Button type="submit">{t('buyerUpgrade.apply')}</Button>
        <Button
          variant="secondary"
          onClick={(event) => {
            event.currentTarget.form.reset()
            setParams({})
          }}
        >
          {' '}
          {t('products.clearFilters')}{' '}
        </Button>
      </div>
    </form>
  )
}
export function BuyerList({ orders = false }) {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const { state: locationState } = useLocation()
  const path = orders ? orderPath : rfqPath
  const query = new URLSearchParams(params)
  if (!query.has('pageSize') && !query.has('limit')) query.set('pageSize', '12')
  const state = useResource((orders ? '/buyer/orders?' : '/buyer/rfqs?') + query)
  return (
    <FilteredPage>
      <header className="actions">
        <h1>{localize(orders ? t('quotes.myOrders') : t('quotes.myQuoteRequests'))}</h1>
        {localize(!orders && <Button to="/buyer/moi">{t('quotes.createAQuoteRequest')}</Button>)}
      </header>
      {localize(
        !orders && locationState?.notice && <p role="status">{localize(locationState.notice)}</p>,
      )}
      <FilterBar>
        {localize(
          orders ? (
            <Field label={t('quotes.filterByStatus')}>
              {(props) => (
                <select
                  {...props}
                  value={params.get('status') || ''}
                  onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
                >
                  <option value="">{t('quotes.allStatuses')}</option>
                  {localize(
                    orderStates.map((s) => (
                      <option key={s} value={s}>
                        {localize(labels[s])}
                      </option>
                    )),
                  )}
                </select>
              )}
            </Field>
          ) : (
            <RfqFilters params={params} setParams={setParams} />
          ),
        )}
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(
                !orders && (
                  <p role="status">
                    {localize(state.meta.total)} {t('buyerUpgrade.requests')}
                  </p>
                ),
              )}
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
                    {localize(
                      !orders && (
                        <p>
                          {t('buyerUpgrade.deliveryDeadline')} {localize(date(row.requiredBy))}
                        </p>
                      ),
                    )}
                    <h2>
                      <Link className={linkStyles.title} to={path + '/' + row.id}>
                        {localize(row.title || row.rfq.title)}
                      </Link>
                    </h2>
                    <p>
                      {localize(
                        orders
                          ? currency(row.totalAmount)
                          : row.quantity.toLocaleString(locale()) + ' ' + row.unit,
                      )}
                    </p>
                    {localize(
                      !orders && (
                        <Link
                          className={linkStyles.action}
                          to={row.order ? orderPath + '/' + row.order.id : path + '/' + row.id}
                        >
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
      </FilterResults>
    </FilteredPage>
  )
}
