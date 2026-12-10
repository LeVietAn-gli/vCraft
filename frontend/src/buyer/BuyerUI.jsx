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
  DRAFT: 'Bản nháp',
  SENT: 'Đã gửi',
  BIDDING: 'Đang báo giá',
  BUYER_ACCEPTED: 'Đã chấp nhận',
  ACCEPTED: 'Đã chấp nhận',
  IN_PRODUCTION: 'Đang sản xuất',
  DELIVERED: 'Đã nhận hàng',
  READY: 'Chờ nhận hàng',
  ASSIGNED: 'Đã giao việc',
  IN_PROGRESS: 'Đang thực hiện',
  COMPLETED: 'Đã hoàn thành',
  HANDED_OVER: 'Đã bàn giao',
  OFFERED: 'Chờ bạn duyệt',
  PENDING_BUYER: 'Chờ bạn duyệt',
  REJECTED: 'Đã từ chối',
  INVITED: 'Đã mời',
  VIEWED: 'Đã xem',
  BID_SUBMITTED: 'Đã báo giá',
}
export const currency = (value) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 2,
  }).format(value)
export const date = (value) =>
  value ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC' }).format(new Date(value)) : '—'
export const instant = (value) =>
  new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
export function Input({ label, name, errors = {}, ...props }) {
  return (
    <Field label={label} error={errors[name]}>
      {(attrs) => <input {...attrs} name={name} {...props} />}
    </Field>
  )
}
export function Badge({ status }) {
  return <span className="buyerBadge">{labels[status] || status}</span>
}
export function Progress({ completedQuantity, quantity, unit, label = 'Tiến độ hoàn thành' }) {
  return (
    <div>
      <progress aria-label={label} max={quantity || 1} value={completedQuantity} />
      <p>
        {completedQuantity.toLocaleString('vi-VN')} / {quantity.toLocaleString('vi-VN')} {unit}
      </p>
    </div>
  )
}
