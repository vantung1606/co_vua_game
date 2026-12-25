# PROGRESS.md — Nhật ký Tiến độ Dự án

## Phiên hiện tại — 2026-12-25 (Phase 0 ✅ → Phase 1 Verified cục bộ, chưa push)
- **Nhánh git:** `phase-1-p0-tests-ci` (tách từ `main` tại `fa07551`, **chưa push/deploy**).
- **Trạng thái Phase 0:** `Verified` ([AUDIT.md](AUDIT.md), [ROADMAP.md](ROADMAP.md)).
- **Trạng thái Phase 1:** `Tested` / `Verified` cục bộ (`npm test`: 18/18 pass; `npm run build`: pass; `npm audit --audit-level=high`: 0 vulnerabilities). Chưa push lên GitHub nên workflow CI chưa chạy trên GitHub Actions.
- **Đã hoàn tất ở Phase 1:**
  - `server/security.js` (mới): `generatePlayerToken`, `isValidPlayerToken`, `hashPlayerToken` (SHA-256 64 hex khớp cột `player_id VARCHAR(64)` — 0 thay đổi schema), `safeEqualString`, `makeSecureRoomCode`, `parseRequestUrl`, `parseAllowedOrigins`, `isOriginAllowed`, `resolveStaticPath`, sanitizers ẩn toàn bộ `*_player_id`/`player_id`, `createRateLimiter`, `setSecurityHeaders`.
  - `server/index.js`: Sửa `SEC-P0-01` (`GET //`, Host xấu, `%E0%A4%A` → `400`), `SEC-P0-02` (xác thực ghế bằng token bí mật + timing-safe + đóng socket cũ mã `4001`, ẩn sạch ID qua sanitizers), CORS/WS Origin allowlist, `maxPayload: 16384`, heartbeat ping/pong 30s, rate limit REST/WS, khóa overlap/lỗi `setInterval`, graceful shutdown `SIGTERM`/`SIGINT`, security headers, gia cố static path + bỏ `immutable` cho model chưa hash, chặn `err.message` thô ở HTTP `400`.
  - `server/db.js`: Sửa `REL-P0-03` (fail-fast khi `DATABASE_URL` lỗi trong `NODE_ENV=production` hoặc khi không bật cờ dev `ALLOW_JSON_FALLBACK=true`), `DB-P1-03` (lọc cột đồng nhất PG vs `local-json`), thêm `DATA_DIR` override cho test và hàm `close()`.
  - `src/online/onlineClient.js`: Đổi sang `playerToken` CSPRNG (`crypto.getRandomValues`), lưu/nhận `playerToken` từ server, bỏ gửi `playerId` trần.
  - `src/main.js`: Đổi render biên bản từ `innerHTML` sang `textContent` (`SEC-P3-02`).
  - Bộ test nền `node:test` (0 thư viện mới): `tests/rules.test.js` (9 test), `tests/security.test.js` (7 test), `tests/server.integration.test.js` (2 suite tích hợp gồm tái hiện P0-1/P0-2/P0-3/CORS/WS/traversal/reconnect/gameplay/maxPayload).
  - `.github/workflows/ci.yml` + cập nhật `package.json` (`test` script) + cập nhật `README.md`.
- **Chưa làm / Chờ chủ dự án duyệt:**
  - Chưa xóa `nginx.conf.template` (chờ xác nhận xóa file).
  - Chưa push nhánh `phase-1-p0-tests-ci`, chưa merge `main`, chưa deploy Railway.
  - Chưa sửa 3 file unstaged cũ (`public/favicon.svg`, `public/robots.txt`, `public/sitemap.xml`).
  - Các quyết định mở `[...]` trong `ROADMAP.md` Mục 5 vẫn cần chủ dự án chốt trước khi sang Phase 2–6.
- **Việc tiếp theo (Phase 2):**
  - Migration DB có version (`schema_migrations`), SQL transactions cho `recordMatchFinish`/`make_move`/`rematch`, `DATABASE_CA_CERT`/TLS `rejectUnauthorized: true` (kiểm tra tương thích Railway trước khi deploy), TTL/dọn `activeRooms`, tách dần `src/main.js`, sửa rò rỉ GPU (`chessBoard3D.js`, `glbLoader.js`, `steppeWorld.js`), `cancelAll()` cho `combatAnimator.js`, chuyển `public/models/references/` ra ngoài `public/`.
