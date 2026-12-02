# N1 – Cập nhật phần Buyer

| Mã kế hoạch | Thay đổi | Cách nghiệm thu |
|---|---|---|
| N1-T4-04 | Form đăng nhập khôi phục cả đường dẫn gốc `/buyer`, bộ lọc và fragment. Đích được kiểm tra sau khi chuẩn hóa URL. Đích ngoài khu vực Buyer quay về danh sách RFQ. | Mở `/buyer?status=SENT` khi chưa đăng nhập, đăng nhập bằng Buyer và kiểm tra URL. Thử `/dang-nhap?next=/buyer/../dang-nhap` và kiểm tra đích là `/buyer/rfq`. |
| N1-T4-05 | Gợi ý xưởng dùng slug duy nhất làm giá trị chọn và tên xưởng làm nhãn. Form nhớ slug ngay khi chọn để lần tải gợi ý kế tiếp không làm mất lựa chọn. | Trên `/kham-pha`, gõ tên xưởng, chọn gợi ý, chờ một nhịp rồi áp dụng. Kiểm tra tham số `workshop` và tải lại trang. Với hai xưởng cùng tên, chọn lần lượt hai slug để đối chiếu. |
| N1-T5-06 | Form tài khoản gắn lỗi API với từng ô nhập, đánh dấu email đã đăng ký và đưa con trỏ về trường lỗi đầu tiên. Lỗi mạng vẫn hiện ở cấp form. | Đăng ký bằng email đã tồn tại, sau đó thử số điện thoại sai định dạng. Kiểm tra thông báo cạnh trường tương ứng, vị trí focus và dữ liệu đã nhập. |

Mã nguồn nằm trong [Account.jsx](../frontend/src/buyer/Account.jsx) và [CatalogFilters.jsx](../frontend/src/buyer/CatalogFilters.jsx). Ba thay đổi đã được triển khai ở frontend. Các bước nghiệm thu trên trình duyệt đang chờ thực hiện.

## Đợt 2 – RFQ, đồng bộ trạng thái và truy xuất lô

| Mã kế hoạch | Thay đổi | Cách nghiệm thu trên giao diện |
|---|---|---|
| N1-T2-05 · Form RFQ | Khi lưu hoặc gửi, form chỉ ra hạn báo giá đã qua hoặc ngày cần hàng quá sớm và chuyển focus tới trường cần sửa. Lỗi theo trường từ API lưu RFQ cũng đưa focus về ô tương ứng. | Nhập đủ thông tin, lần lượt thử hạn báo giá hôm qua và ngày cần hàng trước hạn báo giá. Sau mỗi lần bấm lưu, kiểm tra ô được chọn, thông báo cạnh ô và nội dung còn trên form. |
| N1-T5-06 · Lỗi khi thao tác | Trang chi tiết có nút **Tải trạng thái mới nhất** khi gửi bản nháp, duyệt/từ chối phương án hoặc xác nhận nhận hàng gặp lỗi. Nút đọc lại dữ liệu qua GET. | Mở cùng bản nháp trong hai tab. Gửi thành công ở tab đầu, sau đó gửi ở tab còn lại. Từ thông báo lỗi, tải trạng thái và kiểm tra tab hiển thị RFQ đã gửi cùng các xưởng được mời. |
| N1-T4-08 · Trang QR trên điện thoại | Trang truy xuất hiển thị mô tả lô, địa chỉ xưởng và ảnh thu nhỏ sản phẩm khi có dữ liệu. Liên kết sản phẩm có vùng chạm cao tối thiểu 44 px, vẫn mở được chi tiết khi thiếu ảnh. | Mở `/truy-xuat/BT-DEMO-01` ở khổ điện thoại. Đọc thông tin lô và xưởng, chạm vào ảnh hoặc tên để mở sản phẩm. |

## Đợt 3 – Nghiệm thu ba hành vi API của Buyer

| Mã kế hoạch | Tình huống đã chạy | Kết quả |
|---|---|---|
| N1-T5-01 | Cho phiên Buyer hết hạn trong kho phiên, dùng lại cookie, sau đó đăng nhập lại. | Cookie hết hạn nhận 401 ở cả API tài khoản và danh sách RFQ. Cookie mới đọc được RFQ và cookie cũ vẫn bị từ chối. |
| N1-T2-07 | Tạo nháp xen kẽ cho hai Buyer, lọc DRAFT và lấy từng trang một bản ghi. | Buyer A thấy đúng hai bản nháp của mình trên hai trang khác nhau. Trang thứ ba rỗng, tổng số bản ghi vẫn bằng hai. |
| N1-T3-06 | Dùng dữ liệu thử để tạo chênh lệch giữa đơn giá phương án và đơn giá báo giá đã khóa, rồi gọi API chấp nhận bằng tài khoản chủ RFQ. | API trả 409 PLAN_STALE. Phương án vẫn PENDING_BUYER, RFQ vẫn BIDDING và số đơn của RFQ bằng 0. |

Ba ca đã được bổ sung vào [buyer.test.js](../backend/test/buyer.test.js). Ngày 30/11/2026, Node Test Runner ghi nhận 10/10 lượt kiểm tra đạt, 0 bỏ qua (gồm cả nhóm cha). Lượt chạy dùng Express, Prisma và CSDL PGlite tạm đã áp migration. Để chạy lại trên PostgreSQL Docker của nhóm, dùng database test riêng đã migrate, đặt `VCRAFT_TEST_DATABASE_URL` và chạy `node --test backend/test/buyer.test.js` từ thư mục gốc.

## Đợt 4 – Hoàn thiện luồng tài khoản và xác nhận của Buyer

| Tuần | Mục | Kết quả |
|---|---|---|
| 4–5 | Đăng ký và đăng nhập | Khi đã tạo tài khoản nhưng đăng nhập tự động gặp lỗi, Buyer được đưa về trang đăng nhập. Trang xác nhận tài khoản đã tạo, điền sẵn email và giữ đường dẫn Buyer cần quay lại. |
| 3–5 | Duyệt, từ chối phương án và xác nhận nhận hàng | Trong lúc yêu cầu đang gửi, phím Escape không đóng hộp thoại. Khi yêu cầu kết thúc, Buyer có thể đóng hộp thoại hoặc đọc lỗi để xử lý. |
| 5 | Phiên đăng nhập | Bổ sung ca kiểm tra cookie SameSite=Lax, đăng xuất với Origin thiếu, sai hoặc hợp lệ, và lần đăng nhập sai thứ 11 bị giới hạn với HTTP 429. |

**Kết quả ghi nhận.** Lint và build đạt. Bộ kiểm tra Buyer ghi nhận 12/12 lượt đạt, tính cả nhóm cha, trên Express, Prisma và PGlite tạm đã áp migration. Chưa xác nhận toàn bộ luồng giao diện trên Edge hoặc trên PostgreSQL Docker của nhóm.

### Các mục tích hợp còn mở

| Phần Buyer | Điều kiện để chốt |
|---|---|
| Trang chủ | Khi nguồn tin nổi bật của nhóm sẵn sàng, đối chiếu nội dung trang chủ với dữ liệu thật từ API. |
| Luồng RFQ đến nhận hàng | Dùng RFQ do Buyer gửi để theo dõi báo giá của xưởng, duyệt phương án do Admin gửi, rồi xác nhận khi đơn đã sẵn sàng sau sản xuất. Hiện phần Buyer đã có thể dùng dữ liệu mẫu. |
| Review tuần 6 (N1-T6-06) | Khi có thay đổi phía N3 để review, đối chiếu các trường hợp chia thiếu, chia vượt và báo giá thay đổi trong lúc phương án còn nháp với mục T5–T6 trong tài liệu luồng báo giá. |

## Đối chiếu phần N1 với bản dự phòng vCraft-09

Lịch sử tác giả Nguyen Tien Manh gồm các commit Buyer từ 1ce9fb4 đến 27ed054. Commit 936c1a0 là merge từ main; thay đổi của thành viên khác trong merge thuộc phạm vi của họ.

- Sau khi đăng ký, Buyer nhận thông báo thành công và chọn đăng nhập. Trang /buyer hiển thị tên, email và lối vào RFQ, đơn mua buôn.
- Đường dẫn chính gồm /buyer/moi, /buyer/rfqs và /buyer/orders. Nút từ trang sản phẩm truyền slug theo tham số san-pham. Các liên kết RFQ cũ vẫn mở được.
- Danh sách so sánh ghi rõ xưởng được mời nhưng chưa chào giá. Buyer gửi quyết định qua /api/buyer/rfqs/:id/accept hoặc reject với planId. Giao dịch kiểm tra chủ sở hữu và phương án phải thuộc đúng RFQ. Đơn sẵn sàng được xác nhận qua /api/buyer/orders/:id/receive.
- Khác biệt còn lại gồm cấu trúc Prisma và dữ liệu RFQ dùng chung với Artisan, Admin. Bản nhóm dùng categoryId, referenceProductId, bidDeadline, requiredBy và trạng thái PENDING_BUYER; bản dự phòng dùng các trường và trạng thái khác. Những thay đổi trên đồng bộ đường dẫn và một số hành vi, chưa chứng minh tương thích toàn bộ payload, giao diện và dữ liệu giữa hai phiên bản.

## Đồng bộ các hành vi riêng của Buyer với vCraft-09

- API duyệt phương án của Buyer trả PLAN_STALE khi hạn hoàn thành của dòng phân bổ đã qua hoặc vượt hạn giao RFQ. Dữ liệu báo giá cũ vẫn hiển thị ngày dự kiến từ thời điểm tạo và leadTimeDays.
- API đơn hàng Buyer bổ sung total, deliveredAt và pageSize. Trên trang chi tiết, nút nhận hàng hiện ở trạng thái khóa cho đến khi đơn READY và ẩn sau khi nhận.
- Bộ lọc tìm kiếm hỗ trợ gợi ý danh mục từ dữ liệu danh mục công khai. Trang chủ lấy ba xưởng được duyệt mới nhất qua tùy chọn riêng của truy vấn.
- Artisan vẫn gọi các API lời mời và nhiệm vụ với bidDeadline, requiredBy, unit, COMPLETED và READY. Admin tiếp tục đọc đơn qua /api/orders với receivedAt và totalAmount. Việc tách hoàn thành và bàn giao hoặc bổ sung giờ cam kết trực tiếp từ báo giá cần dữ liệu phía Artisan.

## Kiểm thử lại sau đồng bộ

- Sửa lỗi ngày giao tại Việt Nam bị lưu lùi một ngày trong requiredBy nếu dueAt là đầu buổi sáng. Kiểm thử hồi quy dùng hạn giao lúc 01:00 UTC+7 và kiểm tra cả dueAt lẫn requiredBy.
- API gửi lại RFQ ánh xạ ACCEPTED thành BUYER_ACCEPTED giống API danh sách và chi tiết Buyer.
- Build và lint đạt. Hai file kiểm thử backend đạt 25/25, 0 bỏ qua, trên PGlite đã áp migration và seed. Chrome mở được chi tiết bản nháp sau đăng nhập và trang truy xuất; môi trường chạy tạm có lỗi ENOENT rải rác và chưa xác nhận tải đủ ảnh. Docker Desktop từ chối quyền kết nối trong phiên này.

## Hoàn thiện luồng Buyer dựa trên vCraft-09

- Buyer gửi RFQ, hệ thống lọc xưởng theo danh mục và cấu hình nhận RFQ. Danh sách ghép ưu tiên xưởng tham chiếu. Admin có thể mời bổ sung khi thiếu xưởng phù hợp.
- Artisan gửi hoặc cập nhật báo giá có hạn hoàn thành cụ thể. API kiểm tra quyền theo lời mời, thời hạn, giá và giới hạn số lượng. Admin lưu phương án từ báo giá hợp lệ và khóa báo giá khi gửi phương án.
- Buyer xem hạn hoàn thành cam kết, có thể từ chối để mở báo giá hoặc chấp nhận để tạo đơn và nhiệm vụ. Phương án cũ không thể dùng để duyệt thay phương án mới.
- Luồng mới tách hoàn thành sản xuất khỏi bàn giao. Đơn chuyển sang READY khi mọi xưởng đã bàn giao. API tiến độ cũ vẫn hỗ trợ thao tác hoàn thành và bàn giao gộp. Migration điền thời điểm bàn giao cho các nhiệm vụ COMPLETED cũ.
- Bổ sung trang cộng đồng và các API công khai cho danh mục, gợi ý, sản phẩm, xưởng, bản đồ và tin đã đăng. Phần điều phối và cấu hình báo giá có giao diện cơ bản.
- Khi cập nhật bản chạy local, dùng npm run db:generate và npm run db:migrate trước khi khởi động lại. Migration mới là 202612030001_rfq_completion.
