# DEPLOYMENT.md — Vận hành, Backup & Khôi phục

## 1. Môi trường & Biến môi trường bắt buộc
| Biến | Production | Ghi chú |
|---|---|---|
| `NODE_ENV` | `production` | Bắt buộc fail-fast khi PG lỗi & gắn cờ `Secure` cho cookie phiên |
| `PORT` | Railway tự truyền (mặc định `80`) | Lắng nghe `0.0.0.0:$PORT` |
| `DATABASE_URL` | Tham chiếu từ dịch vụ Railway PostgreSQL | Không commit vào git, không log |
| `DATABASE_CA_CERT` | PEM CA nếu provider yêu cầu | Mặc định TLS dùng `rejectUnauthorized: true` |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | Chỉ đặt `false` tạm thời nếu self-signed | Emit cảnh báo mỗi lần khởi động |
| `ALLOWED_ORIGINS` | `https://chessorax.online,https://www.chessorax.online` | Same-origin luôn được phép |
| `ROOM_FINISHED_TTL_MS` / `ROOM_WAITING_TTL_MS` | Mặc định `300000` / `900000` | Dọn `activeRooms` trong RAM |
| `RESEND_API_KEY`, `MAIL_FROM` | Bắt buộc nếu muốn dùng Quên mật khẩu | Tên miền gửi phải được xác minh ở Resend; không commit vào git |
| `PUBLIC_BASE_URL` | `https://chessorax.online` | Gốc của liên kết đặt lại mật khẩu |
| `ABANDON_GRACE_MS` | Mặc định `90000` (90s) | Tự xử thua bỏ trận khi ngắt kết nối (kể cả ván `∞`) |

## 2. Backup & Diễn tập Khôi phục (PostgreSQL)
> Không coi việc "có file backup" là đủ — cần thử khôi phục định kỳ trên DB staging/local!

```bash
# Backup định dạng custom (nén + hỗ trợ pg_restore linh hoạt)
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > backup_YYYYMMDD.dump

# Kiểm thử khôi phục sang DB staging/local TRỐNG (tuyệt đối KHÔNG chạy đè production!)
pg_restore --clean --if-exists --no-owner --no-acl -d "$STAGING_DATABASE_URL" backup_YYYYMMDD.dump
```
Kiểm tra sau restore:
1. Số dòng `users`, `match_history`, `player_wallets`, `wallet_transactions` khớp nguồn.
2. Tổng `SUM(amount)` trong `wallet_transactions` bằng `SUM(balance)` trừ số dư khởi tạo.
3. Khởi động app trỏ vào `STAGING_DATABASE_URL`, kiểm tra `GET /api/health` trả `{"ok":true,"db":"postgres"}`.

## 3. Giám sát & Cảnh báo
- **Health check:** `GET /api/health` (`Dockerfile` kiểm tra mỗi 30s).
- **Log cấu trúc JSON:** `server/logger.js` tự che (`[REDACTED]`) các trường `password`, `token`, `secret`, `authorization`, `cookie`, `hash`, `database_url`.
- **Chỉ số cần theo dõi trên Railway / Cloudflare:** CPU, RAM, uptime, tỷ lệ lỗi HTTP 5xx, lỗi `PostgreSQL initialization failed`, số `roomsActive` và `matchmakingWaiting`.

## 4. Quy trình Rollback
1. Trước khi deploy thay đổi schema: luôn chạy backup `pg_dump`.
2. Toàn bộ migration trong `server/db/migrations/` mang tính **bổ sung (`additive`)** và ghi nhận trong `schema_migrations`, nên bản code cũ vẫn tương thích nếu cần rollback container trên Railway.
3. `004_cosmetics_accounts.sql` hoàn tiền `effect_royal_glow`, bỏ ô trang bị cũ và tặng 5 Ngọc cho tài khoản cũ (chi tiết trong [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md)). Hãy sao lưu trước khi deploy.
4. Kiểm tra trước khi áp `002_integrity_indexes.sql` trên DB có dữ liệu cũ:
   ```sql
   SELECT room_code, ply, COUNT(*) FROM room_moves GROUP BY 1, 2 HAVING COUNT(*) > 1;
   ```
