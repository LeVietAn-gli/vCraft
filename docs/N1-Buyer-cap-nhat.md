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

## Lượt 1 theo task.txt – B01 đến B03

| Mã | Phạm vi đã triển khai | Nghiệm thu |
|---|---|---|
| B01 | Hai API duyệt dùng chung kiểm tra quyền sở hữu, báo giá, phân bổ, hạn hoàn thành và tình trạng xưởng/chủ xưởng. Hai API gửi RFQ dùng cùng tiêu chí ghép xưởng. | Ca hồi quy bao phủ cả hai đường duyệt. Giữ hợp đồng hiện tại của hai API gửi khi không có xưởng phù hợp và khi gọi lặp. |
| B02 | Kiểm tra hạn khi gửi để Buyer sửa được bản nháp hết hạn. Nếu thiếu hạn báo giá, hệ thống tính thời điểm nằm giữa lúc gửi và hạn giao, tối đa bảy ngày kể từ lúc gửi. Ngày lịch của bản ghi cũ được hiểu theo ngày Việt Nam. | Ca hồi quy bao phủ ngày giao sát nửa đêm, hạn đã qua, hạn trùng thời điểm giao và hạn tự sinh. |
| B03 | Giữ khóa RFQ, ràng buộc duy nhất và transaction tạo đơn/nhiệm vụ. Khóa chia sẻ xưởng và chủ xưởng trong lúc duyệt để tình trạng đã kiểm tra có hiệu lực đến khi giao dịch kết thúc. | Ca hồi quy bao phủ gửi lặp, duyệt lặp, duyệt và từ chối đồng thời, rollback khi tạo nhiệm vụ lỗi, và xác nhận nhận hàng đồng thời từ hai API. |

- Khi không có xưởng phù hợp, `POST /api/rfqs/:id/send` trả 422 và giữ nháp. `POST /api/buyer/rfqs/:id/send` vẫn có thể chuyển sang `SENT` để Admin mời thêm xưởng. Việc thống nhất hành vi này thuộc B10.
- Với phương án cũ chưa có `completionAt`, backend kiểm tra `dueDate` theo ngày lịch. Phương án đã duyệt vẫn hỗ trợ gọi lại và trả đơn đã tạo. Không thêm migration trong lượt này.
- Kiểm thử lượt 1: `npm run db:generate`, `npm run lint` và `npm run build` đạt. `npm test` không có URL cơ sở dữ liệu kiểm thử chạy 5 ca đạt và bỏ qua 7 nhóm tích hợp. Bộ đầy đủ trên PGlite tạm đã áp các migration hiện có đạt 83/83, gồm nhóm Buyer, Artisan và Admin. Driver có log lỗi prepared statement/portal ở bài test Admin News nhưng các assertion đều đạt. Docker không kết nối được, nên phần nghiệm thu đồng thời trên PostgreSQL thật vẫn đang chờ.

## Lượt 2 theo task.txt – B04 đến B10

| Mã | Thay đổi |
|---|---|
| B04 | Form Buyer có đơn vị, hạn báo giá, hạn giao, ngân sách, liên hệ, địa chỉ và bộ chọn sản phẩm/xưởng. Đặc điểm kỹ thuật lưu cùng mô tả RFQ. Lưu nháp và gửi dùng cùng form. |
| B05 | Chủ RFQ sửa tên, điện thoại và địa chỉ giao trong `SENT`/`BIDDING`. Backend khóa các trường khác và khóa toàn bộ từ `ACCEPTED`. |
| B06 | Form hiển thị lỗi theo trường, đưa focus đến lỗi đầu tiên, giữ dữ liệu và chặn gửi lặp. Khi đã lưu nháp nhưng gửi thất bại, lần thử sau dùng lại ID đã lưu. |
| B07 | Thêm xác nhận xóa nháp và API DELETE. Transaction khóa RFQ và kiểm tra dữ liệu phụ thuộc trước khi xóa. |
| B08 | Thêm thao tác sao chép vào nháp mới. Chỉ giữ dữ liệu đầu vào, tham chiếu còn hợp lệ và hạn còn hiệu lực. |
| B09 | Danh sách Buyer tìm theo mã/tên, lọc trạng thái/ngày tạo, sắp xếp, phân trang và giữ bộ lọc trong URL. |
| B10 | Chi tiết RFQ hiển thị tình trạng thiếu xưởng, lời mời, phản hồi, sản lượng, hết hạn và phương án bị từ chối hoặc không còn hiệu lực. Giữ hai hành vi gửi đã ghi ở lượt 1 và giữ luồng Admin mời thêm xưởng. |

Các endpoint mới và tham số lọc được mô tả tại [đặc tả API](05-api.md). Lượt 2 dùng schema hiện có.

- `npm run lint` và `npm run build` đạt. Bộ kiểm thử đầy đủ trên PGlite tạm đã áp migration đạt 87/87, không bỏ qua ca nào.
- Chrome headless với backend thật và PGlite tạm đã kiểm tra lỗi theo trường và focus, gửi lại cùng bản nháp, sửa địa chỉ sau gửi, sao chép, xóa nháp và giữ bộ lọc sau khi tải lại.
- PostgreSQL Docker chưa kết nối được trong phiên này. Kiểm thử giao dịch đồng thời trên PostgreSQL thật còn chờ nghiệm thu.

## Lượt 3 và 4 theo task.txt – B11 đến B23

| Mã | Thay đổi |
|---|---|
| B11 | Bảng báo giá hiển thị trạng thái lời mời, giá, số lượng, thời hạn và ghi chú. Có sắp xếp, thống kê phản hồi, năng lực hợp lệ và trạng thái được chọn. |
| B12 | Backend dùng Decimal để tính chênh lệch và tỷ lệ dùng ngân sách. Dialog xác nhận cảnh báo khi vượt ngân sách và vẫn cho Buyer quyết định. |
| B13 | Lịch sử lấy từ phương án đã gửi, giữ quyết định và lý do từ chối. Giao diện phân biệt phương án hiện tại với phương án cũ. |
| B14–B16 | Chi tiết đơn có thông tin giao nhận, phân bổ và mốc từng xưởng. Tiến độ sản xuất và bàn giao tách riêng. Cảnh báo hạn sản xuất và hạn giao dựa trên dữ liệu của từng mốc. |
| B17 | Phiếu đặt hàng dùng bản in của trình duyệt, có logo, thông tin giao nhận, phân bổ và tổng tiền. |
| B18–B19 | Buyer có hồ sơ riêng, email chỉ đọc và đổi mật khẩu có xác minh, giới hạn thử sai, kiểm tra Origin và thu hồi phiên cũ. Đăng ký có xác nhận mật khẩu trên form. |
| B20 | Dashboard tổng hợp số lượng RFQ, phương án và đơn trên backend, có danh sách việc cần xử lý và tiến độ hai loại. |
| B21 | Ảnh mẫu RFQ dùng chung khâu Multer/Sharp với vùng lưu riêng. Buyer sửa ảnh trong nháp. Admin và Artisan có lời mời chỉ xem ảnh sau khi RFQ được gửi. |
| B22 | Thông báo trong ứng dụng tổng hợp từ báo giá, phương án, mốc sản xuất và các hạn sắp tới. Danh sách phản ánh dữ liệu hiện tại và có nút cập nhật. |
| B23 | Điều hướng Buyer theo khu vực, trạng thái điều hướng, tên danh mục/xưởng thân thiện trong bộ lọc, phân biệt xưởng trùng tên và thông báo mã truy xuất không hợp lệ. |

- Migration mới `202612090001_buyer_rfq_images` bổ sung bảng ảnh. Khi cập nhật cơ sở dữ liệu local, chạy `npm run db:generate` và `npm run db:migrate` trước khi khởi động lại ứng dụng.
- Ảnh lưu dưới thư mục con `.rfq` của thư mục upload. Hai màn hình Admin/Artisan chỉ bổ sung khối xem ảnh dùng chung. Luồng chia đơn và tạo báo giá giữ logic hiện tại.
- Điều kiện đọc ảnh của Artisan là có lời mời gắn RFQ và xưởng còn được duyệt. Điều kiện đọc ảnh của Admin là RFQ đã gửi. Chi tiết quyền và endpoint xem tại [đặc tả API](05-api.md).
- Ngưỡng sắp đến hạn là ba ngày. Trung tâm thông báo hiện tổng hợp dữ liệu khi mở hoặc cập nhật trang, không lưu trạng thái đọc.
- `npm run db:generate`, `npm run lint` và `npm run build` đạt. Bộ tích hợp đầy đủ dùng PGlite tạm với toàn bộ migration đạt 89/89, 0 FAIL, 0 SKIP. Chrome headless đã kiểm tra RFQ, dashboard, thông báo, hồ sơ, đổi mật khẩu và quay lại đúng trang, phiếu PDF, bộ lọc catalog và trang truy xuất trên mobile. Kiểm tra tràn ngang chi tiết đơn ở 390, 768 và 1280 px.
- Khi chạy với socket PGlite, log có lỗi giao thức trong bộ Admin News và lỗi Prisma `P2039` ở một lần gọi `/api/auth/me` trong mỗi lượt Chrome. Các bài kiểm tra vẫn đi hết luồng. Cần đối chiếu trên PostgreSQL thật để biết lỗi có tái hiện ngoài môi trường thay thế hay không.
- Docker PostgreSQL chưa kết nối được trong phiên này. Cần xác nhận lại migration và các ca giao dịch trên PostgreSQL thật khi nghiệm thu.

## Lượt cuối theo task.txt – B24 và B25

- Khắc phục seed cho các đơn demo lịch sử quá hạn. Dữ liệu nghiệm thu tạo mới đi qua giao diện và API của từng vai trò.
- Chrome chạy trọn luồng Buyer, Admin và hai Artisan. Từ một RFQ mới, hệ thống tạo một đơn và hai nhiệm vụ, hiển thị sản xuất 100% và bàn giao 60% trước khi chuyển sang `READY`. Xác nhận nhận hàng đưa cả đơn và RFQ sang `DELIVERED`.
- Bộ tích hợp trên PGlite đạt 89/89. B24 còn chờ PostgreSQL thật, B25 đã cập nhật tài liệu. Xem [báo cáo nghiệm thu Buyer](BUYER_FINAL_REPORT.md).
