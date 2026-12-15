import { TaskBatch } from './TaskBatch.jsx'
import linkStyles from '../components/Links.module.css'
import { FilteredPage, FilterBar, FilterResults } from '../components/ListFilters.jsx'
import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { Pagination } from '../components/Pagination.jsx'
import { Badge, date, labels, Progress } from '../buyer/BuyerUI.jsx'
import { taskPath } from './ArtisanArea.jsx'

const taskStates = ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED']
const progressOf = (task) => ({
  quantity: task.quantity,
  completedQuantity: task.completedQuantity,
  unit: localize(task.order.rfq.unit),
})

export function ArtisanTaskList() {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const state = useResource('/tasks?' + params)
  return (
    <FilteredPage>
      <h1>{t('common.productionTasks')}</h1>
      <FilterBar>
        <Field label={t('quotes.filterByStatus')}>
          {(props) => (
            <select
              {...props}
              value={params.get('status') ?? ''}
              onChange={(event) =>
                setParams(event.target.value ? { status: event.target.value } : {})
              }
            >
              <option value="">{t('quotes.allStatuses')}</option>
              {localize(
                taskStates.map((status) => (
                  <option key={status} value={status}>
                    {localize(labels[status])}
                  </option>
                )),
              )}
            </select>
          )}
        </Field>
      </FilterBar>
      <FilterResults>
        <Resource state={state}>
          {(rows) => (
            <>
              {localize(!rows.length && <p>{t('quotes.noMatchingTasks')}</p>)}
              {localize(
                rows.map((task) => (
                  <article key={task.id} className="panel stack">
                    <p>
                      {localize(task.order.code)} · <Badge status={task.status} />{' '}
                      {t('quotes.deliveryDeadline')} {localize(date(task.dueDate))}
                    </p>
                    <h2>
                      <Link className={linkStyles.title} to={taskPath + '/' + task.id}>
                        {localize(task.order.rfq.title)}
                      </Link>
                    </h2>
                    <Progress {...progressOf(task)} />
                  </article>
                )),
              )}
              <Pagination
                meta={state.meta}
                toPage={(page) => {
                  const next = new URLSearchParams(params)
                  next.set('page', page)
                  return taskPath + '?' + next
                }}
              />
            </>
          )}
        </Resource>
      </FilterResults>
    </FilteredPage>
  )
}

function TaskProgress({ initial }) {
  useLanguage()
  const [task, setTask] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const assigned = task.status === 'ASSIGNED'
  const complete = task.status === 'COMPLETED' || task.status === 'HANDED_OVER'
  async function submit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const action = event.nativeEvent.submitter?.value || 'IN_PROGRESS'
    setBusy(true)
    setNotice('')
    setError('')
    try {
      const isProgress = action === 'IN_PROGRESS'
      const { data } = await apiFetch('/artisan/tasks/' + task.id, {
        method: 'PATCH',
        body: {
          event: isProgress ? 'PROGRESS' : action,
          completedQuantity: isProgress ? Number(values.get('quantity') ?? 0) : task.quantity,
          progressNote: values.get('note') ?? undefined,
        },
      })
      setTask(data)
      setNotice(data.handedOverAt ? t('quotes.handedOver2') : t('quotes.progressSaved'))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link className={linkStyles.back} to={taskPath}>
        {t('quotes.backToTaskList')}
      </Link>
      <header>
        <p>
          {localize(task.order.code)} · <Badge status={task.status} />
        </p>
        <h1>{localize(task.order.rfq.title)}</h1>
        <p>{localize(task.order.rfq.description)}</p>
        <p>
          {t('quotes.deliveryDeadline2')} {localize(date(task.dueDate))}
        </p>
      </header>
      <section className="panel stack">
        <h2>{t('quotes.productionProgress')}</h2>
        <Progress {...progressOf(task)} />
        {localize(
          complete ? (
            <>
              {localize(
                task.handedOverAt ? (
                  <p>
                    {t('quotes.handedOverOn')} {localize(date(task.handedOverAt))}
                  </p>
                ) : (
                  <form onSubmit={submit}>
                    <Button type="submit" value="HAND_OVER" disabled={busy}>
                      {' '}
                      {t('quotes.handover')}{' '}
                    </Button>
                  </form>
                ),
              )}
              {localize(task.progressNote && <p>{localize(task.progressNote)}</p>)}
            </>
          ) : (
            <form key={task.updatedAt ?? task.status} className="stack" onSubmit={submit}>
              {localize(
                !assigned && (
                  <Field label={t('quotes.completedQuantity2')}>
                    {(props) => (
                      <input
                        {...props}
                        name="quantity"
                        type="number"
                        min={0}
                        max={task.quantity}
                        step={1}
                        required
                        defaultValue={task.completedQuantity}
                      />
                    )}
                  </Field>
                ),
              )}
              <Field label={t('quotes.progressNotes')}>
                {(props) => (
                  <textarea
                    {...props}
                    name="note"
                    rows={4}
                    maxLength={2000}
                    defaultValue={task.progressNote ?? ''}
                  />
                )}
              </Field>
              <div className="actions">
                <Button type="submit" value="IN_PROGRESS" disabled={busy}>
                  {localize(assigned ? t('quotes.started') : t('quotes.saveProgress'))}
                </Button>
                <Button
                  type="submit"
                  value="COMPLETE"
                  variant="secondary"
                  disabled={busy || assigned}
                >
                  {' '}
                  {t('quotes.completeProduction')}{' '}
                </Button>
              </div>
            </form>
          ),
        )}
        {localize(notice && <p role="status">{localize(notice)}</p>)}
        {localize(
          error && (
            <p className="error" role="alert">
              {localize(error)}
            </p>
          ),
        )}
      </section>
      <TaskBatch
        key={task.batch?.id ?? 'unlinked'}
        task={task}
        busy={busy}
        setBusy={setBusy}
        onChange={(data) => {
          setTask((current) => ({ ...current, batch: data.batch }))
          setNotice(t('taskBatch.saved'))
        }}
      />
    </>
  )
}

export function ArtisanTaskDetail() {
  useLanguage()
  const { id } = useParams()
  const state = useResource('/tasks/' + encodeURIComponent(id))
  return (
    <Resource state={state}>{(task) => <TaskProgress key={task.id} initial={task} />}</Resource>
  )
}
