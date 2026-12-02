import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Badge, date, instant, labels } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Field, Resource } from '../components/UI.jsx'
import { ArtisanQuote } from './RfqWorkflow.jsx'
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

function Invitation({ initial }) {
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

  const { status, rfq } = viewed ?? initial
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
      <ArtisanQuote rfq={rfq} />
    </>
  )
}

export function ArtisanInvitationDetail() {
  const { id } = useParams()
  const state = useResource('/invitations/' + encodeURIComponent(id))
  return (
    <Resource state={state}>{(entry) => <Invitation key={entry.id} initial={entry} />}</Resource>
  )
}
