# Cơ sở dữ liệu

PostgreSQL. Migration trong `server/db/migrations/` chạy theo thứ tự khi máy chủ khởi động và được ghi vào `schema_migrations`. Khi phát triển mà không đặt `DATABASE_URL`, dữ liệu nằm trong file JSON với cùng quy tắc nghiệp vụ.

## Bảng dùng cho tài khoản và vật phẩm

| Bảng | Vai trò | Ràng buộc chính |
|---|---|---|
| `users` | Tài khoản, thống kê | `username` và `LOWER(email)` là duy nhất; mật khẩu băm `scrypt` |
| `user_sessions` | Phiên đăng nhập | Chỉ lưu mã băm; hạn 30 ngày nếu ghi nhớ, 24 giờ nếu không |
| `password_reset_tokens` | Đặt lại mật khẩu | Chỉ lưu mã băm, hạn 30 phút, dùng một lần |
| `player_wallets` | `balance` là Vàng, `gem_balance` là Ngọc | Không bao giờ âm |
| `wallet_transactions` | Sổ giao dịch, chỉ thêm | `(user_id, idempotency_key)` là duy nhất; lưu số dư sau giao dịch |
| `catalog_items` | Danh mục và giá | Sinh từ `server/modules/catalog.js` |
| `inventory_items` | Đồ đang sở hữu | Mỗi món một lần cho mỗi tài khoản |
| `equipped_items` | Đồ đang trang bị | Mỗi ô một món |

Bảng ván đấu (`players`, `rooms`, `room_moves`, `match_history`) không đổi.

## Migration 004

`004_cosmetics_accounts.sql` chỉ thêm cột và bảng, **không xóa tài khoản hay số dư**. Migration này thay đổi dữ liệu ở ba chỗ:

1. **Hoàn tiền `effect_royal_glow`** cho người đã mua, vì vật phẩm này chưa từng có tác dụng, rồi ngừng bán.
2. **Bỏ các ô trang bị cũ** `army_white`, `army_black`, `effect`. Hai quân đoàn cũ gộp thành bộ Medieval Kingdom, miễn phí cho mọi người.
3. **Tặng 5 Ngọc** cho mọi tài khoản cũ, bằng quà của tài khoản mới.

Tài khoản cũ chưa có email. Người chơi thêm trong trang Hồ sơ; trước đó họ không dùng được chức năng quên mật khẩu.

## Mua hàng

Một giao dịch duy nhất: khóa ví → kiểm tra khóa chống trùng → đọc giá trong danh mục → kiểm tra sở hữu và số dư → trừ tiền → ghi sổ → cấp vật phẩm. Có lỗi ở bất kỳ bước nào thì hủy toàn bộ.

## Sửa danh mục

Sửa `server/modules/catalog.js`, sinh lại phần dữ liệu bằng `node tools/catalog_sql.mjs`, đưa vào một migration **mới**. `tests/catalog.test.js` báo lỗi nếu danh mục và SQL lệch nhau. Không sửa migration đã chạy trên máy chủ thật.
