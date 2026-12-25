# Báo cáo kiểm thử

Ngày 25/12/2026. Windows 11, Intel UHD Graphics, 8 GB RAM, Chrome. Mọi thử nghiệm chạy trên máy cục bộ; không đụng tới máy chủ hay dữ liệu thật.

| Hạng mục | Kết quả |
|---|---|
| `npm run build` | Đạt |
| `npm test` | 48/48 đạt |
| Tài khoản và giao dịch trên PostgreSQL thật | 13/13 đạt |
| Nâng cấp cơ sở dữ liệu từ migration 003 lên 004 | Đạt |
| `npm run test:e2e` (Chrome thật) | 13/13 đạt |
| `npm run validate:assets` | Đạt |
| `npm audit` | 0 lỗ hổng |
| `npm run loadtest` (cục bộ) | 1.551 yêu cầu/giây, p95 21 ms, 0 lỗi |

Ca kiểm tra bố cục từng trượt trong lượt chạy cả bộ vì đo khi bảng còn đang trượt vào màn hình. Ca này đã được sửa và đạt khi chạy lại riêng; 12 ca còn lại đạt ngay trong lượt chung.

## Đã kiểm tra những gì

- **Tài khoản:** đăng ký, báo lỗi từng ô, đăng nhập, đăng xuất, tải lại trang. Quên mật khẩu trả lời giống nhau với mọi email; mã đặt lại sai bị từ chối.
- **Mua hàng:** trừ tiền một lần, mười lệnh mua song song không vượt số dư, không đủ tiền, mua gói chỉ trả phần còn thiếu, quà mỗi ngày một lần.
- **Kho đồ:** trang bị, tải lại trang vẫn giữ, tháo; không dùng được đồ chưa sở hữu; tài khoản khác không bị ảnh hưởng.
- **3D:** mở mẫu của cả sáu nhóm; lỗi tải mô hình có nút thử lại; 59 ảnh sản phẩm khác nhau; không sân đấu hay cảnh quan nào che bàn cờ.
- **Ván đấu:** ăn quân, nhập thành, phong cấp, đi lại, gợi ý, máy trả lời kể cả sau khi mở menu, hai trình duyệt chơi chung một phòng.
- **Bố cục:** 12 trang ở sáu cỡ màn hình từ 320 đến 1920 px, không tràn ngang; dùng được bàn phím.

## Hiệu năng

| Chỉ số (1440×900) | Trước (`main`) | Sau |
|---|---|---|
| FPS ở menu, bộ Medieval Kingdom | 26 | 29–30 |
| FPS trong ván, bộ Medieval Kingdom | 26–28 | 25–27 |
| FPS trong ván, bộ Golden Empire | chưa có | 33 |

| Chỉ số khác | Kết quả |
|---|---|
| Mở game lần đầu, trình duyệt mới | khoảng 6 giây |
| Các lần tải lại | khoảng 3 giây |
| Lần đứng hình dài nhất khi mở | 1,5 giây (trước khi biên dịch shader ở nền: 2,6 giây) |
| Bộ nhớ sau vòng xem 3D thứ 2, 3, 4 | 377 geometry và 342 texture, không đổi |

FPS trên máy này vẫn thấp, như bản cũ. Bộ quân dựng bằng mã nhẹ hơn vì cần khoảng 270 lệnh vẽ mỗi khung hình, so với khoảng 620 của bộ Medieval Kingdom.

## Chưa kiểm tra

- Điện thoại thật, Safari, Firefox và máy có card đồ họa rời.
- Gửi email thật qua Resend; phần gọi dịch vụ được kiểm tra bằng máy chủ giả.
- Tải trên Railway.
- Trình đọc màn hình; mới kiểm tra nhãn, thứ tự Tab và phím Escape.

## Chạy lại

```bash
npm run build && npm test
npm run test:e2e
TEST_DATABASE_URL=postgres://… node --test tests/accounts.test.js   # cơ sở dữ liệu trống
```
