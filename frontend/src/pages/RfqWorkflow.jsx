import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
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

export function InviteWorkshops({ path, rfq, reload }) {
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
