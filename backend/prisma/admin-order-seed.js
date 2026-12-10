import { buyerRepository } from '../src/modules/buyer/buyer.repository.js'
import { acceptInTransaction } from '../src/modules/buyer/orders.service.js'

const day = 86400000
const at = (days) => new Date(Date.now() + days * day)

// Đơn mẫu cho ADM-04: nhiều xưởng, trễ hạn, lô chưa công khai, đủ ba trạng thái đơn.
// Ngày tính theo lúc seed lần đầu; chạy lại seed không tạo thêm hay sửa các đơn này.
const orders = [
  {
    code: 'RFQ-DEMO-07',
    buyer: 2,
    title: 'Bộ ấm chén quà Tết cho doanh nghiệp',
    description: 'Chia đơn quà Tết thành hai lô, từng xưởng xác nhận tiến độ đóng hộp riêng.',
    status: 'IN_PRODUCTION',
    createdAt: -20,
    tasks: [
      // Quá hạn mà chưa bàn giao → đơn hiện "Trễ hạn"; gắn lô nội bộ chưa công khai.
      { slug: 'men-lam', quantity: 120, price: 42000, due: -3, done: 70, batch: true },
      { slug: 'men-ngoc', quantity: 80, price: 48000, due: 10, done: 80, handedOver: -1 },
    ],
  },
  {
    code: 'RFQ-DEMO-08',
    buyer: 3,
    title: 'Lọ hoa trang trí sảnh lưu trú',
    description: 'Giao hai nhóm lọ phủ men ngọc và men rạn, đóng gói từng chiếc.',
    status: 'DELIVERED',
    createdAt: -40,
    tasks: [
      // Bàn giao trễ hạn nhưng đơn đã xong nên không còn tính trễ.
      { slug: 'men-ngoc', quantity: 40, price: 55000, due: -12, done: 40, handedOver: -10 },
      { slug: 'men-ran', quantity: 20, price: 60000, due: -15, done: 20, handedOver: -16 },
    ],
  },
  {
    code: 'RFQ-DEMO-09',
    buyer: 1,
    title: 'Đồ gốm trưng bày cho quán cà phê',
    description: 'Đặt một bộ sưu tập nhỏ cho kệ trưng bày, duyệt mẫu trước khi sản xuất.',
    status: 'IN_PRODUCTION',
    createdAt: -1,
    tasks: [{ slug: 'goc-gom', quantity: 50, price: 38000, due: 20, done: 0 }],
  },
]

async function hiddenBatch(db, workshopId) {
  const batch = await db.productionBatch.upsert({
    where: { batchCode: 'BT-DEMO-NOIBO' },
    update: {},
    create: {
      batchCode: 'BT-DEMO-NOIBO',
      name: 'Lô ấm chén quà Tết (nội bộ)',
      workshopId,
      status: 'IN_PROGRESS',
      isPublic: false,
      startedAt: at(-18),
    },
  })
  if (batch.workshopId !== workshopId) throw new Error('Mã lô demo đã được dùng: BT-DEMO-NOIBO')
  return batch
}

export async function seedAdminOrders(db) {
  const admin = await db.user.findUniqueOrThrow({ where: { email: 'admin@vcraft.local' } })
  const category = await db.category.findUniqueOrThrow({ where: { slug: 'gom-gia-dung' } })
  for (const spec of orders) {
    const studios = await db.workshop.findMany({
      where: { slug: { in: spec.tasks.map((task) => task.slug) }, status: 'APPROVED' },
    })
    if (studios.length !== spec.tasks.length) continue
    const studio = Object.fromEntries(studios.map((row) => [row.slug, row]))
    const buyer = await db.user.findUniqueOrThrow({
      where: { email: 'buyer' + spec.buyer + '@vcraft.local' },
    })
    const batched = spec.tasks.find((task) => task.batch)
    const batch = batched && (await hiddenBatch(db, studio[batched.slug].id))
    const quantity = spec.tasks.reduce((sum, task) => sum + task.quantity, 0)
    const total = spec.tasks.reduce((sum, task) => sum + task.quantity * task.price, 0)
    const deliveryOffset = Math.max(...spec.tasks.map((task) => task.due)) + 5
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${buyer.id}::uuid FOR UPDATE`
      if (await tx.rfq.findUnique({ where: { code: spec.code } })) return
      const rfq = await tx.rfq.create({
        data: {
          code: spec.code,
          buyerId: buyer.id,
          categoryId: category.id,
          title: spec.title,
          description: spec.description,
          quantity,
          unit: 'chiếc',
          bidDeadline: at(spec.createdAt - 2),
          requiredBy: at(Math.max(deliveryOffset, 6)),
          contactName: buyer.fullName,
          contactPhone: buyer.phone || '0900000001',
          deliveryAddress: 'Số ' + spec.buyer + ' Xuân Thủy, Cầu Giấy, Hà Nội',
          status: 'BIDDING',
          sentAt: at(spec.createdAt - 5),
        },
      })
      await tx.rfqInvitation.createMany({
        data: studios.map(({ id }) => ({ rfqId: rfq.id, workshopId: id, status: 'BID_SUBMITTED' })),
      })
      const items = []
      for (const task of spec.tasks) {
        const workshopId = studio[task.slug].id
        const bid = await tx.bid.create({
          data: {
            rfqId: rfq.id,
            workshopId,
            quantityOffered: task.quantity,
            unitPrice: task.price,
            leadTimeDays: 15,
            lockedAt: new Date(),
          },
        })
        items.push({
          bidId: bid.id,
          workshopId,
          quantity: task.quantity,
          unitPrice: task.price,
          lineTotal: task.quantity * task.price,
          dueDate: at(Math.max(task.due, 1)),
        })
      }
      const plan = await tx.allocationPlan.create({
        data: {
          rfqId: rfq.id,
          createdById: admin.id,
          totalQuantity: quantity,
          totalAmount: total,
          sentAt: at(spec.createdAt),
          status: 'PENDING_BUYER',
          items: { create: items },
        },
      })
      const { order } = await acceptInTransaction(buyerRepository(tx), buyer.id, plan.id)
      // Khởi tạo đơn bằng quy tắc thật rồi đặt các mốc lịch sử cho dữ liệu demo.
      for (const task of spec.tasks) {
        const finished = task.done === task.quantity
        const workshopId = studio[task.slug].id
        await tx.allocationPlanItem.updateMany({
          where: { planId: plan.id, workshopId },
          data: { dueDate: at(task.due) },
        })
        await tx.productionTask.update({
          where: { orderId_workshopId: { orderId: order.id, workshopId } },
          data: {
            dueDate: at(task.due),
            status: finished ? 'COMPLETED' : task.done ? 'IN_PROGRESS' : 'ASSIGNED',
            completedQuantity: task.done,
            startedAt: task.done ? at(spec.createdAt + 2) : null,
            completedAt: finished ? at(task.handedOver ?? -1) : null,
            handedOverAt: task.handedOver ? at(task.handedOver) : null,
            batchId: task.batch ? batch.id : null,
            progressNote: task.done && !finished ? 'Đang nung mẻ thứ hai' : null,
          },
        })
      }
      const delivered = spec.status === 'DELIVERED'
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: spec.status,
          createdAt: at(spec.createdAt),
          receivedAt: delivered ? at(-9) : null,
        },
      })
      await tx.rfq.update({
        where: { id: rfq.id },
        data: { status: delivered ? 'DELIVERED' : 'IN_PRODUCTION', requiredBy: at(deliveryOffset) },
      })
    })
  }
}
