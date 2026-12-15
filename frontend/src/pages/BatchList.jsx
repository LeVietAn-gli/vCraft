import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { ROUTES } from '../routing/paths.js'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Hiển thị danh sách lô của nghệ nhân theo trang và trạng thái.
// Ai gọi file này: Route /artisan/lo-san-xuat.
import { useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'
import { Pagination } from '../components/Pagination.jsx'

export const batchPath = ROUTES.artisan.batches
export const batchStates = {
  PLANNED: t('common.planned'),
  IN_PROGRESS: t('quotes.inProduction'),
  COMPLETED: t('quotes.completed2'),
  CANCELLED: t('common.cancelled'),
}

// Giữ query trạng thái khi chuyển trang để kết quả không bị mất lọc.
export function BatchList() {
  useLanguage()
  const [params] = useSearchParams()
  const state = useResource('/me/batches?' + params)
  return (
    <FilteredPage className="container section">
      <h1>{t('common.workshopProductionBatches')}</h1>
      <div>
        <Button to={batchPath + '/tao'}>{t('common.createBatch')}</Button>
      </div>
      <FilterBar as="nav" aria-label={t('common.filterBatchStatus')}>
        <Button
          variant="secondary"
          to={batchPath}
          aria-current={!params.has('status') ? 'page' : undefined}
        >
          {' '}
          {t('community.all')}{' '}
        </Button>
        {localize(
          Object.entries(batchStates).map(([value, label]) => (
            <Button
              key={value}
              variant="secondary"
              to={batchPath + '?status=' + value}
              aria-current={params.get('status') === value ? 'page' : undefined}
            >
              {localize(label)}
            </Button>
          )),
        )}
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(!rows.length && <p>{t('common.noBatchesInTheList')}</p>)}
              {localize(
                rows.map((row) => (
                  <article key={row.id} className="panel">
                    <h2>{localize(row.name)}</h2>
                    <p>
                      {localize(row.batchCode)} · {localize(batchStates[row.status])} ·
                      {localize(' ')}
                      {localize(row.isPublic ? t('common.public') : t('common.private'))}
                    </p>
                    <Button
                      variant="secondary"
                      to={batchPath + '/' + row.id}
                      aria-label={localize(t('common.manage') + row.name)}
                    >
                      {' '}
                      {t('common.manageBatch')}{' '}
                    </Button>
                  </article>
                )),
              )}
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return batchPath + '?' + next
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}
