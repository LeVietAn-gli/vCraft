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
  return (
    <div className="buyerScroll" role="region" aria-label={name} tabIndex={0}>
      <table className="buyerTable" aria-label={name}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th scope="col" key={c}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, cells }) => (
            <tr key={id}>
              {cells.map((value, i) => (
                <td key={columns[i]}>{value}</td>
              ))}
            </tr>
          ))}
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
  const [sort, setSort] = useState('price')
  const { invitations, workflow, quantity, unit, plan } = rfq
  const chosen = new Set(plan?.status === 'ACCEPTED' ? plan.items.map(({ bidId }) => bidId) : [])
  const quoted = invitations.filter(({ bid }) => bid)
  const waiting = invitations.filter(({ bid }) => !bid)
  const sorted = [...quoted].sort((a, b) => compareBids[sort](a.bid, b.bid))
  const committed = workflow?.committedQuantity ?? 0
  return (
    <section className="panel buyerCard">
      <h2>So sánh báo giá</h2>
      <p>
        {invitations.length} xưởng được mời · {quoted.length} đã phản hồi · {waiting.length} chưa
        phản hồi
      </p>
      {workflow && (
        <p>
          Cam kết hợp lệ: {committed}/{quantity} {unit} ({Math.round((committed / quantity) * 100)}
          %).
        </p>
      )}
      {quoted.length > 0 && (
        <Field label="Sắp xếp báo giá">
          {(props) => (
            <select {...props} value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="price">Đơn giá thấp nhất</option>
              <option value="quantity">Số lượng cam kết lớn nhất</option>
              <option value="completion">Hạn hoàn thành gần nhất</option>
            </select>
          )}
        </Field>
      )}
      {invitations.length ? (
        <DataTable
          name="So sánh báo giá"
          columns={[
            'Xưởng',
            'Lời mời',
            'Báo giá',
            'Cam kết',
            'Đơn giá',
            'Thành tiền',
            'Hoàn thành dự kiến',
            'Ghi chú',
          ]}
          rows={[...sorted, ...waiting].map(({ id, status, workshop, bid }) => ({
            id,
            cells: [
              <Link to={'/xuong/' + workshop.slug}>{workshop.name}</Link>,
              labels[status],
              !bid
                ? 'Chưa chào giá'
                : chosen.size
                  ? chosen.has(bid.id)
                    ? 'Được chọn'
                    : 'Không được chọn'
                  : bid.countsTowardCapacity
                    ? 'Hợp lệ'
                    : 'Không tính vào năng lực hiện tại',
              bid?.quantityOffered ?? '—',
              bid ? currency(bid.unitPrice) : '—',
              bid ? currency(bid.lineTotal) : '—',
              bid ? instant(bid.completionAt) : '—',
              bid?.note || '—',
            ],
          }))}
        />
      ) : (
        <p>Chưa có báo giá từ xưởng.</p>
      )}
    </section>
  )
}
function ActionFailure({ message, reload }) {
  return (
    <div role="alert">
      <p className="error">{message}</p>
      <Button variant="secondary" onClick={reload}>
        Tải trạng thái mới nhất
      </Button>
    </div>
  )
}
function PlanAllocations({ plan }) {
  return (
    <DataTable
      name="Phân bổ theo xưởng"
      columns={['Xưởng', 'Số lượng', 'Đơn giá', 'Thành tiền', 'Hạn hoàn thành']}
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
  const state = useResource('/buyer/rfqs/' + rfqId + '/plans')
  return (
    <Resource state={state}>
      {(plans) => {
        const history = plans.filter(({ id }) => id !== currentId)
        if (!history.length) return <p>Chưa có phương án trước đó.</p>
        return history.map((plan) => (
          <details className="panel" key={plan.id}>
            <summary>
              {instant(plan.sentAt)} · {labels[plan.status]} · {currency(plan.totalAmount)}
            </summary>
            <p>
              Tạo: {instant(plan.createdAt)} · Gửi: {instant(plan.sentAt)} · Quyết định:{' '}
              {plan.decidedAt ? instant(plan.decidedAt) : '—'}
            </p>
            <p>Tổng số lượng: {plan.totalQuantity}</p>
            {plan.rejectReason && <p>Lý do từ chối: {plan.rejectReason}</p>}
            <PlanAllocations plan={plan} />
          </details>
        ))
      }}
    </Resource>
  )
}
function Plan({ rfqId, plan, budget, issue, onChange }) {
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
      <h2>Phương án chia đơn</h2>
      <p>
        <Badge status={plan.status} />
      </p>
      <PlanAllocations plan={plan} />
      <p>
        Tổng số lượng <strong>{plan.totalQuantity}</strong> · Tổng tiền{' '}
        <strong>{currency(plan.totalAmount)}</strong>
      </p>
      {plan.sentAt && (
        <p>
          Tạo: {instant(plan.createdAt)} · Gửi: {instant(plan.sentAt)}
          {plan.decidedAt && ' · Quyết định: ' + instant(plan.decidedAt)}
        </p>
      )}
      {budget ? (
        <p>
          Ngân sách: {currency(budget.amount)}. {budget.overBudget ? 'Vượt' : 'Còn'}{' '}
          {currency(budget.difference)}.
          {budget.usedPercent !== null &&
            ' Đã sử dụng ' + Number(budget.usedPercent).toLocaleString('vi-VN') + '% ngân sách.'}
        </p>
      ) : (
        <p>RFQ chưa đặt ngân sách.</p>
      )}
      {plan.rejectReason && <p>Lý do từ chối · {plan.rejectReason}</p>}
      {issue && <p role="status">Phương án không còn hợp lệ. {issue}</p>}
      {plan.status === 'OFFERED' && (
        <div className="actions">
          <Button
            disabled={Boolean(issue)}
            onClick={() => {
              setError('')
              setAction('accept')
            }}
          >
            Chấp nhận
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setError('')
              setAction('reject')
            }}
          >
            Từ chối
          </Button>
        </div>
      )}
      {action && (
        <Dialog
          title={action === 'accept' ? 'Chấp nhận phương án?' : 'Từ chối phương án?'}
          close={(event) => {
            if (busy) event.preventDefault()
            else setAction('')
          }}
        >
          {action === 'accept' ? (
            <>
              <p>
                Đơn hàng sẽ được tạo với tổng giá trị <strong>{currency(plan.totalAmount)}</strong>.
              </p>
              {budget?.overBudget && (
                <p role="alert">Phương án vượt ngân sách {currency(budget.difference)}.</p>
              )}
            </>
          ) : (
            <Field label="Lý do từ chối (tùy chọn)">
              {(props) => (
                <textarea
                  {...props}
                  maxLength={800}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              )}
            </Field>
          )}
          {error && <ActionFailure message={error} reload={onChange} />}
          <Button disabled={busy} onClick={decide}>
            {action === 'accept' ? 'Xác nhận đặt hàng' : 'Xác nhận từ chối'}
          </Button>
        </Dialog>
      )}
    </section>
  )
}
function SendDraft({ id, reload, onSent }) {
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
        Gửi yêu cầu
      </Button>
      {error && <ActionFailure message={error} reload={reload} />}
    </>
  )
}
function RfqWorkflowStatus({ rfq }) {
  const { workflow, invitations, plan, quantity, unit } = rfq
  if (!workflow) return null
  const quoted = invitations.filter(({ bid }) => bid).length
  return (
    <section className="panel stack">
      <h2>Tình trạng báo giá</h2>
      {!invitations.length && (
        <p>
          {workflow.noMatchingWorkshops ? 'Chưa có xưởng phù hợp.' : 'Chưa gửi lời mời cho xưởng.'}{' '}
          Ban quản lý có thể bổ sung lời mời.
        </p>
      )}
      {invitations.length > 0 && quoted === 0 && <p>Chưa có xưởng phản hồi.</p>}
      {quoted > 0 && quoted < invitations.length && (
        <p>
          Đã có {quoted}/{invitations.length} xưởng phản hồi.
        </p>
      )}
      {quoted > 0 && workflow.committedQuantity < quantity && (
        <p>
          Cam kết hợp lệ mới đạt {workflow.committedQuantity}/{quantity} {unit}.
        </p>
      )}
      {workflow.bidClosed && <p>Đã hết hạn nhận báo giá.</p>}
      {plan?.status === 'REJECTED' && (
        <p>Phương án đã bị từ chối. Đang chờ Ban quản lý lập phương án mới.</p>
      )}
      {!plan && quoted > 0 && workflow.committedQuantity >= quantity && (
        <p>Đang chờ Ban quản lý lập phương án chia đơn.</p>
      )}
    </section>
  )
}
export function RfqDetail() {
  const { id } = useParams(),
    state = useResource('/buyer/rfqs/' + id)
  const location = useLocation()
  const [notice, setNotice] = useState(null)
  return (
    <Resource state={state}>
      {(r) => (
        <>
          <Link to={rfqPath}>Yêu cầu của tôi</Link>
          {(notice?.id === id || location.state?.notice) && (
            <p role="status">{notice?.id === id ? notice.message : location.state.notice}</p>
          )}
          <header>
            <p>
              {r.code} · <Badge status={r.status} />
            </p>
            <h1>{r.title}</h1>
            <ol aria-label="Các bước của yêu cầu" className="buyerSteps">
              {rfqStates.map((s) => (
                <li key={s} aria-current={s === r.status ? 'step' : undefined}>
                  {labels[s]}
                </li>
              ))}
            </ol>
          </header>
          <section className="panel stack buyerCard">
            <h2>Thông tin yêu cầu</h2>
            <p>{r.description}</p>
            <dl className="buyerInfo">
              {Object.entries({
                'Danh mục': r.category?.name || 'Chưa chọn',
                'Số lượng': r.quantity + ' ' + r.unit,
                'Ngân sách': r.budgetMax == null ? 'Chưa đặt' : currency(r.budgetMax),
                'Hạn báo giá': r.bidDeadline ? instant(r.bidDeadline) : '—',
                'Ngày cần hàng': date(r.requiredBy),
                'Liên hệ': [r.contactName, r.contactPhone].filter(Boolean).join(' · '),
                'Địa chỉ giao': r.deliveryAddress,
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {r.referenceProduct && (
              <Link to={'/san-pham/' + r.referenceProduct.slug}>{r.referenceProduct.name}</Link>
            )}
            {r.workshop && (
              <Link to={'/xuong/' + r.workshop.slug}>Xưởng tham khảo: {r.workshop.name}</Link>
            )}
            <div className="actions">
              {r.status === 'DRAFT' && (
                <Button variant="secondary" to={rfqPath + '/' + id + '/sua'}>
                  Sửa bản nháp
                </Button>
              )}
              {r.status === 'DRAFT' && (
                <SendDraft
                  id={id}
                  reload={state.reload}
                  onSent={() => setNotice({ id, message: 'Đã gửi yêu cầu báo giá.' })}
                />
              )}
              <RfqActions
                rfq={r}
                onContactSaved={() => {
                  setNotice({ id, message: 'Đã lưu thông tin liên hệ.' })
                  state.reload()
                }}
              />
              {r.order && <Button to={orderPath + '/' + r.order.id}>Xem đơn hàng</Button>}
            </div>
          </section>
          <RfqImages key={r.id} rfqId={r.id} editable={r.status === 'DRAFT'} />
          {r.status !== 'DRAFT' && (
            <>
              <RfqWorkflowStatus rfq={r} />
              <section className="panel">
                <h2>Xưởng được mời</h2>
                {r.invitations.length > 0 && (
                  <ul>
                    {r.invitations.map((i) => (
                      <li key={i.id}>
                        <Link to={'/xuong/' + i.workshop.slug}>{i.workshop.name}</Link> ·{' '}
                        {labels[i.status]}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <BidTable rfq={r} />
              {r.plan ? (
                <Plan
                  key={r.plan.id}
                  rfqId={r.id}
                  plan={r.plan}
                  budget={r.budgetAnalysis}
                  issue={r.workflow?.planIssue}
                  onChange={state.reload}
                />
              ) : (
                <p>Chưa có phương án chia đơn được gửi.</p>
              )}
              <section className="stack" aria-label="Lịch sử phương án">
                <h2>Lịch sử phương án</h2>
                <PlanHistory rfqId={r.id} currentId={r.plan?.id} />
              </section>
            </>
          )}
        </>
      )}
    </Resource>
  )
}
function Receipt({ order, reload }) {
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
        Xác nhận đã nhận hàng
      </Button>
      {open && (
        <Dialog
          title="Bạn đã nhận đủ hàng?"
          close={(event) => {
            if (busy) event.preventDefault()
            else setOpen(false)
          }}
        >
          <p>Xác nhận hoàn tất đơn {order.code}.</p>
          {error && <ActionFailure message={error} reload={reload} />}
          <Button onClick={receive} disabled={busy}>
            Đã nhận đủ hàng
          </Button>
        </Dialog>
      )}
    </div>
  )
}
function OrderFacts({ order }) {
  return (
    <dl className="buyerInfo">
      {Object.entries({
        'Mã đơn': order.code,
        'Mã RFQ': order.rfq.code,
        'Trạng thái': labels[order.status],
        'Ngày tạo': instant(order.createdAt),
        'Hạn giao': order.rfq.dueAt ? instant(order.rfq.dueAt) : date(order.rfq.requiredBy),
        'Số lượng': order.rfq.quantity + ' ' + order.rfq.unit,
        'Tổng tiền': currency(order.totalAmount),
        'Người mua': order.buyer.fullName + ' · ' + order.buyer.email,
        'Người nhận': order.rfq.contactName,
        'Điện thoại': order.rfq.contactPhone || '—',
        'Địa chỉ giao': order.rfq.deliveryAddress || '—',
        'Đã nhận hàng lúc': order.deliveredAt ? instant(order.deliveredAt) : '—',
      }).map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
function OrderPrint({ order }) {
  return (
    <article className="buyerOrderPrint">
      <img src="/brand/logo.svg" alt="vCraft" width="145" height="40" />
      <h1>Phiếu đặt hàng {order.code}</h1>
      <p>{order.rfq.title}</p>
      <OrderFacts order={order} />
      <h2>Phân bổ theo xưởng</h2>
      <DataTable
        name="Phân bổ đơn hàng"
        columns={['Xưởng', 'Số lượng', 'Đơn giá', 'Thành tiền']}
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
  const { id } = useParams(),
    state = useResource('/buyer/orders/' + id)
  return (
    <Resource state={state}>
      {(order) => (
        <>
          <div className="stack buyerOrderScreen">
            <Link to={orderPath}>Đơn hàng của tôi</Link>
            <header>
              <p>
                {order.code} · <Badge status={order.status} />
              </p>
              <h1>{order.rfq.title}</h1>
              <Link to={rfqPath + '/' + order.rfq.id}>Yêu cầu {order.rfq.code}</Link>
            </header>
            <section className="panel stack">
              <h2>Thông tin đơn hàng và giao nhận</h2>
              <OrderFacts order={order} />
              {order.deliveryWarning && (
                <p role="status">
                  {order.deliveryWarning === 'OVERDUE'
                    ? 'Đơn hàng đã quá hạn giao.'
                    : 'Đơn hàng sắp đến hạn giao.'}
                </p>
              )}
              <div>
                <Button variant="secondary" onClick={() => window.print()}>
                  In phiếu đặt hàng
                </Button>
              </div>
            </section>
            <section className="panel buyerCard">
              <h2>Tiến độ toàn đơn</h2>
              <p>Sản xuất</p>
              <Progress
                {...order.progress}
                unit={order.rfq.unit}
                label="Tiến độ sản xuất toàn đơn"
              />
              <p>Bàn giao</p>
              <Progress
                {...order.handoverProgress}
                unit={order.rfq.unit}
                label="Tiến độ bàn giao toàn đơn"
              />
              {!order.deliveredAt && <Receipt order={order} reload={state.reload} />}
            </section>
            <h2>Tiến độ từng xưởng</h2>
            {order.tasks.map((t) => (
              <article key={t.id} className="panel buyerCard">
                <h3>
                  <Link to={'/xuong/' + t.workshop.slug}>{t.workshop.name}</Link>
                </h3>
                <p>
                  <Badge status={t.status} /> · Hạn sản xuất{' '}
                  {t.completionAt ? instant(t.completionAt) : date(t.dueDate)}
                </p>
                <Progress
                  completedQuantity={t.completedQuantity}
                  quantity={t.quantity}
                  unit={order.rfq.unit}
                  label={'Tiến độ sản xuất ' + t.workshop.name}
                />
                <dl className="buyerInfo">
                  {Object.entries({
                    'Đơn giá': currency(t.unitPrice),
                    'Thành tiền': currency(t.lineTotal),
                    'Bắt đầu': t.startedAt ? instant(t.startedAt) : '—',
                    'Hoàn thành': t.completedAt ? instant(t.completedAt) : '—',
                    'Bàn giao': t.handedOverAt ? instant(t.handedOverAt) : '—',
                  }).map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                {t.productionOverdue && <p>Đã quá hạn sản xuất.</p>}
                {t.status === 'COMPLETED' && <p>Đã sản xuất xong, đang chờ bàn giao.</p>}
                {t.handoverTiming && (
                  <p>
                    {t.handoverTiming === 'LATE'
                      ? 'Bàn giao trễ hạn giao hàng.'
                      : 'Bàn giao đúng hạn giao hàng.'}
                  </p>
                )}
                {t.progressNote && <p>{t.progressNote}</p>}
                {t.batchCode && (
                  <Link to={'/truy-xuat/' + t.batchCode}>Nhật ký lô {t.batchCode}</Link>
                )}
              </article>
            ))}
          </div>
          <OrderPrint order={order} />
        </>
      )}
    </Resource>
  )
}
