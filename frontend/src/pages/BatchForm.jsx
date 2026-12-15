import { t, localize, useLanguage } from '../i18n/index.js'
// File này làm gì: Nhập thông tin lô và các sản phẩm kèm số lượng.
// Ai gọi file này: BatchEditor trước khi gửi POST hoặc PATCH.
import { useState } from 'react'
import { Button, Field } from '../components/UI.jsx'
import { BatchProducts } from './BatchProducts.jsx'
import { batchStates } from './BatchList.jsx'

// Giữ danh sách sản phẩm đang nhập khi server báo lỗi quyền hay dữ liệu.
export function BatchForm({ batch, busy, errors, submit }) {
  useLanguage()
  const [rows, setRows] = useState(() =>
    (batch?.products ?? []).map((row) => ({
      productId: row.productId,
      name: row.product.name,
      quantity: String(row.quantity),
    })),
  )

  // Đọc form trước khi khóa các ô trong thời gian chờ server.
  function save(event) {
    event.preventDefault()
    if (busy || !rows.length) return
    const form = new FormData(event.currentTarget)
    const body = {
      name: form.get('name'),
      description: form.get('description'),
      products: rows.map(({ productId, quantity }) => ({ productId, quantity: Number(quantity) })),
    }
    if (batch) {
      body.status = form.get('status')
      body.isPublic = form.has('isPublic')
    }
    submit(body)
  }

  return (
    <form className="panel stack" onSubmit={save}>
      <fieldset disabled={busy} className="stack">
        <legend>{t('common.batchInformation')}</legend>
        <Field label={t('common.batchName')} error={localize(errors.name)}>
          {(props) => (
            <input {...props} name="name" required maxLength="255" defaultValue={batch?.name} />
          )}
        </Field>
        <Field label={t('common.batchDescription')} error={localize(errors.description)}>
          {(props) => (
            <textarea
              {...props}
              name="description"
              rows="4"
              maxLength="10000"
              defaultValue={batch?.description}
            />
          )}
        </Field>
        {localize(
          batch && (
            <>
              <Field label={t('common.batchStatus')} error={localize(errors.status)}>
                {(props) => (
                  <select {...props} name="status" defaultValue={batch.status}>
                    {localize(
                      Object.entries(batchStates).map(([value, label]) => (
                        <option key={value} value={value}>
                          {localize(label)}
                        </option>
                      )),
                    )}
                  </select>
                )}
              </Field>
              <label className="actions">
                <input name="isPublic" type="checkbox" defaultChecked={batch.isPublic} />{' '}
                {t('common.publicTraceability')}{' '}
              </label>
            </>
          ),
        )}
        {localize(
          errors.products && (
            <p className="error" role="alert">
              {localize(errors.products)}
            </p>
          ),
        )}
        <BatchProducts rows={rows} setRows={setRows} />
        <div>
          <Button type="submit" disabled={busy || !rows.length}>
            {localize(busy ? t('common.saving') : t('common.saveBatch'))}
          </Button>
        </div>
      </fieldset>
    </form>
  )
}
