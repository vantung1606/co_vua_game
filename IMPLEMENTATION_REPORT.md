# Báo cáo triển khai

Nhánh `feat/cosmetics-shop-redesign`, tách từ `main` (`1024958`), ngày 25/12/2026. Chưa commit, chưa deploy.

## Người chơi nhận được gì

- **Màn hình khởi động** báo đúng việc đang làm: nối máy chủ, kiểm tra phiên, tải quân cờ, dựng cảnh. Mất mạng vẫn chơi được với máy hoặc hai người trên một thiết bị.
- **Menu chính** với bàn cờ 3D thật phía sau và 11 phông nền để đổi.
- **Tài khoản** có email, quên mật khẩu, hồ sơ với cấp, hạng và thống kê.
- **Mười bộ quân** mở sẵn; nhân vật đồng hành đứng cạnh bàn trong ván đấu.
- **Cửa hàng 59 vật phẩm**: 10 nhân vật, 10 bộ quân, 12 bàn cờ, 11 sân đấu, 11 cảnh quan, 5 gói. Món nào cũng xem được bằng 3D và có ảnh riêng.
- **Kho đồ** có lọc, tìm kiếm, sắp xếp, trang bị và tháo; đồng bộ theo tài khoản.
- **Vàng, Ngọc, quà mỗi ngày** và lịch sử giao dịch có lọc, phân trang.

## Lỗi cũ đã sửa

| Lỗi | Kết quả |
|---|---|
| Máy không đi nếu menu mở đúng lượt của nó | Máy đi tiếp ngay khi đóng menu |
| Mỗi quân cờ bị bỏ để lại texture trên GPU | Số texture không tăng sau nhiều vòng xem 3D |
| Trang đứng hình hai lần, mỗi lần khoảng 2,5 giây khi mở | Shader biên dịch ở nền |
| Máy chủ nén lại mô hình cho từng lượt tải | Nén một lần rồi giữ trong bộ nhớ (tối đa 64 MB) |
| Bán `effect_royal_glow` không có tác dụng | Ngừng bán, tự hoàn tiền khi chạy migration |

## File chính

| Phần | File |
|---|---|
| Trang và điều hướng | `src/app/` (menu, cửa hàng, kho đồ, tài khoản, hồ sơ, khung xem 3D) |
| Giao diện | `src/styles/`, thay cho `src/styles.css` |
| Trang bị vào ván đấu | `src/game/wardrobe.js` |
| Mô hình 3D | `src/scene/cosmetics/`, `src/scene/showroom.js`, `src/scene/warmUp.js` |
| Máy chủ | `server/routes`, `server/services`, `server/repositories`, `server/modules/catalog.js`, `server/staticFiles.js` |
| Dữ liệu | `server/db/migrations/004_cosmetics_accounts.sql` |
| Đã thay thế | `src/ui/accountShop.js` và `src/styles.css` |

API, bảng dữ liệu, danh sách vật phẩm và kết quả kiểm thử nằm trong các tài liệu riêng: [API](API_DOCUMENTATION.md), [cơ sở dữ liệu](DATABASE_DOCUMENTATION.md), [vật phẩm](ASSET_CATALOG.md), [kiểm thử](TEST_REPORT.md).

## Cần làm trước khi deploy

1. **Sao lưu PostgreSQL.** Migration 004 chạy tự động khi máy chủ khởi động.
2. **Cấu hình email**: `RESEND_API_KEY`, `MAIL_FROM`. Thiếu hai biến này thì Quên mật khẩu không gửi được thư.
3. **Đọc lại trang Điều khoản** (`/terms`). Nội dung hiện tại chưa qua người có chuyên môn pháp lý.

## Chưa hoàn thiện

- **Chưa thử trên điện thoại và máy tính thật khác.** Mọi số đo lấy từ một máy Intel UHD.
- **Giới hạn theo IP có thể bị né** bằng cách giả `X-Forwarded-For`. Đăng nhập đã có thêm giới hạn theo tài khoản; đăng ký và quên mật khẩu thì chưa.
- **Bảng màu cho người mù màu** chỉ đổi bộ Medieval Kingdom và dấu trên bàn cờ, chưa đổi chín bộ mới.
- **Màn hình dọc** không thấy nhân vật đồng hành vì bàn cờ chiếm hết chiều ngang.
- **Không có cổng nạp tiền.** Vàng và Ngọc chỉ kiếm được trong game.
- **`src/main.js` còn hơn 2.100 dòng**, chưa tách vì dễ ảnh hưởng ván đấu.
- Kiểm thử trình duyệt chưa chạy trong CI vì cần GPU để ổn định.
