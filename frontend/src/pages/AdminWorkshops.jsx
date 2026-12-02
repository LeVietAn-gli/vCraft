import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { date, instant } from '../buyer/BuyerUI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Gallery, Resource } from '../components/UI.jsx'
import { CoordinateMap, coordinates } from '../components/WorkshopMap.jsx'
import { adminWorkshopPath } from './AdminArea.jsx'
import { week } from './WorkshopEditor.jsx'

const workshopStates = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
}

function StatusBadge({ status }) {
  return <span className="buyerBadge">{workshopStates[status] ?? status}</span>
}

function Review({ workshop }) {
  return (
    <>
      <p>Nộp hồ sơ lúc {instant(workshop.createdAt)}</p>
      {workshop.reviewedAt && (
        <p>
          {workshopStates[workshop.status]} lúc {instant(workshop.reviewedAt)}
          {workshop.reviewedBy && ' · bởi ' + workshop.reviewedBy.fullName}
        </p>
      )}
      {workshop.rejectionReason && <p>Lý do từ chối: {workshop.rejectionReason}</p>}
    </>
  )
}

export function AdminWorkshopList() {
  const [params] = useSearchParams()
  const status = params.get('status') ?? 'PENDING'
  const state = useResource('/admin/workshops?' + params)
  return (
    <>
      <h1>Duyệt hồ sơ xưởng</h1>
      <nav className="actions" aria-label="Lọc trạng thái hồ sơ">
        {Object.entries(workshopStates).map(([value, label]) => (
          <Button
            key={value}
            variant="secondary"
            to={adminWorkshopPath + '?status=' + value}
            aria-current={status === value ? 'page' : undefined}
          >
            {label}
          </Button>
        ))}
      </nav>
      <Resource state={state}>
        {(rows) => (
          <>
            {!rows.length && <p>Không có hồ sơ nào ở trạng thái này.</p>}
            {rows.map((row) => (
              <article className="panel buyerCard" key={row.id}>
                <p>
                  <StatusBadge status={row.status} />
                </p>
                <h2>
                  <Link to={adminWorkshopPath + '/' + row.id}>{row.name}</Link>
                </h2>
                <p>
                  {row.owner.fullName} · {row.address}
                </p>
                <p className="muted">
                  {row.categories.map((category) => category.name).join(', ') ||
                    'Chưa chọn danh mục'}{' '}
                  · {row._count.images} ảnh · {row._count.certificates} chứng nhận
                </p>
                <Review workshop={row} />
              </article>
            ))}
            <Pagination
              meta={state.meta}
              toPage={(page) => {
                const next = new URLSearchParams(params)
                next.set('page', page)
                return adminWorkshopPath + '?' + next
              }}
            />
          </>
        )}
      </Resource>
    </>
  )
}

export function AdminWorkshopDetail() {
  const { id } = useParams()
  const state = useResource('/admin/workshops/' + encodeURIComponent(id))
  return (
    <Resource state={state}>
      {(data) => (
        <article className="stack">
          <p>
            <Link to={adminWorkshopPath + '?status=' + data.status}>Danh sách hồ sơ</Link>
          </p>
          <header className="stack">
            <h1>{data.name}</h1>
            <div className="panel">
              <p>
                <StatusBadge status={data.status} />
              </p>
              <Review workshop={data} />
            </div>
          </header>
          <section>
            <h2>Chủ xưởng</h2>
            <p>{data.owner.fullName}</p>
            <p>
              <a href={'mailto:' + data.owner.email}>{data.owner.email}</a>
              {data.owner.phone && (
                <>
                  {' · '}
                  <a href={'tel:' + data.owner.phone}>{data.owner.phone}</a>
                </>
              )}
            </p>
          </section>
          <section>
            <h2>Giới thiệu</h2>
            <p>{data.description || 'Xưởng chưa viết giới thiệu.'}</p>
            <p className="muted">
              Danh mục: {data.categories.map((category) => category.name).join(', ') || 'chưa chọn'}{' '}
              · {data.acceptsOrders ? 'Đang nhận đơn sỉ' : 'Tạm ngừng nhận đơn sỉ'}
            </p>
          </section>
          <section>
            <h2>Câu chuyện gia đình</h2>
            <p>{data.history || 'Xưởng chưa ghi thêm lịch sử gia đình.'}</p>
          </section>
          <section>
            <h2>Ảnh xưởng</h2>
            {data.images.length ? <Gallery images={data.images} /> : <p>Xưởng chưa tải ảnh.</p>}
          </section>
          <section>
            <h2>Chứng nhận</h2>
            {data.certificates.length ? (
              <ul>
                {data.certificates.map((entry) => (
                  <li key={entry.id}>
                    <a href={entry.fileUrl} target="_blank" rel="noreferrer">
                      {entry.title} · {entry.issuer}
                    </a>
                    {entry.issuedAt && ' · cấp ngày ' + date(entry.issuedAt)}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Xưởng chưa tải chứng nhận.</p>
            )}
          </section>
          <section className="stack">
            <h2>Vị trí</h2>
            <p>{data.address}</p>
            {coordinates(data.latitude, data.longitude) ? (
              <CoordinateMap latitude={data.latitude} longitude={data.longitude} disabled />
            ) : (
              <p>Xưởng chưa chọn tọa độ trên bản đồ.</p>
            )}
          </section>
          <section>
            <h2>Giờ tham quan</h2>
            {data.isOpenForVisit ? (
              <ul>
                {week.flatMap(([key, title]) =>
                  (data.openingHours[key] ?? []).map(([start, end]) => (
                    <li key={key + start}>
                      {title} · {start}–{end}
                    </li>
                  )),
                )}
              </ul>
            ) : (
              <p>Xưởng chưa nhận khách tham quan.</p>
            )}
          </section>
        </article>
      )}
    </Resource>
  )
}
