import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Gallery, Picture, Resource } from '../components/UI.jsx'
import styles from './CommunityNews.module.css'
import { newsLabels } from './news.js'

export const communityPath = '/cong-dong'
const tabs = [['', t('community.all')], ...Object.entries(newsLabels)]
const day = () =>
  new Intl.DateTimeFormat(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' })
const publishedOn = (post) => day().format(new Date(post.publishedAt ?? post.createdAt))
const listPath = (type, page) => {
  const params = new URLSearchParams()
  if (type) params.set('type', type)
  if (page > 1) params.set('page', page)
  return communityPath + (String(params) ? '?' + params : '')
}

function Meta({ post }) {
  useLanguage()
  return (
    <p className={styles.meta}>
      <span className="buyerBadge">{localize(newsLabels[post.type])}</span>
      {localize(' ')}
      <time dateTime={post.publishedAt ?? post.createdAt}>{localize(publishedOn(post))}</time>
    </p>
  )
}

// Thẻ tin dùng chung cho trang tin cộng đồng và khối tin trên trang chủ.
export function NewsGrid({ posts }) {
  useLanguage()
  return (
    <div className={styles.grid}>
      {localize(
        posts.map((post) => (
          <article key={post.id} className={styles.card}>
            <Picture
              src={post.images[0]?.thumbUrl}
              alt={localize(post.images[0]?.altText)}
              loading="lazy"
              width="400"
              height="300"
            />
            <div className={styles.cardBody}>
              <Meta post={post} />
              <h2 className={styles.cardTitle}>
                <Link className={linkStyles.title} to={communityPath + '/' + post.id}>
                  {localize(post.title)}
                </Link>
              </h2>
              <p className={styles.excerpt}>{localize(post.body)}</p>
            </div>
          </article>
        )),
      )}
    </div>
  )
}

export function CommunityNews() {
  useLanguage()
  const [params] = useSearchParams()
  const type = newsLabels[params.get('type')] ? params.get('type') : ''
  const state = useResource('/public/news?pageSize=12&' + params)
  return (
    <FilteredPage className="container section">
      <header className="stack">
        <h1>{t('common.communityNews')}</h1>
        <p className="muted">
          {' '}
          {t('community.villageInformationIncludingMaterialPricesPowerOutagesAndSupport')}{' '}
        </p>
      </header>
      <FilterBar as="nav" aria-label={t('community.filterByTopic')}>
        {localize(
          tabs.map(([value, label]) => (
            <Button
              key={value}
              variant="secondary"
              to={listPath(value)}
              aria-current={type === value ? 'page' : undefined}
            >
              {localize(label)}
            </Button>
          )),
        )}
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(posts) => (
            <>
              {localize(
                posts.length ? (
                  <NewsGrid posts={posts} />
                ) : (
                  <p className="panel">
                    {localize(
                      type
                        ? t('community.noNewsInThisTopicYet')
                        : t('community.noCommunityNewsYet'),
                    )}
                  </p>
                ),
              )}
              <Pagination meta={state.meta} toPage={(page) => listPath(type, page)} />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}

export function CommunityPost() {
  useLanguage()
  const { id } = useParams()
  const state = useResource('/public/news/' + encodeURIComponent(id))
  const missing = state.error && [400, 404].includes(state.error.status)
  return (
    <article className="container narrow section stack">
      <p>
        <Link className={linkStyles.back} to={listPath(state.data?.type)}>
          {localize(
            state.data
              ? 'Tin ' + newsLabels[state.data.type].toLowerCase()
              : t('common.communityNews'),
          )}
        </Link>
      </p>
      {localize(
        missing ? (
          <div className="panel stack" role="alert">
            <h1>{t('community.postNotFound')}</h1>
            <p>{t('community.thisPostDoesNotExistOrHasBeenHidden')}</p>
            <div>
              <Button to={communityPath}>{t('community.viewOtherNews')}</Button>
            </div>
          </div>
        ) : (
          <Resource state={state}>
            {(post) => (
              <>
                <header className="stack">
                  <Meta post={post} />
                  <h1>{localize(post.title)}</h1>
                </header>
                <p className={styles.body}>{localize(post.body)}</p>
                {localize(post.images.length > 0 && <Gallery images={post.images} />)}
              </>
            )}
          </Resource>
        ),
      )}
    </article>
  )
}
