import { z } from 'zod'
import { listQuery } from '../buyer/buyer.schema.js'

const workshopStates = ['PENDING', 'APPROVED', 'REJECTED']
export const workshopQuery = listQuery(workshopStates).extend({
  status: z.enum(workshopStates).default('PENDING'),
})
export const rejection = z.strictObject({
  reason: z.string().trim().min(1, 'Nhập lý do từ chối.').max(2000),
})
