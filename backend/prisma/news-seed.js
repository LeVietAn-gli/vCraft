const day = 86400000
const at = (days) => new Date(Date.now() + days * day)
const note = '\n\nNội dung minh họa phục vụ bài tập lớn.'

const posts = [
  {
    type: 'MATERIAL_PRICE',
    title: 'Gom nhu cầu đặt cao lanh cho đợt sản xuất cuối năm',
    body: 'Các xưởng dự kiến tổng hợp nhu cầu cao lanh theo tuần để đối chiếu báo giá và thời gian giao. Hộ tham gia gửi loại đất đang sử dụng và khối lượng dự kiến.',
    published: 2,
    photo: ['tin-cao-lanh', 'Các khối cao lanh trên bàn chuẩn bị nguyên liệu'],
  },
  {
    type: 'MATERIAL_PRICE',
    title: 'Theo dõi báo giá bột màu coban trước khi chốt mẻ men',
    body: 'Khi so giá bột màu, ghi rõ khối lượng, màu sau nung và điều kiện giao hàng. Các xưởng có thể gửi mẫu men thử để ghép lịch đánh giá.',
    published: 9,
    photo: ['tin-mau-coban', 'Các chén màu coban và cọ vẽ trên bàn làm việc'],
  },
  {
    type: 'MATERIAL_PRICE',
    title: 'Tổng hợp chi phí vận chuyển đất và men',
    body: 'Bản nháp dành cho tổ mua chung. Thông tin được cập nhật sau khi đủ báo giá vận chuyển.',
    published: null,
  },
  {
    type: 'POWER_OUTAGE',
    title: 'Lịch bảo dưỡng điện khu trưng bày cuối tuần',
    body: 'Trong kịch bản diễn tập, khu trưng bày tạm ngừng cấp điện sáng Chủ nhật. Các gian hàng kiểm tra thiết bị và cập nhật giờ đón khách nếu lịch tham quan thay đổi.',
    published: 1,
    photo: ['tin-loi-cho-gom', 'Lối đi và các gian hàng gốm trong khu trưng bày'],
  },
  {
    type: 'POWER_OUTAGE',
    title: 'Nhắc điều chỉnh lịch vận hành lò điện khi bảo trì',
    body: 'Các hộ dùng lò điện rà soát các mẻ có lịch nung trong ca bảo trì. Báo lại kế hoạch bàn giao nếu cần lùi một ca sản xuất.',
    published: 6,
  },
  {
    type: 'SUPPORT_POLICY',
    title: 'Đăng ký gian trưng bày gốm cho ngày hội làng nghề',
    body: 'Hộ tham gia chuẩn bị danh sách sản phẩm, ảnh trưng bày và số người trực gian. Ban tổ chức tổng hợp để bố trí diện tích và đường vận chuyển.',
    published: 4,
    photo: ['tin-gian-trung-bay', 'Gian trưng bày có các bộ chén và bình gốm trên bàn phủ vải'],
  },
  {
    type: 'SUPPORT_POLICY',
    title: 'Hướng dẫn chuẩn bị hồ sơ cải tạo không gian sản xuất',
    body: 'Hộ quan tâm chuẩn bị sơ đồ khu làm việc, ảnh hiện trạng và các hạng mục cải tạo dự kiến để trao đổi trong buổi hướng dẫn.',
    published: 15,
    photo: ['tin-khong-gian-xuong', 'Không gian xưởng gốm có kệ và ánh sáng qua cửa sổ cao'],
  },
]

export const newsPhotos = posts.flatMap(({ photo }) => (photo ? [photo[0]] : []))

export async function seedNews(db, image, authorId) {
  for (const spec of posts) {
    if (await db.news.findFirst({ where: { authorId, title: spec.title }, select: { id: true } }))
      continue
    const data = {
      authorId,
      type: spec.type,
      title: spec.title,
      body: spec.body + note,
      published: spec.published !== null,
      publishedAt: spec.published === null ? null : at(-spec.published),
      createdAt: at(-(spec.published ?? 0) - 1),
    }
    if (spec.photo) {
      const [photo, altText] = spec.photo
      await image(photo, (files) =>
        db.news.create({
          data: { ...data, images: { create: { ...files, altText, sortOrder: 0 } } },
        }),
      )
    } else {
      await db.news.create({ data })
    }
  }
  return posts.length
}
