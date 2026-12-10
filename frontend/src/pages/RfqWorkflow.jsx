import { t, localize, useLanguage } from '../i18n/index.js'
import { useState } from 'react'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Resource } from '../components/UI.jsx'

function WorkflowForm({ label, submit, children }) {
  useLanguage()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  async function run(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setNotice(null)
    try {
      await submit(data)
      setNotice({ text: t('quotes.saved') })
    } catch (failure) {
      setNotice({ error: true, text: failure.message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="panel stack" onSubmit={run}>
      {localize(children)}
      <Button type="submit" disabled={busy}>
        {localize(label)}
      </Button>
      {localize(notice && <p role={notice.error ? 'alert' : 'status'}>{localize(notice.text)}</p>)}
    </form>
  )
}

export function ArtisanIntake() {
  useLanguage()
  const path = '/artisan/rfq-intake'
  const state = useResource(path)
  return (
    <Resource state={state}>
      {(intake) => (
        <WorkflowForm
          label={t('quotes.saveRfqPreferences')}
          submit={(fields) =>
            apiFetch(path, {
              method: 'PUT',
              body: {
                accepting: fields.has('accepting'),
                maxQuantity: Number(fields.get('capacity')) || null,
              },
            })
          }
        >
          <label>
            <input type="checkbox" name="accepting" defaultChecked={intake.accepting} />{' '}
            {t('quotes.receiveQuoteInvitations')}{' '}
          </label>
          <label>
            {' '}
            {t('quotes.maximumQuoteQuantity')}
            {localize(' ')}
            <input
              type="number"
              name="capacity"
              min="1"
              max="1000000"
              defaultValue={intake.maxQuantity ?? ''}
            />
          </label>
        </WorkflowForm>
      )}
    </Resource>
  )
}

export function InviteWorkshops({ path, rfq, reload }) {
  useLanguage()
  const state = useResource(path + '/matches?manual=1')
  const invited = new Set(rfq.invitations.map(({ workshopId }) => workshopId))
  return (
    <Resource state={state}>
      {(workshops) => {
        const available = workshops.filter(({ id }) => !invited.has(id))
        if (!available.length) return <p>{t('quotes.noMoreEligibleWorkshopsToInvite')}</p>
        return (
          <WorkflowForm
            label={t('quotes.inviteWorkshop')}
            submit={async (fields) => {
              await apiFetch(path + '/invitations', {
                method: 'POST',
                body: { workshopIds: fields.getAll('workshops') },
              })
              reload()
            }}
          >
            <label>
              {' '}
              {t('quotes.invitedWorkshops')}
              {localize(' ')}
              <select name="workshops" multiple required>
                {localize(
                  available.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {localize(name)}
                    </option>
                  )),
                )}
              </select>
            </label>
          </WorkflowForm>
        )
      }}
    </Resource>
  )
}
