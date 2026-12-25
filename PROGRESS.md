# PROGRESS.md — Nhật ký Tiến độ Dự án

## Trạng thái tổng thể — 2026-12-25 (Hoàn tất code MVP Phase 0 → 8 trên cục bộ)
- **`origin/phase-1-p0-tests-ci`** (`7574152`): Đã push lên GitHub (chưa merge `main`).
- **`phase-2-architecture-migrations`** (`cc65e84`): Cục bộ (đã xóa `nginx.conf.template`, migration + SQL transactions + eviction + GPU leak fixes).
- **`phase-3-to-8-mvp`**: Cục bộ, **chưa push/deploy**, chứa trọn bộ MVP Phase 3 → 8.

## Mặc định đã chọn (có thể đổi sau)
- **Thương hiệu:** `Chessorax — Cờ Vua Thảo Nguyên 3D` (giữ domain `chessorax.online` & SEO).
- **Ngôn ngữ:** Tiếng Việt.
- **Tiền tệ:** Chỉ kiếm bằng chơi game (`WIN +30`, `DRAW +15`, `LOSS +10`, khởi đầu `+150 xu`), 100% vật phẩm trang trí.
- **Khách:** Chơi tự do không cần đăng nhập; khi đăng ký mới tự **gộp** tiến trình khách hiện có nếu truyền `guestPlayerToken`.
- **Thư viện mới:** `0` (dùng hoàn toàn `node:crypto.scrypt`, `node:zlib`, `node:test`, Web Worker native).

## Kết quả triển khai Phase 3 → 8
- **Phase 3 (Tài khoản & Phiên):** Migration `003_auth_economy_inventory.sql`, `server/modules/auth.js` (`scrypt`, cookie `HttpOnly; SameSite=Lax`, `Secure` ở prod, revoke session, gộp khách), API `/api/v1/auth/register`, `login`, `logout`, `/api/v1/users/me`, rate limit đăng nhập.
- **Phase 4 (Online ổn định):** Auto-reconnect exponential backoff (`OnlineClient`), `expectedPly` idempotency, luật bỏ trận `ABANDON` (`90s` kể cả ván `∞`), `find_random` fallback đọc phòng công khai trong DB, thưởng xu server-authoritative theo `match_history.id`.
- **Phase 5 (Ví, Shop, Inventory & Trang bị):** `server/modules/economy.js`, transaction `FOR UPDATE` chống race condition/âm ví, kiểm tra giá từ DB, `Idempotency-Key`, API `/api/v1/catalog`, `/api/v1/wallet`, `/api/v1/shop/purchases`, `/api/v1/inventory`, `/api/v1/inventory/equip`, UI modal `#shop-modal` (Tài khoản / Cửa hàng / Kho đồ).
- **Phase 6 (2 bàn cờ, Asset Pipeline & Gzip):** Bàn cờ 3D thứ 2 thật (`board_obsidian_dunes` — **Hoàng Sa Đêm Trăng** chuyển trực tiếp không reload); nén HTTP `gzip` + `Vary: Accept-Encoding` cho static/JS/CSS/GLB; `public/models/manifest.json` + `scripts/validate_assets.mjs`. **Phe thứ 3 (`army_elven_kingdom`) để đúng trạng thái `pending_assets` / `is_active = FALSE` vì chưa có file 3D CC0/bản quyền thật — không dùng placeholder giả.**
- **Phase 7 (Mobile & Hiệu suất):** Web Worker AI (`src/chess/ai.worker.js`, bundle riêng `39.79 kB`), `webglcontextlost`/`webglcontextrestored`, `orientationchange` căn lại camera, bỏ `user-scalable=no`, thêm `:focus-visible` & `prefers-reduced-motion`.
- **Phase 8 (Logging, Load Test & Backup):** `server/logger.js` (JSON + che secret), `scripts/load_test.mjs`, [DEPLOYMENT.md](DEPLOYMENT.md) (quy trình `pg_dump`/`pg_restore` & rollback), cập nhật `.github/workflows/ci.yml` thêm `validate:assets`.

## Bằng chứng kiểm chứng thực tế (2026-12-25)
- `npm run validate:assets`: OK — `11 unique verified GLBs, 36.91 MB` (`army_elven_kingdom` flagged `[PENDING]`).
- `npm run build`: pass (`5.35s`), `index-DOlY9eeA.js` `871.47 kB` (gzip `235.24 kB`), `ai.worker-DU7BP70U.js` `39.79 kB`, `index-pRP77mqi.css` `21.10 kB` (gzip `5.14 kB`).
- `npm test`: **25/25 pass, 0 fail** (`3.14s`).
- `npm run loadtest` (local `local-json`, 120 req @ 20 concurrency): **`1,735.8 req/s`**, avg `10.84 ms`, p95 `21.35 ms`, p99 `22.41 ms`, lỗi `0%`; WS create room `10/10` trong `43.7 ms` (p95 `39.43 ms`).
- `npm audit --audit-level=high`: **0 vulnerabilities**.

## Hạng mục CHƯA thể tự hoàn tất (phụ thuộc ngoài repo / thiết bị thật)
1. **Asset 3D phe thứ 3 (`army_elven_kingdom`)**: Cần cung cấp file `.glb` có bản quyền/CC0 thật rồi chạy `npm run validate:assets` và bật `is_active = TRUE`.
2. **Đo trên thiết bị thật & PostgreSQL production**: FPS/VRAM/draw calls/4G load time trên Android/iPhone thật, chạy `001`→`003` trên Postgres thật (sau khi `pg_dump` backup và kiểm tra trùng `(room_code, ply)`), diễn tập `pg_restore` trên staging.
3. **Tối ưu tải đầu xuống `≤ 10 MB`**: Hiện 11 GLB KayKit/Quaternius = `36.91 MB` chưa nén Draco/Meshopt + chưa lazy-load từng phe (đã bật HTTP gzip trên Node).
4. **Push / Merge / Deploy**: Chưa push `phase-2-architecture-migrations` và `phase-3-to-8-mvp`, chưa merge `main`, chưa deploy Railway.
