import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { ProductionTimeline } from '../components/ProductionTimeline.jsx'
import { useParams, Link } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { CardGrid, Gallery, Resource } from '../components/UI.jsx'
import { week } from './WorkshopEditor.jsx'

function WorkshopProducts({ slug }) {
  useLanguage()
  const state = useResource('/products?' + new URLSearchParams({ workshop: slug, limit: '4' }))
  return (
    <section className="stack">
      <h2>{t('products.workshopProducts')}</h2>
      <Resource state={state}>
        {(entries) => <CardGrid entries={entries} type="product" />}
      </Resource>
      <Link
        className={linkStyles.action}
        to={'/kham-pha?' + new URLSearchParams({ workshop: slug })}
      >
        {' '}
        {t('common.viewAllWorkshopProducts')}{' '}
      </Link>
    </section>
  )
}

export function Workshop() {
  useLanguage()
  const { slug } = useParams()
  const state = useResource('/workshops/' + encodeURIComponent(slug))
  return (
    <div className="container narrow section">
      <Resource state={state}>
        {(data) => (
          <div className="stack">
            <header>
              <h1>{localize(data.name)}</h1>
              <p>{localize(data.address)}</p>
              <p>{localize(data.description)}</p>
              <Link
                className={linkStyles.action}
                to={'/buyer/moi?' + new URLSearchParams({ xuong: data.slug })}
              >
                {' '}
                {t('common.requestAQuoteFromThisWorkshop')}{' '}
              </Link>
            </header>
            <section>
              <h2>{t('craftVillage.familyStory')}</h2>
              <p>
                {localize(data.history || t('craftVillage.theWorkshopHasNotAddedItsFamilyHistory'))}
              </p>
            </section>
            {localize(
              data.images.length > 0 && (
                <section>
                  <h2>{t('craftVillage.workshopPhotos')}</h2>
                  <Gallery images={data.images} />
                </section>
              ),
            )}
            <section>
              <h2>{t('craftVillage.visitingHours')}</h2>
              {localize(
                data.isOpenForVisit ? (
                  <ul>
                    {localize(
                      week.flatMap(([key, title]) =>
                        (data.openingHours[key] ?? []).map(([start, end]) => (
                          <li key={key + start}>
                            {localize(title)} · {localize(start)}–{localize(end)}
                          </li>
                        )),
                      ),
                    )}
                  </ul>
                ) : (
                  <p>{t('craftVillage.theWorkshopIsNotReceivingVisitorsYet')}</p>
                ),
              )}
            </section>
            {localize(
              data.certificates.length > 0 && (
                <section>
                  <h2>{t('craftVillage.certificates2')}</h2>
                  <ul>
                    {localize(
                      data.certificates.map((entry) => (
                        <li key={entry.id}>
                          <a className={linkStyles.document} href={entry.fileUrl}>
                            {localize(entry.title)} · {localize(entry.issuer)}
                          </a>
                        </li>
                      )),
                    )}
                  </ul>
                </section>
              ),
            )}
            <WorkshopProducts slug={slug} />
            {localize(
              data.batches.length > 0 && (
                <section>
                  <h2>{t('common.publicProductionBatches')}</h2>
                  <ul>
                    {localize(
                      data.batches.map((batch) => (
                        <li key={batch.batchCode}>
                          <Link className={linkStyles.trace} to={'/truy-xuat/' + batch.batchCode}>
                            {localize(batch.name)}
                          </Link>
                        </li>
                      )),
                    )}
                  </ul>
                </section>
              ),
            )}
          </div>
        )}
      </Resource>
    </div>
  )
}

export function Trace() {
  useLanguage()
  const { maLo } = useParams()
  const state = useResource('/public/batches/' + encodeURIComponent(maLo))
  if ([400, 404].includes(state.error?.status))
    return (
      <div className="container narrow section">
        <h1>
          {localize(
            state.error.status === 400
              ? t('buyerUpgrade.invalidTraceabilityCode')
              : t('common.productionBatchNotFound'),
          )}
        </h1>
        <p>{t('common.checkTheCodeOnTheProductLabelOrContact')}</p>
        <Link className={linkStyles.back} to="/">
          {t('nav.backToHome')}
        </Link>
      </div>
    )
  return (
    <div className="container narrow section">
      <Resource state={state}>
        {(batch) => (
          <div className="stack">
            <header>
              <p>
                {t('common.batchCode')} {localize(batch.batchCode)}
              </p>
              <h1>{localize(batch.name)}</h1>
              {localize(batch.description && <p>{localize(batch.description)}</p>)}
              <Link className={linkStyles.entity} to={'/xuong/' + batch.workshop.slug}>
                {localize(batch.workshop.name)}
              </Link>
              {localize(batch.workshop.address && <p>{localize(batch.workshop.address)}</p>)}
            </header>
            <p>
              {localize(
                {
                  PLANNED: t('common.planned2'),
                  IN_PROGRESS: t('quotes.inProduction'),
                  COMPLETED: t('quotes.completed'),
                  CANCELLED: t('common.cancelled'),
                }[batch.status],
              )}
              {localize(
                batch.startedAt &&
                  t('common.started') + new Date(batch.startedAt).toLocaleDateString(locale()),
              )}
              {localize(
                batch.completedAt &&
                  t('common.completed') + new Date(batch.completedAt).toLocaleDateString(locale()),
              )}
            </p>
            <section>
              <h2>{t('common.productsInTheSameBatch')}</h2>
              {localize(
                !batch.products.length && <p>{t('common.noPublicProductsInThisBatchYet')}</p>,
              )}
              <ul className="traceProducts">
                {localize(
                  batch.products.map(({ product: item, quantity }) => (
                    <li key={item.slug}>
                      <Link className={linkStyles.title} to={'/san-pham/' + item.slug}>
                        {localize(
                          item.thumbUrl && (
                            <img src={item.thumbUrl} alt="" loading="lazy" width="64" height="64" />
                          ),
                        )}
                        <span>
                          {localize(item.name)} · {localize(quantity)}
                        </span>
                      </Link>
                    </li>
                  )),
                )}
              </ul>
            </section>
            <section aria-label={t('common.productionJournal')}>
              <h2>{t('common.productionJournal')}</h2>
              <ProductionTimeline milestones={batch.milestones} />
            </section>
          </div>
        )}
      </Resource>
    </div>
  )
}
