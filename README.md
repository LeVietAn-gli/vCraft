# vCraft

vCraft là nền tảng triển lãm số và kết nối mua sỉ cho làng gốm Bát Tràng. Khách có thể khám phá sản phẩm, tìm xưởng trên bản đồ và quét QR để xem nhật ký sản xuất. Người mua có thể gửi yêu cầu báo giá, duyệt phương án đặt hàng và theo dõi tiến độ đến khi nhận hàng.

## Chức năng

| Vai trò | Chức năng |
| --- | --- |
| **Khách** | Khám phá và lọc sản phẩm, xem hồ sơ xưởng, tìm xưởng đón khách trên bản đồ, đọc tin cộng đồng và truy xuất lô sản xuất. |
| **Buyer** | Quản lý RFQ và ảnh mẫu, so sánh báo giá, theo dõi lịch sử phương án, xem tiến độ sản xuất và bàn giao, in phiếu và xác nhận nhận hàng. |
| **Artisan** | Đăng ký xưởng để chờ duyệt, quản lý sản phẩm và ảnh, lập nhật ký sản xuất theo lô, tạo QR, gửi báo giá và bàn giao nhiệm vụ sản xuất. |
| **Admin** | Duyệt hoặc từ chối hồ sơ xưởng, lập và gửi phương án chia đơn, theo dõi đơn toàn làng và quản lý tin cộng đồng. |

### Quy trình đặt hàng

1. Buyer tạo và gửi yêu cầu báo giá. Hệ thống mời các xưởng phù hợp.
2. Artisan xem lời mời và gửi báo giá.
3. Admin lập phương án phân bổ số lượng cho một hoặc nhiều xưởng rồi gửi cho Buyer.
4. Khi Buyer chấp nhận, hệ thống tạo đơn hàng và giao nhiệm vụ cho từng xưởng. Nếu Buyer từ chối, Admin có thể lập phương án mới.
5. Các xưởng cập nhật tiến độ và bàn giao. Buyer xác nhận đã nhận hàng để hoàn tất đơn.

## Công nghệ

- **Frontend** · React, Vite, Leaflet, OpenStreetMap
- **Backend** · Node.js, Express, Prisma
- **Cơ sở dữ liệu** · PostgreSQL
- **Xác thực** · Phiên lưu trong PostgreSQL, cookie HttpOnly và mật khẩu băm bằng bcrypt

## Chạy trên máy cá nhân

Cần **Node.js 24 LTS**, npm và Docker Compose. Chạy các lệnh từ thư mục gốc của dự án. Trên Windows, có thể dùng WSL.

```bash
npm ci
cp backend/.env.example backend/.env
```

Trong `backend/.env`, cấu hình `SESSION_SECRET` để sử dụng đăng ký và đăng nhập. Secret cần dài ít nhất 32 ký tự. Có thể tạo bằng lệnh sau:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Nếu muốn nạp dữ liệu trình diễn, đặt thêm `VCRAFT_DEMO_PASSWORD` với mật khẩu dài từ 12 đến 128 ký tự. Với cấu hình mặc định, ứng dụng dùng PostgreSQL trên cổng `5432`. Nếu cổng đã được sử dụng, đổi cổng host trong Docker Compose và cập nhật `DATABASE_URL`.

```bash
docker compose up -d --wait db
npm run db:generate
npm run db:migrate
```

Để có sẵn sản phẩm, xưởng, lô sản xuất và tài khoản mẫu, chạy `npm run seed` trên database dùng cho trình diễn. Sau đó khởi động ứng dụng:

```bash
npm run dev
```

Mở [http://localhost:5173](http://localhost:5173). Dùng **Đăng ký** để tạo tài khoản Buyer hoặc Artisan. Hồ sơ của Artisan mới đăng ký cần được Admin duyệt trước khi xuất hiện công khai.

## Trình diễn với dữ liệu mẫu

Các tài khoản dưới đây dùng mật khẩu đã đặt trong `VCRAFT_DEMO_PASSWORD` khi nạp dữ liệu vào database mới.

| Vai trò | Tài khoản |
| --- | --- |
| Buyer | `buyer1@vcraft.local`, `buyer2@vcraft.local`, `buyer3@vcraft.local` |
| Artisan đã duyệt | `xuong1@vcraft.local` |
| Artisan chờ duyệt | `cho-duyet1@vcraft.local` |
| Admin | `admin@vcraft.local` |

Dùng các cửa sổ trình duyệt riêng để thao tác đồng thời với nhiều vai trò.

| Tình huống | Cách mở |
| --- | --- |
| Xem xưởng công khai | Vào `/xuong/men-lam`. |
| Kiểm tra trạng thái chờ duyệt | Đăng nhập bằng `cho-duyet1@vcraft.local`, sau đó dùng tài khoản Admin để xem hồ sơ chờ duyệt. |
| Trình diễn phương án chia cho hai xưởng | Buyer 1 mở `RFQ-DEMO-06` trong `/buyer/rfq`. Men Lam nhận 60 chiếc và Men Ngọc nhận 40 chiếc. |
| Trình diễn xác nhận nhận hàng | Buyer 1 mở đơn của `RFQ-DEMO-03` trong `/buyer/don-hang`. |
| Theo dõi đơn toàn làng | Admin mở `/admin/don-hang` và tìm `RFQ-DEMO-07` để xem đơn có nhiệm vụ trễ hạn. |
| Truy xuất lô sản xuất | Mở `/truy-xuat/BT-DEMO-01` hoặc `/truy-xuat/BT-DEMO-02`. |

Các thao tác duyệt phương án và xác nhận nhận hàng lưu kết quả vào database. Nếu cần diễn lại đầy đủ từ đầu, dùng một database trình diễn mới rồi nạp dữ liệu mẫu.

### Quét QR bằng điện thoại

Để điện thoại mở được trang truy xuất, kết nối điện thoại và máy chạy vCraft vào cùng mạng Wi-Fi. Trong `backend/.env`, đặt:

```dotenv
HOST=0.0.0.0
APP_PUBLIC_URL=http://192.168.1.10:3000
```

Thay `192.168.1.10` bằng IP LAN của máy chạy ứng dụng. Sau đó chạy:

```bash
npm run build
npm start
```

Mở địa chỉ `APP_PUBLIC_URL` trên điện thoại để kiểm tra kết nối. Sau khi đổi địa chỉ, mở lại trang QR của lô và tải mã mới để quét.

### Demo và vấn đáp Buyer (N1-T6-07)

Chuẩn bị tài khoản `buyer1@vcraft.local` và một bộ seed mà `RFQ-DEMO-02` còn chờ duyệt. Thao tác chấp nhận và xác nhận nhận hàng sẽ lưu quyết định. Khi tập nhiều lần trên cùng dữ liệu, có thể mở hộp thoại rồi đóng trước bước xác nhận.

1. Mở một sản phẩm từ **Khám phá**, chọn **Yêu cầu báo giá**, chỉ ra sản phẩm tham khảo và liên hệ được tự điền. Nhập số lượng, chọn hạn báo giá trước ngày cần hàng, lưu nháp rồi gửi. Mở chi tiết và chỉ ra các xưởng được mời.
2. Chuyển sang yêu cầu mẫu **RFQ-DEMO-02 · Chén trà Thủy Vân cho buổi gặp đối tác** để trình diễn giai đoạn đã có báo giá. Đối chiếu **100 chiếc × 45.000 đồng = 4.500.000 đồng** với tổng tiền trong hộp thoại. Xác nhận đặt hàng, mở đơn vừa tạo và chỉ ra nhiệm vụ của xưởng.
3. Mở đơn mẫu **Bát cơm cho cửa hàng Bếp Mộc** của `RFQ-DEMO-03`. Đơn này đã ở trạng thái chờ nhận. Xác nhận đã nhận đủ hàng, tải lại trang và chỉ ra thời điểm nhận được lưu.

| Câu hỏi vấn đáp | Cách giải thích và chỉ mã nguồn |
|---|---|
| Làm sao biết đúng chủ RFQ? | Middleware đọc tài khoản từ phiên. API dùng ID tài khoản đó để truy vấn đồng thời theo `buyerId` và ID của RFQ. Nếu Buyer khác mở cùng đường dẫn, API trả 404. Xem `requireBuyer` trong [auth.js](backend/src/modules/auth/auth.js) và `ownedRfq` trong [buyer.repository.js](backend/src/modules/buyer/buyer.repository.js). |
| Hai tab cùng chấp nhận thì tạo mấy đơn? | Một đơn. `lockPlan` khóa dòng RFQ bằng `FOR UPDATE OF r`. Yêu cầu thứ hai chờ yêu cầu đầu hoàn tất rồi trả lại đơn đã tạo. Xem [buyer.repository.js](backend/src/modules/buyer/buyer.repository.js) và [orders.service.js](backend/src/modules/buyer/orders.service.js). |
| Nếu tạo đơn thành công nhưng ghi nhiệm vụ bị lỗi thì sao? | Việc đổi trạng thái, tạo đơn, tạo nhiệm vụ và chốt báo giá nằm trong cùng giao dịch. Lỗi khi ghi nhiệm vụ làm giao dịch rollback, nên Buyer vẫn có thể xử lý phương án đang chờ duyệt. Xem `acceptInTransaction` trong [orders.service.js](backend/src/modules/buyer/orders.service.js). |

## Kiểm thử

Chạy từ thư mục gốc. Ví dụ PowerShell dưới đây dùng database kiểm thử mới cho mỗi lượt và khôi phục hai biến môi trường khi kết thúc.

```powershell
npm run db:generate
npm run lint
npm run build
docker compose up -d --wait db
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL chưa sẵn sàng' }

$testDb = 'vcraft_test_' + [guid]::NewGuid().ToString('N').Substring(0, 8)
docker compose exec -T db createdb -U vcraft $testDb
if ($LASTEXITCODE -ne 0) { throw 'Không tạo được database kiểm thử' }

$previousDatabaseUrl = $env:DATABASE_URL
$previousTestUrl = $env:VCRAFT_TEST_DATABASE_URL
try {
    $env:VCRAFT_TEST_DATABASE_URL = "postgresql://vcraft:vcraft@127.0.0.1:5432/$testDb"
    $env:DATABASE_URL = $env:VCRAFT_TEST_DATABASE_URL
    npm run db:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Migration kiểm thử thất bại' }
    npm test
    if ($LASTEXITCODE -ne 0) { throw 'Bộ kiểm thử thất bại' }
    node --test backend/test/buyer.test.js
    if ($LASTEXITCODE -ne 0) { throw 'Kiểm thử Buyer thất bại' }
} finally {
    $env:DATABASE_URL = $previousDatabaseUrl
    $env:VCRAFT_TEST_DATABASE_URL = $previousTestUrl
}
```

URL trên dùng thông số mặc định trong Compose. Nếu đổi cổng, cập nhật URL tương ứng. Các ca tích hợp sẽ bị bỏ qua nếu chạy `npm test` mà thiếu `VCRAFT_TEST_DATABASE_URL`. Test tự tạo dữ liệu riêng và không cần seed.

[Báo cáo nghiệm thu Buyer](docs/BUYER_FINAL_REPORT.md) ghi kết quả kiểm thử, luồng demo ba vai trò và các mục còn chờ.

## Tài liệu và nguồn dữ liệu

- [Tài liệu kỹ thuật của nhóm](docs/README.md)
- [Đặc tả yêu cầu](docs/01-requirements.md)
- [Luồng báo giá và điều phối đơn](docs/04-quotation_flow.md)

Tên xưởng, tọa độ và đơn hàng trong bộ seed là dữ liệu minh họa. Ảnh nghề gốm trong `frontend/public/images/` được tạo bằng OpenAI ImageGen. Bản đồ sử dụng dữ liệu OpenStreetMap và hiển thị nguồn ngay trên giao diện.
