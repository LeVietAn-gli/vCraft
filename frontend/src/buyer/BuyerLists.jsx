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
  if (rfq.order?.status === 'READY') return 'Xác nhận đã nhận hàng'
  if (rfq.plan?.status === 'OFFERED') return 'Duyệt phương án chia đơn'
  return {
    DRAFT: 'Hoàn thiện và gửi yêu cầu',
    SENT: 'Chờ xưởng báo giá',
    BIDDING: 'Xem báo giá của các xưởng',
    BUYER_ACCEPTED: 'Theo dõi đơn hàng',
    IN_PRODUCTION: 'Xem tiến độ sản xuất',
    DELIVERED: 'Xem lại đơn đã nhận',
  }[rfq.status]
}
function RfqFilters({ params, setParams }) {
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
        <Field label="Mã hoặc tên yêu cầu">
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
        <Field label="Trạng thái">
          {(props) => (
            <select {...props} name="status" defaultValue={params.get('status') ?? ''}>
              <option value="">Tất cả trạng thái</option>
              {rfqStates.map((status) => (
                <option key={status} value={status}>
                  {labels[status]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Ngày tạo từ">
          {(props) => (
            <input {...props} name="from" type="date" defaultValue={params.get('from') ?? ''} />
          )}
        </Field>
        <Field label="Ngày tạo đến">
          {(props) => (
            <input {...props} name="to" type="date" defaultValue={params.get('to') ?? ''} />
          )}
        </Field>
        <Field label="Sắp xếp">
          {(props) => (
            <select {...props} name="sort" defaultValue={params.get('sort') ?? ''}>
              <option value="">Mới nhất</option>
              <option value="oldest">Cũ nhất</option>
              <option value="delivery">Hạn giao gần nhất</option>
            </select>
          )}
        </Field>
      </div>
      <div className="actions">
        <Button type="submit">Áp dụng</Button>
        <Button
          variant="secondary"
          onClick={(event) => {
            event.currentTarget.form.reset()
            setParams({})
          }}
        >
          Xóa bộ lọc
        </Button>
      </div>
    </form>
  )
}
export function BuyerList({ orders = false }) {
  const [params, setParams] = useSearchParams()
  const { state: locationState } = useLocation()
  const path = orders ? orderPath : rfqPath
  const query = new URLSearchParams(params)
  if (!query.has('pageSize') && !query.has('limit')) query.set('pageSize', '12')
  const state = useResource((orders ? '/buyer/orders?' : '/buyer/rfqs?') + query)
  return (
    <>
      <header className="actions">
        <h1>{orders ? 'Đơn hàng của tôi' : 'Yêu cầu báo giá của tôi'}</h1>
        {!orders && <Button to="/buyer/moi">Tạo yêu cầu báo giá</Button>}
      </header>
      {!orders && locationState?.notice && <p role="status">{locationState.notice}</p>}
      {orders ? (
        <Field label="Lọc theo trạng thái">
          {(props) => (
            <select
              {...props}
              value={params.get('status') || ''}
              onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
            >
              <option value="">Tất cả trạng thái</option>
              {orderStates.map((s) => (
                <option key={s} value={s}>
                  {labels[s]}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : (
        <RfqFilters params={params} setParams={setParams} />
      )}
      <Resource state={state}>
        {(rows) => (
          <>
            {!orders && <p role="status">{state.meta.total} yêu cầu</p>}
            {!rows.length && (
              <p>{orders ? 'Chưa có đơn hàng phù hợp.' : 'Chưa có yêu cầu báo giá phù hợp.'}</p>
            )}
            {rows.map((row) => (
              <article className="panel buyerCard" key={row.id}>
                <p>
                  {row.code} · <Badge status={row.status} />
                </p>
                {!orders && <p>Hạn giao: {date(row.requiredBy)}</p>}
                <h2>
                  <Link to={path + '/' + row.id}>{row.title || row.rfq.title}</Link>
                </h2>
                <p>
                  {orders
                    ? currency(row.totalAmount)
                    : row.quantity.toLocaleString('vi-VN') + ' ' + row.unit}
                </p>
                {!orders && (
                  <Link to={row.order ? orderPath + '/' + row.order.id : path + '/' + row.id}>
                    {nextStep(row)}
                  </Link>
                )}
              </article>
            ))}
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
