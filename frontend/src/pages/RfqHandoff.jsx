import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { useAccount } from '../buyer/Account.jsx'
import { rfqPath } from '../buyer/BuyerUI.jsx'

const localDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const dateInput = (value) => (value ? localDay.format(new Date(value)) : '')
const dateValue = (value) => (value ? new Date(value + 'T23:59:59+07:00').toISOString() : null)
const groupedMoney = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const moneyInput = (value) => (value == null ? '' : groupedMoney.format(value))
function moneyValue(value) {
  const text = value.trim()
  if (!text) return null
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text))
    throw new Error('Nhập tiền VND, ví dụ 12.500,50.')
  return text
    .replaceAll('.', '')
    .replace(',', '.')
    .replace(/^0+(?=\d)/, '')
}
function RequestForm({ draft, product = draft?.product, workshop = draft?.workshop }) {
  const { user } = useAccount()
  const navigate = useNavigate()
  const categories = useResource('/public/categories')
  const [budget, setBudget] = useState(moneyInput(draft?.budget))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const data = {
        title: fields.get('title'),
        description: fields.get('description'),
        quantity: Number(fields.get('quantity')),
        categoryId: fields.get('categoryId') || null,
        dueAt: dateValue(fields.get('dueAt')),
        budget: moneyValue(budget),
      }
      if (!draft) {
        data.productSlug = product?.slug ?? null
        data.workshopSlug = workshop?.slug ?? null
      }
      const { data: created } = await apiFetch('/buyer/rfqs' + (draft ? '/' + draft.id : ''), {
        method: draft ? 'PATCH' : 'POST',
        body: data,
      })
      navigate('/buyer/rfqs/' + created.id, { replace: true })
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="panel stack buyerForm" onSubmit={save}>
      <p className="results-note">
        {user.fullName} · {user.email}
      </p>
      {(product || workshop) && (
        <p>Tham khảo {[product?.name, workshop?.name].filter(Boolean).join(' · ')}</p>
      )}
      {error && <p role="alert">{error}</p>}
      <Field label="Tên yêu cầu">
        {(props) => (
          <input
            name="title"
            {...props}
            defaultValue={draft?.title || (product ? 'Đặt mua ' + product.name : '')}
            minLength={3}
            maxLength={160}
            required
            placeholder="5.000 cốc in logo"
          />
        )}
      </Field>
      <div className="buyerInfo">
        <Field label="Số lượng">
          {(props) => (
            <input
              name="quantity"
              {...props}
              defaultValue={draft?.quantity}
              type="number"
              min="1"
              max="1000000"
              step="1"
              required
            />
          )}
        </Field>
        <Resource state={categories}>
          {(data) => (
            <Field label="Danh mục">
              {(props) => (
                <select
                  name="categoryId"
                  {...props}
                  defaultValue={
                    draft?.categoryId ||
                    data.find((entry) => entry.slug === product?.category?.slug)?.id ||
                    ''
                  }
                >
                  <option value="">Chọn danh mục</option>
                  {data.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
        </Resource>
        <Field label="Hạn giao (giờ Việt Nam)">
          {(props) => (
            <input
              name="dueAt"
              {...props}
              type="date"
              min={dateInput(new Date())}
              defaultValue={dateInput(draft?.dueAt)}
            />
          )}
        </Field>
        <Field label="Ngân sách dự kiến (VND)">
          {(props) => (
            <input
              name="budget"
              {...props}
              value={budget}
              inputMode="decimal"
              maxLength={18}
              onChange={(e) => setBudget(e.target.value)}
              onBlur={() => {
                try {
                  setBudget(moneyInput(moneyValue(budget)))
                } catch {
                  /* show validation on save */
                }
              }}
            />
          )}
        </Field>
      </div>
      <Field label="Yêu cầu chi tiết">
        {(props) => (
          <textarea
            name="description"
            {...props}
            defaultValue={draft?.description}
            required
            minLength={3}
            maxLength={5000}
            rows="5"
            placeholder="Mô tả mẫu gốm, vị trí in logo, đóng gói và yêu cầu giao hàng."
          />
        )}
      </Field>
      <div className="actions">
        <Button type="submit" disabled={busy}>
          Lưu bản nháp
        </Button>
      </div>
    </form>
  )
}

function Reference({ slug, id }) {
  const state = useResource('/public/products/' + encodeURIComponent(slug))
  return (
    <Resource state={state}>
      {(product) =>
        !id || product.id === id ? (
          <RequestForm product={product} workshop={product.workshop} />
        ) : (
          <p role="alert">Tham chiếu sản phẩm đã thay đổi. Hãy chọn lại từ trang khám phá.</p>
        )
      }
    </Resource>
  )
}
function WorkshopReference({ slug }) {
  const state = useResource('/public/workshops/' + encodeURIComponent(slug))
  return <Resource state={state}>{(workshop) => <RequestForm workshop={workshop} />}</Resource>
}
function Edit({ id }) {
  const state = useResource('/buyer/rfqs/' + encodeURIComponent(id))
  return (
    <Resource state={state}>
      {(rfq) =>
        rfq.status === 'DRAFT' ? (
          <RequestForm key={rfq.id} draft={rfq} />
        ) : (
          <p>RFQ đã gửi, bản nháp đã khóa chỉnh sửa.</p>
        )
      }
    </Resource>
  )
}
export function RfqHandoff() {
  const { id } = useParams()
  const [query] = useSearchParams()
  const slug = query.get('san-pham') || query.get('productSlug'),
    ref = query.get('referenceProductId')
  return (
    <div className="narrow stack">
      <Link to={rfqPath}>Yêu cầu của tôi</Link>
      <h1>{id ? 'Chỉnh sửa yêu cầu' : 'Tạo yêu cầu báo giá'}</h1>
      {id ? (
        <Edit id={id} />
      ) : slug ? (
        <Reference slug={slug} id={ref} />
      ) : query.get('xuong') ? (
        <WorkshopReference slug={query.get('xuong')} />
      ) : (
        <RequestForm />
      )}
    </div>
  )
}
