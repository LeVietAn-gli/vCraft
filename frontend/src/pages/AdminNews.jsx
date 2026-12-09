import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { instant } from '../buyer/BuyerUI.jsx'
import { MediaUpload } from '../components/MediaUpload.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Dialog, Field, Picture, Resource } from '../components/UI.jsx'
import { adminNewsPath } from './AdminArea.jsx'
import styles from './AdminNews.module.css'
import { maxNewsImages, newsLabels } from './news.js'

const typeTabs = [['', 'Tất cả'], ...Object.entries(newsLabels)]
const statusFilters = [
  ['', 'Mọi trạng thái'],
  ['PUBLISHED', 'Đã đăng'],
  ['HIDDEN', 'Đang ẩn'],
]

function StatusBadge({ published }) {
  return <span className="buyerBadge">{published ? 'Đã đăng' : 'Đang ẩn'}</span>
}

// Đổi một vài bộ lọc, giữ các bộ lọc còn lại và quay về trang 1.
function withFilters(params, changes) {
  const next = new URLSearchParams(params)
  next.delete('page')
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value)
    else next.delete(key)
  }
  return next
}
const listPath = (params) => adminNewsPath + (String(params) ? '?' + params : '')

export function AdminNewsList() {
  const [params, setParams] = useSearchParams()
  const state = useResource('/admin/news?' + params)
  const type = params.get('type') ?? ''
  const filtered = ['type', 'status'].some((key) => params.get(key))
  return (
    <>
      <div className="actions">
        <h1>Tin cộng đồng</h1>
        <Button to={adminNewsPath + '/tao'}>Viết bài mới</Button>
      </div>
      <nav className="actions" aria-label="Lọc theo nhóm tin">
        {typeTabs.map(([value, label]) => (
          <Button
            key={value}
            variant="secondary"
            to={listPath(withFilters(params, { type: value }))}
            aria-current={type === value ? 'page' : undefined}
          >
            {label}
          </Button>
        ))}
      </nav>
      <div className={styles.filter}>
        <Field label="Trạng thái">
          {(props) => (
            <select
              {...props}
              value={params.get('status') ?? ''}
              onChange={(e) => setParams(withFilters(params, { status: e.target.value }))}
            >
              {statusFilters.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <Resource state={state}>
        {(rows) => (
          <>
            {state.meta && (
              <p className="muted" role="status">
                {state.meta.total.toLocaleString('vi-VN')} bài viết
              </p>
            )}
            {!rows.length && (
              <div className="panel stack">
                <p>{filtered ? 'Không có bài viết khớp bộ lọc.' : 'Chưa có bài viết nào.'}</p>
                <p>
                  {filtered ? (
                    <Link to={adminNewsPath}>Xóa bộ lọc</Link>
                  ) : (
                    <Link to={adminNewsPath + '/tao'}>Viết bài đầu tiên</Link>
                  )}
                </p>
              </div>
            )}
            {rows.map((post) => (
              <article className={'panel ' + styles.card} key={post.id}>
                <Picture
                  src={post.images[0]?.thumbUrl}
                  alt={post.images[0]?.altText}
                  loading="lazy"
                  width="400"
                  height="300"
                />
                <div className="stack">
                  <p>
                    {newsLabels[post.type]} · <StatusBadge published={post.published} />
                  </p>
                  <h2>
                    <Link to={adminNewsPath + '/' + post.id}>{post.title}</Link>
                  </h2>
                  <p className="muted">
                    {post.published
                      ? 'Đăng lúc ' + instant(post.publishedAt)
                      : 'Sửa lần cuối ' + instant(post.updatedAt)}{' '}
                    · {post.author.fullName}
                  </p>
                </div>
              </article>
            ))}
            <Pagination
              meta={state.meta}
              toPage={(page) => {
                const next = new URLSearchParams(params)
                next.set('page', page)
                return listPath(next)
              }}
            />
          </>
        )}
      </Resource>
    </>
  )
}

function NewsForm({ post, busy, errors, submit, change }) {
  function save(event) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    submit({ type: data.get('type'), title: data.get('title'), body: data.get('body') })
  }
  return (
    <form className="panel stack" onSubmit={save} onChange={change}>
      <fieldset disabled={busy} className="stack">
        <legend>Nội dung bài viết</legend>
        <Field label="Nhóm tin" error={errors.type}>
          {(props) => (
            <select {...props} name="type" required defaultValue={post?.type ?? ''}>
              <option value="" disabled>
                Chọn nhóm tin
              </option>
              {Object.entries(newsLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Tiêu đề" error={errors.title}>
          {(props) => (
            <input
              {...props}
              name="title"
              required
              minLength={3}
              maxLength={250}
              defaultValue={post?.title}
            />
          )}
        </Field>
        <Field label="Nội dung" error={errors.body}>
          {(props) => (
            <textarea
              {...props}
              name="body"
              required
              rows={10}
              maxLength={20000}
              defaultValue={post?.body}
            />
          )}
        </Field>
        <div>
          <Button type="submit">{post ? 'Lưu thay đổi' : 'Tạo bài (chưa đăng)'}</Button>
        </div>
      </fieldset>
    </form>
  )
}

function NewsAlbum({ post, path, busy, error, run, updateImages }) {
  const [deleting, setDeleting] = useState(null)
  const full = post.images.length >= maxNewsImages
  return (
    <section className="panel stack">
      <h2>Ảnh minh họa (tùy chọn)</h2>
      <p className="muted">
        {post.images.length}/{maxNewsImages} ảnh. Ảnh đầu tiên làm ảnh đại diện của bài.
      </p>
      {error && (
        <p role="alert" className="error">
          {error.message}
        </p>
      )}
      {full ? (
        <p>Bài đã đủ {maxNewsImages} ảnh. Xóa bớt ảnh để tải ảnh khác.</p>
      ) : (
        <MediaUpload
          busy={busy}
          label="Chọn ảnh cho bài"
          maximumMb={post.maxUploadMb}
          run={(body, done) =>
            run('album', async () => {
              const { data } = await apiFetch(path + '/images', { method: 'POST', body })
              updateImages([...post.images, ...data])
              done()
            })
          }
        />
      )}
      {post.images.length > 0 && (
        <div className={styles.album}>
          {post.images.map((image, i) => (
            <div className="stack" key={image.id}>
              <Picture
                src={image.thumbUrl}
                alt={image.altText}
                loading="lazy"
                width="400"
                height="300"
              />
              <div>
                <Button
                  variant="secondary"
                  aria-label={'Xóa ảnh ' + (i + 1)}
                  disabled={busy}
                  onClick={() => setDeleting(image.id)}
                >
                  Xóa ảnh
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {deleting && (
        <Dialog title="Xác nhận xóa ảnh" close={() => setDeleting(null)}>
          <Button
            onClick={() => {
              const id = deleting
              setDeleting(null)
              run('album', async () => {
                await apiFetch(path + '/images/' + id, { method: 'DELETE' })
                updateImages(post.images.filter((image) => image.id !== id))
              })
            }}
          >
            Xác nhận xóa
          </Button>
        </Dialog>
      )}
    </section>
  )
}

// Quản lý bài đang soạn: lưu nội dung, đăng/ẩn, ảnh và xóa bài.
function NewsWorkspace({ initial }) {
  const [post, setPost] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const [dirty, setDirty] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const navigate = useNavigate()
  const path = initial ? '/admin/news/' + initial.id : '/admin/news'
  const fieldErrors = Object.fromEntries(
    (failure?.error.details ?? []).map(({ field, message }) => [field.split('.')[0], message]),
  )
  // Phản hồi ghi không kèm giới hạn upload, nên giữ lại giá trị đã đọc lúc mở trang.
  const merge = (data) => setPost((current) => ({ ...data, maxUploadMb: current.maxUploadMb }))

  // Khóa các nút ghi trong thời gian chờ và để lỗi xuất hiện đúng vùng.
  async function run(section, action) {
    if (busy) return
    setBusy(true)
    setFailure(null)
    setNotice('')
    try {
      await action()
    } catch (error) {
      setFailure({ section, error })
    } finally {
      setBusy(false)
    }
  }

  // Tạo xong thì mở trang sửa bằng ID do server cấp để có thể tải ảnh và đăng bài.
  function save(body) {
    run('form', async () => {
      const { data } = await apiFetch(path, { method: post ? 'PATCH' : 'POST', body })
      if (!post) return navigate(adminNewsPath + '/' + data.id, { replace: true })
      merge(data)
      setDirty(false)
      setNotice('Đã lưu bài viết.')
    })
  }

  function toggle() {
    const action = post.published ? 'hide' : 'publish'
    run('status', async () => {
      const { data } = await apiFetch(path + '/' + action, { method: 'POST' })
      merge(data)
      setNotice(
        data.published
          ? 'Đã đăng bài. Khách đã xem được bài này.'
          : 'Đã ẩn bài khỏi trang công khai.',
      )
    })
  }

  function remove() {
    setConfirm(false)
    run('status', async () => {
      await apiFetch(path, { method: 'DELETE' })
      navigate(adminNewsPath)
    })
  }

  return (
    <>
      <p>
        <Link to={adminNewsPath}>Về danh sách tin</Link>
      </p>
      <h1>{post ? post.title : 'Viết bài mới'}</h1>
      {failure?.section === 'form' && (
        <p className="error" role="alert">
          {failure.error.message}
        </p>
      )}
      {!post && (
        <p className="muted">
          Bài mới được lưu ở trạng thái ẩn. Sau khi tạo, bạn có thể thêm ảnh rồi đăng bài.
        </p>
      )}
      <NewsForm
        post={post}
        busy={busy}
        errors={failure?.section === 'form' ? fieldErrors : {}}
        submit={save}
        change={() => post && setDirty(true)}
      />
      {post && (
        <>
          <section className="panel stack">
            <h2>Trạng thái</h2>
            <p>
              <StatusBadge published={post.published} />{' '}
              {post.published
                ? 'Đăng lúc ' + instant(post.publishedAt)
                : 'Khách chưa xem được bài này.'}
            </p>
            {failure?.section === 'status' && (
              <p className="error" role="alert">
                {failure.error.message}
              </p>
            )}
            {dirty && (
              <p className="muted">
                Có thay đổi chưa lưu. Lưu bài trước khi {post.published ? 'ẩn' : 'đăng'}.
              </p>
            )}
            <div className="actions">
              <Button
                variant={post.published ? 'secondary' : 'primary'}
                disabled={busy || dirty}
                onClick={toggle}
              >
                {post.published ? 'Ẩn bài' : 'Đăng bài'}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setConfirm(true)}>
                Xóa bài
              </Button>
            </div>
          </section>
          <NewsAlbum
            post={post}
            path={path}
            busy={busy}
            error={failure?.section === 'album' ? failure.error : null}
            run={run}
            updateImages={(images) => setPost((current) => ({ ...current, images }))}
          />
        </>
      )}
      <p role="status">{notice}</p>
      {confirm && (
        <Dialog title="Xác nhận xóa bài viết" close={() => setConfirm(false)}>
          <p>
            Bài <strong>{post.title}</strong> và toàn bộ ảnh sẽ bị xóa vĩnh viễn. Nếu chỉ muốn khách
            không thấy bài, hãy chọn Ẩn bài.
          </p>
          <Button disabled={busy} onClick={remove}>
            Xác nhận xóa
          </Button>
        </Dialog>
      )}
    </>
  )
}

function ExistingNews({ id }) {
  const state = useResource('/admin/news/' + encodeURIComponent(id))
  return <Resource state={state}>{(post) => <NewsWorkspace initial={post} />}</Resource>
}

export function AdminNewsEditor() {
  const { id } = useParams()
  return id ? <ExistingNews key={id} id={id} /> : <NewsWorkspace key="create" initial={null} />
}
