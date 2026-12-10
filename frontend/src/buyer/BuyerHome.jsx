import { Link } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { Badge, date, instant, orderPath, Progress, rfqPath } from './BuyerUI.jsx'

const summaries = {
  rfqs: 'Yêu cầu báo giá',
  drafts: 'Bản nháp',
  bidding: 'Đang báo giá',
  pending: 'Chờ duyệt phương án',
  production: 'Đang sản xuất',
  ready: 'Chờ nhận hàng',
  delivered: 'Đã hoàn thành',
}
function WorkLinks({ rows, label, orders }) {
  if (!rows.length) return null
  return (
    <div>
      <h3>{label}</h3>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <Link to={(orders ? orderPath : rfqPath) + '/' + row.id}>
              {row.code} · {row.rfq?.title ?? row.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
export function BuyerDashboard() {
  const state = useResource('/buyer/dashboard')
  return (
    <section className="stack">
      <div className="actions">
        <h1>Tổng quan</h1>
        <Button to="/buyer/moi">Tạo yêu cầu báo giá</Button>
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
                {Object.entries(summaries).map(([key, label]) => (
                  <div key={key} className="panel">
                    <dt>{label}</dt>
                    <dd>{data.counts[key].toLocaleString('vi-VN')}</dd>
                  </div>
                ))}
              </dl>
              <section className="panel stack">
                <h2>Việc cần xử lý</h2>
                {!hasWork && <p>Chưa có việc cần xử lý.</p>}
                <WorkLinks rows={data.drafts} label="Hoàn thiện bản nháp" />
                <WorkLinks rows={data.pendingRfqs} label="Duyệt phương án" />
                <WorkLinks rows={data.dueRfqs} label="Sắp hết hạn nhận báo giá" />
                <WorkLinks rows={data.dueOrders} label="Đơn sắp đến hạn giao" orders />
                <WorkLinks rows={data.readyOrders} label="Xác nhận đã nhận hàng" orders />
              </section>
              <section className="panel stack">
                <h2>Yêu cầu gần đây</h2>
                {!data.recentRfqs.length && <p>Chưa có yêu cầu báo giá.</p>}
                {data.recentRfqs.map((row) => (
                  <div key={row.id} className="actions">
                    <Link to={rfqPath + '/' + row.id}>
                      {row.code} · {row.title}
                    </Link>
                    <Badge status={row.status} />
                  </div>
                ))}
              </section>
              <section className="stack">
                <h2>Đơn hàng đang thực hiện</h2>
                {!data.activeOrders.length && <p>Chưa có đơn hàng đang thực hiện.</p>}
                {data.activeOrders.map((order) => (
                  <article key={order.id} className="panel">
                    <h3>
                      <Link to={orderPath + '/' + order.id}>
                        {order.code} · {order.rfq.title}
                      </Link>
                    </h3>
                    <p>
                      <Badge status={order.status} /> · Hạn giao{' '}
                      {order.rfq.dueAt ? instant(order.rfq.dueAt) : date(order.rfq.requiredBy)}
                    </p>
                    <div className="buyerInfo">
                      <div>
                        Sản xuất{' '}
                        <Progress
                          {...order.production}
                          unit={order.rfq.unit}
                          label={'Tiến độ sản xuất ' + order.code}
                        />
                      </div>
                      <div>
                        Bàn giao{' '}
                        <Progress
                          {...order.handover}
                          unit={order.rfq.unit}
                          label={'Tiến độ bàn giao ' + order.code}
                        />
                      </div>
                    </div>
                  </article>
                ))}
              </section>
            </>
          )
        }}
      </Resource>
    </section>
  )
}

const eventLabels = {
  BID: 'Xưởng gửi báo giá',
  PLAN_PENDING: 'Có phương án mới cần duyệt',
  PLAN: 'Ban quản lý gửi phương án',
  PRODUCTION_STARTED: 'Bắt đầu sản xuất',
  TASK_COMPLETED: 'Xưởng hoàn thành sản xuất',
  TASK_HANDED_OVER: 'Xưởng đã bàn giao',
  ORDER_READY: 'Tất cả xưởng đã bàn giao',
}
export function BuyerNotifications() {
  const state = useResource('/buyer/notifications')
  return (
    <section className="stack">
      <div className="actions">
        <h1>Thông báo</h1>
        <Button onClick={state.reload} variant="secondary">
          Cập nhật
        </Button>
      </div>
      <Resource state={state}>
        {({ events, dueRfqs, dueOrders }) => (
          <>
            {(dueRfqs.length > 0 || dueOrders.length > 0) && (
              <section className="panel stack">
                <h2>Thời hạn sắp tới</h2>
                <WorkLinks rows={dueRfqs} label="RFQ sắp hết hạn" />
                <WorkLinks rows={dueOrders} label="Đơn sắp đến hạn giao" orders />
              </section>
            )}
            {!events.length && <p>Chưa có thông báo nghiệp vụ.</p>}
            {events.map(({ id, kind, at, rfq, order, workshop }) => (
              <article key={id} className="panel">
                <h2>
                  {eventLabels[kind]}
                  {kind === 'ORDER_READY' && order.status === 'READY'
                    ? ' · Chờ xác nhận nhận hàng'
                    : ''}
                </h2>
                <p>
                  <time dateTime={at}>{instant(at)}</time>
                  {workshop && ' · ' + workshop}
                </p>
                <Link to={order ? orderPath + '/' + order.id : rfqPath + '/' + rfq.id}>
                  {order ? order.code + ' · ' + order.rfq.title : rfq.code + ' · ' + rfq.title}
                </Link>
              </article>
            ))}
          </>
        )}
      </Resource>
    </section>
  )
}
