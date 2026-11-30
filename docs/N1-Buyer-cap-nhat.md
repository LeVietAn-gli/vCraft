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
