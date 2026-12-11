import { buyerRepository } from '../src/modules/buyer/buyer.repository.js'
import bcrypt from 'bcryptjs'
import { acceptInTransaction } from '../src/modules/buyer/orders.service.js'

// Fixtures are inserted once. Re-running seed preserves decisions made during the demo.
export async function seedBuyers(db, password) {
  if (
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'VCRAFT_DEMO_PASSWORD phải có ít nhất 12 ký tự và không vượt quá 72 byte.',
    )
  }

  const hash = await bcrypt.hash(password, 12)

  for (const index of [1, 2, 3]) {
    const email = 'buyer' + index + '@vcraft.local'

    await db.user.upsert({
      where: { email },
      update: {
        passwordHash: hash,
      },
      create: {
        email,
        role: 'BUYER',
        fullName: 'Người mua mẫu ' + index,
        phone: '090000000' + index,
        passwordHash: hash,
      },
    })
  }
  const studio = await db.workshop.findUniqueOrThrow({ where: { slug: 'men-lam' } })
  const secondStudio = await db.workshop.findUnique({ where: { slug: 'men-ngoc' } })
  const category = await db.category.findUniqueOrThrow({ where: { slug: 'gom-gia-dung' } })
  const admin = await db.user.findUniqueOrThrow({ where: { email: 'admin@vcraft.local' } })
  for (const [suffix, account, stage, title, description] of [
    [
      '01',
      1,
      'DRAFT',
      'Bát Sen Lam cho thực đơn mùa đông',
      'Bát miệng tròn, cân nhắc viền xanh mảnh và đóng riêng theo chồng.',
    ],
    [
      '02',
      1,
      'PENDING_BUYER',
      'Chén trà Thủy Vân cho buổi gặp đối tác',
      'Chén men trắng vẽ lam, giao theo hộp có vách ngăn.',
    ],
    [
      '03',
      1,
      'READY',
      'Bát cơm cho cửa hàng Bếp Mộc',
      'Bát men sáng dùng hằng ngày, kiểm đếm theo từng thùng.',
    ],
    [
      '04',
      2,
      'IN_PRODUCTION',
      'Cốc quai cho hội thảo thiết kế',
      'Ưu tiên quai tròn dễ cầm và chừa một mặt để đặt biểu trưng.',
    ],
    [
      '05',
      3,
      'SENT',
      'Bình sứ cho tuần lễ trang trí bàn tiệc',
      'Thân gọn, đáy chắc, có thể cắm hoa nhỏ cho bàn tiệc.',
    ],
    [
      '06',
      1,
      'PENDING_BUYER',
      'Bát phối men cho quầy trưng bày',
      'Cùng quy cách bát cơm, phối một nhóm men lam và một nhóm men ngọc.',
    ],
  ]) {
    if (suffix === '06' && secondStudio?.status !== 'APPROVED') continue
    const allocation =
      suffix === '06'
        ? [
            { workshopId: studio.id, quantity: 60 },
            { workshopId: secondStudio.id, quantity: 40 },
          ]
        : [{ workshopId: studio.id, quantity: 100 }]
    const buyer = await db.user.findUniqueOrThrow({
      where: { email: 'buyer' + account + '@vcraft.local' },
    })
    const code = 'RFQ-DEMO-' + suffix
    const day = 86400000
    const deadline = new Date(Date.now() + 7 * day),
      due = new Date(Date.now() + 30 * day)
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${buyer.id}::uuid FOR UPDATE`
      if (await tx.rfq.findUnique({ where: { code } })) return
      const bidding = !['DRAFT', 'SENT'].includes(stage)
      const rfq = await tx.rfq.create({
        data: {
          code,
          buyerId: buyer.id,
          categoryId: category.id,
          title,
          description,
          quantity: 100,
          unit: 'chiếc',
          budgetMax: '6000000',
          bidDeadline: deadline,
          requiredBy: due,
          contactName: buyer.fullName,
          contactPhone: buyer.phone || '0900000001',
          deliveryAddress: 'Cầu Giấy, Hà Nội',
          status: bidding ? 'BIDDING' : stage,
          sentAt: stage === 'DRAFT' ? null : new Date(),
        },
      })
      if (stage === 'DRAFT') return
      await tx.rfqInvitation.createMany({
        data: allocation.map(({ workshopId }) => ({
          rfqId: rfq.id,
          workshopId,
          status: bidding ? 'BID_SUBMITTED' : 'INVITED',
        })),
      })
      if (!bidding) return
      const items = []
      for (const { workshopId, quantity } of allocation) {
        const bid = await tx.bid.create({
          data: {
            rfqId: rfq.id,
            workshopId,
            quantityOffered: quantity,
            unitPrice: 45000,
            leadTimeDays: 15,
            lockedAt: new Date(),
          },
        })
        items.push({
          bidId: bid.id,
          workshopId,
          quantity,
          unitPrice: 45000,
          lineTotal: quantity * 45000,
          dueDate: due,
        })
      }
      const plan = await tx.allocationPlan.create({
        data: {
          rfqId: rfq.id,
          createdById: admin.id,
          totalQuantity: 100,
          totalAmount: 4500000,
          sentAt: new Date(),
          status: 'PENDING_BUYER',
          items: { create: items },
        },
      })
      if (stage === 'PENDING_BUYER') return
      const { order } = await acceptInTransaction(buyerRepository(tx), buyer.id, plan.id)
      const ready = stage === 'READY'
      await tx.productionTask.updateMany({
        where: { orderId: order.id },
        data: {
          status: ready ? 'COMPLETED' : 'IN_PROGRESS',
          completedQuantity: ready ? 100 : 40,
          startedAt: new Date(),
          completedAt: ready ? new Date() : null,
          handedOverAt: ready ? new Date() : null,
        },
      })
      await tx.order.update({ where: { id: order.id }, data: { status: stage } })
      await tx.rfq.update({ where: { id: rfq.id }, data: { status: 'IN_PRODUCTION' } })
    })
  }
}
