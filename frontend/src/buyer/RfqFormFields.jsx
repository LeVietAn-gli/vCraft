import { t, localize, useLanguage } from '../i18n/index.js'
import { useEffect, useState } from 'react'
import { Field } from '../components/UI.jsx'

const fieldAliases = {
  requiredBy: 'dueAt',
  referenceWorkshopSlug: 'workshopSlug',
  referenceProductId: 'productSlug',
  budgetMax: 'budget',
}
const fieldMessages = {
  title: t('buyerUpgrade.enterARequestTitleOf3To160Characters'),
  description: t('buyerUpgrade.enterADescriptionOf3To5000Characters'),
  unit: t('buyerUpgrade.enterAUnitOf1To30Characters'),
  quantity: t('buyerUpgrade.enterAWholeQuantityFrom1To1000'),
  budget: t('buyerUpgrade.enterAValidAmountInVND'),
  contactName: t('buyerUpgrade.enterAContactNameOf1To150Characters'),
  contactPhone: t('buyerUpgrade.enterAPhoneNumberWith8To15Digits'),
  deliveryAddress: t('buyerUpgrade.deliveryAddressMustBeAtMost300Characters'),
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
              ? (fieldMessages[name] ?? t('buyerUpgrade.checkTheEnteredValue'))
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
  useLanguage()
  return (
    <div className="buyerInfo">
      <Field label={t('buyerUpgrade.contactPerson')} error={localize(errors.contactName)}>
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
      <Field label={t('buyerUpgrade.phone')} error={localize(errors.contactPhone)}>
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
      <Field label={t('buyerUpgrade.deliveryAddress')} error={localize(errors.deliveryAddress)}>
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
