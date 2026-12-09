import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { DataTable } from '../buyer/BuyerDetails.jsx'
import { Badge, currency, date, instant, labels, Progress } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { adminOrderPath, adminRfqPath, adminWorkshopPath } from './AdminArea.jsx'
import styles from './AdminOrders.module.css'

const filters = [
  ['', 'Tất cả'],
  ['IN_PRODUCTION', labels.IN_PRODUCTION],
  ['READY', labels.READY],
  ['DELIVERED', labels.DELIVERED],
]
const percent = ({ completedQuantity, quantity }) =>
  Math.round((completedQuantity / (quantity || 1)) * 100) + '%'
const amount = (value) => value.toLocaleString('vi-VN')

function Late() {
  return <span className={styles.late}>Trễ hạn</span>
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
  const workshops = useResource('/admin/workshops?status=APPROVED&limit=50')
  const status = params.get('status') ?? ''
  function search(event) {
    event.preventDefault()
    const q = new FormData(event.currentTarget).get('q').trim()
    setParams(withFilters(params, { q }))
  }
  return (
    <section className="stack">
      <nav className="actions" aria-label="Lọc đơn hàng theo trạng thái">
        {filters.map(([value, label]) => (
          <Button
            key={value}
            variant="secondary"
            to={listPath(withFilters(params, { status: value }))}
            aria-current={status === value ? 'page' : undefined}
          >
            {label}
          </Button>
        ))}
      </nav>
      <div className={styles.filters}>
        <form role="search" className={styles.search} onSubmit={search}>
          <Field label="Tìm đơn hàng">
            {(props) => (
              <input
                {...props}
                key={params.get('q') ?? ''}
                name="q"
                type="search"
                maxLength={100}
                defaultValue={params.get('q') ?? ''}
                placeholder="Mã đơn, mã hoặc tên yêu cầu, tên người mua"
              />
            )}
          </Field>
          <Button type="submit" variant="secondary">
            Tìm
          </Button>
        </form>
        <Field label="Xưởng tham gia">
          {(props) => (
            <select
              {...props}
              value={params.get('workshopId') ?? ''}
              disabled={!workshops.data}
              onChange={(e) => setParams(withFilters(params, { workshopId: e.target.value }))}
            >
              <option value="">{workshops.error ? 'Không tải được xưởng' : 'Tất cả xưởng'}</option>
              {workshops.data?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
    </section>
  )
}

export function AdminOrderList() {
  const [params, setParams] = useSearchParams()
  const state = useResource('/orders?' + params)
  const filtered = ['status', 'q', 'workshopId'].some((key) => params.get(key))
  return (
    <>
      <h1>Đơn hàng toàn làng</h1>
      <Filters params={params} setParams={setParams} />
      <Resource state={state}>
        {(rows) => (
          <>
            {state.meta && (
              <p className="muted" role="status">
                {amount(state.meta.total)} đơn hàng
              </p>
            )}
            {!rows.length && (
              <div className="panel stack">
                <p>{filtered ? 'Không có đơn hàng khớp bộ lọc.' : 'Làng chưa có đơn hàng nào.'}</p>
                {filtered && (
                  <p>
                    <Link to={adminOrderPath}>Xóa bộ lọc</Link>
                  </p>
                )}
              </div>
            )}
            {rows.map((order) => (
              <article className="panel stack buyerCard" key={order.id}>
                <p>
                  {order.code} · <Badge status={order.status} />
                  {order.overdue && (
                    <>
                      {' '}
                      · <Late />
                    </>
                  )}
                </p>
                <h2>
                  <Link to={adminOrderPath + '/' + order.id}>{order.rfq.title}</Link>
                </h2>
                <p>
                  {order.buyer.fullName} · {order.rfq.code} · {currency(order.totalAmount)}
                </p>
                <Progress {...order.progress} unit={order.rfq.unit} />
                <ul className={styles.tasks} aria-label={'Các xưởng của đơn ' + order.code}>
                  {order.tasks.map((task) => (
                    <li key={task.id}>
                      <strong>{task.workshop.name}</strong>: {amount(task.completedQuantity)}/
                      {amount(task.quantity)} {order.rfq.unit} · {labels[task.status]} · hạn{' '}
                      {date(task.dueDate)}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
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
    </>
  )
}

function Milestones({ task }) {
  const steps = [
    ['Bắt đầu', task.startedAt],
    ['Hoàn thành', task.completedAt],
    ['Bàn giao', task.handedOverAt],
  ].filter(([, at]) => at)
  if (!steps.length) return '—'
  return (
    <ul className={styles.milestones}>
      {steps.map(([label, at]) => (
        <li key={label}>
          {label}: {instant(at)}
        </li>
      ))}
    </ul>
  )
}

export function AdminOrderDetail() {
  const { id } = useParams()
  const state = useResource('/orders/' + encodeURIComponent(id))
  return (
    <Resource state={state}>
      {(order) => {
        const { rfq, buyer } = order
        return (
          <>
            <Link to={adminOrderPath}>Đơn hàng toàn làng</Link>
            <header>
              <p>
                {order.code} · <Badge status={order.status} />
                {order.overdue && (
                  <>
                    {' '}
                    · <Late />
                  </>
                )}
              </p>
              <h1>{rfq.title}</h1>
              <Link to={adminRfqPath + '/' + rfq.id}>Yêu cầu {rfq.code}</Link>
            </header>
            <section className="panel stack buyerCard">
              <h2>Thông tin đơn</h2>
              <dl className="buyerInfo">
                <div>
                  <dt>Người mua</dt>
                  <dd>{buyer.fullName}</dd>
                  <dd>{buyer.email}</dd>
                  {buyer.phone && <dd>{buyer.phone}</dd>}
                </div>
                <div>
                  <dt>Liên hệ nhận hàng</dt>
                  <dd>{rfq.contactName}</dd>
                  {rfq.contactPhone && <dd>{rfq.contactPhone}</dd>}
                </div>
                <div>
                  <dt>Địa chỉ giao</dt>
                  <dd>{rfq.deliveryAddress || '—'}</dd>
                </div>
                <div>
                  <dt>Hạn giao cho người mua</dt>
                  <dd>{rfq.dueAt ? instant(rfq.dueAt) : date(rfq.requiredBy)}</dd>
                </div>
                <div>
                  <dt>Tổng tiền</dt>
                  <dd>
                    <strong>{currency(order.totalAmount)}</strong>
                  </dd>
                </div>
                <div>
                  <dt>Tạo đơn lúc</dt>
                  <dd>{instant(order.createdAt)}</dd>
                  {order.receivedAt && <dd>Đã nhận hàng lúc {instant(order.receivedAt)}</dd>}
                </div>
              </dl>
              <h3>Tiến độ toàn đơn ({percent(order.progress)})</h3>
              <Progress {...order.progress} unit={rfq.unit} />
            </section>
            <section className="panel stack buyerCard">
              <h2>Phân công từng xưởng</h2>
              <DataTable
                name="Phân công từng xưởng"
                columns={[
                  'Xưởng',
                  'Lượng giao',
                  'Đã làm',
                  'Đơn giá',
                  'Thành tiền',
                  'Trạng thái',
                  'Hạn giao',
                  'Các mốc',
                  'Ghi chú',
                  'Lô sản xuất',
                ]}
                rows={order.tasks.map((task) => ({
                  id: task.id,
                  cells: [
                    <Link key="w" to={adminWorkshopPath + '/' + task.workshop.id}>
                      {task.workshop.name}
                    </Link>,
                    amount(task.quantity) + ' ' + rfq.unit,
                    amount(task.completedQuantity) + ' (' + percent(task) + ')',
                    currency(task.unitPrice),
                    currency(task.lineTotal),
                    <span key="s">
                      <Badge status={task.status} />
                      {task.overdue && (
                        <>
                          {' '}
                          <Late />
                        </>
                      )}
                    </span>,
                    date(task.dueDate),
                    <Milestones key="m" task={task} />,
                    task.progressNote || '—',
                    task.batchCode ? (
                      task.batchPublic ? (
                        <Link key="b" to={'/truy-xuat/' + task.batchCode}>
                          {task.batchCode}
                        </Link>
                      ) : (
                        <span key="b">
                          {task.batchCode} <span className="muted">(chưa công khai)</span>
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
