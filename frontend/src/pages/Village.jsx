import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useResource } from '../api/useResource.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { todayHours, VillageMap } from '../components/WorkshopMap.jsx'
import styles from '../components/WorkshopMap.module.css'

export function Village() {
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
      <h1>Bản đồ làng nghề</h1>
      <div className="actions">
        <label>
          <input
            type="checkbox"
            checked={params.get('isOpenForVisit') === 'true'}
            onChange={(event) => filter('isOpenForVisit', event.target.checked ? 'true' : '')}
          />
          Chỉ xưởng đón khách
        </label>
        <Resource state={categories}>
          {(rows) => (
            <Field label="Danh mục">
              {(props) => (
                <select
                  {...props}
                  value={params.get('categoryId') ?? ''}
                  onChange={(event) => filter('categoryId', event.target.value)}
                >
                  <option value="">Tất cả danh mục</option>
                  {rows.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
        </Resource>
      </div>
      <div className={styles.legend} aria-label="Chú giải bản đồ">
        <span>Đón khách tham quan</span>
        <span>Chưa đón khách</span>
      </div>
      <Resource state={state}>
        {(entries) =>
          entries.length ? (
            <div className={styles.layout}>
              <VillageMap entries={entries} selected={selected} />
              <ul className={styles.list}>
                {entries.map((entry) => (
                  <li className="panel stack" key={entry.slug}>
                    <strong>
                      <Link to={'/xuong/' + entry.slug}>{entry.name}</Link>
                    </strong>
                    <span>{todayHours(entry)}</span>
                    <Button variant="secondary" onClick={() => setSelected({ slug: entry.slug })}>
                      Xem trên bản đồ
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p>Chưa có xưởng công khai với tọa độ phù hợp.</p>
          )
        }
      </Resource>
    </div>
  )
}
