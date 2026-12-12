import linkStyles from '../components/Links.module.css'
import { ROUTES } from '../routing/paths.js'
import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Nhập thông tin và chuẩn bị body để lưu sản phẩm.
// Ai gọi file này: ProductEditor khi tạo hoặc sửa sản phẩm.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Field } from '../components/UI.jsx'
import { ProductSpecifications } from './ProductSpecifications.jsx'

export const productStatusLabels = { HIDDEN: t('products.hidden'), VISIBLE: t('common.public') }

// Lưu cặp tên và giá trị theo thứ tự nhập. Báo lỗi trước khi tên trùng bị ghi đè.
function readSpecifications(rows) {
  const entries = new Map()
  for (const row of rows) {
    const name = row.key.trim()
    if (!name || entries.has(name)) return null
    entries.set(name, row.val.trim())
  }
  return Object.fromEntries(entries)
}

// Dùng giá trị sản phẩm làm mặc định và giữ nội dung khi API từ chối lưu.
export function ProductForm({ value, categories, busy, submit, errors }) {
  useLanguage()
  const [rows, setRows] = useState(() =>
    Object.entries(value?.specifications ?? {}).map(([key, val], id) => ({ key, val, id })),
  )
  const [rowError, setRowError] = useState('')

  // Tạo ID cao hơn những dòng hiện có để React giữ đúng từng ô.
  function addRow() {
    setRows((current) => {
      const id = (current.at(-1)?.id ?? -1) + 1
      return [...current, { id, key: '', val: '' }]
    })
  }

  // Cập nhật đúng dòng được sửa và cho phép kiểm tra lại ở lượt lưu sau.
  function setRow(id, field, content) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: content } : row)))
    setRowError('')
  }

  // Bỏ dòng đã chọn để người dùng có thể sửa lỗi tên trùng hoặc tên trống.
  function removeRow(id) {
    setRows((current) => current.filter((row) => row.id !== id))
    setRowError('')
  }

  // Lấy dữ liệu từ form trước khi khóa các trường trong thời gian chờ API.
  function save(event) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const specifications = readSpecifications(rows)
    if (!specifications) {
      setRowError(t('products.useAUniqueNameForEachSpecificationOrRemove'))
      return
    }
    setRowError('')
    const price = data.get('price').trim().replace(',', '.')
    const body = {
      name: data.get('name'),
      categoryId: data.get('categoryId'),
      description: data.get('description'),
      price: price || null,
      specifications,
    }
    if (value) body.status = data.get('status')
    submit(body)
  }

  return (
    <form className="panel stack" onSubmit={save}>
      <fieldset disabled={busy} className="stack">
        <legend>{t('products.productInformation')}</legend>
        <Field label={t('products.productName')} error={localize(errors.name)}>
          {(props) => (
            <input {...props} name="name" required maxLength="255" defaultValue={value?.name} />
          )}
        </Field>
        <Field label={t('quotes.category')} error={localize(errors.categoryId)}>
          {(props) => (
            <select {...props} name="categoryId" required defaultValue={value?.categoryId ?? ''}>
              <option value="">{t('products.chooseAWorkshopCategory')}</option>
              {localize(
                categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {localize(item.name)}
                  </option>
                )),
              )}
            </select>
          )}
        </Field>
        {localize(
          !categories.length && (
            <p>
              {' '}
              {t('products.registerACategoryIn')}{' '}
              <Link className={linkStyles.text} to={ROUTES.artisan.profile}>
                {t('products.workshopProfile')}
              </Link>
              .
            </p>
          ),
        )}
        <Field label={t('products.description')} error={localize(errors.description)}>
          {(props) => (
            <textarea
              {...props}
              name="description"
              rows="4"
              maxLength="10000"
              defaultValue={value?.description}
            />
          )}
        </Field>
        <Field label={t('products.priceVndLeaveBlankForQuotation')} error={localize(errors.price)}>
          {(props) => (
            <input
              {...props}
              name="price"
              inputMode="decimal"
              maxLength="13"
              defaultValue={value?.price ?? ''}
            />
          )}
        </Field>
        {localize(
          value ? (
            <Field label={t('community.status')} error={localize(errors.status)}>
              {(props) => (
                <select {...props} name="status" defaultValue={value.status}>
                  {localize(
                    Object.entries(productStatusLabels).map(([key, label]) => (
                      <option value={key} key={key}>
                        {localize(label)}
                      </option>
                    )),
                  )}
                </select>
              )}
            </Field>
          ) : (
            <p className="muted">{t('products.newProductsAreHiddenSaveUploadPhotosThenChoose')}</p>
          ),
        )}
        <ProductSpecifications
          rows={rows}
          rowError={rowError}
          error={localize(errors.specifications)}
          addRow={addRow}
          removeRow={removeRow}
          setRow={setRow}
        />
        <div>
          <Button type="submit" disabled={busy || !categories.length}>
            {' '}
            {t('products.saveProduct')}{' '}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
