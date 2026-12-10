import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { DataTable } from '../buyer/BuyerDetails.jsx'
import { RfqImages } from '../buyer/RfqImages.jsx'
import { Badge, currency, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { adminRfqPath } from './AdminArea.jsx'
import { nextStep, planLabels } from './AdminRfqs.jsx'
import { InviteWorkshops } from './RfqWorkflow.jsx'
import styles from './AdminAllocation.module.css'

const invitationLabels = { INVITED: 'Chưa xem', VIEWED: 'Đã xem, chưa báo giá' }

function Overview({ rfq }) {
  const due = rfq.dueAt ?? rfq.requiredBy
  return (
    <section className="panel stack">
      <h2>Yêu cầu của người mua</h2>
      <p>{rfq.description}</p>
      <p>
        {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit}
        {rfq.category && ' · ' + rfq.category.name}
        {rfq.budgetMax && ' · Ngân sách tối đa ' + currency(rfq.budgetMax)}
      </p>
      <p>
        Hạn báo giá {rfq.bidDeadline ? instant(rfq.bidDeadline) : '—'} · Hạn giao{' '}
        {rfq.dueAt ? instant(due) : date(due)}
      </p>
      <p>
        {rfq.buyer.fullName} · {rfq.buyer.email}
        {rfq.buyer.phone && ' · ' + rfq.buyer.phone} · Giao tới {rfq.deliveryAddress}
      </p>
    </section>
  )
}

function Bids({ rfq }) {
  const quoted = new Set(rfq.bids.map((bid) => bid.workshop.id))
  const waiting = rfq.invitations.filter(({ workshopId }) => !quoted.has(workshopId))
  return (
    <section className="panel stack">
      <h2>Báo giá của các xưởng</h2>
      {rfq.bids.length ? (
        <DataTable
          name="Báo giá của các xưởng"
          columns={['Xưởng', 'Nhận làm', 'Đơn giá', 'Hoàn thành trước', 'Nếu nhận hết']}
          rows={rfq.bids.map((bid) => ({
            id: bid.id,
            cells: [
              <>
                {bid.workshop.name}
                {bid.notes && <span className="muted"> · {bid.notes}</span>}
              </>,
              bid.quantity.toLocaleString('vi-VN') + ' ' + rfq.unit,
              currency(bid.unitPrice),
              bid.completionAt ? instant(bid.completionAt) : bid.leadTimeDays + ' ngày',
              currency(bid.lineTotal),
            ],
          }))}
        />
      ) : (
        <p>Chưa có xưởng nào gửi báo giá.</p>
      )}
      {waiting.length > 0 && (
        <p className="muted">
          Chưa báo giá:{' '}
          {waiting
            .map(({ workshop, status }) => workshop.name + ' (' + invitationLabels[status] + ')')
            .join(', ')}
        </p>
      )}
    </section>
  )
}

function PlanSummary({ rfq, plan }) {
  return (
    <section className="panel stack">
      <h2>
        Phương án gần nhất · <span className="buyerBadge">{planLabels[plan.status]}</span>
      </h2>
      <DataTable
        name="Phương án chia đơn"
        columns={['Xưởng', 'Số lượng', 'Đơn giá', 'Thành tiền']}
        rows={plan.items.map((item) => ({
          id: item.id,
          cells: [
            item.workshop.name,
            item.quantity.toLocaleString('vi-VN') + ' ' + rfq.unit,
            currency(item.unitPrice),
            currency(item.lineTotal),
          ],
        }))}
      />
      <p>
        Tổng <strong>{plan.totalQuantity.toLocaleString('vi-VN')}</strong> {rfq.unit} ·{' '}
        <strong>{currency(plan.totalAmount)}</strong>
      </p>
      {plan.sentAt && <p className="muted">Gửi cho Buyer lúc {instant(plan.sentAt)}</p>}
      {plan.status === 'REJECTED' && (
        <p>
          Buyer từ chối{plan.decidedAt && ' lúc ' + instant(plan.decidedAt)}
          {plan.rejectReason ? ': ' + plan.rejectReason : ' (không ghi lý do).'}
        </p>
      )}
    </section>
  )
}

// Server details point at allocations.<i>.<field>; map them back to the bid of that row.
function rowErrors(details, sent) {
  const errors = {}
  for (const { field, message } of details ?? []) {
    const [, index] = field.split('.')
    const bidId = sent[Number(index)]?.bidId
    if (bidId) errors[bidId] = message
  }
  return errors
}

function Allocation({ rfq, plan, path, notify }) {
  const draft = plan && ['DRAFT', 'REJECTED'].includes(plan.status) ? plan : null
  const saved = Object.fromEntries((draft?.items ?? []).map((i) => [i.bidId, String(i.quantity)]))
  const [values, setValues] = useState(() =>
    Object.fromEntries(rfq.bids.map((bid) => [bid.id, saved[bid.id] ?? ''])),
  )
  const [errors, setErrors] = useState({})
  const [totalError, setTotalError] = useState('')
  const [busy, setBusy] = useState(false)

  const rows = rfq.bids.map((bid) => ({ bid, quantity: Number(values[bid.id]) || 0 }))
  const allocated = rows.reduce((sum, { quantity }) => sum + quantity, 0)
  const amount = rows.reduce((sum, { bid, quantity }) => sum + quantity * Number(bid.unitPrice), 0)
  const gap = rfq.quantity - allocated
  const state = gap === 0 ? styles.match : gap < 0 ? styles.over : ''
  const progress =
    gap === 0
      ? 'Đã chia đủ.'
      : gap > 0
        ? 'Còn thiếu ' + gap.toLocaleString('vi-VN') + ' ' + rfq.unit + '.'
        : 'Vượt ' + (-gap).toLocaleString('vi-VN') + ' ' + rfq.unit + '.'
  const unchanged =
    plan?.status === 'DRAFT' &&
    rows.every(({ bid, quantity }) => quantity === (Number(saved[bid.id]) || 0))
  const canSend = unchanged && gap === 0
  const sendHint =
    !plan || plan.status !== 'DRAFT'
      ? 'Lưu phương án nháp trước khi gửi.'
      : !unchanged
        ? 'Có thay đổi chưa lưu.'
        : gap !== 0
          ? 'Tổng phân bổ chưa khớp số lượng yêu cầu.'
          : ''

  async function save(event) {
    event.preventDefault()
    const allocations = rows
      .filter(({ quantity }) => quantity > 0)
      .map(({ bid, quantity }) => ({ bidId: bid.id, quantity }))
    setErrors({})
    setTotalError('')
    notify(null)
    if (!allocations.length) {
      setTotalError('Nhập số lượng cho ít nhất một xưởng.')
      return
    }
    setBusy(true)
    try {
      await apiFetch(path + '/plan', { method: 'PUT', body: { allocations } })
      notify({ text: 'Đã lưu phương án nháp.' }, true)
    } catch (e) {
      const byRow = rowErrors(e.details, allocations)
      setErrors(byRow)
      const total = e.details?.find(({ field }) => field === 'allocations')
      if (total || !Object.keys(byRow).length) setTotalError(total?.message ?? e.message)
      if (e.status === 409 && !Object.keys(byRow).length)
        notify({ text: e.message, failed: true }, true)
    } finally {
      setBusy(false)
    }
  }

  async function send() {
    notify(null)
    setBusy(true)
    try {
      await apiFetch(path + '/offer', { method: 'POST', body: { planId: plan.id } })
      notify({ text: 'Đã gửi phương án cho Buyer. Báo giá trong phương án đã được khóa.' }, true)
    } catch (e) {
      notify(
        {
          text:
            e.code === 'PLAN_STALE'
              ? 'Báo giá đã thay đổi sau khi lưu phương án. Hãy kiểm tra và lưu lại trước khi gửi.'
              : e.message,
          failed: true,
        },
        true,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel stack" onSubmit={save}>
      <h2>Phân bổ số lượng</h2>
      {rows.map(({ bid, quantity }) => (
        <div className={styles.row} key={bid.id}>
          <Field
            label={bid.workshop.name + ' (tối đa ' + bid.quantity.toLocaleString('vi-VN') + ')'}
            error={errors[bid.id]}
          >
            {(props) => (
              <input
                {...props}
                type="number"
                inputMode="numeric"
                min={0}
                max={bid.quantity}
                step={1}
                value={values[bid.id]}
                onChange={(e) => setValues((old) => ({ ...old, [bid.id]: e.target.value }))}
              />
            )}
          </Field>
          <span className="muted">
            {quantity > 0
              ? quantity.toLocaleString('vi-VN') +
                ' × ' +
                currency(bid.unitPrice) +
                ' = ' +
                currency(quantity * Number(bid.unitPrice))
              : 'Không phân bổ'}
          </span>
        </div>
      ))}
      <div className={'stack ' + state} role="status">
        <p>
          Đã chia <strong>{allocated.toLocaleString('vi-VN')}</strong> /{' '}
          {rfq.quantity.toLocaleString('vi-VN')} {rfq.unit} · {progress}
        </p>
        <div className={styles.bar} aria-hidden="true">
          <div
            className={styles.fill}
            style={{ width: Math.min(100, (allocated / rfq.quantity) * 100) + '%' }}
          />
        </div>
        <p>Tổng tiền dự kiến {currency(amount)}</p>
      </div>
      {totalError && (
        <p role="alert" className="error">
          {totalError}
        </p>
      )}
      <div className="actions">
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy ? 'Đang xử lý…' : 'Lưu phương án nháp'}
        </Button>
        <Button disabled={busy || !canSend} onClick={send}>
          Gửi cho Buyer
        </Button>
      </div>
      {sendHint && <p className="muted">{sendHint}</p>}
    </form>
  )
}

function Detail({ rfq, path, notify, reload }) {
  const plan = rfq.plans[0]
  const editable = rfq.status === 'BIDDING' && plan?.status !== 'PENDING_BUYER'
  return (
    <>
      <p>
        <Link to={adminRfqPath}>Danh sách yêu cầu</Link>
      </p>
      <header className="stack">
        <p>
          {rfq.code} · <Badge status={rfq.status} />
        </p>
        <h1>{rfq.title}</h1>
        <p>
          Việc tiếp theo: <strong>{nextStep({ ...rfq, _count: { bids: rfq.bids.length } })}</strong>
        </p>
      </header>
      <Overview rfq={rfq} />
      <RfqImages rfqId={rfq.id} />
      {plan && (plan.status !== 'DRAFT' || !editable) && <PlanSummary rfq={rfq} plan={plan} />}
      <div className={styles.columns}>
        <Bids rfq={rfq} />
        {editable && rfq.bids.length > 0 && (
          <Allocation
            key={[plan?.id, plan?.updatedAt].join('|')}
            rfq={rfq}
            plan={plan}
            path={path}
            notify={notify}
          />
        )}
      </div>
      {['SENT', 'BIDDING'].includes(rfq.status) && plan?.status !== 'PENDING_BUYER' && (
        <section className="stack">
          <h2>Mời thêm xưởng</h2>
          <InviteWorkshops path={path} rfq={rfq} reload={reload} />
        </section>
      )}
      {!['SENT', 'BIDDING'].includes(rfq.status) && (
        <p className="muted">Yêu cầu đang ở trạng thái {labels[rfq.status]}, không còn chia đơn.</p>
      )}
    </>
  )
}

export function AdminRfqDetail() {
  const { id } = useParams()
  const path = '/admin/rfqs/' + id
  const state = useResource(path)
  // Kept outside Resource so the message survives the reload after saving or sending.
  const [notice, setNotice] = useState(null)
  const { reload } = state
  return (
    <>
      {notice?.id === id && (
        <p
          role={notice.failed ? 'alert' : 'status'}
          className={'panel' + (notice.failed ? ' error' : '')}
        >
          {notice.text}
        </p>
      )}
      <Resource state={state}>
        {(rfq) => (
          <Detail
            rfq={rfq}
            path={path}
            reload={reload}
            notify={(next, refresh) => {
              setNotice(next && { ...next, id })
              if (refresh) reload()
            }}
          />
        )}
      </Resource>
    </>
  )
}
