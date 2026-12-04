import { z } from 'zod'
import { listQuery } from '../buyer/buyer.schema.js'

const workshopStates = ['PENDING', 'APPROVED', 'REJECTED']
export const workshopQuery = listQuery(workshopStates).transform((query) => ({
  ...query,
  status: query.status ?? 'PENDING',
}))
export const rejection = z.strictObject({
  reason: z.string().trim().min(1, 'Nhập lý do từ chối.').max(2000),
})
