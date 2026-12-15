import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { ROUTES } from '../routing/paths.js'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Liệt kê sản phẩm của xưởng theo trạng thái và trang.
// Ai gọi file này: Route /artisan/san-pham trong main.jsx.
import { useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Pagination } from '../components/Pagination.jsx'
import { Button, Picture, Resource } from '../components/UI.jsx'
import { productStatusLabels } from './ProductForm.jsx'
import styles from './Products.module.css'

const endpoint = '/me/products'
const editorPath = ROUTES.artisan.products

// Giữ trạng thái lọc trên URL để người dùng có thể tải lại hoặc chuyển trang.
export function ProductManager() {
  useLanguage()
  const [params] = useSearchParams()
  const state = useResource(endpoint + '?' + params)
  const filter = params.get('status') || ''
  return (
    <FilteredPage className="container section">
      <header>
        <h1>{t('products.workshopProducts')}</h1>
        <div className="actions">
          <Button to={editorPath + '/tao'}>{t('products.addProduct')}</Button>
          <Button to={ROUTES.artisan.journal} variant="secondary">
            {' '}
            {t('common.journalPhotos')}{' '}
          </Button>
        </div>
      </header>
      <FilterBar as="nav" aria-label={t('products.filterWorkshopProducts')}>
        {localize(
          [['', t('community.all')], ...Object.entries(productStatusLabels)].map(
            ([value, label]) => (
              <Button
                key={value}
                to={editorPath + (value ? '?status=' + value : '')}
                aria-current={value === filter ? 'page' : undefined}
                variant={value === filter ? 'primary' : 'secondary'}
              >
                {localize(label)}
              </Button>
            ),
          ),
        )}
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(items) => (
            <>
              {localize(!items.length && <p>{t('products.noProductsInThisGroupYet')}</p>)}
              <ul className={styles.rows}>
                {localize(
                  items.map((item) => (
                    <li className={'panel ' + styles.row} key={item.id}>
                      <Picture
                        src={item.images[0]?.thumbUrl}
                        alt={localize(item.images[0]?.altText || item.name)}
                        loading="lazy"
                        width="80"
                        height="80"
                      />
                      <div>
                        <h2>{localize(item.name)}</h2>
                        <p>
                          {localize(productStatusLabels[item.status])} ·{localize(' ')}
                          {localize(
                            item.price === null
                              ? t('common.contactForAQuote')
                              : item.price + ' VND',
                          )}
                        </p>
                      </div>
                      <Button
                        to={editorPath + '/' + item.id}
                        variant="secondary"
                        aria-label={localize(t('products.edit') + item.name)}
                      >
                        {' '}
                        {t('products.editProduct')}{' '}
                      </Button>
                    </li>
                  )),
                )}
              </ul>
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return editorPath + '?' + next
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}
