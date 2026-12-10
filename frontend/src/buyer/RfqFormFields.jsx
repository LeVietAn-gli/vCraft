import { useEffect, useState } from 'react'
import { Field } from '../components/UI.jsx'

const fieldAliases = {
  requiredBy: 'dueAt',
  referenceWorkshopSlug: 'workshopSlug',
  referenceProductId: 'productSlug',
  budgetMax: 'budget',
}
const fieldMessages = {
  title: 'Nhập tên yêu cầu từ 3 đến 160 ký tự.',
  description: 'Nhập mô tả từ 3 đến 5.000 ký tự.',
  unit: 'Nhập đơn vị tính từ 1 đến 30 ký tự.',
  quantity: 'Nhập số lượng nguyên từ 1 đến 1.000.000.',
  budget: 'Nhập số tiền hợp lệ bằng VND.',
  contactName: 'Nhập tên người liên hệ từ 1 đến 150 ký tự.',
  contactPhone: 'Nhập số điện thoại có từ 8 đến 15 chữ số.',
  deliveryAddress: 'Địa chỉ giao hàng dài tối đa 300 ký tự.',
}

export function useRfqErrors(form) {
  const [errors, setErrors] = useState(null)
  useEffect(() => {
    if (!errors) return
    const target =
      form.current?.querySelector('[aria-invalid="true"]') ??
      form.current?.querySelector('[data-rfq-error]')
    target?.focus()
  }, [errors, form])
  return {
    errors: errors?.fields ?? {},
    message: errors?.message,
    clear: () => setErrors(null),
    report(error) {
      const fields = Object.fromEntries(
        (error.details ?? []).map(({ field, message }) => {
          const name = fieldAliases[field] ?? field
          return [
            name,
            /^(Invalid|Too |Expected)/.test(message)
              ? (fieldMessages[name] ?? 'Kiểm tra giá trị đã nhập.')
              : message,
          ]
        }),
      )
      setErrors({ fields, message: error.message })
    },
  }
}

export function readRfqContact(fields) {
  return {
    contactName: fields.get('contactName').trim(),
    contactPhone: fields.get('contactPhone').trim() || null,
    deliveryAddress: fields.get('deliveryAddress').trim(),
  }
}

export function RfqContactFields({ values, errors }) {
  return (
    <div className="buyerInfo">
      <Field label="Người liên hệ" error={errors.contactName}>
        {(props) => (
          <input
            {...props}
            name="contactName"
            autoComplete="name"
            maxLength={150}
            defaultValue={values.contactName}
            required
          />
        )}
      </Field>
      <Field label="Điện thoại" error={errors.contactPhone}>
        {(props) => (
          <input
            {...props}
            name="contactPhone"
            type="tel"
            autoComplete="tel"
            maxLength={20}
            defaultValue={values.contactPhone ?? ''}
          />
        )}
      </Field>
      <Field label="Địa chỉ giao hàng" error={errors.deliveryAddress}>
        {(props) => (
          <textarea
            {...props}
            name="deliveryAddress"
            autoComplete="street-address"
            maxLength={300}
            rows={2}
            defaultValue={values.deliveryAddress ?? ''}
          />
        )}
      </Field>
    </div>
  )
}
