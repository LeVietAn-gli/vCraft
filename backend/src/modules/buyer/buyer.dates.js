const vietnamCalendar = new Intl.DateTimeFormat('en-CA', {
  dateStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
})

export const vietnamDay = (instant) => vietnamCalendar.format(instant)
export const storedDay = (date) => date.toISOString().slice(0, 10)
export const endOfVietnamDay = (day) => new Date(day + 'T23:59:59.999+07:00')

export function deliveryDeadline({ dueAt, requiredBy }) {
  if (dueAt) return new Date(dueAt)
  if (!requiredBy) return null
  return endOfVietnamDay(requiredBy instanceof Date ? storedDay(requiredBy) : requiredBy)
}
