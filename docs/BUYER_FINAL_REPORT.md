# Báo cáo nghiệm thu Buyer

## A. Tổng quan

Buyer phụ trách đặt hàng sỉ từ RFQ nháp đến khi nhận hàng. B01–B10 củng cố tính toàn vẹn và hoàn thiện RFQ. B11–B17 bổ sung phân tích báo giá, lịch sử phương án, tiến độ và phiếu đặt hàng. B18–B23 bổ sung hồ sơ, đổi mật khẩu, dashboard, ảnh mẫu và thông báo.

Luồng sử dụng dữ liệu từ API và PostgreSQL qua Prisma. Catalog, hồ sơ xưởng và truy xuất lô dùng dữ liệu công khai theo trạng thái xuất bản. Trong đợt kiểm thử cuối, seed đơn demo lịch sử bị quy tắc thời hạn mới chặn. Seed hiện tạo đơn trong một giao dịch với mốc hợp lệ, sau đó ghi các mốc lịch sử của dữ liệu demo. Quy tắc duyệt đơn cho người dùng vẫn được áp dụng.

## B. Checklist

Các hạng mục dữ liệu và giao dịch có trạng thái IMPLEMENTED khi đã chạy trong môi trường thay thế và còn chờ xác nhận trên PostgreSQL thật. B24 chỉ được đóng sau khi chạy các test tích hợp trọng yếu trên PostgreSQL thật.

| Mã | Công việc | Trạng thái | File chính | Bằng chứng |
| --- | --- | --- | --- | --- |
| B01 | Đồng bộ quy tắc giữa API Buyer | IMPLEMENTED | `rfq.service.js`, `orders.service.js` | Kiểm thử endpoint cũ và mới trong `buyer.test.js` |
| B02 | Kiểm tra thời hạn và ngày Việt Nam | IMPLEMENTED | `buyer.dates.js`, `buyer.schema.js`, `rfq.service.js` | Ca ngày sát nửa đêm, hạn đã qua, hạn tự sinh |
| B03 | Khóa giao dịch, rollback, xử lý đồng thời | IMPLEMENTED | `buyer.repository.js`, `orders.service.js` | Gửi lặp, duyệt lặp, duyệt và từ chối, rollback, xác nhận nhận hàng |
| B04 | Form tạo và sửa RFQ | IMPLEMENTED | `RfqHandoff.jsx`, `RfqFormFields.jsx` | Lưu nháp, tham chiếu sản phẩm/xưởng, gửi lại |
| B05 | Chỉnh liên hệ sau khi gửi | IMPLEMENTED | `RfqActions.jsx`, `rfq.service.js` | Sửa liên hệ, chặn sửa dữ liệu đã khóa |
| B06 | Lỗi theo trường và focus | DONE | `RfqFormFields.jsx`, `RfqHandoff.jsx` | Chrome đưa focus đến trường lỗi, giữ nội dung và dùng lại nháp |
| B07 | Xóa nháp | IMPLEMENTED | `buyer.routes.js`, `rfq.service.js`, `RfqActions.jsx` | Chủ sở hữu, dữ liệu phụ thuộc và gửi cùng lúc |
| B08 | Sao chép nháp | IMPLEMENTED | `rfq.service.js`, `RfqActions.jsx` | Giữ tham chiếu hợp lệ, bỏ hạn cũ và dữ liệu phát sinh |
| B09 | Tìm, lọc, sắp xếp RFQ | IMPLEMENTED | `buyer.repository.js`, `BuyerLists.jsx` | Phân trang, ngày tạo, giữ bộ lọc qua tải lại |
| B10 | Trạng thái RFQ đặc biệt | IMPLEMENTED | `buyer.controller.js`, `BuyerDetails.jsx` | Thiếu xưởng, phương án quá hạn và quyền mời thêm |
| B11 | So sánh báo giá | IMPLEMENTED | `buyer.controller.js`, `BuyerDetails.jsx` | Báo giá, năng lực hợp lệ, trạng thái phân bổ |
| B12 | Phân tích ngân sách | IMPLEMENTED | `buyer.controller.js`, `BuyerDetails.jsx` | Ca vượt ngân sách với chênh lệch Decimal |
| B13 | Lịch sử phương án | IMPLEMENTED | `buyer.repository.js`, `BuyerDetails.jsx` | Chỉ trả phương án đã gửi, lưu lý do từ chối |
| B14 | Chi tiết đơn hàng | IMPLEMENTED | `orders.service.js`, `BuyerDetails.jsx` | Mốc, liên hệ và phân bổ; kiểm tra mã lô công khai |
| B15 | Tách tiến độ sản xuất và bàn giao | IMPLEMENTED | `orders.service.js`, `BuyerDetails.jsx` | Sản xuất xong nhưng chưa bàn giao đủ |
| B16 | Cảnh báo hạn | IMPLEMENTED | `orders.service.js`, `BuyerDetails.jsx` | Mốc hạn sản xuất và hạn giao; đơn demo quá hạn |
| B17 | In phiếu đơn | DONE | `BuyerDetails.jsx`, `Buyer.css` | Chrome tạo được PDF |
| B18 | Hồ sơ Buyer | IMPLEMENTED | `auth.js`, `BuyerProfile.jsx` | Cập nhật hồ sơ, chặn tự thay vai trò |
| B19 | Đổi mật khẩu và form xác thực | IMPLEMENTED | `auth.js`, `Account.jsx`, `PasswordField.jsx` | Thu hồi hai phiên; Chrome quay lại đúng trang |
| B20 | Dashboard | IMPLEMENTED | `buyer-home.js`, `BuyerHome.jsx` | Số việc chờ xử lý và đơn thực tế |
| B21 | Ảnh mẫu riêng của RFQ | IMPLEMENTED | `rfq-media.routes.js`, `RfqImages.jsx` | Quyền của ba vai trò, sai định dạng, giới hạn, xóa và khóa |
| B22 | Thông báo | IMPLEMENTED | `buyer-home.js`, `BuyerHome.jsx` | Sự kiện từ mốc và quyền xem theo Buyer |
| B23 | Giao diện Buyer và tích hợp công khai | IMPLEMENTED | `Buyer.css`, `CatalogFilters.jsx`, `PublicPages.jsx` | Điều hướng, catalog, QR và khung 390/768/1280 px |
| B24 | Kiểm thử toàn hệ thống | PARTIAL | `backend/test`, `admin-order-seed.js` | Suite PGlite đạt; PostgreSQL thật còn chờ |
| B25 | Tài liệu và bàn giao | DONE | `README.md`, `docs/` | API, UI, quy trình chạy và báo cáo cập nhật |

## C. Thay đổi mã nguồn và API

- **Tạo mới** · `buyer.dates.js`, `buyer-home.js`, `rfq-media.routes.js`, `BuyerHome.jsx`, `BuyerProfile.jsx`, `PasswordField.jsx`, `RfqActions.jsx`, `RfqFormFields.jsx`, `RfqImages.jsx` và báo cáo này.
- **Cập nhật backend** · `buyer.controller.js`, `buyer.repository.js`, `buyer.routes.js`, `buyer.schema.js`, `orders.service.js`, `rfq.service.js`, `auth.js`, `server.js`, `schema.prisma`, `admin-order-seed.js` và test hồi quy trong `backend/test/buyer.test.js`.
- **Cập nhật frontend** · `Account.jsx`, `Buyer.css`, `BuyerDetails.jsx`, `BuyerLists.jsx`, `BuyerUI.jsx`, `CatalogFilters.jsx`, `RfqHandoff.jsx`, `PublicPages.jsx`, `main.jsx` và khối xem ảnh trong `AdminAllocation.jsx`, `ArtisanInvitations.jsx`.
- **Migration** · [202612090001_buyer_rfq_images](../backend/prisma/migrations/202612090001_buyer_rfq_images/migration.sql) thêm bảng `RfqImage`. Không có file nghiệp vụ bị xóa.
- **API mới** · Xóa/sao chép RFQ, lịch sử phương án, dashboard, thông báo, hồ sơ, đổi mật khẩu và API riêng cho ảnh. API Buyer hiện hữu thêm bộ lọc, thông tin trạng thái, ngân sách và tiến độ. Xem [hợp đồng API](05-api.md).

## D. Kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run db:generate` | Đạt, Prisma Client 7.10.1 |
| `npm run lint` | Đạt |
| `npm run build` | Đạt, Vite cảnh báo chunk JS lớn hơn 500 kB |
| `npm test` với biến URL kiểm thử bỏ trống | 5 PASS, 0 FAIL, 7 nhóm tích hợp SKIP |
| `node --test --test-concurrency=1` trên cả 7 file test với PGlite tạm | 89 PASS, 0 FAIL, 0 SKIP. Đã thực thi 7 migration SQL trên database trống. |
| `npm run seed` tương đương qua `node backend/prisma/seed.js` | Hai lần chạy trên cùng database demo tạm đều thành công. Các đơn lịch sử RFQ-DEMO-07/08/09 giữ nguyên trạng thái. |
| Chrome qua backend thật và PGlite tạm | Đạt luồng ba vai trò từ đăng ký Buyer, 2 báo giá, từ chối rồi duyệt phương án mới, tạo 1 đơn và 2 nhiệm vụ, sản xuất 100% và bàn giao 60%, đến `READY` và `DELIVERED`. Đã tạo được PDF. |
| PostgreSQL 16 qua Docker | Chờ. Docker Desktop thiếu khóa registry để khởi tạo engine, context mặc định bị từ chối quyền và cổng local 5432 chưa có dịch vụ. |

Bộ test tích hợp bao phủ quản lý xưởng, sản phẩm, lô, upload, nhật ký, QR, duyệt xưởng, lời mời, báo giá, phương án, nhiệm vụ, bàn giao và tin cộng đồng. Đăng ký Artisan và các API Admin tiếp tục được chạy trong suite.

Chrome dùng các phiên riêng cho Buyer, Admin và hai Artisan. Luồng mới dùng tài khoản, xưởng và catalog từ dữ liệu chuẩn bị sẵn, còn RFQ và trạng thái nghiệp vụ phát sinh qua giao diện và API của ứng dụng. Lượt chạy đầu ghi lỗi socket `08P01` trên một yêu cầu font. Sau khi giới hạn middleware phiên vào `/api` và `/uploads`, lượt Chrome kiểm tra lại không ghi nhận HTTP 5xx. Suite qua socket PGlite vẫn có cảnh báo của driver `pg` và log giao thức ở test tin cộng đồng, với tất cả assertion đạt.

## E. Phạm vi phối hợp và giới hạn

- Artisan và Admin có khối xem ảnh mẫu riêng theo quyền trên RFQ. API quản lý xưởng, báo giá, chia đơn và nhiệm vụ tiếp tục dùng các hợp đồng hiện có.
- Ảnh được lưu dưới `.rfq` trong vùng upload. Artisan cần lời mời và xưởng đã được duyệt. Admin chỉ xem ảnh sau khi RFQ được gửi.
- Thông báo lấy từ dữ liệu nghiệp vụ hiện tại, có thể làm mới thủ công. Trạng thái đã đọc và gửi email/SMS nằm ngoài phạm vi triển khai.
- Hai đường gửi RFQ giữ hành vi tương thích khi thiếu xưởng. Buyer có thể gửi để Admin bổ sung lời mời. Đường cũ giữ nháp và trả 422.

## F. Chạy lại và demo

[README](../README.md#kiểm-thử) có lệnh PowerShell tạo database kiểm thử riêng, migrate, chạy toàn bộ test và chạy riêng Buyer. Chạy `npm ci` nếu cần cài dependency. Dùng `npm run dev` cho chế độ phát triển hoặc `npm run build` rồi `npm start` cho bản build. Chỉ chạy seed trên database demo riêng.

| Vai trò | Thao tác demo |
| --- | --- |
| Buyer | Đăng ký, đăng nhập, tạo yêu cầu 100 chiếc từ sản phẩm demo thuộc danh mục gốm gia dụng. Đặt hạn báo giá và hạn giao trong tương lai, lưu nháp, gửi RFQ. |
| Hai Artisan | Mở lời mời của RFQ. Gửi hai báo giá, cam kết 60 và 40 chiếc. |
| Admin | Mở RFQ, phân bổ 60/40, lưu nháp và gửi phương án. |
| Buyer và Admin | Buyer từ chối với lý do. Admin lưu phương án mới rồi gửi lại. Buyer xem lịch sử và chấp nhận phương án mới. |
| Hai Artisan và Buyer | Bắt đầu, cập nhật tiến độ và hoàn thành cả hai nhiệm vụ. Bàn giao xưởng 60 chiếc trước để xem tiến độ sản xuất 100%, bàn giao 60%. Bàn giao xưởng còn lại để đơn chuyển `READY`. |
| Buyer | In phiếu, xác nhận nhận hàng và kiểm tra Order và RFQ cùng chuyển sang `DELIVERED`. |

## G. Nhóm commit đề xuất

1. `fix(buyer): align RFQ deadlines and order transactions`
2. `feat(buyer): complete draft and RFQ management`
3. `feat(buyer): add quote history and order handover tracking`
4. `feat(buyer): add account dashboard and private RFQ media`
5. `fix(seed): preserve historical demo order deadlines`
6. `docs(buyer): record acceptance checks and demo workflow`
