import { t, localize, useLanguage } from '../i18n/index.js'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Field, Resource } from '../components/UI.jsx'
import { useResource } from '../api/useResource.js'
import { Input } from './BuyerUI.jsx'

function SearchForm({ params, apply, categories }) {
  useLanguage()
  const initialWorkshop = params.get('workshop') || ''
  const [term, setTerm] = useState(null),
    [lookup, setLookup] = useState('')
  const [chosen, setChosen] = useState(initialWorkshop),
    [error, setError] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setLookup(chosen ? '' : (term ?? '').trim()), 250)
    return () => clearTimeout(timer)
  }, [term, chosen])
  const [categoryTerm, setCategoryTerm] = useState(
    categories.find(({ id }) => id === params.get('categoryId'))?.name || '',
  )
  const hintsQuery = new URLSearchParams({ q: lookup })
  if (initialWorkshop) hintsQuery.set('workshop', initialWorkshop)
  const hints = useResource('/public/suggestions?' + hintsQuery)
  const workshopHints = hints.data?.workshops ?? []
  const workshopName = term ?? hints.data?.selectedWorkshop?.name ?? ''
  function submit(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next = new URLSearchParams()
    for (const [key, value] of data) if (value.trim()) next.set(key, value.trim())
    if (categoryTerm) {
      const matches = categories.filter(({ name }) => name === categoryTerm)
      const selected =
        categories.find(({ id }) => id === categoryTerm) ??
        matches.find(({ id }) => id === params.get('categoryId')) ??
        (matches.length === 1 ? matches[0] : undefined)
      if (!selected) {
        setError(t('products.selectACategoryFromTheSuggestions'))
        return
      }
      next.set('categoryId', selected.id)
    }
    const names = workshopHints.filter((w) => w.name === workshopName)
    const match =
      workshopHints.find((w) => w.slug === workshopName) ?? (names.length === 1 ? names[0] : null)
    if (workshopName && !chosen && !match) {
      setError(t('products.selectAWorkshopFromTheSuggestions'))
      return
    }
    if (chosen || match) next.set('workshop', chosen || match.slug)
    if (
      next.has('minPrice') &&
      next.has('maxPrice') &&
      Number(next.get('minPrice')) > Number(next.get('maxPrice'))
    ) {
      setError(t('products.maximumPriceMustBeAtLeastTheMinimumPrice'))
      return
    }
    setError('')
    apply(next)
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <div className="buyerInfo">
        <Input
          label={t('products.searchProducts')}
          name="q"
          maxLength={100}
          defaultValue={params.get('q') || ''}
        />
        <Field label={t('products.searchCategories')}>
          {(props) => (
            <input
              {...props}
              list="buyer-category-hints"
              autoComplete="off"
              value={categoryTerm}
              onChange={(event) => setCategoryTerm(event.target.value)}
            />
          )}
        </Field>
        <datalist id="buyer-category-hints">
          {localize(
            categories.map((category) => <option key={category.id} value={category.name} />),
          )}
        </datalist>
        <Field label={t('products.searchWorkshops')}>
          {(props) => (
            <input
              {...props}
              maxLength={100}
              autoComplete="off"
              value={workshopName}
              onChange={(e) => {
                setTerm(e.target.value)
                setChosen('')
              }}
            />
          )}
        </Field>
        {localize(
          !chosen && lookup && lookup === workshopName.trim() && workshopHints.length > 0 && (
            <div className="stack" aria-label={t('buyerUpgrade.suggestedWorkshop')}>
              {localize(
                workshopHints.map((w) => (
                  <Button
                    key={w.slug}
                    variant="secondary"
                    onClick={() => {
                      setTerm(w.name)
                      setChosen(w.slug)
                      setError('')
                    }}
                  >
                    {localize(w.name)}
                    {localize(
                      workshopHints.some(
                        (other) => other.slug !== w.slug && other.name === w.name,
                      ) && ' · ' + w.slug,
                    )}
                  </Button>
                )),
              )}
            </div>
          ),
        )}
        <Input
          label={t('products.priceFromVnd')}
          type="number"
          name="minPrice"
          min="0"
          max="9999999999.99"
          step=".01"
          defaultValue={params.get('minPrice') || ''}
        />
        <Input
          label={t('products.priceToVnd')}
          type="number"
          name="maxPrice"
          min="0"
          max="9999999999.99"
          step=".01"
          defaultValue={params.get('maxPrice') || ''}
        />
        <Field label={t('products.sortBy')}>
          {(props) => (
            <select {...props} name="sort" defaultValue={params.get('sort') || ''}>
              <option value="">{t('products.newest')}</option>
              <option value="price">{t('products.priceLowToHigh')}</option>
              <option value="-price">{t('products.priceHighToLow')}</option>
              <option value="name">{t('products.nameAZ')}</option>
            </select>
          )}
        </Field>
      </div>
      {localize(
        workshopName && hints.error && (
          <p className="error" role="alert">
            {localize(hints.error.message)}
            {localize(' ')}
            <button type="button" onClick={hints.reload}>
              {' '}
              {t('products.retrySuggestions')}{' '}
            </button>
          </p>
        ),
      )}
      {localize(
        error && (
          <p role="alert" className="error">
            {localize(error)}
          </p>
        ),
      )}
      <div className="actions">
        <Button type="submit">{t('products.applyFilters')}</Button>
        <Button to="/kham-pha" variant="secondary">
          {' '}
          {t('products.clearFilters')}{' '}
        </Button>
      </div>
    </form>
  )
}
export function CatalogFilters() {
  useLanguage()
  const [params, setParams] = useSearchParams()
  const categories = useResource('/categories')
  return (
    <Resource state={categories}>
      {(data) => (
        <SearchForm key={params.toString()} params={params} apply={setParams} categories={data} />
      )}
    </Resource>
  )
}
