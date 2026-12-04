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
  unit: task.order.rfq.unit,
})

export function ArtisanTaskList() {
  const [params, setParams] = useSearchParams()
  const state = useResource('/tasks?' + params)
  return (
    <>
      <h1>Nhiệm vụ sản xuất</h1>
      <Field label="Lọc theo trạng thái">
        {(props) => (
          <select
            {...props}
            value={params.get('status') ?? ''}
            onChange={(event) =>
              setParams(event.target.value ? { status: event.target.value } : {})
            }
          >
            <option value="">Tất cả trạng thái</option>
            {taskStates.map((status) => (
              <option key={status} value={status}>
                {labels[status]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Resource state={state}>
        {(rows) => (
          <>
            {!rows.length && <p>Chưa có nhiệm vụ phù hợp.</p>}
            {rows.map((task) => (
              <article key={task.id} className="panel stack">
                <p>
                  {task.order.code} · <Badge status={task.status} /> · Hạn giao {date(task.dueDate)}
                </p>
                <h2>
                  <Link to={taskPath + '/' + task.id}>{task.order.rfq.title}</Link>
                </h2>
                <Progress {...progressOf(task)} />
              </article>
            ))}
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
    </>
  )
}

function TaskProgress({ initial }) {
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
      setNotice(data.handedOverAt ? 'Đã bàn giao.' : 'Đã lưu tiến độ.')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link to={taskPath}>Về danh sách nhiệm vụ</Link>
      <header>
        <p>
          {task.order.code} · <Badge status={task.status} />
        </p>
        <h1>{task.order.rfq.title}</h1>
        <p>{task.order.rfq.description}</p>
        <p>Hạn giao {date(task.dueDate)}</p>
      </header>
      <section className="panel stack">
        <h2>Tiến độ sản xuất</h2>
        <Progress {...progressOf(task)} />
        {complete ? (
          <>
            {task.handedOverAt ? (
              <p>Đã bàn giao ngày {date(task.handedOverAt)}</p>
            ) : (
              <form onSubmit={submit}>
                <Button type="submit" value="HAND_OVER" disabled={busy}>
                  Bàn giao
                </Button>
              </form>
            )}
            {task.progressNote && <p>{task.progressNote}</p>}
          </>
        ) : (
          <form key={task.updatedAt ?? task.status} className="stack" onSubmit={submit}>
            {!assigned && (
              <Field label="Số lượng đã hoàn thành">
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
            )}
            <Field label="Ghi chú tiến độ">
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
                {assigned ? 'Bắt đầu' : 'Lưu tiến độ'}
              </Button>
              <Button
                type="submit"
                value="COMPLETE"
                variant="secondary"
                disabled={busy || assigned}
              >
                Hoàn thành sản xuất
              </Button>
            </div>
          </form>
        )}
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
    </>
  )
}

export function ArtisanTaskDetail() {
  const { id } = useParams()
  const state = useResource('/tasks/' + encodeURIComponent(id))
  return (
    <Resource state={state}>{(task) => <TaskProgress key={task.id} initial={task} />}</Resource>
  )
}
