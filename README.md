# Kon Beauty Skincare: phần mềm quản lý spa

## Chạy lần đầu

1. Cài [Node.js](https://nodejs.org) bản LTS (cần từ 22.13 trở lên). Phần mềm không cần cài thêm gói nào khác.
2. Bấm đúp **Chay phan mem.bat**. Trình duyệt tự mở `http://localhost:3210`.
3. Tạo tài khoản chủ spa. Muốn xem thử trước thì đánh dấu "Nạp dữ liệu mẫu".
4. Vào **Giá và quy định**, mục Tài khoản đăng nhập, để tạo tài khoản cho lễ tân.

Đóng cửa sổ đen là tắt phần mềm. Dữ liệu vẫn được giữ.

## Hai người dùng trên hai máy

Trên máy chính, chạy **Chay cho nhieu may.bat** thay cho file kia. Cửa sổ đen hiện địa chỉ dạng `http://192.168.x.x:3210`, mở địa chỉ đó trên máy hoặc điện thoại thứ hai cùng Wi-Fi. Máy chính phải luôn bật.

Chỉ dùng Wi-Fi riêng của spa, không dùng Wi-Fi cho khách, vì kết nối trong mạng nội bộ chưa được mã hóa. Không mở cổng này ra internet.

## Trước khi dùng với khách thật

- Vào **Giá và quy định**, chọn "Xóa hết để bắt đầu thật" nếu đã nạp dữ liệu mẫu.
- Thêm nhân viên và phần trăm hoa hồng trong mục **Nhân viên**. Chưa có nhân viên thì chưa thanh toán dịch vụ được.
- Nhập địa chỉ, điện thoại và lời cảm ơn trong **Giá và quy định**, mục Thông tin trên phiếu thu.
- Tích điểm, quà nạp thẻ và giảm giá theo hạng đang để ở mức 0. Đặt mức của spa trong **Giá và quy định**.
- Kiểm tra số phút của từng dịch vụ. Menu không ghi thời lượng nên đang tạm để 60 phút.
- Nhập khách từ Excel chưa có. Cần file mẫu để làm.

## Nhận tiền

- Thẻ Kon trừ vào tổng như thẻ quà tặng. Dòng cuối của phiếu là "Còn phải thanh toán", về 0 đ khi đã trả đủ.
- Người khác dùng thẻ Kon của khách: bấm "Dùng thẻ Kon của người khác", chọn chủ thẻ và ghi chú ai dùng. Chủ spa sửa được ghi chú sau. Điểm và lượt đến tính cho người làm dịch vụ.
- Khách chuyển khoản: hóa đơn nằm ở trạng thái chờ cho tới khi bấm "Đã chuyển khoản" trên phiếu hoặc trong mục **Hóa đơn**. Trước lúc đó tiền chưa tính vào chốt ca và doanh thu, điểm chưa cộng, gói mới mua chưa dùng được. Nạp thẻ và đặt cọc bằng chuyển khoản cũng vậy.
- Trừ thẻ Kon phải nhập 4 số cuối điện thoại của chủ thẻ. Khách muốn chắc hơn thì đặt mã PIN trong hồ sơ khách, từ đó dùng PIN thay cho 4 số. Sai 5 lần thì thẻ khóa 15 phút. Khách quên PIN thì chủ spa đặt lại.
- Phần trả bằng thẻ Kon không tích điểm. Hoa hồng tính trên giá trước khi giảm.
- "Chia nhiều cách trả": nhập phần tiền mặt và quẹt thẻ, phần còn lại là chuyển khoản.
- Tiền cọc: bấm "Nhận cọc" trong hồ sơ khách hoặc trong lịch hẹn. Lúc thanh toán cọc tự trừ. Chỉ chủ spa hoàn hoặc giữ lại cọc.
- Hoàn tiền gói: chủ spa bấm "Hoàn tiền" cạnh gói trong hồ sơ khách. Phần mềm gợi ý số tiền theo số buổi chưa làm, chủ spa sửa được.

## Mã QR trên hóa đơn

Vào **Giá và quy định**, thẻ Thông tin spa, mục Mã QR trên hóa đơn: chọn ảnh, chọn hiện trên mọi hóa đơn hay chỉ hóa đơn đang chờ chuyển khoản, rồi bấm Lưu. Mã hiện trên phiếu thu, màn hình cho khách và ảnh gửi Zalo. Khi khách còn phải chuyển khoản, màn hình cho khách hiện mã thật to bên cạnh phiếu. Hãy quét thử bằng điện thoại sau khi đổi mã.

## Thống kê và Excel

Mục **Thống kê** tách chuyển khoản, tiền mặt, quẹt thẻ theo từng ngày hoặc từng tháng. Nút "Xuất Excel" tạo file theo mẫu sổ theo dõi khách: xem theo tháng thì có một trang, xem theo năm thì có trang doanh thu cả năm và 12 trang tháng. Quẹt thẻ được cộng vào cột CK. File có tên và số điện thoại khách nên cất giữ cẩn thận.

## Sao lưu

Phần mềm tự lưu một bản mỗi ngày vào `backend/data/sao-luu`, giữ 30 bản gần nhất. Các bản này nằm cùng ổ đĩa, nên cần thêm một bản ở ngoài: vào **Giá và quy định**, mục Sao lưu ra ngoài máy, chọn thư mục trên USB hoặc Google Drive. Phần mềm chép vào đó mỗi giờ khi đang chạy, giữ 30 ngày. Mục Giá và quy định hiện số bên cạnh khi chưa chọn nơi sao lưu, chép bị lỗi, hoặc chưa tạo mã khôi phục.

Quên mật khẩu chủ spa: ở trang đăng nhập bấm "Quên mật khẩu" và nhập mã khôi phục. Mã này phải tạo trước trong **Giá và quy định**, chỉ hiện một lần và chỉ dùng một lần.

Khôi phục: tắt phần mềm, cất các file `kon-beauty.db`, `kon-beauty.db-wal`, `kon-beauty.db-shm` trong `backend/data` sang chỗ khác, chép bản sao lưu vào đó và đổi tên thành `kon-beauty.db`.

## Cấu trúc

```
backend/
  src/server.js    đường dẫn /api, phục vụ giao diện
  src/actions.js   mọi thao tác thay đổi dữ liệu, kiểm tra và phân quyền
  src/rules.js     quy tắc tính tiền, điểm, hạng, gói, kho (trình duyệt dùng chung)
  src/db.js        các bảng SQLite, ghi theo giao dịch, sao lưu
  src/auth.js      tài khoản, mật khẩu, phiên đăng nhập
  src/seed.js      bảng giá theo menu và dữ liệu mẫu
  test/            kiểm thử, chạy: cd backend, npm test
  data/            cơ sở dữ liệu, tự tạo khi chạy, không đưa lên mạng
frontend/
  index.html, css/, fonts/, img/
  js/store.js      dữ liệu trên trình duyệt, gọi máy chủ
  js/slip.js       nội dung phiếu thu
  js/export.js     xuất Excel theo mẫu sổ theo dõi khách
  js/xlsx.js       ghi file .xlsx
  js/screen.js     cửa sổ chiếu phiếu cho khách trên màn hình thứ hai
  js/ui.js         hộp thoại, bảng, menu, thẻ chuyển phần
  js/icons.js      biểu tượng của menu
  js/views/        từng màn hình
```

Cấu hình bằng biến môi trường: `PORT` (3210), `HOST` (127.0.0.1), `DATA_DIR`, `ALLOWED_HOSTS`.
