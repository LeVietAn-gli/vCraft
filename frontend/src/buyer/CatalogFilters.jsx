import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Field, Resource } from '../components/UI.jsx'
import { useResource } from '../api/useResource.js'
import { Input } from './BuyerUI.jsx'

function SearchForm({ params, apply, categories }) {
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
        setError('Chọn một danh mục trong danh sách gợi ý.')
        return
      }
      next.set('categoryId', selected.id)
    }
    const names = workshopHints.filter((w) => w.name === workshopName)
    const match =
      workshopHints.find((w) => w.slug === workshopName) ?? (names.length === 1 ? names[0] : null)
    if (workshopName && !chosen && !match) {
      setError('Chọn một xưởng trong danh sách gợi ý.')
      return
    }
    if (chosen || match) next.set('workshop', chosen || match.slug)
    if (
      next.has('minPrice') &&
      next.has('maxPrice') &&
      Number(next.get('minPrice')) > Number(next.get('maxPrice'))
    ) {
      setError('Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.')
      return
    }
    setError('')
    apply(next)
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <div className="buyerInfo">
        <Input label="Tìm sản phẩm" name="q" maxLength={100} defaultValue={params.get('q') || ''} />
        <Field label="Tìm danh mục">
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
          {categories.map((category) => (
            <option key={category.id} value={category.name} />
          ))}
        </datalist>
        <Field label="Tìm xưởng">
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
        {!chosen && lookup && lookup === workshopName.trim() && workshopHints.length > 0 && (
          <div className="stack" aria-label="Xưởng gợi ý">
            {workshopHints.map((w) => (
              <Button
                key={w.slug}
                variant="secondary"
                onClick={() => {
                  setTerm(w.name)
                  setChosen(w.slug)
                  setError('')
                }}
              >
                {w.name}
                {workshopHints.some((other) => other.slug !== w.slug && other.name === w.name) &&
                  ' · ' + w.slug}
              </Button>
            ))}
          </div>
        )}
        <Input
          label="Giá từ (VND)"
          type="number"
          name="minPrice"
          min="0"
          max="9999999999.99"
          step=".01"
          defaultValue={params.get('minPrice') || ''}
        />
        <Input
          label="Giá đến (VND)"
          type="number"
          name="maxPrice"
          min="0"
          max="9999999999.99"
          step=".01"
          defaultValue={params.get('maxPrice') || ''}
        />
        <Field label="Sắp xếp">
          {(props) => (
            <select {...props} name="sort" defaultValue={params.get('sort') || ''}>
              <option value="">Mới nhất</option>
              <option value="price">Giá tăng dần</option>
              <option value="-price">Giá giảm dần</option>
              <option value="name">Tên A–Z</option>
            </select>
          )}
        </Field>
      </div>
      {workshopName && hints.error && (
        <p className="error" role="alert">
          {hints.error.message}{' '}
          <button type="button" onClick={hints.reload}>
            Thử lại gợi ý
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="actions">
        <Button type="submit">Áp dụng bộ lọc</Button>
        <Button to="/kham-pha" variant="secondary">
          Xóa bộ lọc
        </Button>
      </div>
    </form>
  )
}
export function CatalogFilters() {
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
