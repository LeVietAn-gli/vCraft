import { BatchQrButton } from '../components/BatchQrButton.jsx'
import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { CatalogFilters } from '../buyer/CatalogFilters.jsx'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, CardGrid, Gallery, Resource } from '../components/UI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import styles from './Products.module.css'

export function Catalog() {
  useLanguage()
  const [params] = useSearchParams()
  const state = useResource('/products?' + params)
  return (
    <div className="container section stack">
      <header>
        <h1>{t('products.exploreBTTrNgCeramics')}</h1>
        <p>{t('products.productsExhibitedByApprovedWorkshops')}</p>
      </header>
      <CatalogFilters />
      <Resource state={state}>
        {(entries) => (
          <>
            {localize(
              entries.length ? (
                <CardGrid entries={entries} type="product" />
              ) : (
                <div className="panel">
                  <p>{t('products.noMatchingProductsFound')}</p>
                  {localize(
                    params.size > 0 && (
                      <Button variant="secondary" to="/kham-pha">
                        {' '}
                        {t('products.backToAllProducts')}{' '}
                      </Button>
                    ),
                  )}
                </div>
              ),
            )}
            <Pagination
              meta={state.meta}
              toPage={(page) => {
                const next = new URLSearchParams(params)
                next.set('page', page)
                return '/kham-pha?' + next
              }}
            />
          </>
        )}
      </Resource>
    </div>
  )
}

export function rfqLink(product) {
  const query = new URLSearchParams({ 'san-pham': product.slug, xuong: product.workshop.slug })
  return '/buyer/moi?' + query
}

export function ProductDetail() {
  useLanguage()
  const { slug } = useParams()
  const state = useResource('/products/' + encodeURIComponent(slug))
  return (
    <div className="container section">
      <p>
        <Link className={linkStyles.back} to="/kham-pha">
          {t('products.backToDiscovery')}
        </Link>
      </p>
      <Resource state={state}>
        {(product) => (
          <div className="stack">
            <div className={styles.detail}>
              <section className={styles.productImages} aria-label={t('products.productPhotos')}>
                {localize(
                  product.images.length ? (
                    <Gallery images={product.images} />
                  ) : (
                    <p>{t('products.noPhotosYet')}</p>
                  ),
                )}
              </section>
              <div className="stack">
                <header>
                  <p className="muted">{localize(product.category.name)}</p>
                  <h1>{localize(product.name)}</h1>
                  <p>
                    {' '}
                    {t('quotes.workshop')}
                    {localize(' ')}
                    <Link className={linkStyles.entity} to={'/xuong/' + product.workshop.slug}>
                      {localize(product.workshop.name)}
                    </Link>
                  </p>
                </header>
                <p>
                  <strong>
                    {localize(
                      product.price === null
                        ? t('common.contactForAQuote')
                        : new Intl.NumberFormat(locale(), {
                            style: 'currency',
                            currency: 'VND',
                            maximumFractionDigits: 2,
                          }).format(product.price),
                    )}
                  </strong>
                </p>
                {localize(
                  product.description && (
                    <p className={styles.description}>{localize(product.description)}</p>
                  ),
                )}
                {localize(
                  Object.keys(product.specifications).length > 0 && (
                    <section>
                      <h2>{t('products.specifications')}</h2>
                      <dl>
                        {localize(
                          Object.entries(product.specifications).map(([key, value]) => (
                            <div key={key}>
                              <dt>
                                <strong>{localize(key)}</strong>
                              </dt>
                              <dd>{localize(value)}</dd>
                            </div>
                          )),
                        )}
                      </dl>
                    </section>
                  ),
                )}
                <div>
                  <Button to={rfqLink(product)}>{t('products.requestAQuoteRfq')}</Button>
                </div>
              </div>
            </div>
            <section>
              <h2>{t('products.relatedProductionBatches')}</h2>
              {localize(
                product.batches.length ? (
                  <ul>
                    {localize(
                      product.batches.map((batch) => (
                        <li key={batch.batchCode}>
                          <div className="actions">
                            <Link className={linkStyles.trace} to={'/truy-xuat/' + batch.batchCode}>
                              {localize(batch.name)}
                            </Link>
                            <span>
                              {localize(batch.quantity)} {t('products.products')}
                            </span>
                            <BatchQrButton batchCode={batch.batchCode} />
                          </div>
                        </li>
                      )),
                    )}
                  </ul>
                ) : (
                  <p>{t('products.noPublicBatchesYet')}</p>
                ),
              )}
            </section>
            <section>
              <h2>{t('products.otherProductsFromThisWorkshop')}</h2>
              <CardGrid entries={product.related} type="product" />
            </section>
          </div>
        )}
      </Resource>
    </div>
  )
}
