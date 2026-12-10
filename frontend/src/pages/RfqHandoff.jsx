import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Dialog, Field, Resource } from '../components/UI.jsx'
import { useAccount } from '../buyer/Account.jsx'
import { rfqPath } from '../buyer/BuyerUI.jsx'
import { readRfqContact, RfqContactFields, useRfqErrors } from '../buyer/RfqFormFields.jsx'

const localDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
  hourCycle: 'h23',
})
const dateInput = (value) => (value ? localDay.format(new Date(value)) : '')
const timeInput = (value) =>
  value ? dateInput(value) + 'T' + localTime.format(new Date(value)) : ''
const groupedMoney = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const moneyInput = (value) => (value == null ? '' : groupedMoney.format(value))
function moneyValue(value) {
  const text = value.trim()
  if (!text) return null
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text)) {
    const message = 'Nhập tiền VND, ví dụ 12.500,50.'
    throw Object.assign(new Error(message), { details: [{ field: 'budget', message }] })
  }
  return text
    .replaceAll('.', '')
    .replace(',', '.')
    .replace(/^0+(?=\d)/, '')
}

function ReferencePicker({ product, category, selected, error, onChange }) {
  const [open, setOpen] = useState(false)
  const name = product ? 'sản phẩm' : 'xưởng'
  return (
    <Field label={product ? 'Sản phẩm tham khảo' : 'Xưởng tham khảo'} error={error}>
      {(props) => (
        <>
          <div className="actions">
            <Button {...props} variant="secondary" onClick={() => setOpen(true)}>
              {selected?.name ?? 'Chọn ' + name}
            </Button>
            {selected && (
              <Button variant="secondary" onClick={() => onChange(null)}>
                Bỏ chọn
              </Button>
            )}
          </div>
          {open && (
            <ReferenceResults
              product={product}
              category={category}
              name={name}
              close={() => setOpen(false)}
              select={(item) => {
                onChange(item)
                setOpen(false)
              }}
            />
          )}
        </>
      )}
    </Field>
  )
}

function ReferenceResults({ product, category, name, close, select }) {
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const query = new URLSearchParams({ page: String(page), pageSize: '8' })
  if (term.trim()) query.set('q', term.trim())
  if (product && category) query.set('category', category)
  const results = useResource('/public/' + (product ? 'products?' : 'workshops?') + query)
  return (
    <Dialog title={'Chọn ' + name + ' tham khảo'} close={close}>
      <Field label={'Tìm ' + name}>
        {(props) => (
          <input
            {...props}
            type="search"
            maxLength={100}
            value={term}
            onChange={(e) => {
              setTerm(e.target.value)
              setPage(1)
            }}
          />
        )}
      </Field>
      <Resource state={results}>
        {(items) => (
          <div className="stack">
            {!items.length && <p>Không tìm thấy {name} phù hợp.</p>}
            {items.map((item) => (
              <Button key={item.slug} variant="secondary" onClick={() => select(item)}>
                {item.name} · {item.workshop?.name ?? item.slug}
              </Button>
            ))}
            {results.meta.totalPages > 1 && (
              <div className="actions">
                <Button variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>
                  Trang trước
                </Button>
                <span>
                  Trang {page}/{results.meta.totalPages}
                </span>
                <Button
                  variant="secondary"
                  disabled={page >= results.meta.totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </Button>
              </div>
            )}
          </div>
        )}
      </Resource>
    </Dialog>
  )
}

function RequestForm({
  draft,
  product: initialProduct = draft?.product,
  workshop: initialWorkshop = draft?.workshop,
}) {
  const { user } = useAccount()
  const navigate = useNavigate()
  const categories = useResource('/public/categories')
  const [product, setProduct] = useState(initialProduct ?? null)
  const [workshop, setWorkshop] = useState(initialWorkshop ?? null)
  const [categoryId, setCategoryId] = useState(
    draft?.categoryId ?? initialProduct?.category?.id ?? '',
  )
  const [budget, setBudget] = useState(moneyInput(draft?.budget))
  const [busy, setBusy] = useState(false)
  const [savedId, setSavedId] = useState(draft?.id ?? null)
  const submitted = useRef(false)
  const savedPayload = useRef(null)
  const form = useRef(null)
  const feedback = useRfqErrors(form)
  const deliveryDay = dateInput(draft?.requiredBy ?? draft?.dueAt)
  const bidTime = timeInput(draft?.bidDeadline)
  async function save(event) {
    event.preventDefault()
    if (submitted.current) return
    submitted.current = true
    setBusy(true)
    feedback.clear()
    const send = event.nativeEvent.submitter?.value === 'send'
    const fields = new FormData(event.currentTarget)
    try {
      const day = fields.get('dueAt')
      const deadline = fields.get('bidDeadline')
      const data = {
        title: fields.get('title'),
        description: fields.get('description'),
        quantity: Number(fields.get('quantity')),
        unit: fields.get('unit'),
        categoryId: categoryId || null,
        productSlug: product?.slug ?? null,
        workshopSlug: workshop?.slug ?? null,
        budget: moneyValue(budget),
        ...readRfqContact(fields),
      }
      if (!draft || day !== deliveryDay)
        data.dueAt = day ? new Date(day + 'T23:59:59.999+07:00').toISOString() : null
      if (!draft || deadline !== bidTime)
        data.bidDeadline = deadline ? new Date(deadline + ':00+07:00').toISOString() : null
      let id = savedId
      const payload = JSON.stringify(data)
      if (payload !== savedPayload.current) {
        const { data: saved } = await apiFetch('/buyer/rfqs' + (id ? '/' + id : ''), {
          method: id ? 'PATCH' : 'POST',
          body: data,
        })
        id = saved.id
        setSavedId(id)
        savedPayload.current = payload
      }
      if (send) await apiFetch('/buyer/rfqs/' + id + '/send', { method: 'POST' })
      navigate(rfqPath + '/' + id, {
        replace: true,
        state: { notice: send ? 'Đã gửi yêu cầu báo giá.' : 'Đã lưu bản nháp.' },
      })
    } catch (error) {
      feedback.report(error)
    } finally {
      submitted.current = false
      setBusy(false)
    }
  }
  const { errors } = feedback
  return (
    <form ref={form} className="panel stack buyerForm" onSubmit={save} aria-busy={busy}>
      {feedback.message && (
        <p data-rfq-error role="alert" tabIndex={-1}>
          {feedback.message}
        </p>
      )}
      {!draft && savedId && (
        <p role="status">
          Đã lưu bản nháp. <Link to={rfqPath + '/' + savedId}>Xem bản nháp</Link>
        </p>
      )}
      <h2>Sản phẩm và yêu cầu kỹ thuật</h2>
      <Field label="Tên yêu cầu" error={errors.title}>
        {(props) => (
          <input
            {...props}
            name="title"
            defaultValue={draft?.title ?? (product ? 'Đặt mua ' + product.name : '')}
            minLength={3}
            maxLength={160}
            required
          />
        )}
      </Field>
      <Resource state={categories}>
        {(data) => (
          <Field label="Danh mục" error={errors.categoryId}>
            {(props) => (
              <select
                {...props}
                name="categoryId"
                value={categoryId}
                onChange={(e) => {
                  if (e.target.value !== categoryId && product) setProduct(null)
                  setCategoryId(e.target.value)
                }}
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
      <ReferencePicker
        product
        category={categories.data?.find(({ id }) => id === categoryId)?.slug}
        selected={product}
        error={errors.productSlug}
        onChange={(item) => {
          setProduct(item)
          if (item?.category) setCategoryId(item.category.id)
        }}
      />
      <ReferencePicker selected={workshop} error={errors.workshopSlug} onChange={setWorkshop} />
      <Field label="Mô tả và đặc điểm kỹ thuật" error={errors.description}>
        {(props) => (
          <textarea
            {...props}
            name="description"
            defaultValue={draft?.description}
            required
            minLength={3}
            maxLength={5000}
            rows={5}
            placeholder="Mô tả kích thước, men, màu, hoa văn, vị trí in logo và cách đóng gói."
          />
        )}
      </Field>
      <h2>Thông tin đặt hàng</h2>
      <div className="buyerInfo">
        <Field label="Số lượng" error={errors.quantity}>
          {(props) => (
            <input
              {...props}
              name="quantity"
              defaultValue={draft?.quantity}
              type="number"
              min={1}
              max={1000000}
              step={1}
              required
            />
          )}
        </Field>
        <Field label="Đơn vị tính" error={errors.unit}>
          {(props) => (
            <input
              {...props}
              name="unit"
              defaultValue={draft?.unit ?? 'chiếc'}
              maxLength={30}
              required
            />
          )}
        </Field>
        <Field label="Hạn nhận báo giá (giờ Việt Nam)" error={errors.bidDeadline}>
          {(props) => (
            <input {...props} name="bidDeadline" type="datetime-local" defaultValue={bidTime} />
          )}
        </Field>
        <Field label="Hạn giao (giờ Việt Nam)" error={errors.dueAt}>
          {(props) => <input {...props} name="dueAt" type="date" defaultValue={deliveryDay} />}
        </Field>
        <Field label="Ngân sách dự kiến (VND)" error={errors.budget}>
          {(props) => (
            <input
              {...props}
              name="budget"
              value={budget}
              inputMode="decimal"
              maxLength={18}
              onChange={(e) => setBudget(e.target.value)}
            />
          )}
        </Field>
      </div>
      <h2>Thông tin liên hệ và giao nhận</h2>
      <RfqContactFields
        values={draft ?? { contactName: user.fullName, contactPhone: user.phone }}
        errors={errors}
      />
      <div className="actions">
        <Button type="submit" value="save" variant="secondary" disabled={busy}>
          Lưu bản nháp
        </Button>
        <Button type="submit" value="send" disabled={busy}>
          Gửi yêu cầu báo giá
        </Button>
      </div>
      {busy && <p role="status">Đang xử lý yêu cầu…</p>}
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
  const { state } = useLocation()
  const [query] = useSearchParams()
  const slug = query.get('san-pham') || query.get('productSlug'),
    ref = query.get('referenceProductId')
  return (
    <div className="narrow stack">
      <Link to={rfqPath}>Yêu cầu của tôi</Link>
      <h1>{id ? 'Chỉnh sửa yêu cầu' : 'Tạo yêu cầu báo giá'}</h1>
      {state?.notice && <p role="status">{state.notice}</p>}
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
