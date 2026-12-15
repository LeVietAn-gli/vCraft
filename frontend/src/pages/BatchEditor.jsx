import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Mở màn hình tạo hoặc sửa lô và nhật ký của xưởng.
// Ai gọi file này: Router nghệ nhân tại /artisan/lo-san-xuat.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Dialog, Resource } from '../components/UI.jsx'
import { BatchForm } from './BatchForm.jsx'
import { BatchJournal } from './BatchJournal.jsx'
import { batchPath } from './BatchList.jsx'

// Điều phối lưu thông tin lô, nhật ký và các thao tác theo mã lô.
function BatchWorkspace({ initial }) {
  useLanguage()
  const [batch, setBatch] = useState(initial)
  const [failure, setFailure] = useState(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const navigate = useNavigate()
  const endpoint = '/me/batches' + (batch ? '/' + batch.id : '')
  const errors = Object.fromEntries(
    (failure?.details ?? []).map(({ field, message }) => [field.split('.')[0], message]),
  )

  // Giữ thao tác ghi tách biệt để số lượng không bị mất khi server trả lỗi.
  async function run(action) {
    if (busy) return
    setBusy(true)
    setFailure(null)
    setNotice('')
    try {
      await action()
    } catch (error) {
      setFailure(error)
    } finally {
      setBusy(false)
    }
  }

  // Sau khi tạo, dùng ID server cấp để mở form gắn nhật ký.
  function save(body) {
    run(async () => {
      const { data } = await apiFetch(endpoint, { method: batch ? 'PATCH' : 'POST', body })
      if (!batch) navigate(batchPath + '/' + data.id, { replace: true })
      else {
        setBatch(data)
        setNotice(t('common.productionBatchSaved'))
      }
    })
  }

  // Chỉ về danh sách sau khi server xóa lô thành công.
  function remove() {
    setDeleting(false)
    run(async () => {
      await apiFetch(endpoint, { method: 'DELETE' })
      navigate(batchPath)
    })
  }

  return (
    <div className="container narrow section stack">
      <p>
        <Link className={linkStyles.back} to={batchPath}>
          {t('common.backToBatchList')}
        </Link>
      </p>
      <h1>{localize(batch ? batch.name : t('common.createProductionBatch'))}</h1>
      {localize(
        batch && (
          <p>
            {' '}
            {t('common.batchCode')} <strong>{localize(batch.batchCode)}</strong>
          </p>
        ),
      )}
      {localize(
        failure && (
          <p className="error" role="alert">
            {localize(failure.message)}
          </p>
        ),
      )}
      <BatchForm batch={batch} busy={busy} errors={errors} submit={save} />
      <p role="status">{localize(notice)}</p>
      {localize(
        batch && (
          <>
            <div className="actions">
              <Button to={batchPath + '/' + batch.id + '/qr'}>
                {t('common.downloadOrPrintQr')}
              </Button>
              {localize(
                batch.isPublic && (
                  <Button variant="secondary" to={'/truy-xuat/' + batch.batchCode}>
                    {' '}
                    {t('common.viewTraceability')}{' '}
                  </Button>
                ),
              )}
              {localize(
                batch.status === 'PLANNED' && !batch.isPublic && (
                  <Button variant="secondary" disabled={busy} onClick={() => setDeleting(true)}>
                    {' '}
                    {t('common.deleteBatch')}{' '}
                  </Button>
                ),
              )}
            </div>
            <BatchJournal batchId={batch.id} initial={batch.milestones} />
          </>
        ),
      )}
      {localize(
        deleting && (
          <Dialog title={t('common.confirmBatchDeletion')} close={() => setDeleting(false)}>
            <p>{t('common.theJournalAndPhotosOfThisBatchWillAlso')}</p>
            <Button disabled={busy} onClick={remove}>
              {' '}
              {t('community.confirmDeletion')}{' '}
            </Button>
          </Dialog>
        ),
      )}
    </div>
  )
}

// Chờ lô riêng với đúng quyền trước khi hiển thị nội dung.
function ExistingBatch({ id }) {
  useLanguage()
  const state = useResource('/me/batches/' + encodeURIComponent(id))
  return <Resource state={state}>{(data) => <BatchWorkspace key={id} initial={data} />}</Resource>
}

// Chọn màn tạo mới hoặc mở lô theo tham số của route.
export function BatchEditor() {
  useLanguage()
  const { id } = useParams()
  if (id) return <ExistingBatch id={id} />
  return <BatchWorkspace key="create" initial={null} />
}
