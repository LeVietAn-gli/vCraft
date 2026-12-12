import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { DataTable } from '../buyer/BuyerDetails.jsx'
import { Badge, currency, date, instant, labels, Progress } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { adminOrderPath, adminRfqPath, adminWorkshopPath } from './AdminArea.jsx'
import styles from './AdminOrders.module.css'

const filters = [
  ['', t('community.all')],
  ['IN_PRODUCTION', labels.IN_PRODUCTION],
  ['READY', labels.READY],
  ['DELIVERED', labels.DELIVERED],
]
const percent = ({ completedQuantity, quantity }) =>
  Math.round((completedQuantity / (quantity || 1)) * 100) + '%'
const amount = (value) => value.toLocaleString(locale())

function Late() {
  useLanguage()
  return <span className={styles.late}>{t('quotes.overdue')}</span>
}

// Đổi một vài bộ lọc, giữ các bộ lọc còn lại và quay về trang 1.
function withFilters(params, changes) {
  const next = new URLSearchParams(params)
  next.delete('page')
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  return next
}
const listPath = (params) => adminOrderPath + (String(params) ? '?' + params : '')

function Filters({ params, setParams }) {
  useLanguage()
  const workshops = useResource('/admin/workshops?status=APPROVED&limit=50')
  const status = params.get('status') ?? ''
  function search(event) {
    event.preventDefault()
    const q = new FormData(event.currentTarget).get('q').trim()
    setParams(withFilters(params, { q }))
  }
  return (
    <section className="stack">
      <nav className="actions" aria-label={t('quotes.filterOrdersByStatus')}>
        {localize(
          filters.map(([value, label]) => (
            <Button
              key={value}
              variant="secondary"
              to={listPath(withFilters(params, { status: value }))}
              aria-current={status === value ? 'page' : undefined}
            >
              {localize(label)}
            </Button>
          )),
        )}
      </nav>
      <div className={styles.filters}>
        <form role="search" className={styles.search} onSubmit={search}>
          <Field label={t('quotes.searchOrders')}>
            {(props) => (
              <input
                {...props}
                key={params.get('q') ?? ''}
                name="q"
                type="search"
                maxLength={100}
                defaultValue={params.get('q') ?? ''}
                placeholder={t('quotes.orderCodeRequestCodeOrTitleBuyerName')}
              />
            )}
          </Field>
          <Button type="submit" variant="secondary">
            {' '}
            {t('quotes.search')}{' '}
          </Button>
        </form>
        <Field label={t('quotes.participatingWorkshops')}>
          {(props) => (
            <select
              {...props}
              value={params.get('workshopId') ?? ''}
              disabled={!workshops.data}
              onChange={(e) => setParams(withFilters(params, { workshopId: e.target.value }))}
            >
              <option value="">
                {localize(
                  workshops.error ? t('quotes.unableToLoadWorkshops') : t('quotes.allWorkshops'),
                )}
              </option>
              {localize(
                workshops.data?.map((w) => (
                  <option key={w.id} value={w.id}>
                    {localize(w.name)}
                  </option>
                )),
              )}
            </select>
          )}
        </Field>
      </div>
    </section>
  )
}

export function AdminOrderList() {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const state = useResource('/orders?' + params)
  const filtered = ['status', 'q', 'workshopId'].some((key) => params.get(key))
  return (
    <FilteredPage>
      <h1>{t('quotes.villageOrders')}</h1>
      <FilterBar>
        <Filters params={params} setParams={setParams} />
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(
                state.meta && (
                  <p className="muted" role="status">
                    {localize(amount(state.meta.total))} {t('quotes.orders')}{' '}
                  </p>
                ),
              )}
              {localize(
                !rows.length && (
                  <div className="panel stack">
                    <p>
                      {localize(
                        filtered
                          ? t('quotes.noOrdersMatchTheFilters')
                          : t('quotes.theVillageHasNoOrdersYet'),
                      )}
                    </p>
                    {localize(
                      filtered && (
                        <p>
                          <Link className={linkStyles.action} to={adminOrderPath}>
                            {t('products.clearFilters')}
                          </Link>
                        </p>
                      ),
                    )}
                  </div>
                ),
              )}
              {localize(
                rows.map((order) => (
                  <article className="panel stack buyerCard" key={order.id}>
                    <p>
                      {localize(order.code)} · <Badge status={order.status} />
                      {localize(
                        order.overdue && (
                          <>
                            {localize(' ')}· <Late />
                          </>
                        ),
                      )}
                    </p>
                    <h2>
                      <Link className={linkStyles.title} to={adminOrderPath + '/' + order.id}>
                        {localize(order.rfq.title)}
                      </Link>
                    </h2>
                    <p>
                      {localize(order.buyer.fullName)} · {localize(order.rfq.code)} ·{' '}
                      {localize(currency(order.totalAmount))}
                    </p>
                    <Progress {...order.progress} unit={localize(order.rfq.unit)} />
                    <ul
                      className={styles.tasks}
                      aria-label={localize(t('quotes.workshopsForOrder') + order.code)}
                    >
                      {localize(
                        order.tasks.map((task) => (
                          <li key={task.id}>
                            <strong>{localize(task.workshop.name)}</strong>:{' '}
                            {localize(amount(task.completedQuantity))}/
                            {localize(amount(task.quantity))} {localize(order.rfq.unit)} ·{' '}
                            {localize(labels[task.status])} {t('quotes.deadline')}
                            {localize(' ')}
                            {localize(date(task.dueDate))}
                          </li>
                        )),
                      )}
                    </ul>
                  </article>
                )),
              )}
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return listPath(next)
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}

function Milestones({ task }) {
  useLanguage()
  const steps = [
    [t('quotes.started'), task.startedAt],
    [t('quotes.completed2'), task.completedAt],
    [t('quotes.handover'), task.handedOverAt],
  ].filter(([, at]) => at)
  if (!steps.length) return '—'
  return (
    <ul className={styles.milestones}>
      {localize(
        steps.map(([label, at]) => (
          <li key={label}>
            {localize(label)}: {localize(instant(at))}
          </li>
        )),
      )}
    </ul>
  )
}

export function AdminOrderDetail() {
  useLanguage()
  const { id } = useParams()
  const state = useResource('/orders/' + encodeURIComponent(id))
  return (
    <Resource state={state}>
      {(order) => {
        const { rfq, buyer } = order
        return (
          <>
            <Link className={linkStyles.back} to={adminOrderPath}>
              {t('quotes.villageOrders')}
            </Link>
            <header>
              <p>
                {localize(order.code)} · <Badge status={order.status} />
                {localize(
                  order.overdue && (
                    <>
                      {localize(' ')}· <Late />
                    </>
                  ),
                )}
              </p>
              <h1>{localize(rfq.title)}</h1>
              <Link className={linkStyles.action} to={adminRfqPath + '/' + rfq.id}>
                {t('quotes.request')} {localize(rfq.code)}
              </Link>
            </header>
            <section className="panel stack buyerCard">
              <h2>{t('quotes.orderInformation')}</h2>
              <dl className="buyerInfo">
                <div>
                  <dt>{t('auth.buyer')}</dt>
                  <dd>{localize(buyer.fullName)}</dd>
                  <dd>{localize(buyer.email)}</dd>
                  {localize(buyer.phone && <dd>{localize(buyer.phone)}</dd>)}
                </div>
                <div>
                  <dt>{t('quotes.deliveryContact')}</dt>
                  <dd>{localize(rfq.contactName)}</dd>
                  {localize(rfq.contactPhone && <dd>{localize(rfq.contactPhone)}</dd>)}
                </div>
                <div>
                  <dt>{t('quotes.deliveryAddress')}</dt>
                  <dd>{localize(rfq.deliveryAddress || '—')}</dd>
                </div>
                <div>
                  <dt>{t('quotes.buyerDeliveryDeadline')}</dt>
                  <dd>{localize(rfq.dueAt ? instant(rfq.dueAt) : date(rfq.requiredBy))}</dd>
                </div>
                <div>
                  <dt>{t('quotes.totalAmount2')}</dt>
                  <dd>
                    <strong>{localize(currency(order.totalAmount))}</strong>
                  </dd>
                </div>
                <div>
                  <dt>{t('quotes.orderCreatedAt')}</dt>
                  <dd>{localize(instant(order.createdAt))}</dd>
                  {localize(
                    order.receivedAt && (
                      <dd>
                        {t('quotes.receivedAt')} {localize(instant(order.receivedAt))}
                      </dd>
                    ),
                  )}
                </div>
              </dl>
              <h3>
                {t('quotes.overallProgress2')}
                {localize(percent(order.progress))})
              </h3>
              <Progress {...order.progress} unit={localize(rfq.unit)} />
            </section>
            <section className="panel stack buyerCard">
              <h2>{t('quotes.workshopAssignments')}</h2>
              <DataTable
                name={t('quotes.workshopAssignments')}
                columns={[
                  t('quotes.workshop'),
                  t('quotes.assignedQuantity'),
                  t('quotes.completedQuantity'),
                  t('quotes.unitPrice'),
                  t('quotes.subtotal'),
                  t('community.status'),
                  t('quotes.deliveryDeadline2'),
                  t('quotes.milestones'),
                  t('quotes.notes'),
                  t('auth.productionBatches'),
                ]}
                rows={order.tasks.map((task) => ({
                  id: task.id,
                  cells: [
                    <Link
                      className={linkStyles.entity}
                      key="w"
                      to={adminWorkshopPath + '/' + task.workshop.id}
                    >
                      {localize(task.workshop.name)}
                    </Link>,
                    amount(task.quantity) + ' ' + localize(rfq.unit),
                    amount(task.completedQuantity) + ' (' + percent(task) + ')',
                    currency(task.unitPrice),
                    currency(task.lineTotal),
                    <span key="s">
                      <Badge status={task.status} />
                      {localize(
                        task.overdue && (
                          <>
                            {localize(' ')}
                            <Late />
                          </>
                        ),
                      )}
                    </span>,
                    date(task.dueDate),
                    <Milestones key="m" task={task} />,
                    task.progressNote || '—',
                    task.batchCode ? (
                      task.batchPublic ? (
                        <Link
                          className={linkStyles.trace}
                          key="b"
                          to={'/truy-xuat/' + task.batchCode}
                        >
                          {localize(task.batchCode)}
                        </Link>
                      ) : (
                        <span key="b">
                          {localize(task.batchCode)}{' '}
                          <span className="muted">{t('quotes.private')}</span>
                        </span>
                      )
                    ) : (
                      '—'
                    ),
                  ],
                }))}
              />
            </section>
          </>
        )
      }}
    </Resource>
  )
}
