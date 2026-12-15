import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Badge, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Resource } from '../components/UI.jsx'
import { adminRfqPath } from './AdminArea.jsx'

// Nhãn phương án nhìn từ phía Ban quản lý (Buyer thấy "Chờ bạn duyệt").
export const planLabels = {
  DRAFT: t('quotes.draftPlan'),
  PENDING_BUYER: t('quotes.awaitingBuyerReview'),
  ACCEPTED: t('quotes.buyerAccepted'),
  REJECTED: t('quotes.buyerRejected2'),
}
const filters = [
  ['ACTIVE', t('adminDashboard.activeFilter')],
  ['BIDDING', labels.BIDDING],
  ['SENT', labels.SENT],
  ['ACCEPTED', labels.ACCEPTED],
  ['IN_PRODUCTION', labels.IN_PRODUCTION],
  ['DELIVERED', labels.DELIVERED],
  ['all', t('community.all')],
]

// Việc Ban quản lý cần làm tiếp với RFQ này.
export function nextStep(rfq) {
  const plan = rfq.plans[0]
  if (rfq.status === 'SENT') return t('quotes.awaitingWorkshopQuotes')
  if (rfq.status !== 'BIDDING') return t('quotes.trackOrder')
  if (plan?.status === 'PENDING_BUYER') return t('quotes.awaitingBuyerApproval')
  if (plan?.status === 'DRAFT') return t('quotes.completeAndSendThePlan')
  if (!rfq._count.bids) return t('quotes.awaitingWorkshopQuotes')
  return plan?.status === 'REJECTED'
    ? t('quotes.reviseTheAllocationPlan')
    : t('quotes.createAllocationPlan')
}

export function AdminRfqList() {
  useLanguage()
  const [params] = useSearchParams()
  const status = params.get('status') ?? 'ACTIVE'
  const query = new URLSearchParams(params)
  if (status === 'all') query.delete('status')
  else query.set('status', status)
  const state = useResource('/admin/rfqs?' + query)
  return (
    <FilteredPage>
      <h1>{t('common.requestsAndAllocation')}</h1>
      <FilterBar as="nav" aria-label={t('quotes.filterQuoteRequestsByStatus')}>
        {localize(
          filters.map(([value, label]) => (
            <Button
              key={value}
              variant="secondary"
              to={adminRfqPath + '?status=' + value}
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
              {localize(!rows.length && <p>{t('quotes.noQuoteRequestsHaveThisStatus')}</p>)}
              {localize(
                rows.map((rfq) => {
                  const plan = rfq.plans[0]
                  const due = rfq.dueAt ?? rfq.requiredBy
                  return (
                    <article className="panel stack buyerCard" key={rfq.id}>
                      <p>
                        {localize(rfq.code)} · <Badge status={rfq.status} />
                        {localize(
                          plan && (
                            <>
                              {localize(' ')}·{' '}
                              <span className="buyerBadge">
                                {localize(planLabels[plan.status])}
                              </span>
                            </>
                          ),
                        )}
                      </p>
                      <h2>
                        <Link className={linkStyles.title} to={adminRfqPath + '/' + rfq.id}>
                          {localize(rfq.title)}
                        </Link>
                      </h2>
                      <p>
                        {localize(rfq.buyer.fullName)}
                        {localize(rfq.category && ' · ' + rfq.category.name)} ·{localize(' ')}
                        {localize(rfq.quantity.toLocaleString(locale()))} {localize(rfq.unit)}
                      </p>
                      <p className="muted">
                        {' '}
                        {t('quotes.quoteDeadline')}{' '}
                        {localize(rfq.bidDeadline ? instant(rfq.bidDeadline) : '—')}{' '}
                        {t('quotes.deliveryDeadline')}
                        {localize(' ')}
                        {localize(rfq.dueAt ? instant(due) : date(due))}
                      </p>
                      <p>
                        {localize(rfq._count.invitations)} {t('quotes.workshopsInvited')}{' '}
                        {localize(rfq._count.bids)} {t('quotes.quotes')}{' '}
                      </p>
                      <p>
                        <Link className={linkStyles.action} to={adminRfqPath + '/' + rfq.id}>
                          {localize(nextStep(rfq))}
                        </Link>
                      </p>
                    </article>
                  )
                }),
              )}
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return adminRfqPath + '?' + next
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}
