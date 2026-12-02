import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { adminRfqPath } from './AdminArea.jsx'
import { Pagination } from '../components/Pagination.jsx'

function WorkflowForm({ label, submit, children }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  async function run(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setNotice(null)
    try {
      await submit(data)
      setNotice({ text: 'Đã lưu.' })
    } catch (failure) {
      setNotice({ error: true, text: failure.message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="panel stack" onSubmit={run}>
      {children}
      <Button type="submit" disabled={busy}>
        {label}
      </Button>
      {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    </form>
  )
}

export function ArtisanQuote({ rfq }) {
  const path = '/artisan/rfqs/' + rfq.id + '/bid'
  const state = useResource(path)
  if (rfq.status !== 'BIDDING') return null
  return (
    <Resource state={state}>
      {(bid) =>
        bid.locked ? (
          <p>Báo giá đang được dùng trong phương án đã gửi.</p>
        ) : (
          <WorkflowForm
            label="Gửi báo giá"
            submit={async (fields) => {
              await apiFetch(path, {
                method: 'PUT',
                body: {
                  quantity: Number(fields.get('quantity')),
                  unitPrice: fields.get('unitPrice'),
                  completionAt: new Date(fields.get('completionAt')).toISOString(),
                  notes: fields.get('notes'),
                },
              })
            }}
          >
            <h2>Báo giá của xưởng</h2>
            <label>
              Số lượng{' '}
              <input
                required
                name="quantity"
                type="number"
                min="1"
                max={rfq.quantity}
                defaultValue={bid.quantity}
              />
            </label>
            <label>
              Đơn giá (VND){' '}
              <input
                required
                name="unitPrice"
                type="number"
                min="0.01"
                step="0.01"
                defaultValue={bid.unitPrice}
              />
            </label>
            <label>
              Hạn hoàn thành{' '}
              <input
                required
                name="completionAt"
                type="datetime-local"
                defaultValue={
                  bid.completionAt
                    ? new Date(
                        Date.parse(bid.completionAt) -
                          new Date(bid.completionAt).getTimezoneOffset() * 60000,
                      )
                        .toISOString()
                        .slice(0, 16)
                    : ''
                }
              />
            </label>
            <label>
              Ghi chú <textarea name="notes" defaultValue={bid.notes ?? ''} />
            </label>
          </WorkflowForm>
        )
      }
    </Resource>
  )
}

export function ArtisanIntake() {
  const path = '/artisan/rfq-intake'
  const state = useResource(path)
  return (
    <Resource state={state}>
      {(intake) => (
        <WorkflowForm
          label="Lưu cấu hình nhận RFQ"
          submit={(fields) =>
            apiFetch(path, {
              method: 'PUT',
              body: {
                accepting: fields.has('accepting'),
                maxQuantity: Number(fields.get('capacity')) || null,
              },
            })
          }
        >
          <label>
            <input type="checkbox" name="accepting" defaultChecked={intake.accepting} /> Nhận lời
            mời báo giá
          </label>
          <label>
            Số lượng báo giá tối đa{' '}
            <input
              type="number"
              name="capacity"
              min="1"
              max="1000000"
              defaultValue={intake.maxQuantity ?? ''}
            />
          </label>
        </WorkflowForm>
      )}
    </Resource>
  )
}

export function AdminRfqList() {
  const [params] = useSearchParams()
  const state = useResource('/admin/rfqs?' + params)
  return (
    <>
      <h1>Điều phối báo giá</h1>
      <Resource state={state}>
        {(rows) => (
          <>
            {rows.map((rfq) => (
              <p key={rfq.id}>
                <Link to={adminRfqPath + '/' + rfq.id}>
                  {rfq.code} · {rfq.title}
                </Link>{' '}
                · {rfq.status}
              </p>
            ))}
            <Pagination meta={state.meta} toPage={(page) => '?page=' + page} />
          </>
        )}
      </Resource>
    </>
  )
}

function InviteWorkshops({ path, rfq, reload }) {
  const state = useResource(path + '/matches?manual=1')
  const invited = new Set(rfq.invitations.map(({ workshopId }) => workshopId))
  return (
    <Resource state={state}>
      {(workshops) => {
        const available = workshops.filter(({ id }) => !invited.has(id))
        if (!available.length) return <p>Không còn xưởng đủ điều kiện để mời.</p>
        return (
          <WorkflowForm
            label="Mời xưởng"
            submit={async (fields) => {
              await apiFetch(path + '/invitations', {
                method: 'POST',
                body: { workshopIds: fields.getAll('workshops') },
              })
              reload()
            }}
          >
            <label>
              Xưởng được mời{' '}
              <select name="workshops" multiple required>
                {available.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </WorkflowForm>
        )
      }}
    </Resource>
  )
}

export function AdminRfqDetail() {
  const { id } = useParams()
  const path = '/admin/rfqs/' + id
  const state = useResource(path)
  return (
    <Resource state={state}>
      {(rfq) => {
        const plan = rfq.plans[0]
        const editable = rfq.status === 'BIDDING' && plan?.status !== 'PENDING_BUYER'
        return (
          <>
            <Link to={adminRfqPath}>Quay lại danh sách</Link>
            <h1>{rfq.title}</h1>
            <p>
              {rfq.description} · {rfq.quantity} {rfq.unit}
            </p>
            <p>
              Trạng thái {rfq.status} · {rfq.invitations.length} xưởng đã mời
            </p>
            {['SENT', 'BIDDING'].includes(rfq.status) && plan?.status !== 'PENDING_BUYER' && (
              <InviteWorkshops path={path} rfq={rfq} reload={state.reload} />
            )}
            {editable && rfq.bids.length > 0 && (
              <WorkflowForm
                label="Lưu phương án"
                submit={async (fields) => {
                  const allocations = rfq.bids
                    .map((bid) => ({ bidId: bid.id, quantity: Number(fields.get(bid.id)) }))
                    .filter(({ quantity }) => quantity > 0)
                  await apiFetch(path + '/plan', { method: 'PUT', body: { allocations } })
                  state.reload()
                }}
              >
                <h2>Phân bổ đủ {rfq.quantity} sản phẩm</h2>
                {rfq.bids.map((bid) => (
                  <label key={bid.id}>
                    {bid.workshop.name} · {bid.quantity} sản phẩm · {bid.unitPrice} VND/đơn vị
                    <input
                      type="number"
                      name={bid.id}
                      min="0"
                      max={bid.quantity}
                      defaultValue={
                        plan?.items.find(({ bidId }) => bidId === bid.id)?.quantity ?? 0
                      }
                    />
                  </label>
                ))}
              </WorkflowForm>
            )}
            {plan && (
              <p>
                Phương án {plan.status} · Tổng {plan.totalAmount} VND
              </p>
            )}
            {editable && plan?.status === 'DRAFT' && (
              <WorkflowForm
                label="Gửi phương án cho Buyer"
                submit={async () => {
                  await apiFetch(path + '/offer', { method: 'POST', body: { planId: plan.id } })
                  state.reload()
                }}
              />
            )}
          </>
        )
      }}
    </Resource>
  )
}

const newsLabels = {
  MATERIAL_PRICE: 'Giá nguyên liệu',
  POWER_OUTAGE: 'Lịch mất điện',
  SUPPORT_POLICY: 'Chính sách hỗ trợ',
}
export function Community() {
  const [params, setParams] = useSearchParams()
  const type = params.get('type') ?? ''
  const state = useResource('/public/news?' + params)
  return (
    <section className="container section stack">
      <h1>Tin cộng đồng</h1>
      <label>
        Loại tin{' '}
        <select
          value={type}
          onChange={(event) => setParams(event.target.value ? { type: event.target.value } : {})}
        >
          <option value="">Tất cả</option>
          {Object.entries(newsLabels).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <Resource state={state}>
        {(news) => (
          <>
            {!news.length && <p>Chưa có tin công khai.</p>}
            {news.map((item) => (
              <article className="panel stack" key={item.id}>
                <small>{newsLabels[item.type]}</small>
                <h2>{item.title}</h2>
                <p>{item.body}</p>
                {item.images?.map((img) => (
                  <img key={img.id} src={img.thumbUrl} alt={img.altText ?? ''} loading="lazy" />
                ))}
              </article>
            ))}
            <Pagination
              meta={state.meta}
              toPage={(page) => '?' + new URLSearchParams(type ? { type, page } : { page })}
            />
          </>
        )}
      </Resource>
    </section>
  )
}
