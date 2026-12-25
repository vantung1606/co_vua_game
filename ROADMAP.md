# ROADMAP.md — Lộ trình MVP Thực tế (Ưu tiên theo Mục 0A)

> **Nguyên tắc ưu tiên:** Tài liệu này tuân thủ nghiêm ngặt thứ tự trong **Mục 0A** (`0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8`), thay thế thứ tự 12 phase mở rộng ở Mục 20.  
> **Tiền tệ & Vật phẩm:** Chỉ kiếm bằng chơi game (**KHÔNG** nạp tiền thật); 100% vật phẩm chỉ mang tính trang trí, **không** ảnh hưởng luật cờ.  
> **Nguyên tắc làm việc:** Test và bảo mật làm ngay trong từng phase; mỗi phiên chỉ làm 1 task nhỏ; hỏi chủ dự án trước khi thêm thư viện, đổi schema DB, xóa file, push hoặc deploy.

---

## 1. Phạm vi MVP vs Hoãn lại (Ngoài MVP)

| Nhóm | Trong MVP (LÀM) | Hoãn sau MVP (CHƯA LÀM) |
|---|---|---|
| Nền tảng & Chất lượng | Sửa 3 lỗi P0, test nền, lint/CI, tách dần `main.js`, migration có version | Viết lại framework (React/TypeScript toàn bộ), microservices |
| Tài khoản & Online | Tài khoản (khách vẫn chơi được không cần đăng nhập), phiên đăng nhập an toàn, reconnect, luật bỏ trận | OAuth nhiều nền tảng, hệ thống bạn bè/chat phức tạp |
| Kinh tế & Sưu tập | Ví tiền ảo kiếm qua chơi cờ, 1 shop nhỏ, inventory, trang bị phe/bàn cờ (server-authoritative) | Nạp tiền thật, khuyến mãi/voucher, đấu giá |
| Nội dung 3D | 2 phe hiện có (`Anh Hùng` / `Quân Xương` CC0) + **1 phe thứ 3**; **2 bàn cờ**; pipeline kiểm tra asset | 5 phe còn lại, Admin Panel, achievements, notifications, profile đồ họa `ULTRA` |
| Vận hành | Load test cục bộ/staging, structured logging, health check sâu, backup/restore thử nghiệm, nghiệm thu mobile thật | Kubernetes, multi-region, Redis cluster |

---

## 2. Kiến trúc Mục tiêu (Modular Monolith — Giữ JS hiện tại)

Giữ nguyên stack gọn nhẹ (**Vite + Three.js + `chess.js` + Node `http`/`ws` + PostgreSQL**) để tiết kiệm thời gian cho team 1 người + AI; chuyển dần module có JSDoc/type-check nếu chủ dự án chọn phương án nâng cấp dần.

```text
steppe_chess/
  server/
    index.js                 # Bootstrap HTTP/WS, security headers, graceful shutdown
    config.js                # Đọc env fail-fast (DATABASE_URL, ALLOWED_ORIGINS, PORT)
    db/
      pool.js                # Pool PG (TLS chuẩn) + transaction helper
      migrations/            # 001_initial.sql, 002_auth_wallet_shop.sql, ...
      migrate.js             # Runner migration có version (bảng schema_migrations)
    modules/
      auth/                  # Guest token, register/login, session revoke (scrypt/argon2)
      rooms/                 # Match state, WS room lifecycle, TTL cleanup, abandon
      matches/               # Transaction kết thúc trận, lịch sử, xếp hạng
      economy/               # Wallet ledger, shop catalog, atomic idempotent purchase
      inventory/             # Sở hữu & trang bị (phe, bàn cờ)
    ws/                      # Origin check, rate limit, heartbeat, seq validation
  src/
    main.js                  # Thin bootstrap wiring
    core/                    # GameController, state store, event bus
    chess/                   # rules.js, ai.js (+ ai.worker.js ở Phase 7)
    online/                  # onlineClient.js (auto-reconnect, backoff, seq)
    scene/                   # board, world/biomes (2 bàn), glbLoader, vfx, animator
    ui/                      # Các view/modal tách nhỏ (menu, hud, online, shop, inventory)
    audio/                   # soundEngine.js (có dispose & tách âm lượng)
  tests/                     # Unit, API, WS integration, security regression
  assets/ / public/models/   # Đưa references/ ra ngoài public/, manifest metadata cho asset
```

---

## 3. Lộ trình 8 Phase Thực tế

### Phase 0 — Khảo sát toàn diện (Hiện tại)
- **Đầu ra:** [AUDIT.md](AUDIT.md), [ROADMAP.md](ROADMAP.md).
- **Trạng thái:** **Implemented / Verified (khảo sát xong, chờ duyệt Phase 1)**.
- **Tiếp theo:** Chủ dự án chốt các quyết định `[...]` ở Mục 5 và phê duyệt bắt đầu Phase 1.

---

### Phase 1 — Sửa P0 + Test nền + CI
- **Mục tiêu:** Đóng toàn bộ lỗ hổng P0, dựng lưới an toàn test tự động và CI trước khi refactor.
- **Trạng thái hiện tại (2026-12-25):** **`Tested` / `Verified` cục bộ trên nhánh `phase-1-p0-tests-ci`** (chưa push lên GitHub, CI chưa chạy trên remote, chưa xóa `nginx.conf.template` chờ xác nhận).
  - `npm test`: **18/18 pass** (luật cờ, bảo mật helper, tích hợp HTTP/WS hồi quy 3 lỗi P0).
  - `npm run build`: **pass** (`index-EfR2Wmye.js` 855.55 kB / gzip 230.85 kB).
  - `npm audit --audit-level=high`: **0 vulnerabilities**.
- **Các task nhỏ (1 task / phiên):**
  1. Sửa `SEC-P0-01` ([server/index.js:292](server/index.js#L292)): bọc `new URL()` trong `try/catch`, validate `Host`, trả `400`.
  2. Sửa `REL-P0-03` ([server/db.js:21-36](server/db.js#L21-L36)): cấm fallback `local-json` trong `NODE_ENV=production` hoặc khi `DATABASE_URL` cấu hình mà chưa opt-in cờ dev.
  3. Sửa `SEC-P0-02` + `DB-P1-03`: tách `publicId` khỏi `secretToken` (`node:crypto`), ẩn sạch token & ID nội bộ khỏi `/api/rooms/:code`, `/api/matches`, `/api/leaderboard` (đồng nhất PG và JSON); kiểm chứng token khi `join_room`/reconnect/resign.
  4. Hardening P1 cơ bản trên server: `ALLOWED_ORIGINS` CORS + WS `Origin` check + `maxPayload` + heartbeat ping/pong + rate limit cơ bản + `crypto` cho room code + security headers + `SIGTERM` graceful shutdown.
  5. Dọn tài liệu P2: cập nhật `README.md` theo Node server (hỏi trước khi xóa `nginx.conf.template`).
  6. Dựng test nền bằng `node:test` + `node:assert` (có sẵn trong Node 22, **không cần thêm thư viện mới**): unit test luật cờ (`rules.js`: nhập thành, en passant, phong cấp, chiếu hết, hòa 3 lần/50 nước/thiếu lực lượng) + test HTTP/WS hồi quy 3 lỗi P0.
  7. Thiết lập `.github/workflows/ci.yml`: `npm ci` → `npm test` → `npm run build` → `npm audit --audit-level=high`. (Hỏi trước khi cài ESLint nếu muốn thêm lint.)
- **Điều kiện hoàn thành:** Toàn bộ 3 P0 đổi sang `Verified` bằng test tự động chạy pass; CI xanh; `npm run build` thành công.

---

### Phase 2 — Tách module dần + Migration có version + Dọn nợ kỹ thuật
- **Mục tiêu:** Đưa codebase về trạng thái dễ mở rộng và an toàn dữ liệu trước khi xây Tài khoản & Shop.
- **Trạng thái hiện tại (2026-12-25):** **`Tested` / `Verified` cục bộ trên nhánh `phase-2-architecture-migrations`** (chưa push/deploy; migration mới test bằng fake transactional PG pool, chưa chạy trên Postgres thật).
  - `npm test`: **23/23 pass** (`2.98s`), gồm test migration/rollback, SQL transaction, TLS default strict, `activeRooms` eviction (`1 -> 0`), formatters/XSS escaping.
  - `npm run build`: **pass** (`4.58s`, `index-Soe6QmHm.js` `859.16 kB` / gzip `231.80 kB`).
  - `npm audit --audit-level=high`: **0 vulnerabilities**.
  - Lưu ý còn lại: tách sâu HUD/Lobby/GameController khỏi `src/main.js` tiếp tục khi vào Phase 3/5; `public/models/references/` & `warriorFactory.js` chưa di chuyển/xóa chờ xác nhận.
- **Các task nhỏ:**
  1. Dựng runner migration (`server/db/migrations/001_initial.sql`, bảng `schema_migrations`), kiểm thử trên DB local/staging (tuyệt đối không thử trên production).
  2. Bọc SQL transaction cho `recordMatchFinish()` (`DB-P1-01`) và `make_move`/`rematch`; bổ sung `UNIQUE (room_code, ply)` và index cần thiết; làm rõ cột `total_moves` vs `total_plies`.
  3. Sửa `DB/TLS` (`SEC-P1-01`): hỗ trợ `DATABASE_CA_CERT` / mặc định `rejectUnauthorized: true`.
  4. Dọn `activeRooms` có TTL/eviction (`REL-P1-01`, `REL-P1-02`) + khóa lỗi `setInterval` (`REL-P1-05`).
  5. Tách dần `src/main.js` theo từng lớp (`core/`, `ui/hud.js`, `ui/modals.js`, `ui/onlineLobby.js`) — chạy lại bộ test sau mỗi lần tách.
  6. Sửa rò rỉ GPU (`chessBoard3D.js`, `glbLoader.js`, `steppeWorld.js`), thêm `cancelAll()` cho `combatAnimator.js`, thêm `dispose()` chuẩn cho world/board/audio; chuyển `public/models/references/` ra ngoài `public/` (hỏi trước khi di chuyển/xóa) và gỡ static import `warriorFactory.js` cũ nếu được duyệt.
- **Điều kiện hoàn thành:** `src/main.js` mỏng lại; migration chạy lặp idempotent an toàn trên DB trắng và DB đã có schema hiện tại; không còn tăng `activeRooms` sau khi đóng trận.

---

### Phase 3 → Phase 8 — Trạng thái Tổng hợp (2026-12-25)
- **Code & Test cục bộ hoàn tất trên nhánh `phase-3-to-8-mvp`** (chưa push/deploy; `npm test`: **25/25 pass**; `npm run build`: **pass**; `npm run validate:assets`: **OK**; `npm run loadtest` local: `1,735.8 req/s`, p95 `21.35 ms`, `0%` lỗi; `npm audit`: **0 vulnerabilities**).
- **Còn phụ thuộc đầu vào bên ngoài:** Asset `.glb` thật cho phe thứ 3 (`army_elven_kingdom` đang `pending_assets`), nén Draco/Meshopt kéo tải đầu ≤ 10 MB, đo FPS/4G trên điện thoại thật, chạy migration + diễn tập `pg_restore` trên PostgreSQL staging/production. Xem chi tiết tại [PROGRESS.md](PROGRESS.md) và [DEPLOYMENT.md](DEPLOYMENT.md).

### Phase 3 — Tài khoản & Phiên đăng nhập
- **Mục tiêu:** Cho phép người chơi tạo tài khoản để lưu tiến trình, ví tiền, kho đồ bền vững (khách vẫn chơi được không cần đăng nhập).
- **Công việc chính (hỏi trước khi đổi schema & thêm thư viện nếu cần):**
  - Bảng `users`, `user_profiles`, `sessions` (migration `002_auth.sql`).
  - Hash mật khẩu bằng `node:crypto.scrypt` (built-in, không thêm dep) hoặc `argon2` (nếu chủ dự án duyệt cài).
  - Phiên bằng cookie `HttpOnly; Secure; SameSite=Lax` (ưu tiên cho web) hoặc opaque session token hash lưu DB; có logout/revoke và hết hạn.
  - Luồng API: `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/users/me`.
  - Hỗ trợ chế độ Guest chơi bình thường; quy tắc gộp tiến trình khách khi đăng ký theo quyết định ở Mục 5.
  - Security test: login sai nhiều lần bị rate limit, token hết hạn/sai bị `401`, không log mật khẩu/token.

---

### Phase 4 — Online ổn định (Reconnect, Luật bỏ trận, Server-authoritative)
- **Mục tiêu:** Chơi ổn định trên mạng 4G di động không ổn định.
- **Công việc chính:**
  - Auto-reconnect với exponential backoff trên `OnlineClient`, giữ nguyên ghế bằng session/seat token hợp lệ, đóng socket cũ nếu đăng nhập đè.
  - Đồng bộ `sequence number` / `ply` chống gửi trùng nước đi khi mạng giật.
  - Luật **bỏ trận (abandon)**: grace timer (vd. 60–90s) khi 1 bên mất kết nối — kể cả ván không giới hạn giờ (`timeLimitSec === 0`).
  - `find_random` truy vấn cả phòng `waiting/public` trong PG nếu server vừa restart.
  - Chốt nguồn sự thật server cho đồng hồ, nước đi và kết quả; thêm WS integration test cho mất mạng → kết nối lại → đi tiếp.

---

### Phase 5 — Ví tiền ảo, Shop nhỏ, Inventory & Trang bị
- **Mục tiêu:** Hoàn thiện vòng lặp MVP (`Chơi → Nhận thưởng → Mua trang trí → Trang bị → Vào trận`).
- **Công việc chính (hỏi trước khi đổi schema):**
  - Bảng: `player_wallets`, `wallet_transactions` (kiểu số nguyên `BIGINT` — tuyệt đối không dùng float), `catalog_items` (phe quân, bàn cờ), `inventory_items`, `equipped_items` (migration `003_economy.sql`).
  - Thưởng sau trận online/AI (chống farm/duplicate bằng `idempotency_key` gắn với `match_id`, chỉ server tự tính).
  - Giao dịch mua hàng 100% trong SQL transaction (`SELECT ... FOR UPDATE` chống race condition làm số dư âm), kiểm tra giá từ DB (không tin client), kiểm tra đã sở hữu chưa.
  - Trang bị server-authoritative: chỉ trang bị vật phẩm đã sở hữu, đúng slot (`army_white`, `army_black`, `board`).
  - UI Shop nhỏ & Inventory theo đúng Design Tokens của game; test đồng thời (`concurrent purchase`) chứng minh không mua trùng / không âm ví.

---

### Phase 6 — Phe thứ 3 + Bàn cờ thứ 2 + Pipeline Asset
- **Mục tiêu:** Chứng minh kiến trúc đa phe/đa bàn cờ data-driven hoạt động thật (không chỉ đổi màu).
- **Công việc chính:**
  - Chốt nguồn model phe thứ 3 (CC0 / mua / AI tạo / thuê) từ chủ dự án; **không dùng placeholder rồi báo hoàn thành**.
  - Chuẩn hóa thư mục & metadata (`manifest.json`: `id`, `license`, `source`, `size`, `tris`, `textures`, `animations`, `status`).
  - Script kiểm tra asset tự động (đủ 6 quân, scale/pivot, license, dung lượng vượt ngân sách).
  - Nạp **theo nhu cầu (lazy load)** đúng 2 phe và 1 bàn cờ đang dùng; cache & dispose sạch khi đổi bàn cờ thứ 2 (`steppeWorld` → 2 theme: Thảo nguyên mặc định + Bàn cờ thứ 2).
  - Nén tài nguyên (`gzip`/`brotli` trên server + đánh giá Draco/Meshopt + tối ưu `og-cover.png` < 300 KB) để kéo tải lần đầu xuống mục tiêu `≤ [10] MB`.

---

### Phase 7 — UI/UX, Đồ họa & Tối ưu Mobile
- **Mục tiêu:** Mượt, rõ, dễ bấm trên màn hình dọc & ngang điện thoại tầm trung.
- **Công việc chính:**
  - Chuyển AI minimax (`src/chess/ai.js`) sang **Web Worker** để không chặn main thread.
  - Bổ sung `webglcontextlost`/`webglcontextrestored`, xử lý `orientationchange` tính lại góc camera.
  - Thống nhất Design Tokens (`src/styles.css`), bổ sung `:focus-visible`, `prefers-reduced-motion`, xem lại `user-scalable=no` (`index.html:5`).
  - Sửa cache header: hash file build (`.js/.css`), bỏ `immutable` cứng trên path không hash hoặc thêm `?v=` cho model.
  - Đo hiệu suất thật (FPS, frame time, draw calls, triangle, VRAM, 4G load time) bằng thiết bị/DevTools và tinh chỉnh profile `Mượt / Cân bằng / Cao`.

---

### Phase 8 — Load Test, Giám sát, Backup & Nghiệm thu
- **Mục tiêu:** Xác nhận sẵn sàng vận hành thực tế (`Production-ready`).
- **Công việc chính:**
  - Load test tăng dần (HTTP API, mua hàng đồng thời, WS kết nối & đánh cờ) — báo cáo số đo thật (`throughput`, `avg`, `p95`, `p99`, `error rate`).
  - Structured logging JSON (`timestamp`, `level`, `requestId`, `module`, `event`, không log secret/token), `Dockerfile` user `node` + `HEALTHCHECK`.
  - Diễn tập backup & **khôi phục (restore)** PostgreSQL trên môi trường staging.
  - Nghiệm thu toàn bộ E2E flow (Guest chơi, đăng ký, chơi nhận thưởng, mua shop, trang bị phe/bàn, mất mạng kết nối lại, reload giữ dữ liệu) trên thiết bị thật Android + iPhone (hoặc trình duyệt mục tiêu).

---

## 4. Quy chuẩn Trạng thái Hoàn thành (Definition of Done)

Mỗi task chỉ dùng đúng 1 trong 4 nhãn, không đánh đồng:
1. `Implemented` — Đã viết code.
2. `Tested` — Đã chạy test tự động liên quan và có kết quả.
3. `Verified` — Đã xác nhận hành vi đúng (API/UI/runtime/security).
4. `Production-ready` — Đã qua CI, giám sát, backup/recovery, đo hiệu suất và kiểm thử thiết bị thật.

---

## 5. Các Quyết định Mở Cần Chủ Dự án Chốt (`[...]` từ Mục 0A)

Trước khi bắt tay vào **Phase 1** (và để lên kế hoạch chính xác cho Phase 3–6), vui lòng xác nhận các mục sau:

| # | Quyết định | Tùy chọn | Ghi chú ảnh hưởng |
|---|---|---|---|
| 1 | **Tên chính thức** | `Chessorax` / `Fantasy Chess Kingdom` / giữ cả hai (VN + Brand) | Ảnh hưởng SEO `index.html`, logo, domain `chessorax.online` |
| 2 | **Ngôn ngữ** | Chỉ Tiếng Việt / Việt + Anh | Ảnh hưởng cấu trúc i18n ở Phase 2–3 |
| 3 | **Gộp tiến trình khách khi đăng ký** | Gộp / Không gộp | Ảnh hưởng luồng Auth + lịch sử ở Phase 3 |
| 4 | **Nhân lực, Ngân sách & Hạn MVP** | Ví dụ: 1 người + AI, `...`/tháng, hạn `...` | Quyết định có mua asset/tool nén hay ưu tiên miễn phí |
| 5 | **Nguồn model 3D (phe thứ 3 & bàn thứ 2)** | CC0 / Mua / AI tạo / Thuê | Quyết định pipeline ở Phase 6 |
| 6 | **TypeScript** | Giữ JS thuần / Chuyển dần từng module (JSDoc `checkJs` hoặc TS) | Ảnh hưởng cấu hình build & CI từ Phase 1–2 |
| 7 | **Thiết bị mobile chuẩn & ngưỡng tải** | Android tầm trung + iPhone mẫu nào? Tải đầu `≤ [10] MB`, chơi được sau `≤ [8] s` trên 4G, tối thiểu `30 FPS`? | Dùng làm tiêu chí nghiệm thu Phase 6–8 |
| 8 | **Phê duyệt xóa/thay đổi file thừa & cài thư viện** | Đồng ý cập nhật `README.md` và xóa `nginx.conf.template`? Ưu tiên dùng `node:test` + `node:crypto.scrypt` (0 dep mới) ở Phase 1–3? | Cần xác nhận trước khi thực thi Phase 1 |

