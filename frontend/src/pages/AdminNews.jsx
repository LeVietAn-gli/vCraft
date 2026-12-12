import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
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

const typeTabs = [['', t('community.all')], ...Object.entries(newsLabels)]
const statusFilters = [
  ['', t('community.allStatuses')],
  ['PUBLISHED', t('community.published')],
  ['HIDDEN', t('community.hidden')],
]

function StatusBadge({ published }) {
  useLanguage()
  return (
    <span className="buyerBadge">
      {localize(published ? t('community.published') : t('community.hidden'))}
    </span>
  )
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
  useLanguage()
  const [params, setParams] = useSearchParams()
  const state = useResource('/admin/news?' + params)
  const type = params.get('type') ?? ''
  const filtered = ['type', 'status'].some((key) => params.get(key))
  return (
    <FilteredPage>
      <div className="actions">
        <h1>{t('common.communityNews')}</h1>
        <Button to={adminNewsPath + '/tao'}>{t('community.writeANewPost')}</Button>
      </div>
      <FilterBar>
        <nav className="actions" aria-label={t('community.filterByTopic')}>
          {localize(
            typeTabs.map(([value, label]) => (
              <Button
                key={value}
                variant="secondary"
                to={listPath(withFilters(params, { type: value }))}
                aria-current={type === value ? 'page' : undefined}
              >
                {localize(label)}
              </Button>
            )),
          )}
        </nav>
        <div className={styles.filter}>
          <Field label={t('community.status')}>
            {(props) => (
              <select
                {...props}
                value={params.get('status') ?? ''}
                onChange={(e) => setParams(withFilters(params, { status: e.target.value }))}
              >
                {localize(
                  statusFilters.map(([value, label]) => (
                    <option key={value} value={value}>
                      {localize(label)}
                    </option>
                  )),
                )}
              </select>
            )}
          </Field>
        </div>
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(
                state.meta && (
                  <p className="muted" role="status">
                    {localize(state.meta.total.toLocaleString(locale()))}{' '}
                    {t('community.posts')}{' '}
                  </p>
                ),
              )}
              {localize(
                !rows.length && (
                  <div className="panel stack">
                    <p>
                      {localize(
                        filtered
                          ? t('community.noPostsMatchTheFilters')
                          : t('community.noPostsYet'),
                      )}
                    </p>
                    <p>
                      {localize(
                        filtered ? (
                          <Link className={linkStyles.action} to={adminNewsPath}>
                            {t('products.clearFilters')}
                          </Link>
                        ) : (
                          <Link className={linkStyles.action} to={adminNewsPath + '/tao'}>
                            {t('community.writeTheFirstPost')}
                          </Link>
                        ),
                      )}
                    </p>
                  </div>
                ),
              )}
              {localize(
                rows.map((post) => (
                  <article className={'panel ' + styles.card} key={post.id}>
                    <Picture
                      src={post.images[0]?.thumbUrl}
                      alt={localize(post.images[0]?.altText)}
                      loading="lazy"
                      width="400"
                      height="300"
                    />
                    <div className="stack">
                      <p>
                        {localize(newsLabels[post.type])} ·{' '}
                        <StatusBadge published={post.published} />
                      </p>
                      <h2>
                        <Link className={linkStyles.title} to={adminNewsPath + '/' + post.id}>
                          {localize(post.title)}
                        </Link>
                      </h2>
                      <p className="muted">
                        {localize(
                          post.published
                            ? t('community.publishedAt') + instant(post.publishedAt)
                            : t('community.lastEdited') + instant(post.updatedAt),
                        )}
                        {localize(' ')}· {localize(post.author.fullName)}
                      </p>
                    </div>
                  </article>
                )),
              )}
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
      </FilterResults>
    </FilteredPage>
  )
}

function NewsForm({ post, busy, errors, submit, change }) {
  useLanguage()
  function save(event) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    submit({ type: data.get('type'), title: data.get('title'), body: data.get('body') })
  }
  return (
    <form className="panel stack" onSubmit={save} onChange={change}>
      <fieldset disabled={busy} className="stack">
        <legend>{t('community.postContent')}</legend>
        <Field label={t('community.topic')} error={localize(errors.type)}>
          {(props) => (
            <select {...props} name="type" required defaultValue={post?.type ?? ''}>
              <option value="" disabled>
                {' '}
                {t('community.selectATopic')}{' '}
              </option>
              {localize(
                Object.entries(newsLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {localize(label)}
                  </option>
                )),
              )}
            </select>
          )}
        </Field>
        <Field label={t('community.title')} error={localize(errors.title)}>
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
        <Field label={t('community.content')} error={localize(errors.body)}>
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
          <Button type="submit">
            {localize(post ? t('auth.saveChanges') : t('community.createPostUnpublished'))}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}

function NewsAlbum({ post, path, busy, error, run, updateImages }) {
  useLanguage()
  const [deleting, setDeleting] = useState(null)
  const full = post.images.length >= maxNewsImages
  return (
    <section className="panel stack">
      <h2>{t('community.illustrationOptional')}</h2>
      <p className="muted">
        {localize(post.images.length)}/{localize(maxNewsImages)}{' '}
        {t('community.photosTheFirstPhotoIsUsedAsTheCover')}{' '}
      </p>
      {localize(
        error && (
          <p role="alert" className="error">
            {localize(error.message)}
          </p>
        ),
      )}
      {localize(
        full ? (
          <p>
            {t('community.thePostAlreadyHas')} {localize(maxNewsImages)}{' '}
            {t('community.photosRemoveSomeBeforeUploadingMore')}
          </p>
        ) : (
          <MediaUpload
            busy={busy}
            label={t('community.choosePostPhotos')}
            maximumMb={post.maxUploadMb}
            run={(body, done) =>
              run('album', async () => {
                const { data } = await apiFetch(path + '/images', { method: 'POST', body })
                updateImages([...post.images, ...data])
                done()
              })
            }
          />
        ),
      )}
      {localize(
        post.images.length > 0 && (
          <div className={styles.album}>
            {localize(
              post.images.map((image, i) => (
                <div className="stack" key={image.id}>
                  <Picture
                    src={image.thumbUrl}
                    alt={localize(image.altText)}
                    loading="lazy"
                    width="400"
                    height="300"
                  />
                  <div>
                    <Button
                      variant="secondary"
                      aria-label={localize(t('community.deletePhoto') + (i + 1))}
                      disabled={busy}
                      onClick={() => setDeleting(image.id)}
                    >
                      {' '}
                      {t('community.deletePhoto2')}{' '}
                    </Button>
                  </div>
                </div>
              )),
            )}
          </div>
        ),
      )}
      {localize(
        deleting && (
          <Dialog title={t('community.confirmPhotoDeletion')} close={() => setDeleting(null)}>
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
              {' '}
              {t('community.confirmDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </section>
  )
}

// Quản lý bài đang soạn: lưu nội dung, đăng/ẩn, ảnh và xóa bài.
function NewsWorkspace({ initial }) {
  useLanguage()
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
      setNotice(t('community.postSaved'))
    })
  }

  function toggle() {
    const action = post.published ? 'hide' : 'publish'
    run('status', async () => {
      const { data } = await apiFetch(path + '/' + action, { method: 'POST' })
      merge(data)
      setNotice(
        data.published
          ? t('community.postPublishedAndAvailableToVisitors')
          : t('community.postHiddenFromPublicView'),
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
        <Link className={linkStyles.back} to={adminNewsPath}>
          {t('community.backToNewsList')}
        </Link>
      </p>
      <h1>{localize(post ? post.title : t('community.writeANewPost'))}</h1>
      {localize(
        failure?.section === 'form' && (
          <p className="error" role="alert">
            {localize(failure.error.message)}
          </p>
        ),
      )}
      {localize(
        !post && <p className="muted"> {t('community.newPostsAreSavedAsHiddenYouCanAdd')} </p>,
      )}
      <NewsForm
        post={post}
        busy={busy}
        errors={failure?.section === 'form' ? fieldErrors : {}}
        submit={save}
        change={() => post && setDirty(true)}
      />
      {localize(
        post && (
          <>
            <section className="panel stack">
              <h2>{t('community.status')}</h2>
              <p>
                <StatusBadge published={post.published} />
                {localize(' ')}
                {localize(
                  post.published
                    ? t('community.publishedAt') + instant(post.publishedAt)
                    : t('community.visitorsCannotViewThisPostYet'),
                )}
              </p>
              {localize(
                failure?.section === 'status' && (
                  <p className="error" role="alert">
                    {localize(failure.error.message)}
                  </p>
                ),
              )}
              {localize(
                dirty && (
                  <p className="muted">
                    {' '}
                    {t('community.youHaveUnsavedChangesSaveBeforeYou')}{' '}
                    {localize(post.published ? t('community.hide') : t('community.publish'))}.
                  </p>
                ),
              )}
              <div className="actions">
                <Button
                  variant={post.published ? 'secondary' : 'primary'}
                  disabled={busy || dirty}
                  onClick={toggle}
                >
                  {localize(post.published ? t('community.hidePost') : t('community.publishPost'))}
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => setConfirm(true)}>
                  {' '}
                  {t('community.deletePost')}{' '}
                </Button>
              </div>
            </section>
            <NewsAlbum
              post={post}
              path={path}
              busy={busy}
              error={localize(failure?.section === 'album' ? failure.error : null)}
              run={run}
              updateImages={(images) => setPost((current) => ({ ...current, images }))}
            />
          </>
        ),
      )}
      <p role="status">{localize(notice)}</p>
      {localize(
        confirm && (
          <Dialog title={t('community.confirmPostDeletion')} close={() => setConfirm(false)}>
            <p>
              {' '}
              {t('community.post')} <strong>{localize(post.title)}</strong>{' '}
              {t('community.andAllItsPhotosWillBePermanentlyDeletedChoose')}{' '}
            </p>
            <Button disabled={busy} onClick={remove}>
              {' '}
              {t('community.confirmDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </>
  )
}

function ExistingNews({ id }) {
  useLanguage()
  const state = useResource('/admin/news/' + encodeURIComponent(id))
  return <Resource state={state}>{(post) => <NewsWorkspace initial={post} />}</Resource>
}

export function AdminNewsEditor() {
  useLanguage()
  const { id } = useParams()
  return id ? <ExistingNews key={id} id={id} /> : <NewsWorkspace key="create" initial={null} />
}
