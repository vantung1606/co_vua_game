# PROGRESS.md — Nhật ký Tiến độ Dự án

## Phiên hiện tại — 2026-12-25 (Phase 1 đã push ✅ → Phase 2 Verified cục bộ, chưa push)
- **Nhánh `phase-1-p0-tests-ci`:** Đã push lên `origin/phase-1-p0-tests-ci` (`7574152`). Chưa merge `main`.
- **Nhánh hiện tại:** `phase-2-architecture-migrations` (tách từ `phase-1-p0-tests-ci`, **chưa push/deploy**).
- **Trạng thái Phase 2:** **`Tested` / `Verified` cục bộ** (`npm test`: 23/23 pass; `npm run build`: pass 4.58s; `npm audit --audit-level=high`: 0 vulnerabilities).
- **Đã hoàn tất ở Phase 2:**
  - Xóa file thừa `nginx.conf.template` (đã được chủ dự án duyệt).
  - Migration có version (`server/db/migrate.js`, `001_initial.sql`, `002_integrity_indexes.sql` với bảng `schema_migrations`, chạy từng file trong transaction `BEGIN`/`COMMIT`/`ROLLBACK`).
  - SQL Transactions thật trong `server/db.js`: `withTransaction()`, `recordMatchFinish()` (gộp `UPDATE rooms` + `INSERT match_history` + `UPDATE players`), `recordMoveAndUpdateRoom()`, `resetRoomForRematch()`.
  - Hardening TLS PG (`SEC-P1-01`): `resolvePgSslConfig()` mặc định `rejectUnauthorized: true`, hỗ trợ `DATABASE_CA_CERT`, opt-out rõ ràng `DATABASE_SSL_REJECT_UNAUTHORIZED=false` có cảnh báo.
  - Dọn `activeRooms` (`REL-P1-01`): `evictStaleRooms()` giải phóng phòng `finished`/`waiting` không còn socket sau TTL (`ROOM_FINISHED_TTL_MS` / `ROOM_WAITING_TTL_MS`) nhưng vẫn giữ dữ liệu trong DB; kiểm chứng qua integration test (`1 -> 0` và vẫn `GET /api/rooms/:code` `200`).
  - Hardening `Dockerfile` (`SEC-P2-03`): user non-root `node`, bỏ `|| npm install`, thêm `HEALTHCHECK` `/api/health`.
  - Tách module thuần từ `src/main.js` (-127 dòng): `src/core/formatters.js`, `src/ui/storage.js`, `src/ui/onlineView.js`.
  - Sửa rò rỉ GPU & vòng đời tài nguyên: pool marker/hint trong `chessBoard3D.js`, sửa double-dispose `setLastMove()`, thêm `dispose()` cho `chessBoard3D.js` / `steppeWorld.js` / `battleEffects.js` / `soundEngine.js`, dọn `accentMats` + `badge.material` + shadow planes trong `glbLoader.disposePiece()`, gom `brazierHaloTex` 1 lần thay vì 4 trong `steppeWorld.js`, thêm `combatAnimator.cancelAll()` + `gameEpoch` chặn async move cũ ghi đè bàn cờ mới.
  - Thêm `tests/phase2.test.js` (5 test mới → tổng 23 test).
- **Chưa làm / Cần lưu ý trước khi deploy Phase 2:**
  - Chưa chạy migration trên PostgreSQL thật (`chưa đo` trên PG thật; mới test qua transactional fake pool). Trước khi deploy prod, kiểm tra `room_moves` không có `(room_code, ply)` trùng và kiểm tra Railway PG TLS có cần `DATABASE_CA_CERT` hay không.
  - Chưa di chuyển `public/models/references/` ra ngoài `public/` và chưa gỡ `warriorFactory.js` fallback (chờ xác nhận).
  - Chưa tích hợp tách sâu HUD/modals/controller ra khỏi `src/main.js` (sẽ làm tiếp cùng Phase 3/5 khi thêm UI đăng nhập/shop/inventory).
  - 3 file unstaged sẵn có (`public/favicon.svg`, `public/robots.txt`, `public/sitemap.xml`) giữ nguyên ngoài commit.
- **Việc tiếp theo (Phase 3 — Tài khoản & Phiên đăng nhập):**
  - Chốt 7 quyết định mở `[...]` trong `ROADMAP.md` Mục 5 (đặc biệt: gộp tiến trình khách khi đăng ký, tên chính thức, ngôn ngữ, nguồn model phe #3).
  - Thiết kế migration `003_auth.sql` (`users`, `user_profiles`, `sessions`), hash mật khẩu `node:crypto.scrypt` (0 dep mới), cookie `HttpOnly; SameSite=Lax`, rate limit đăng nhập.
