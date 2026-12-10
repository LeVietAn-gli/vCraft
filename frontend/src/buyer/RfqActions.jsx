import { t, localize, useLanguage } from '../i18n/index.js'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { Button, Dialog } from '../components/UI.jsx'
import { rfqPath } from './BuyerUI.jsx'
import { readRfqContact, RfqContactFields, useRfqErrors } from './RfqFormFields.jsx'

export function RfqActions({ rfq, onContactSaved }) {
  useLanguage()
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
        navigate(rfqPath, {
          replace: true,
          state: { notice: t('buyerUpgrade.draftDeleted') + rfq.code + '.' },
        })
      } else if (operation === 'copy') {
        const { data } = await apiFetch(path + '/copy', { method: 'POST' })
        navigate(rfqPath + '/' + data.id + '/sua', {
          state: { notice: t('buyerUpgrade.copiedToANewDraft') },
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
      {localize(feedback.message)}
    </p>
  )
  return (
    <>
      {localize(
        rfq.status === 'DRAFT' && (
          <Button variant="secondary" disabled={busy} onClick={() => open('delete')}>
            {' '}
            {t('buyerUpgrade.deleteDraft')}{' '}
          </Button>
        ),
      )}
      {localize(
        ['SENT', 'BIDDING'].includes(rfq.status) && (
          <Button variant="secondary" disabled={busy} onClick={() => open('contact')}>
            {' '}
            {t('buyerUpgrade.editContactDetails')}{' '}
          </Button>
        ),
      )}
      <Button variant="secondary" disabled={busy} onClick={() => run('copy')}>
        {' '}
        {t('buyerUpgrade.copyRFQ')}{' '}
      </Button>
      {localize(!action && error)}
      {localize(
        action === 'delete' && (
          <Dialog title={t('buyerUpgrade.deleteThisDraft')} close={close}>
            <div ref={form}>
              <p>
                {t('quotes.draft')} {localize(rfq.code)} {t('buyerUpgrade.willBeDeleted')}
              </p>
              {localize(error)}
              <Button disabled={busy} onClick={() => run('delete')}>
                {' '}
                {t('buyerUpgrade.confirmDraftDeletion')}{' '}
              </Button>
            </div>
          </Dialog>
        ),
      )}
      {localize(
        action === 'contact' && (
          <Dialog title={t('buyerUpgrade.editContactAndDeliveryDetails')} close={close}>
            <form
              ref={form}
              className="stack"
              onSubmit={(event) => {
                event.preventDefault()
                run('contact', readRfqContact(new FormData(event.currentTarget)))
              }}
            >
              <RfqContactFields values={rfq} errors={feedback.errors} />
              {localize(error)}
              <Button type="submit" disabled={busy}>
                {' '}
                {t('buyerUpgrade.saveContactDetails')}{' '}
              </Button>
            </form>
          </Dialog>
        ),
      )}
    </>
  )
}
