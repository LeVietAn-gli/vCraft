import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { t, localize, useLanguage } from '../i18n/index.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { BatchQrButton } from '../components/BatchQrButton.jsx'
import { ROUTES } from '../routing/paths.js'
import linkStyles from '../components/Links.module.css'

export function TaskBatch({ task, busy, setBusy, onChange }) {
  useLanguage()
  const [page, setPage] = useState(1)
  const batches = useResource('/me/batches?page=' + page + '&limit=20')
  const [selected, setSelected] = useState(task.batch ?? null)
  const [error, setError] = useState(null)
  const lock = useRef(false)
  const locked = Boolean(task.handedOverAt || task.order.status !== 'IN_PRODUCTION')
  async function save(event) {
    event.preventDefault()
    if (busy || lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    try {
      const { data } = await apiFetch('/tasks/' + encodeURIComponent(task.id) + '/batch', {
        method: 'PATCH',
        body: { batchId: selected?.id ?? null, expectedBatchId: task.batch?.id ?? null },
      })
      onChange(data)
    } catch (failure) {
      setError(failure)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <section className="panel stack">
      <h2>{t('taskBatch.title')}</h2>
      <p>{t('taskBatch.hint')}</p>
      {task.batch && (
        <>
          <p>
            <strong>{localize(task.batch.name)}</strong> · {task.batch.batchCode} ·{' '}
            {t(task.batch.isPublic ? 'taskBatch.public' : 'taskBatch.private')}
          </p>
          {!task.batch.isPublic && <p role="status">{t('taskBatch.privateHint')}</p>}
          <div className="actions">
            <Link className={linkStyles.action} to={ROUTES.artisan.batches + '/' + task.batch.id}>
              {t('taskBatch.manage')}
            </Link>
            {task.batch.isPublic && <BatchQrButton batchCode={task.batch.batchCode} />}
          </div>
        </>
      )}
      {locked ? (
        <p>{t('taskBatch.locked')}</p>
      ) : (
        <>
          <Resource state={batches}>
            {(rows) => {
              const options = [
                ...new Map(
                  [task.batch, selected, ...rows].filter(Boolean).map((row) => [row.id, row]),
                ).values(),
              ]
              return (
                <>
                  {!rows.length && <p>{t('taskBatch.empty')}</p>}
                  <form className="stack" onSubmit={save} aria-busy={busy}>
                    <Field label={t('taskBatch.select')}>
                      {(props) => (
                        <select
                          {...props}
                          value={selected?.id ?? ''}
                          disabled={busy}
                          onChange={(event) =>
                            setSelected(
                              options.find((row) => row.id === event.target.value) ?? null,
                            )
                          }
                        >
                          <option value="">{t('taskBatch.none')}</option>
                          {options.map((batch) => (
                            <option
                              key={batch.id}
                              value={batch.id}
                              disabled={batch.status === 'CANCELLED'}
                            >
                              {batch.batchCode} · {localize(batch.name)} ·{' '}
                              {t(
                                batch.status === 'CANCELLED'
                                  ? 'taskBatch.cancelled'
                                  : batch.isPublic
                                    ? 'taskBatch.public'
                                    : 'taskBatch.private',
                              )}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                    <div className="actions">
                      <Button
                        type="submit"
                        disabled={busy || (selected?.id ?? null) === (task.batch?.id ?? null)}
                      >
                        {t('taskBatch.save')}
                      </Button>
                      <Button variant="secondary" disabled={busy} onClick={batches.reload}>
                        {t('taskBatch.refresh')}
                      </Button>
                      <Link className={linkStyles.action} to={ROUTES.artisan.batches + '/tao'}>
                        {t('taskBatch.create')}
                      </Link>
                    </div>
                  </form>
                  <div className="actions">
                    {page > 1 && (
                      <Button variant="secondary" disabled={busy} onClick={() => setPage(page - 1)}>
                        {t('common.previousPage')}
                      </Button>
                    )}
                    {batches.meta?.totalPages > 1 && (
                      <span>
                        {t('common.page')} {page} / {batches.meta.totalPages}
                      </span>
                    )}
                    {page < batches.meta?.totalPages && (
                      <Button variant="secondary" disabled={busy} onClick={() => setPage(page + 1)}>
                        {t('common.nextPage')}
                      </Button>
                    )}
                  </div>
                </>
              )
            }}
          </Resource>
        </>
      )}
      {error && (
        <div className="stack">
          <p className="error" role="alert">
            {localize(error.message)}
          </p>
          {['TASK_BATCH_CHANGED', 'TASK_BATCH_LOCKED'].includes(error.code) && (
            <div>
              <Button variant="secondary" onClick={() => window.location.reload()}>
                {t('taskBatch.reload')}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
