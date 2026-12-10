import { Link, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Badge, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Resource } from '../components/UI.jsx'
import { adminRfqPath } from './AdminArea.jsx'

// Nhãn phương án nhìn từ phía Ban quản lý (Buyer thấy "Chờ bạn duyệt").
export const planLabels = {
  DRAFT: 'Phương án nháp',
  PENDING_BUYER: 'Chờ Buyer duyệt',
  ACCEPTED: 'Buyer đã chấp nhận',
  REJECTED: 'Buyer đã từ chối',
}
const filters = [
  ['ACTIVE', 'Đang xử lý'],
  ['BIDDING', labels.BIDDING],
  ['SENT', labels.SENT],
  ['ACCEPTED', labels.ACCEPTED],
  ['IN_PRODUCTION', labels.IN_PRODUCTION],
  ['DELIVERED', labels.DELIVERED],
  ['all', 'Tất cả'],
]

// Việc Ban quản lý cần làm tiếp với RFQ này.
export function nextStep(rfq) {
  const plan = rfq.plans[0]
  if (rfq.status === 'SENT') return 'Chờ xưởng báo giá'
  if (rfq.status !== 'BIDDING') return 'Theo dõi đơn hàng'
  if (plan?.status === 'PENDING_BUYER') return 'Chờ Buyer duyệt phương án'
  if (plan?.status === 'DRAFT') return 'Hoàn thiện và gửi phương án'
  if (!rfq._count.bids) return 'Chờ xưởng báo giá'
  return plan?.status === 'REJECTED' ? 'Lập lại phương án chia đơn' : 'Lập phương án chia đơn'
}

export function AdminRfqList() {
  const [params] = useSearchParams()
  const status = params.get('status') ?? 'ACTIVE'
  const query = new URLSearchParams(params)
  if (status === 'all') query.delete('status')
  else query.set('status', status)
  const state = useResource('/admin/rfqs?' + query)
  return (
    <>
      <h1>Yêu cầu và chia đơn</h1>
      <nav className="actions" aria-label="Lọc yêu cầu báo giá theo trạng thái">
        {filters.map(([value, label]) => (
          <Button
            key={value}
            variant="secondary"
            to={adminRfqPath + '?status=' + value}
            aria-current={status === value ? 'page' : undefined}
          >
            {label}
          </Button>
        ))}
      </nav>
      <Resource state={state}>
        {(rows) => (
          <>
            {!rows.length && <p>Không có yêu cầu báo giá nào ở trạng thái này.</p>}
            {rows.map((rfq) => {
              const plan = rfq.plans[0]
              const due = rfq.dueAt ?? rfq.requiredBy
              return (
                <article className="panel stack buyerCard" key={rfq.id}>
                  <p>
                    {rfq.code} · <Badge status={rfq.status} />
                    {plan && (
                      <>
                        {' '}
                        · <span className="buyerBadge">{planLabels[plan.status]}</span>
                      </>
                    )}
                  </p>
                  <h2>
                    <Link to={adminRfqPath + '/' + rfq.id}>{rfq.title}</Link>
                  </h2>
                  <p>
                    {rfq.buyer.fullName}
                    {rfq.category && ' · ' + rfq.category.name} ·{' '}
                    {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}
                  </p>
                  <p className="muted">
                    Hạn báo giá {rfq.bidDeadline ? instant(rfq.bidDeadline) : '—'} · Hạn giao{' '}
                    {rfq.dueAt ? instant(due) : date(due)}
                  </p>
                  <p>
                    {rfq._count.invitations} xưởng được mời · {rfq._count.bids} báo giá
                  </p>
                  <p>
                    <Link to={adminRfqPath + '/' + rfq.id}>{nextStep(rfq)}</Link>
                  </p>
                </article>
              )
            })}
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
    </>
  )
}
