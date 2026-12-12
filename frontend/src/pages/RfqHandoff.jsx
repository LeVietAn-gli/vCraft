import linkStyles from '../components/Links.module.css'
import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client.js'
import { useResource } from '../api/useResource.js'
import { Button, Dialog, Field, Resource } from '../components/UI.jsx'
import { useAccount } from '../buyer/Account.jsx'
import { rfqPath } from '../buyer/BuyerUI.jsx'
import { readRfqContact, RfqContactFields, useRfqErrors } from '../buyer/RfqFormFields.jsx'

const localDay = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
  hourCycle: 'h23',
})
const dateInput = (value) => (value ? localDay.format(new Date(value)) : '')
const timeInput = (value) =>
  value ? dateInput(value) + 'T' + localTime.format(new Date(value)) : ''
const groupedMoney = () => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 })
const moneyInput = (value) => (value == null ? '' : groupedMoney().format(value))
function moneyValue(value, inputLocale = locale()) {
  const text = (
    inputLocale === 'en-US' ? value.replaceAll(',', '').replace('.', ',') : value
  ).trim()
  if (!text) return null
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text)) {
    const message = t('quotes.enterAnAmountInVndForExample12500')
    throw Object.assign(new Error(message), { details: [{ field: 'budget', message }] })
  }
  return text
    .replaceAll('.', '')
    .replace(',', '.')
    .replace(/^0+(?=\d)/, '')
}

function ReferencePicker({ product, category, selected, error, onChange }) {
  useLanguage()
  const [open, setOpen] = useState(false)
  const name = product ? t('products.products') : t('buyerUpgrade.workshop')
  return (
    <Field
      label={localize(
        product ? t('buyerUpgrade.referenceProduct') : t('buyerUpgrade.referenceWorkshop2'),
      )}
      error={localize(error)}
    >
      {(props) => (
        <>
          <div className="actions">
            <Button {...props} variant="secondary" onClick={() => setOpen(true)}>
              {localize(selected?.name ?? t('buyerUpgrade.choose') + name)}
            </Button>
            {localize(
              selected && (
                <Button variant="secondary" onClick={() => onChange(null)}>
                  {' '}
                  {t('buyerUpgrade.clearSelection')}{' '}
                </Button>
              ),
            )}
          </div>
          {localize(
            open && (
              <ReferenceResults
                product={product}
                category={category}
                name={name}
                close={() => setOpen(false)}
                select={(item) => {
                  onChange(item)
                  setOpen(false)
                }}
              />
            ),
          )}
        </>
      )}
    </Field>
  )
}

function ReferenceResults({ product, category, name, close, select }) {
  useLanguage()
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const query = new URLSearchParams({ page: String(page), pageSize: '8' })
  if (term.trim()) query.set('q', term.trim())
  if (product && category) query.set('category', category)
  const results = useResource('/public/' + (product ? 'products?' : 'workshops?') + query)
  return (
    <Dialog
      title={localize(t('buyerUpgrade.choose') + name + t('buyerUpgrade.reference'))}
      close={close}
    >
      <Field label={localize(t('buyerUpgrade.search') + name)}>
        {(props) => (
          <input
            {...props}
            type="search"
            maxLength={100}
            value={term}
            onChange={(e) => {
              setTerm(e.target.value)
              setPage(1)
            }}
          />
        )}
      </Field>
      <Resource state={results}>
        {(items) => (
          <div className="stack">
            {localize(
              !items.length && (
                <p>
                  {t('buyerUpgrade.noMatching')} {localize(name)} {t('buyerUpgrade.results')}
                </p>
              ),
            )}
            {localize(
              items.map((item) => (
                <Button key={item.slug} variant="secondary" onClick={() => select(item)}>
                  {localize(item.name)} · {localize(item.workshop?.name ?? item.slug)}
                </Button>
              )),
            )}
            {localize(
              results.meta.totalPages > 1 && (
                <div className="actions">
                  <Button
                    variant="secondary"
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    {' '}
                    {t('common.previousPage')}{' '}
                  </Button>
                  <span>
                    {' '}
                    {t('common.page')} {localize(page)}/{localize(results.meta.totalPages)}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={page >= results.meta.totalPages}
                    onClick={() => setPage(page + 1)}
                  >
                    {' '}
                    {t('buyerUpgrade.nextPage')}{' '}
                  </Button>
                </div>
              ),
            )}
          </div>
        )}
      </Resource>
    </Dialog>
  )
}

function browserDraft(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}

function RequestForm({
  draft,
  product: initialProduct = draft?.product,
  workshop: initialWorkshop = draft?.workshop,
}) {
  useLanguage()
  const { user } = useAccount()
  const location = useLocation()
  const draftKey = 'vcraft-rfq:' + user.id + ':' + location.pathname + location.search
  const [snapshot] = useState(() => browserDraft(draftKey))
  const defaults = { ...draft, ...snapshot.fields }
  const navigate = useNavigate()
  const categories = useResource('/public/categories')
  const [product, setProduct] = useState(snapshot.product ?? initialProduct ?? null)
  const [workshop, setWorkshop] = useState(snapshot.workshop ?? initialWorkshop ?? null)
  const [categoryId, setCategoryId] = useState(
    snapshot.categoryId ?? draft?.categoryId ?? initialProduct?.category?.id ?? '',
  )
  const [budget, setBudget] = useState(snapshot.fields?.budget ?? moneyInput(draft?.budget))
  const [budgetLocale, setBudgetLocale] = useState(snapshot.locale ?? locale())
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
      /* Preserve an unfinished amount until it can be parsed. */
    }
  }
  const [busy, setBusy] = useState(false)
  const [savedId, setSavedId] = useState(snapshot.savedId ?? draft?.id ?? null)
  const submitted = useRef(false)
  const savedPayload = useRef(null)
  const form = useRef(null)
  const feedback = useRfqErrors(form)
  function remember() {
    if (!form.current) return
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          fields: Object.fromEntries(new FormData(form.current)),
          product,
          workshop,
          categoryId,
          savedId,
          locale: budgetLocale,
        }),
      )
    } catch {
      /* The server draft is still available when tab storage is restricted. */
    }
  }
  useEffect(() => {
    if (!form.current) return
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          fields: Object.fromEntries(new FormData(form.current)),
          product,
          workshop,
          categoryId,
          savedId,
          locale: budgetLocale,
        }),
      )
    } catch {
      /* Storage is optional. */
    }
  }, [draftKey, product, workshop, categoryId, savedId, budget, budgetLocale])
  const deliveryDay = dateInput(draft?.requiredBy ?? draft?.dueAt)
  const bidTime = timeInput(draft?.bidDeadline)
  async function save(event) {
    event.preventDefault()
    if (submitted.current) return
    submitted.current = true
    setBusy(true)
    feedback.clear()
    const send = event.nativeEvent.submitter?.value === 'send'
    const fields = new FormData(event.currentTarget)
    try {
      const day = fields.get('dueAt')
      const deadline = fields.get('bidDeadline')
      const data = {
        title: fields.get('title'),
        description: fields.get('description'),
        quantity: Number(fields.get('quantity')),
        unit: fields.get('unit'),
        categoryId: categoryId || null,
        productSlug: product?.slug ?? null,
        workshopSlug: workshop?.slug ?? null,
        budget: moneyValue(budget, budgetLocale),
        ...readRfqContact(fields),
      }
      if (!draft || day !== deliveryDay)
        data.dueAt = day ? new Date(day + 'T23:59:59.999+07:00').toISOString() : null
      if (!draft || deadline !== bidTime)
        data.bidDeadline = deadline ? new Date(deadline + ':00+07:00').toISOString() : null
      let id = savedId
      const payload = JSON.stringify(data)
      if (payload !== savedPayload.current) {
        const { data: saved } = await apiFetch('/buyer/rfqs' + (id ? '/' + id : ''), {
          method: id ? 'PATCH' : 'POST',
          body: data,
        })
        id = saved.id
        setSavedId(id)
        savedPayload.current = payload
      }
      if (send) await apiFetch('/buyer/rfqs/' + id + '/send', { method: 'POST' })
      try {
        sessionStorage.removeItem(draftKey)
      } catch {
        /* Storage is optional. */
      }
      navigate(rfqPath + '/' + id, {
        replace: true,
        state: { notice: send ? t('buyerUpgrade.quoteRequestSent') : t('buyerUpgrade.draftSaved') },
      })
    } catch (error) {
      feedback.report(error)
    } finally {
      submitted.current = false
      setBusy(false)
    }
  }
  const { errors } = feedback
  return (
    <form
      ref={form}
      onInput={remember}
      className="panel stack buyerForm"
      onSubmit={save}
      aria-busy={busy}
    >
      {localize(
        feedback.message && (
          <p data-rfq-error role="alert" tabIndex={-1}>
            {localize(feedback.message)}
          </p>
        ),
      )}
      {localize(
        !draft && savedId && (
          <p role="status">
            {' '}
            {t('buyerUpgrade.draftSaved')}{' '}
            <Link className={linkStyles.action} to={rfqPath + '/' + savedId}>
              {t('buyerUpgrade.viewDraft')}
            </Link>
          </p>
        ),
      )}
      <h2>{t('buyerUpgrade.productAndTechnicalRequirements')}</h2>
      <Field label={t('quotes.requestTitle')} error={localize(errors.title)}>
        {(props) => (
          <input
            {...props}
            name="title"
            defaultValue={defaults.title ?? (product ? t('quotes.purchase') + product.name : '')}
            minLength={3}
            maxLength={160}
            required
          />
        )}
      </Field>
      <Resource state={categories}>
        {(data) => (
          <Field label={t('quotes.category')} error={localize(errors.categoryId)}>
            {(props) => (
              <select
                {...props}
                name="categoryId"
                value={categoryId}
                onChange={(e) => {
                  if (e.target.value !== categoryId && product) setProduct(null)
                  setCategoryId(e.target.value)
                }}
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
      <ReferencePicker
        product
        category={categories.data?.find(({ id }) => id === categoryId)?.slug}
        selected={product}
        error={localize(errors.productSlug)}
        onChange={(item) => {
          setProduct(item)
          if (item?.category) setCategoryId(item.category.id)
        }}
      />
      <ReferencePicker
        selected={workshop}
        error={localize(errors.workshopSlug)}
        onChange={setWorkshop}
      />
      <Field
        label={t('buyerUpgrade.descriptionAndSpecifications')}
        error={localize(errors.description)}
      >
        {(props) => (
          <textarea
            {...props}
            name="description"
            defaultValue={defaults.description}
            required
            minLength={3}
            maxLength={5000}
            rows={5}
            placeholder={t('buyerUpgrade.describeTheDimensionsGlazeColorsPatternsLogoPlacementAnd')}
          />
        )}
      </Field>
      <h2>{t('buyerUpgrade.orderInformation')}</h2>
      <div className="buyerInfo">
        <Field label={t('quotes.quantity')} error={localize(errors.quantity)}>
          {(props) => (
            <input
              {...props}
              name="quantity"
              defaultValue={defaults.quantity}
              type="number"
              min={1}
              max={1000000}
              step={1}
              required
            />
          )}
        </Field>
        <Field label={t('buyerUpgrade.unit')} error={localize(errors.unit)}>
          {(props) => (
            <input
              {...props}
              name="unit"
              defaultValue={defaults.unit ?? t('buyerUpgrade.items')}
              maxLength={30}
              required
            />
          )}
        </Field>
        <Field
          label={t('buyerUpgrade.quoteDeadlineVietnamTime')}
          error={localize(errors.bidDeadline)}
        >
          {(props) => (
            <input
              {...props}
              name="bidDeadline"
              type="datetime-local"
              defaultValue={snapshot.fields?.bidDeadline ?? bidTime}
            />
          )}
        </Field>
        <Field label={t('quotes.deliveryDeadlineVietnamTime')} error={localize(errors.dueAt)}>
          {(props) => (
            <input
              {...props}
              name="dueAt"
              type="date"
              defaultValue={snapshot.fields?.dueAt ?? deliveryDay}
            />
          )}
        </Field>
        <Field label={t('quotes.estimatedBudgetVnd')} error={localize(errors.budget)}>
          {(props) => (
            <input
              {...props}
              name="budget"
              value={budget}
              inputMode="decimal"
              maxLength={18}
              onChange={(e) => setBudget(e.target.value)}
            />
          )}
        </Field>
      </div>
      <h2>{t('buyerUpgrade.contactAndDeliveryDetails')}</h2>
      <RfqContactFields
        values={{
          contactName: user.fullName,
          contactPhone: user.phone,
          deliveryAddress: user.address ?? '',
          ...defaults,
        }}
        errors={errors}
      />
      <div className="actions">
        <Button type="submit" value="save" variant="secondary" disabled={busy}>
          {' '}
          {t('quotes.saveDraft')}{' '}
        </Button>
        <Button type="submit" value="send" disabled={busy}>
          {' '}
          {t('buyerUpgrade.sendQuoteRequest')}{' '}
        </Button>
      </div>
      {localize(busy && <p role="status">{t('buyerUpgrade.processingTheRequest')}</p>)}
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
  const { state } = useLocation()
  const [query] = useSearchParams()
  const slug = query.get('san-pham') || query.get('productSlug'),
    ref = query.get('referenceProductId')
  return (
    <div className="narrow stack">
      <Link className={linkStyles.back} to={rfqPath}>
        {t('quotes.myRequests')}
      </Link>
      <h1>{localize(id ? t('quotes.editRequest') : t('quotes.createAQuoteRequest'))}</h1>
      {localize(state?.notice && <p role="status">{localize(state.notice)}</p>)}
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
