const day = 86400000
const at = (days) => new Date(Date.now() + days * day)
const note = '\n\nSố liệu và lịch trong bài là minh họa cho bản demo.'

// Tin mẫu cho ADM-05/06: đủ 3 nhóm, có bài kèm ảnh, bài không ảnh và bài đang ẩn.
// `published` là số ngày trước lúc seed lần đầu; null = bài đang ẩn (bản nháp).
// Bài đã có (theo tiêu đề) thì bỏ qua, nên chạy lại seed không tạo trùng hay ghi đè bài đã sửa.
const posts = [
  {
    type: 'MATERIAL_PRICE',
    title: 'Giá đất sét trắng tháng 12 tăng nhẹ',
    body:
      'Các mối cung cấp đất sét trắng báo giá tháng 12 tăng khoảng 5% so với tháng trước do vào mùa cao điểm đơn Tết.\n' +
      'Ban quản lý khuyến nghị các xưởng chốt đơn đất trước ngày 15 để giữ giá cũ và tránh thiếu nguyên liệu.',
    published: 2,
    images: [['tho-gom', 'Đất sét được nhào trước khi vuốt dáng']],
  },
  {
    type: 'MATERIAL_PRICE',
    title: 'Bảng giá men và màu vẽ quý IV',
    body:
      'Men lam và men rạn giữ nguyên giá. Màu vẽ coban nhập khẩu tăng nhẹ do tỷ giá.\n' +
      'Hội làng nghề tổ chức mua chung cho các hộ có nhu cầu, đăng ký tại văn phòng Ban quản lý.',
    published: 9,
    images: [['ve-men-lam', 'Nghệ nhân vẽ men lam trên phôi gốm']],
  },
  {
    type: 'MATERIAL_PRICE',
    title: 'Giá củi và gas nung tháng tới',
    body: 'Đang tổng hợp báo giá từ các đại lý gas công nghiệp, sẽ cập nhật trước ngày 20.',
    published: null,
    images: [],
  },
  {
    type: 'POWER_OUTAGE',
    title: 'Lịch cúp điện thôn 3 sáng thứ Bảy',
    body:
      'Điện lực tạm ngừng cấp điện từ 7h00 đến 11h30 sáng thứ Bảy để bảo dưỡng trạm biến áp.\n' +
      'Các xưởng dùng lò điện nên lùi mẻ nung sang buổi chiều. Khu vực ảnh hưởng: thôn 3 và trục đường ven đê.',
    published: 1,
    images: [],
  },
  {
    type: 'POWER_OUTAGE',
    title: 'Cắt điện luân phiên khu chợ gốm cuối tuần',
    body: 'Khu chợ gốm mất điện từ 13h00 đến 16h00 Chủ nhật. Các gian hàng chuẩn bị đèn dự phòng để đón khách tham quan.',
    published: 6,
    images: [['gom-men-lam', 'Gian hàng gốm men lam ở chợ gốm']],
  },
  {
    type: 'SUPPORT_POLICY',
    title: 'Hỗ trợ 50% phí tham gia hội chợ thủ công năm tới',
    body:
      'Ủy ban xã hỗ trợ 50% phí gian hàng cho các hộ tham gia hội chợ làng nghề cấp tỉnh và quốc gia.\n' +
      'Hồ sơ gồm đơn đăng ký và ảnh sản phẩm dự kiến trưng bày. Hạn nộp hồ sơ: cuối tháng này.',
    published: 4,
    images: [
      ['gom-men-lam', 'Bộ sản phẩm gốm men lam trưng bày'],
      ['ve-men-lam', 'Công đoạn vẽ men lam'],
    ],
  },
  {
    type: 'SUPPORT_POLICY',
    title: 'Vay ưu đãi đổi lò nung tiết kiệm năng lượng',
    body:
      'Các hộ chuyển từ lò than sang lò gas hoặc lò điện được vay ưu đãi tối đa 200 triệu đồng, lãi suất hỗ trợ trong 3 năm.\n' +
      'Ban quản lý hướng dẫn thủ tục vào sáng thứ Hai và thứ Năm hằng tuần.',
    published: 15,
    images: [],
  },
]

export async function seedNews(db, image, authorId) {
  for (const spec of posts) {
    if (await db.news.findFirst({ where: { authorId, title: spec.title }, select: { id: true } }))
      continue
    const createdAt = at(-(spec.published ?? 0) - 1)
    const news = await db.news.create({
      data: {
        authorId,
        type: spec.type,
        title: spec.title,
        body: spec.body + note,
        published: spec.published !== null,
        publishedAt: spec.published === null ? null : at(-spec.published),
        createdAt,
      },
    })
    for (const [sortOrder, [photo, altText]] of spec.images.entries()) {
      await image(photo, (files) =>
        db.newsImage.create({ data: { ...files, newsId: news.id, altText, sortOrder } }),
      )
    }
  }
  return posts.length
}
