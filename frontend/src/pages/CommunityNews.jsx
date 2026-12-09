import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Gallery, Picture, Resource } from '../components/UI.jsx'
import styles from './CommunityNews.module.css'
import { newsLabels } from './news.js'

export const communityPath = '/cong-dong'
const tabs = [['', 'Tất cả'], ...Object.entries(newsLabels)]
const day = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
const publishedOn = (post) => day.format(new Date(post.publishedAt ?? post.createdAt))
const listPath = (type, page) => {
  const params = new URLSearchParams()
  if (type) params.set('type', type)
  if (page > 1) params.set('page', page)
  return communityPath + (String(params) ? '?' + params : '')
}

function Meta({ post }) {
  return (
    <p className={styles.meta}>
      <span className="buyerBadge">{newsLabels[post.type]}</span>{' '}
      <time dateTime={post.publishedAt ?? post.createdAt}>{publishedOn(post)}</time>
    </p>
  )
}

// Thẻ tin dùng chung cho trang tin cộng đồng và khối tin trên trang chủ.
export function NewsGrid({ posts }) {
  return (
    <div className={styles.grid}>
      {posts.map((post) => (
        <article key={post.id} className={styles.card}>
          <Picture
            src={post.images[0]?.thumbUrl}
            alt={post.images[0]?.altText}
            loading="lazy"
            width="400"
            height="300"
          />
          <div className={styles.cardBody}>
            <Meta post={post} />
            <h2 className={styles.cardTitle}>
              <Link to={communityPath + '/' + post.id}>{post.title}</Link>
            </h2>
            <p className={styles.excerpt}>{post.body}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

export function CommunityNews() {
  const [params] = useSearchParams()
  const type = newsLabels[params.get('type')] ? params.get('type') : ''
  const state = useResource('/public/news?pageSize=12&' + params)
  return (
    <section className="container section stack">
      <header className="stack">
        <h1>Tin cộng đồng</h1>
        <p className="muted">
          Thông tin chung của làng nghề: giá nguyên vật liệu, lịch cúp điện và chính sách hỗ trợ.
        </p>
      </header>
      <nav className="actions" aria-label="Lọc theo nhóm tin">
        {tabs.map(([value, label]) => (
          <Button
            key={value}
            variant="secondary"
            to={listPath(value)}
            aria-current={type === value ? 'page' : undefined}
          >
            {label}
          </Button>
        ))}
      </nav>
      <Resource state={state}>
        {(posts) => (
          <>
            {posts.length ? (
              <NewsGrid posts={posts} />
            ) : (
              <p className="panel">
                {type ? 'Chưa có tin nào trong nhóm này.' : 'Chưa có tin cộng đồng nào.'}
              </p>
            )}
            <Pagination meta={state.meta} toPage={(page) => listPath(type, page)} />
          </>
        )}
      </Resource>
    </section>
  )
}

export function CommunityPost() {
  const { id } = useParams()
  const state = useResource('/public/news/' + encodeURIComponent(id))
  const missing = state.error && [400, 404].includes(state.error.status)
  return (
    <article className="container narrow section stack">
      <p>
        <Link to={listPath(state.data?.type)}>
          {state.data ? 'Tin ' + newsLabels[state.data.type].toLowerCase() : 'Tin cộng đồng'}
        </Link>
      </p>
      {missing ? (
        <div className="panel stack" role="alert">
          <h1>Không tìm thấy bài viết</h1>
          <p>Bài viết không tồn tại hoặc đã được Ban quản lý ẩn.</p>
          <div>
            <Button to={communityPath}>Xem các tin khác</Button>
          </div>
        </div>
      ) : (
        <Resource state={state}>
          {(post) => (
            <>
              <header className="stack">
                <Meta post={post} />
                <h1>{post.title}</h1>
              </header>
              <p className={styles.body}>{post.body}</p>
              {post.images.length > 0 && <Gallery images={post.images} />}
            </>
          )}
        </Resource>
      )}
    </article>
  )
}
