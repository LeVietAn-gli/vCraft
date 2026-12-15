import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { todayHours, VillageMap } from '../components/WorkshopMap.jsx'
import styles from '../components/WorkshopMap.module.css'

export function Village() {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState(null)
  const filters = new URLSearchParams()
  for (const key of ['isOpenForVisit', 'categoryId']) {
    if (params.get(key)) filters.set(key, params.get(key))
  }
  const state = useResource('/workshops/map?' + filters)
  const categories = useResource('/categories')

  function filter(key, value) {
    if (value) filters.set(key, value)
    else filters.delete(key)
    setSelected(null)
    setParams(filters)
  }

  return (
    <div className="container section stack">
      <h1>{t('craftVillage.craftVillageMap')}</h1>
      <div className="actions">
        <label>
          <input
            type="checkbox"
            checked={params.get('isOpenForVisit') === 'true'}
            onChange={(event) => filter('isOpenForVisit', event.target.checked ? 'true' : '')}
          />{' '}
          {t('craftVillage.visitorFriendlyWorkshopsOnly')}{' '}
        </label>
        <Resource state={categories}>
          {(rows) => (
            <Field label={t('quotes.category')}>
              {(props) => (
                <select
                  {...props}
                  value={params.get('categoryId') ?? ''}
                  onChange={(event) => filter('categoryId', event.target.value)}
                >
                  <option value="">{t('craftVillage.allCategories')}</option>
                  {localize(
                    rows.map((row) => (
                      <option key={row.id} value={row.id}>
                        {localize(row.name)}
                      </option>
                    )),
                  )}
                </select>
              )}
            </Field>
          )}
        </Resource>
      </div>
      <div className={styles.legend} aria-label={t('craftVillage.mapLegend')}>
        <span>{t('craftVillage.openToVisitors')}</span>
        <span>{t('craftVillage.closedToVisitors')}</span>
      </div>
      <Resource state={state}>
        {(entries) =>
          entries.length ? (
            <div className={styles.layout}>
              <VillageMap entries={entries} selected={selected} />
              <ul className={styles.list}>
                {localize(
                  entries.map((entry) => (
                    <li className="panel stack" key={entry.slug}>
                      <strong>
                        <Link className={linkStyles.title} to={'/xuong/' + entry.slug}>
                          {localize(entry.name)}
                        </Link>
                      </strong>
                      <span>{localize(todayHours(entry))}</span>
                      <Button variant="secondary" onClick={() => setSelected({ slug: entry.slug })}>
                        {' '}
                        {t('craftVillage.showOnMap')}{' '}
                      </Button>
                    </li>
                  )),
                )}
              </ul>
            </div>
          ) : (
            <p>{t('craftVillage.noPublicWorkshopsHaveSuitableCoordinates')}</p>
          )
        }
      </Resource>
    </div>
  )
}
