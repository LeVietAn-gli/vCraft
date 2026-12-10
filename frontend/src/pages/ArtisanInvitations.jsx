import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Badge, currency, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { RfqImages } from '../buyer/RfqImages.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { invitationPath } from './ArtisanArea.jsx'

const statuses = ['INVITED', 'VIEWED', 'BID_SUBMITTED']

export function ArtisanInvitationList() {
  const [params, setParams] = useSearchParams()
  const state = useResource('/invitations?' + params)
  return (
    <>
      <h1>Lời mời báo giá</h1>
      <Field label="Lọc lời mời theo trạng thái">
        {(props) => (
          <select
            {...props}
            value={params.get('status') ?? ''}
            onChange={(event) =>
              setParams(event.target.value ? { status: event.target.value } : {})
            }
          >
            <option value="">Tất cả trạng thái</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status === 'INVITED' ? 'Mới' : labels[status]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Resource state={state}>
        {(rows) => (
          <>
            {!rows.length && <p>Chưa có lời mời phù hợp.</p>}
            {rows.map(({ id, status, rfq }) => (
              <article className="panel stack" key={id}>
                <p>
                  {rfq.code} ·{' '}
                  {status === 'INVITED' ? (
                    <span className="buyerBadge">Mới</span>
                  ) : (
                    <Badge status={status} />
                  )}
                </p>
                <h2>
                  <Link to={invitationPath + '/' + id}>{rfq.title}</Link>
                </h2>
                <p>
                  {rfq.quantity} {rfq.unit} · Hạn báo giá {instant(rfq.bidDeadline)}
                </p>
              </article>
            ))}
            <Pagination
              meta={state.meta}
              toPage={(page) => {
                const next = new URLSearchParams(params)
                next.set('page', page)
                return invitationPath + '?' + next
              }}
            />
          </>
        )}
      </Resource>
    </>
  )
}

// Lý do không cho gửi hoặc sửa báo giá; chuỗi rỗng nghĩa là form đang mở.
function closedReason(rfq, bid) {
  if (!['SENT', 'BIDDING'].includes(rfq.status)) return 'Yêu cầu này đã ngừng nhận báo giá.'
  if (new Date(rfq.bidDeadline) < new Date()) return 'Đã quá hạn gửi báo giá.'
  if (bid?.lockedAt)
    return 'Báo giá đang nằm trong phương án đã gửi cho người mua nên tạm thời không sửa được.'
  return ''
}

const outcome = {
  ACCEPTED: 'Báo giá được chọn vào đơn hàng.',
  REJECTED: 'Báo giá không được chọn trong phương án đã duyệt.',
}

// Giá trị cho ô datetime-local theo giờ của máy người dùng (YYYY-MM-DDTHH:mm).
function localInput(value) {
  const time = new Date(value)
  return new Date(time - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function BidForm({ rfq, bid, onSaved }) {
  const [values, setValues] = useState({
    quantityOffered: bid?.quantityOffered ?? '',
    unitPrice: bid?.unitPrice ?? '',
    completionAt: bid?.completionAt ? localInput(bid.completionAt) : '',
    note: bid?.note ?? '',
  })
  // Server chỉ nhận hạn hoàn thành ở tương lai và không muộn hơn hạn giao của RFQ.
  const due = rfq.dueAt ?? rfq.requiredBy
  const [earliest] = useState(() => localInput(Date.now()))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fields, setFields] = useState({})
  const closed = closedReason(rfq, bid)
  const change = (name) => (event) => setValues((old) => ({ ...old, [name]: event.target.value }))
  const estimate = Number(values.quantityOffered) * Number(values.unitPrice)

  async function submit(event) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setError('')
    setFields({})
    try {
      await apiFetch('/rfqs/' + rfq.id + '/bids/mine', {
        method: 'PUT',
        body: {
          quantityOffered: Number(values.quantityOffered),
          unitPrice: values.unitPrice,
          completionAt: new Date(values.completionAt).toISOString(),
          note: values.note,
        },
      })
      onSaved({ text: bid ? 'Đã cập nhật báo giá.' : 'Đã gửi báo giá cho người mua.' })
    } catch (e) {
      // Hết hạn, RFQ đã đóng hoặc báo giá vừa bị khóa: tải lại để form hiện đúng trạng thái.
      if (e.status === 409) {
        onSaved({ text: e.message, failed: true })
        return
      }
      const messages = Object.fromEntries(
        (e.details ?? []).map(({ field, message }) => [field, message]),
      )
      setFields(messages)
      const first = Array.from(form.elements).find((input) => messages[input.name])
      first?.focus()
      setError(first ? 'Kiểm tra lại trường được đánh dấu.' : e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel stack">
      <h2>Báo giá của xưởng</h2>
      {bid ? (
        <>
          <p>
            Đã báo giá {bid.quantityOffered} {rfq.unit} × {currency(bid.unitPrice)} ={' '}
            <strong>{currency(bid.lineTotal)}</strong> ·{' '}
            {bid.completionAt
              ? 'Hoàn thành ' + instant(bid.completionAt)
              : 'Làm trong ' + bid.leadTimeDays + ' ngày'}
          </p>
          {bid.note && <p>Ghi chú: {bid.note}</p>}
          <p className="muted">Cập nhật lúc {instant(bid.updatedAt)}</p>
          {outcome[bid.status] && <p>{outcome[bid.status]}</p>}
        </>
      ) : (
        <p>Xưởng chưa gửi báo giá cho yêu cầu này.</p>
      )}
      {closed ? (
        <p>{closed}</p>
      ) : (
        <form className="stack" onSubmit={submit}>
          <Field
            label={'Số lượng nhận làm (tối đa ' + rfq.quantity + ' ' + rfq.unit + ')'}
            error={fields.quantityOffered}
          >
            {(props) => (
              <input
                {...props}
                name="quantityOffered"
                type="number"
                inputMode="numeric"
                min={1}
                max={rfq.quantity}
                step={1}
                required
                value={values.quantityOffered}
                onChange={change('quantityOffered')}
              />
            )}
          </Field>
          <Field label="Đơn giá (đồng / sản phẩm)" error={fields.unitPrice}>
            {(props) => (
              <input
                {...props}
                name="unitPrice"
                type="number"
                inputMode="decimal"
                min={0.01}
                step={0.01}
                required
                value={values.unitPrice}
                onChange={change('unitPrice')}
              />
            )}
          </Field>
          <Field
            label={'Hạn hoàn thành cam kết' + (due ? ' (không muộn hơn ' + instant(due) + ')' : '')}
            error={fields.completionAt}
          >
            {(props) => (
              <input
                {...props}
                name="completionAt"
                type="datetime-local"
                min={earliest}
                max={due ? localInput(due) : undefined}
                required
                value={values.completionAt}
                onChange={change('completionAt')}
              />
            )}
          </Field>
          <Field label="Ghi chú cho người mua (tùy chọn)" error={fields.note}>
            {(props) => (
              <textarea
                {...props}
                name="note"
                maxLength={2000}
                rows={3}
                value={values.note}
                onChange={change('note')}
              />
            )}
          </Field>
          <p>
            Thành tiền dự kiến:{' '}
            <strong>{Number.isFinite(estimate) && estimate > 0 ? currency(estimate) : '—'}</strong>
          </p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? 'Đang gửi…' : bid ? 'Cập nhật báo giá' : 'Gửi báo giá'}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}

function Invitation({ initial, onSaved }) {
  const [viewed, setViewed] = useState(null)
  const [failure, setFailure] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (initial.status !== 'INVITED') return
    const controller = new AbortController()
    apiFetch('/invitations/' + initial.id + '/view', {
      method: 'PATCH',
      signal: controller.signal,
    }).then(
      ({ data }) => {
        if (!controller.signal.aborted) setViewed(data)
      },
      (error) => {
        if (!controller.signal.aborted) setFailure(error)
      },
    )
    return () => controller.abort()
  }, [initial.id, initial.status, attempt])

  // Sau khi tải lại, dữ liệu mới từ server được ưu tiên hơn kết quả đánh dấu đã xem.
  const { status, rfq, bid } = initial.status === 'INVITED' && viewed ? viewed : initial
  return (
    <>
      <Link to={invitationPath}>Về danh sách lời mời</Link>
      <header>
        <p>
          {rfq.code} · <Badge status={status} />
        </p>
        <h1>{rfq.title}</h1>
      </header>
      <section className="panel stack">
        <h2>Yêu cầu của người mua</h2>
        <p>{rfq.description}</p>
        <p>Danh mục {rfq.category.name}</p>
        <p>
          Số lượng {rfq.quantity} {rfq.unit}
        </p>
        <p>
          Hạn báo giá {instant(rfq.bidDeadline)} · Ngày cần hàng {date(rfq.requiredBy)}
        </p>
        <p>
          Trạng thái yêu cầu <Badge status={rfq.status} />
        </p>
        {failure && (
          <div role="alert">
            <p>Chưa lưu được trạng thái đã xem. {failure.message}</p>
            <Button
              variant="secondary"
              onClick={() => {
                setFailure(null)
                setAttempt((old) => old + 1)
              }}
            >
              Thử lại
            </Button>
          </div>
        )}
      </section>
      <RfqImages rfqId={rfq.id} />
      <BidForm
        key={[bid?.updatedAt, bid?.lockedAt, rfq.status].join('|')}
        rfq={rfq}
        bid={bid}
        onSaved={onSaved}
      />
    </>
  )
}

export function ArtisanInvitationDetail() {
  const { id } = useParams()
  const state = useResource('/invitations/' + encodeURIComponent(id))
  // Thông báo nằm ngoài Resource để vẫn còn sau khi tải lại lời mời.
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
        {(entry) => (
          <Invitation
            key={entry.id}
            initial={entry}
            onSaved={(next) => {
              setNotice({ ...next, id })
              reload()
            }}
          />
        )}
      </Resource>
    </>
  )
}
