import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { Button, Dialog } from '../components/UI.jsx'
import { rfqPath } from './BuyerUI.jsx'
import { readRfqContact, RfqContactFields, useRfqErrors } from './RfqFormFields.jsx'

export function RfqActions({ rfq, onContactSaved }) {
  const [action, setAction] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const form = useRef(null)
  const feedback = useRfqErrors(form)
  const navigate = useNavigate()
  const path = rfqPath + '/' + rfq.id
  function open(next) {
    feedback.clear()
    setAction(next)
  }
  function close(event) {
    if (pending.current) event.preventDefault()
    else open('')
  }
  async function run(operation, body) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    feedback.clear()
    try {
      if (operation === 'delete') {
        await apiFetch(path, { method: 'DELETE' })
        navigate(rfqPath, { replace: true, state: { notice: 'Đã xóa bản nháp ' + rfq.code + '.' } })
      } else if (operation === 'copy') {
        const { data } = await apiFetch(path + '/copy', { method: 'POST' })
        navigate(rfqPath + '/' + data.id + '/sua', {
          state: { notice: 'Đã sao chép thành bản nháp mới.' },
        })
      } else {
        await apiFetch(path, { method: 'PATCH', body })
        open('')
        onContactSaved()
      }
    } catch (error) {
      feedback.report(error)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const error = feedback.message && (
    <p data-rfq-error tabIndex={-1} role="alert">
      {feedback.message}
    </p>
  )
  return (
    <>
      {rfq.status === 'DRAFT' && (
        <Button variant="secondary" disabled={busy} onClick={() => open('delete')}>
          Xóa bản nháp
        </Button>
      )}
      {['SENT', 'BIDDING'].includes(rfq.status) && (
        <Button variant="secondary" disabled={busy} onClick={() => open('contact')}>
          Sửa thông tin liên hệ
        </Button>
      )}
      <Button variant="secondary" disabled={busy} onClick={() => run('copy')}>
        Sao chép RFQ
      </Button>
      {!action && error}
      {action === 'delete' && (
        <Dialog title="Xóa bản nháp?" close={close}>
          <div ref={form}>
            <p>Bản nháp {rfq.code} sẽ bị xóa.</p>
            {error}
            <Button disabled={busy} onClick={() => run('delete')}>
              Xác nhận xóa bản nháp
            </Button>
          </div>
        </Dialog>
      )}
      {action === 'contact' && (
        <Dialog title="Sửa thông tin liên hệ và giao nhận" close={close}>
          <form
            ref={form}
            className="stack"
            onSubmit={(event) => {
              event.preventDefault()
              run('contact', readRfqContact(new FormData(event.currentTarget)))
            }}
          >
            <RfqContactFields values={rfq} errors={feedback.errors} />
            {error}
            <Button type="submit" disabled={busy}>
              Lưu thông tin liên hệ
            </Button>
          </form>
        </Dialog>
      )}
    </>
  )
}
