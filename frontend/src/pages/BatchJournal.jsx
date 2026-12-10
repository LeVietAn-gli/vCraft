import { ROUTES } from '../routing/paths.js'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Thêm, sửa, xóa và đổi thứ tự mốc theo lô.
// Ai gọi file này: BatchEditor khi lô đã có ID.
import { useState } from 'react'
import { apiFetch } from '../api/client.js'
import { Button, Dialog } from '../components/UI.jsx'
import { ProductionTimeline } from '../components/ProductionTimeline.jsx'
import { MilestoneForm } from './MilestoneForm.jsx'

// Tách các nút của mốc khỏi form để tránh lồng form và dễ dùng trên mobile.
function MilestoneActions({ entry, index, busy, edit, moveUp, askDelete, batchId }) {
  useLanguage()
  return (
    <div className="panel stack">
      <h3>
        {localize(index + 1)}. {localize(entry.title)}
      </h3>
      <div className="actions">
        <Button variant="secondary" disabled={busy} onClick={edit}>
          {' '}
          {t('common.editMilestone')}{' '}
        </Button>
        <Button variant="secondary" disabled={busy || index === 0} onClick={moveUp}>
          {' '}
          {t('common.moveMilestoneUp')}{' '}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={askDelete}>
          {' '}
          {t('common.deleteMilestone')}{' '}
        </Button>
        <Button
          variant="secondary"
          to={ROUTES.artisan.journal + '/' + entry.id + '?batchId=' + batchId}
        >
          {' '}
          {t('common.evidencePhotos')}{' '}
        </Button>
      </div>
    </div>
  )
}

// Dùng dữ liệu server để cập nhật danh sách và xem trước timeline sau mỗi thao tác.
export function BatchJournal({ batchId, initial }) {
  useLanguage()
  const [entries, setEntries] = useState(initial)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const endpoint = '/me/batches/' + batchId + '/milestones'

  // Giữ form đang mở khi API lỗi để người dùng sửa dữ liệu rồi thử lại.
  async function run(action) {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      await action()
    } catch (error) {
      setFailure(error.message)
    } finally {
      setBusy(false)
    }
  }

  // Mốc mới nối cuối, còn mốc sửa giữ vị trí hiện tại.
  function save(body) {
    run(async () => {
      const path = editing === 'new' ? endpoint : '/me/milestones/' + editing.id
      const { data } = await apiFetch(path, { method: editing === 'new' ? 'POST' : 'PATCH', body })
      if (editing === 'new') setEntries((rows) => [...rows, data])
      else setEntries((rows) => rows.map((row) => (row.id === data.id ? data : row)))
      setEditing(null)
    })
  }

  // Gửi toàn bộ thứ tự để server phát hiện khi danh sách đã đổi ở tab khác.
  function moveUp(index) {
    if (index === 0) return
    const ids = entries.map(({ id }) => id)
    const previous = ids[index - 1]
    ids[index - 1] = ids[index]
    ids[index] = previous
    run(async () => {
      const { data } = await apiFetch(endpoint + '/order', { method: 'PATCH', body: { ids } })
      setEntries(data)
    })
  }

  // Chờ server xóa mốc và ảnh liên quan trước khi bỏ dòng trên giao diện.
  function remove() {
    const id = deleting
    setDeleting(null)
    run(async () => {
      await apiFetch('/me/milestones/' + id, { method: 'DELETE' })
      setEntries((rows) => rows.filter((row) => row.id !== id))
      if (editing?.id === id) setEditing(null)
    })
  }

  return (
    <section className="stack">
      <h2>{t('common.productionJournal')}</h2>
      <div>
        <Button disabled={busy} onClick={() => setEditing('new')}>
          {' '}
          {t('common.addMilestone')}{' '}
        </Button>
      </div>
      {localize(
        failure && (
          <p className="error" role="alert">
            {localize(failure)}
          </p>
        ),
      )}
      {localize(
        editing && (
          <>
            <MilestoneForm
              key={editing.id ?? 'new'}
              entry={editing === 'new' ? null : editing}
              busy={busy}
              save={save}
            />
            <div>
              <Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>
                {' '}
                {t('common.cancelMilestoneEditing')}{' '}
              </Button>
            </div>
          </>
        ),
      )}
      {localize(
        entries.map((entry, index) => (
          <MilestoneActions
            key={entry.id}
            entry={entry}
            index={index}
            busy={busy}
            batchId={batchId}
            edit={() => setEditing(entry)}
            moveUp={() => moveUp(index)}
            askDelete={() => setDeleting(entry.id)}
          />
        )),
      )}
      <section>
        <h3>{t('common.previewTimeline')}</h3>
        <ProductionTimeline milestones={entries} />
      </section>
      {localize(
        deleting && (
          <Dialog title={t('common.confirmMilestoneDeletion')} close={() => setDeleting(null)}>
            <p>{t('common.evidencePhotosAttachedToThisMilestoneWillAlsoBe')}</p>
            <Button disabled={busy} onClick={remove}>
              {' '}
              {t('community.confirmDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </section>
  )
}
