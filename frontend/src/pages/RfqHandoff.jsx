import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Field, Resource } from '../components/UI.jsx'
import { useAccount } from '../buyer/Account.jsx'
import { rfqPath } from '../buyer/BuyerUI.jsx'

const localDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const dateInput = (value) => (value ? localDay.format(new Date(value)) : '')
const dateValue = (value) => (value ? new Date(value + 'T23:59:59+07:00').toISOString() : null)
const groupedMoney = () => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 })
const moneyInput = (value) => (value == null ? '' : groupedMoney().format(value))
function moneyValue(value, inputLocale = locale()) {
  const text = (
    inputLocale === 'en-US' ? value.replaceAll(',', '').replace('.', ',') : value
  ).trim()
  if (!text) return null
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text))
    throw new Error(t('quotes.enterAnAmountInVndForExample12500'))
  return text
    .replaceAll('.', '')
    .replace(',', '.')
    .replace(/^0+(?=\d)/, '')
}
function temporaryDraft(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}

function RequestForm({ draft, product = draft?.product, workshop = draft?.workshop }) {
  useLanguage()
  const { user } = useAccount()
  const navigate = useNavigate()
  const categories = useResource('/public/categories')
  const { pathname, search } = useLocation()
  const draftKey = 'vcraft-rfq:' + user.id + ':' + pathname + search
  const [saved] = useState(() => temporaryDraft(draftKey))
  const [budget, setBudget] = useState(saved.budget ?? moneyInput(draft?.budget))
  const [budgetLocale, setBudgetLocale] = useState(locale)
  const currentLocale = locale()
  if (budgetLocale !== currentLocale) {
    try {
      const canonical = moneyValue(budget, budgetLocale)
      setBudget(
        canonical === null
          ? ''
          : new Intl.NumberFormat(currentLocale, { maximumFractionDigits: 2 }).format(canonical),
      )
      setBudgetLocale(currentLocale)
    } catch {
      /* Keep an unfinished amount in its original format. */
    }
  }
  function rememberFields(form) {
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(new FormData(form))))
    } catch {
      /* A saved server draft is still available when browser storage is restricted. */
    }
  }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const data = {
        title: fields.get('title'),
        description: fields.get('description'),
        quantity: Number(fields.get('quantity')),
        categoryId: fields.get('categoryId') || null,
        dueAt: dateValue(fields.get('dueAt')),
        budget: moneyValue(budget, budgetLocale),
      }
      if (!draft) {
        data.productSlug = product?.slug ?? null
        data.workshopSlug = workshop?.slug ?? null
      }
      const { data: created } = await apiFetch('/buyer/rfqs' + (draft ? '/' + draft.id : ''), {
        method: draft ? 'PATCH' : 'POST',
        body: data,
      })
      try {
        sessionStorage.removeItem(draftKey)
      } catch {
        /* optional browser storage */
      }
      navigate('/buyer/rfqs/' + created.id, { replace: true })
    } catch (error) {
      setError(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="panel stack buyerForm"
      onSubmit={save}
      onChange={(event) => rememberFields(event.currentTarget)}
    >
      <p className="results-note">
        {localize(user.fullName)} · {localize(user.email)}
      </p>
      {localize(
        (product || workshop) && (
          <p>
            {t('quotes.reference')}{' '}
            {localize([product?.name, workshop?.name].filter(Boolean).join(' · '))}
          </p>
        ),
      )}
      {localize(error && <p role="alert">{localize(error)}</p>)}
      <Field label={t('quotes.requestTitle')}>
        {(props) => (
          <input
            name="title"
            {...props}
            defaultValue={
              saved.title ?? (draft?.title || (product ? t('quotes.purchase') + product.name : ''))
            }
            minLength={3}
            maxLength={160}
            required
            placeholder={t('quotes.text5000LogoPrintedCups')}
          />
        )}
      </Field>
      <div className="buyerInfo">
        <Field label={t('quotes.quantity')}>
          {(props) => (
            <input
              name="quantity"
              {...props}
              defaultValue={saved.quantity ?? draft?.quantity}
              type="number"
              min="1"
              max="1000000"
              step="1"
              required
            />
          )}
        </Field>
        <Resource state={categories}>
          {(data) => (
            <Field label={t('quotes.category')}>
              {(props) => (
                <select
                  name="categoryId"
                  {...props}
                  defaultValue={
                    saved.categoryId ??
                    (draft?.categoryId ||
                      data.find((entry) => entry.slug === product?.category?.slug)?.id ||
                      '')
                  }
                >
                  <option value="">{t('quotes.selectACategory')}</option>
                  {localize(
                    data.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {localize(entry.name)}
                      </option>
                    )),
                  )}
                </select>
              )}
            </Field>
          )}
        </Resource>
        <Field label={t('quotes.deliveryDeadlineVietnamTime')}>
          {(props) => (
            <input
              name="dueAt"
              {...props}
              type="date"
              min={dateInput(new Date())}
              defaultValue={saved.dueAt ?? dateInput(draft?.dueAt)}
            />
          )}
        </Field>
        <Field label={t('quotes.estimatedBudgetVnd')}>
          {(props) => (
            <input
              name="budget"
              {...props}
              value={budget}
              inputMode="decimal"
              maxLength={18}
              onChange={(e) => setBudget(e.target.value)}
              onBlur={() => {
                try {
                  setBudget(moneyInput(moneyValue(budget)))
                } catch {
                  /* show validation on save */
                }
              }}
            />
          )}
        </Field>
      </div>
      <Field label={t('quotes.requestDetails')}>
        {(props) => (
          <textarea
            name="description"
            {...props}
            defaultValue={saved.description ?? draft?.description}
            required
            minLength={3}
            maxLength={5000}
            rows="5"
            placeholder={t(
              'quotes.describeThePotteryLogoPlacementPackagingAndDeliveryRequirements',
            )}
          />
        )}
      </Field>
      <div className="actions">
        <Button type="submit" disabled={busy}>
          {' '}
          {t('quotes.saveDraft')}{' '}
        </Button>
      </div>
    </form>
  )
}

function Reference({ slug, id }) {
  useLanguage()
  const state = useResource('/public/products/' + encodeURIComponent(slug))
  return (
    <Resource state={state}>
      {(product) =>
        !id || product.id === id ? (
          <RequestForm product={product} workshop={product.workshop} />
        ) : (
          <p role="alert">{t('quotes.theProductReferenceHasChangedPleaseSelectItAgain')}</p>
        )
      }
    </Resource>
  )
}
function WorkshopReference({ slug }) {
  useLanguage()
  const state = useResource('/public/workshops/' + encodeURIComponent(slug))
  return <Resource state={state}>{(workshop) => <RequestForm workshop={workshop} />}</Resource>
}
function Edit({ id }) {
  useLanguage()
  const state = useResource('/buyer/rfqs/' + encodeURIComponent(id))
  return (
    <Resource state={state}>
      {(rfq) =>
        rfq.status === 'DRAFT' ? (
          <RequestForm key={rfq.id} draft={rfq} />
        ) : (
          <p>{t('quotes.rfqSentTheDraftIsNowLockedForEditing')}</p>
        )
      }
    </Resource>
  )
}
export function RfqHandoff() {
  useLanguage()
  const { id } = useParams()
  const [query] = useSearchParams()
  const slug = query.get('san-pham') || query.get('productSlug'),
    ref = query.get('referenceProductId')
  return (
    <div className="narrow stack">
      <Link to={rfqPath}>{t('quotes.myRequests')}</Link>
      <h1>{localize(id ? t('quotes.editRequest') : t('quotes.createAQuoteRequest'))}</h1>
      {localize(
        id ? (
          <Edit id={id} />
        ) : slug ? (
          <Reference slug={slug} id={ref} />
        ) : query.get('xuong') ? (
          <WorkshopReference slug={query.get('xuong')} />
        ) : (
          <RequestForm />
        ),
      )}
    </div>
  )
}
