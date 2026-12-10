import { t, localize, useLanguage, locale } from '../i18n/index.js'
import { Field } from '../components/UI.jsx'
export const rfqPath = '/buyer/rfqs'
export const orderPath = '/buyer/orders'
export const rfqStates = [
  'DRAFT',
  'SENT',
  'BIDDING',
  'BUYER_ACCEPTED',
  'IN_PRODUCTION',
  'DELIVERED',
]
export const orderStates = ['IN_PRODUCTION', 'READY', 'DELIVERED']
export const labels = {
  DRAFT: t('quotes.draft'),
  SENT: t('quotes.sent'),
  BIDDING: t('quotes.quoting'),
  BUYER_ACCEPTED: t('quotes.accepted'),
  ACCEPTED: t('quotes.accepted'),
  IN_PRODUCTION: t('quotes.inProduction'),
  DELIVERED: t('quotes.received'),
  READY: t('quotes.awaitingReceipt'),
  ASSIGNED: t('quotes.assigned'),
  IN_PROGRESS: t('quotes.inProgress'),
  COMPLETED: t('quotes.completed'),
  HANDED_OVER: t('quotes.handedOver'),
  OFFERED: t('quotes.awaitingYourReview'),
  PENDING_BUYER: t('quotes.awaitingYourReview'),
  REJECTED: t('quotes.rejected'),
  INVITED: t('quotes.invited'),
  VIEWED: t('quotes.viewed'),
  BID_SUBMITTED: t('quotes.quoteSubmitted'),
}
export const currency = (value) =>
  new Intl.NumberFormat(locale(), {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 2,
  }).format(value)
export const date = (value) =>
  value ? new Intl.DateTimeFormat(locale(), { timeZone: 'UTC' }).format(new Date(value)) : '—'
export const instant = (value) =>
  new Date(value).toLocaleString(locale(), { timeZone: 'Asia/Ho_Chi_Minh' })
export function Input({ label, name, errors = {}, ...props }) {
  useLanguage()
  return (
    <Field label={localize(label)} error={localize(errors[name])}>
      {(attrs) => <input {...attrs} name={name} {...props} />}
    </Field>
  )
}
export function Badge({ status }) {
  useLanguage()
  return <span className="buyerBadge">{localize(labels[status] || status)}</span>
}
export function Progress({
  completedQuantity,
  quantity,
  unit,
  label = t('quotes.completionProgress'),
}) {
  useLanguage()
  return (
    <div>
      <progress aria-label={localize(label)} max={quantity || 1} value={completedQuantity} />
      <p>
        {localize(completedQuantity.toLocaleString(locale()))} /{' '}
        {localize(quantity.toLocaleString(locale()))} {localize(unit)}
      </p>
    </div>
  )
}
