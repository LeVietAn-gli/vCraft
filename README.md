# vCraft

Triển lãm số gốm Bát Tràng. Nhánh Buyer kết nối triển lãm, sản phẩm và truy xuất của nhóm với quy trình mua sỉ, từ yêu cầu báo giá đến xác nhận nhận hàng.

- [Tài liệu chung của nhóm](docs/README.md)
- [Bàn giao N2 tuần 1, bài thực hành và điểm ghép](docs/N2-Tuan-1.md)

## Chạy demo local

Cần Node.js 24 LTS, npm và Docker Compose. Chạy ở thư mục chứa file này. Có thể dùng WSL trên Windows hoặc Bash trên macOS/Linux.

```bash
npm ci
cp backend/.env.example backend/.env
docker compose up -d --wait db
npm run db:generate
npm run db:migrate
npm run seed
npm run dev
```

Trước khi chạy `npm run seed` và `npm run dev`, mở `backend/.env` và điền `VCRAFT_DEMO_PASSWORD` với mật khẩu demo do bạn đặt (12–128 ký tự) và `SESSION_SECRET` với chuỗi ngẫu nhiên dài ít nhất 32 ký tự. Có thể tạo secret bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Dùng một database riêng để demo. Nếu cổng 5432 bị chiếm, đổi cổng host trong Compose và cập nhật `DATABASE_URL`.

Mở [http://localhost:5173](http://localhost:5173). Chọn **Hồ sơ xưởng → Đăng nhập**, rồi dùng `xuong1@vcraft.local` (đã duyệt) hoặc `cho-duyet1@vcraft.local` (chờ duyệt) cùng mật khẩu đã đặt. Đổi tài khoản bằng cửa sổ riêng tư mới. Trình đăng nhập local chỉ áp dụng cho tài khoản seed được đánh dấu demo. Phiên người dùng được lưu trong PostgreSQL.

- Hồ sơ công khai `/xuong/men-lam`
- Hồ sơ đang chờ duyệt `/xuong/lua-am` (API công khai trả 404)
- Truy xuất hai lô mẫu tại `/truy-xuat/BT-DEMO-01` và `/truy-xuat/BT-DEMO-02`

## Chạy phần Buyer

Nếu máy đã chạy bản xưởng của nhóm, giữ file `backend/.env` hiện có. Dừng tiến trình dev trước khi cập nhật Prisma Client. Từ thư mục gốc chạy:

```powershell
npm ci
npm run db:generate
npm run db:migrate
npm run seed
npm run dev
```

Mở `/dang-ky` để tạo tài khoản người mua, hoặc vào `/dang-nhap` bằng `buyer1@vcraft.local`, `buyer2@vcraft.local`, `buyer3@vcraft.local` với mật khẩu demo đã cấu hình trước lần seed đầu tiên. Để chạy tài khoản Buyer tự đăng ký, cấu hình `SESSION_SECRET`. Phiên dùng cookie HttpOnly, bcrypt dùng cho mật khẩu của tài khoản tự đăng ký.

| Thử với Buyer | Kết quả |
|---|---|
| Tạo từ `/buyer/rfq/tao` hoặc từ trang sản phẩm | Liên hệ tự điền. Có thể lưu nháp rồi sửa, hoặc gửi đến các xưởng phù hợp. |
| Buyer 1 mở `RFQ-DEMO-02` từ `/buyer/rfq` | So sánh báo giá và xem phương án. Chấp nhận để tạo đơn, hoặc từ chối kèm lý do. |
| Buyer 1 chọn `RFQ-DEMO-06` | Phương án mẫu giao 60 chiếc cho Men Lam và 40 chiếc cho Men Ngọc. Chấp nhận để tạo hai nhiệm vụ. |
| Buyer 1 mở đơn chờ nhận từ `/buyer/don-hang` | Xem tiến độ và xác nhận đã nhận hàng. |
| Buyer 2 mở đơn đang sản xuất | Xem 40/100 chiếc đã hoàn thành. Buyer 3 có một RFQ đã gửi. |
| Chạy seed lần nữa | Quyết định đã thực hiện và tiến độ đã lưu được giữ nguyên. |

| Thử với Admin (`admin@vcraft.local`) tại `/admin/don-hang` | Kết quả |
|---|---|
| Mở `RFQ-DEMO-07 · Bộ ấm chén quà Tết` (Buyer 2) | Đơn hai xưởng, badge **Trễ hạn**: Men Lam quá hạn chưa bàn giao, gắn lô `BT-DEMO-NOIBO` chưa công khai (Buyer không thấy mã lô); Men Ngọc đã bàn giao. |
| Tab **Đã nhận hàng**, mở `RFQ-DEMO-08` (Buyer 3) | Đơn hai xưởng Men Ngọc và Men Rạn đã giao xong, không tính trễ dù bàn giao sau hạn. |
| Lọc xưởng **Góc Gốm** | Chỉ còn `RFQ-DEMO-09`, nhiệm vụ mới giao, chưa làm. |
| Lọc xưởng **Men Ngọc**, hoặc tìm `quà tết`, `Người mua mẫu 3` | Đơn có xưởng hoặc khớp tên yêu cầu, tên Buyer. |

Ba đơn mẫu cho Admin lấy hạn theo ngày seed lần đầu. Seed lại không tạo thêm hay sửa các đơn này.

Ở bản hiện tại, Artisan quản lý lô, QR, lời mời và tiến độ nhiệm vụ. Admin xem tiến độ đơn toàn làng. RFQ mới gửi sẽ chờ khâu báo giá và lập phương án của module N3. Xem [biên bản bàn giao Artisan Tuần 6](docs/N2-Tuan-6.md) để đối chiếu ca nghiệm thu và phạm vi tích hợp.

## Nguồn ảnh và bản đồ

Các tệp WebP trong `frontend/public/images/` là ảnh minh họa nghề gốm tạo bằng OpenAI ImageGen, kế thừa từ bản vCraft của nhóm. Seed tái sử dụng ảnh này cho xưởng, sản phẩm và nhật ký. Tên xưởng và tọa độ seed là dữ liệu minh họa. Bản đồ dùng Leaflet và ghi nguồn OpenStreetMap ngay trên bản đồ. Logo và favicon lấy từ mã nguồn của nhóm.

### Demo và vấn đáp Buyer (N1-T6-07)

Chuẩn bị tài khoản `buyer1@vcraft.local` và một bộ seed mà `RFQ-DEMO-02` còn chờ duyệt. Thao tác chấp nhận và xác nhận nhận hàng sẽ lưu quyết định. Khi tập nhiều lần trên cùng dữ liệu, có thể mở hộp thoại rồi đóng trước bước xác nhận.

1. Mở một sản phẩm từ **Khám phá**, chọn **Yêu cầu báo giá**, chỉ ra sản phẩm tham khảo và liên hệ được tự điền. Nhập số lượng, chọn hạn báo giá trước ngày cần hàng, lưu nháp rồi gửi. Mở chi tiết và chỉ ra các xưởng được mời.
2. Chuyển sang yêu cầu mẫu **RFQ-DEMO-02 · Bộ chén làm quà tặng** để trình diễn giai đoạn đã có báo giá. Đối chiếu **100 chiếc × 45.000 đồng = 4.500.000 đồng** với tổng tiền trong hộp thoại. Xác nhận đặt hàng, mở đơn vừa tạo và chỉ ra nhiệm vụ của xưởng.
3. Mở đơn mẫu **Bát gốm cho cửa hàng** của `RFQ-DEMO-03`. Đơn này đã ở trạng thái chờ nhận. Xác nhận đã nhận đủ hàng, tải lại trang và chỉ ra thời điểm nhận được lưu.

| Câu hỏi vấn đáp | Cách giải thích và chỉ mã nguồn |
|---|---|
| Làm sao biết đúng chủ RFQ? | Middleware đọc tài khoản từ phiên. API dùng ID tài khoản đó để truy vấn đồng thời theo `buyerId` và ID của RFQ. Nếu Buyer khác mở cùng đường dẫn, API trả 404. Xem `requireBuyer` trong [auth.js](backend/src/modules/auth/auth.js) và `ownedRfq` trong [buyer.repository.js](backend/src/modules/buyer/buyer.repository.js). |
| Hai tab cùng chấp nhận thì tạo mấy đơn? | Một đơn. `lockPlan` khóa dòng phương án bằng `FOR UPDATE`. Yêu cầu thứ hai chờ yêu cầu đầu hoàn tất, đọc trạng thái đã chấp nhận rồi trả lại đơn cũ với `alreadyProcessed: true`. Xem [buyer.repository.js](backend/src/modules/buyer/buyer.repository.js) và [orders.service.js](backend/src/modules/buyer/orders.service.js). |
| Nếu tạo đơn thành công nhưng ghi nhiệm vụ bị lỗi thì sao? | Việc đổi trạng thái, tạo đơn, tạo nhiệm vụ và chốt báo giá nằm trong cùng giao dịch. Lỗi khi ghi nhiệm vụ làm giao dịch rollback, nên Buyer vẫn có thể xử lý phương án đang chờ duyệt. Xem `acceptInTransaction` trong [orders.service.js](backend/src/modules/buyer/orders.service.js). |

## Kiểm thử

```bash
npm run lint
npm run format:check
npm run build

docker compose exec -T db createdb -U vcraft vcraft_test
export VCRAFT_TEST_DATABASE_URL=postgresql://vcraft:vcraft@127.0.0.1:5432/vcraft_test
DATABASE_URL="$VCRAFT_TEST_DATABASE_URL" npm run db:migrate
npm test
```

`npm test` cần database test riêng đã áp migration để chạy bộ kiểm thử tích hợp. Để xem bản build do Express phục vụ, đặt `APP_PUBLIC_URL=http://localhost:3000` trong `backend/.env`, rồi chạy `npm run build` và `npm start`. Dữ liệu PostgreSQL và thư mục ảnh từ `UPLOAD_DIR` cần được sao lưu cùng nhau nếu muốn chuyển demo sang máy khác.
