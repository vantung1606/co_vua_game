# AUDIT.md — Báo cáo Khảo sát Toàn diện (Phase 0)

> **Dự án:** `steppe_chess` (`https://github.com/vantung1606/co_vua_game.git`, nhánh `main`, domain hiện tại `https://chessorax.online`)  
> **Commit đối soát:** `fa07551` (`feat: add SEO meta tags, Open Graph preview, sitemap, robots.txt, and JSON-LD`)  
> **Ngày thực hiện:** 2026-12-25  
> **Phạm vi Phase 0:** Chỉ đọc mã nguồn, đo kích thước file/bundle, quét `npm audit`, và tái hiện an toàn các lỗi P0 trên server cục bộ cổng `8199` (tuyệt đối không sửa code ứng dụng, không kết nối CSDL production, không in secret).  
> **Quy ước nhãn bằng chứng:**
> - `đã tái hiện`: Đã chạy kiểm chứng cục bộ và ghi nhận kết quả thực tế.
> - `suy luận từ code`: Kết luận trực tiếp từ việc đọc mã nguồn, chưa chạy kịch bản tái hiện runtime.
> - `chưa đo`: Không có công cụ/thiết bị thực để đo trong Phase 0 (không ước lượng thay thế).

---

## 1. Tóm tắt điều hành (Executive Summary)

### Hiện trạng đã kiểm chứng vs Tài liệu cũ
| Hạng mục | Thực tế trong repo (`fa07551`) | Ghi chú / Sai lệch |
|---|---|---|
| Frontend | JavaScript thuần (ES Modules), Vite `^6.0.0`, Three.js `^0.170.0`, `chess.js` `^1.0.0-beta.8` | Không có TypeScript, React hay framework UI |
| Backend | Node.js `node:http` + `ws` `^8.18.0` ([server/index.js](server/index.js)), PostgreSQL qua `pg` `^8.13.1` ([server/db.js](server/db.js)), fallback JSON | `Dockerfile:16-29` chạy `node server/index.js`, **không còn dùng nginx** |
| Tài liệu README | [README.md:24-30](README.md#L24-L30) còn ghi `nginx:alpine`, `nginx.conf.template`, "không cần cấu hình biến môi trường" | **Lỗi thời**; [nginx.conf.template](nginx.conf.template) là file thừa chưa xóa |
| Chức năng đang có | Đấu AI 3 cấp, 2 người cùng máy, Online (tạo phòng riêng/công khai, mã phòng, ghép ngẫu nhiên, lịch sử, xếp hạng), 2 phe KayKit CC0 + 2 ngựa Quaternius CC0, SEO cơ bản | Chưa có: tài khoản/đăng nhập, ví, shop, inventory, phe thứ 3, bàn cờ thứ 2 |
| Chất lượng & CI | Không có test runner, không có linter/formatter, không có `.github/` CI, không có migration có version | `package.json:6-12` chỉ có `dev`, `server`, `build`, `preview`, `start` |
| Trạng thái git lúc audit | 3 file unstaged pre-existing (`public/favicon.svg`, `public/robots.txt`, `public/sitemap.xml` — lệch cuối dòng LF/CRLF, không đụng tới) | HEAD: `fa07551` |

### 3 lỗi P0 bắt buộc xử lý ngay ở Phase 1
1. **`SEC-P0-01` (`đã tái hiện`):** `GET //` làm sập toàn bộ tiến trình Node (`exitCode: 1`, `ERR_INVALID_URL`) tại [server/index.js:292](server/index.js#L292).
2. **`SEC-P0-02` (`đã tái hiện`):** `GET /api/rooms/:code` lộ `white_player_id` / `black_player_id`; `local-json` lộ thêm ở `/api/matches` và `/api/leaderboard`; `playerId` lại là **chìa khóa xác thực duy nhất** để chiếm ghế, đổi tên và gửi `resign`. Đã tái hiện chiếm ghế Alice và đầu hàng thay Alice.
3. **`REL-P0-03` (`đã tái hiện`):** Khi `NODE_ENV=production` và `DATABASE_URL` lỗi kết nối, server im lặng rơi về `local-json` và vẫn trả `/api/health` HTTP `200` (`"db":"local-json"`), gây nguy cơ mất dữ liệu âm thầm trên container Railway.

---

## 2. Bản đồ Repository & Quy mô Mã nguồn

### Cấu trúc thư mục chính
- `index.html` (435 dòng, 20,851 B): Khung HTML, SEO meta/OG/Twitter/JSON-LD, toàn bộ DOM của menu, HUD, modal Online/Waiting/Settings/Promo/GameOver, mobile drawer.
- `src/` (12 file JS + 1 CSS, **~256.8 KB nguồn**):
  - `src/main.js` (1,958 dòng, 78,504 B): "God module" gộp khởi tạo Three.js, game loop, input raycast, đồng hồ, UI DOM, Online flow, opening intro, adaptive DPR.
  - `src/styles.css` (1,242 dòng, 27,591 B)
  - `src/chess/rules.js` (135 dòng, 4,679 B), `src/chess/ai.js` (161 dòng, 4,782 B)
  - `src/online/onlineClient.js` (140 dòng, 4,467 B)
  - `src/audio/soundEngine.js` (360 dòng, 12,964 B)
  - `src/scene/`: `glbLoader.js` (1,222 dòng, 43,826 B), `steppeWorld.js` (898 dòng, 38,713 B), `warriorFactory.js` (757 dòng, 35,533 B), `combatAnimator.js` (699 dòng, 33,841 B), `battleEffects.js` (624 dòng, 23,298 B), `chessBoard3D.js` (449 dòng, 19,402 B), `textures.js` (358 dòng, 13,008 B).
- `server/` (2 file, **36.4 KB nguồn**): `server/index.js` (554 dòng, 21,183 B), `server/db.js` (397 dòng, 15,190 B).
- `scripts/gen_3d_pieces.py` (6,587 B): Script phụ trợ, đã loại trừ trong `.dockerignore`.
- `public/`:
  - `public/models/kaykit/` (42 file, **37,781,189 B**)
  - `public/models/cc0/` (2 file, **1,364,616 B**)
  - `public/models/world/` (55 file, **2,677,863 B**)
  - `public/models/references/` (12 file, **7,051,371 B** — loại khỏi Docker qua `.dockerignore:8`, **nhưng Vite vẫn copy vào `dist/models/references` khi build local**)
  - `public/og-cover.png` (**1,141,943 B**), `favicon.svg` (545 B), `robots.txt` (101 B), `sitemap.xml` (268 B).
- File cấu hình gốc: `package.json`, `package-lock.json`, `vite.config.js`, `Dockerfile`, `.dockerignore`, `.gitignore`, `nginx.conf.template` (thừa), `README.md` (lỗi thời).

---

## 3. Khảo sát Kiến trúc & Frontend

| Module | Trách nhiệm | Phụ thuộc chính | State quản lý | Rủi ro / Ghi chú | Test |
|---|---|---|---|---|---|
| `src/main.js` | Khởi tạo WebGL, vòng lặp render, input, luật/đồng hồ, Online, mở đầu, DOM | Tất cả module `src/*` | `gameMode`, `onlineRoom`, `pieceMeshes`, `clocks`, `busy`, `openingIntro`, `localStorage` | Quá lớn (1,958 dòng, 78.5 KB), coupling chặt với ID DOM, không tách lớp UI/Engine | Chưa có |
| `src/chess/rules.js` | Wrap `chess.js`, nhãn tiếng Việt, kiểm tra chiếu/hết/hòa | `chess.js` | `this.chess` | Sạch, tách biệt tốt; nhưng server tự dùng `chess.js` riêng thay vì chia sẻ helper | Chưa có |
| `src/chess/ai.js` | Minimax + Alpha-Beta (depth 1/2/3) + PST | `chess.js` | Stateless | Chạy đồng bộ trên main thread (`src/main.js:704`, `1702`) gây khựng UI/render | Chưa có |
| `src/online/onlineClient.js` | REST fetch + WebSocket client + lưu `playerId`/`name` | `localStorage`, `WebSocket`, `fetch` | `ws`, `playerId`, `roomCode`, `myColor` | Không có auto-reconnect, không heartbeat, không sequence number, gửi `playerId` trần | Chưa có |
| `src/audio/soundEngine.js` | Tổng hợp âm thanh Web Audio thủ tục | Web Audio API | `ctx`, `muted`, `windNode` | Không có `dispose()`, không có slider âm lượng SFX/BGM riêng | Chưa có |
| `src/scene/chessBoard3D.js` | Bàn cờ 8×8 (`InstancedMesh`), picking plane, vòng chọn/chiếu/gợi ý/nước cuối | `three`, `rules.js`, `textures.js` | `tileMeshes`, `markerGroup`, `lastMoveGroup`, `hintGroup` | `tileMap` thừa; rò rỉ GPU geometry/material ở marker/hint/lastMove | Chưa có |
| `src/scene/glbLoader.js` | Nạp GLB KayKit & ngựa Quaternius, clone xương, shader đổi màu phe, mixer 3-bucket | `three`, `GLTFLoader`, `SkeletonUtils` | `cache`, `mixers`, `priorityMixers`, `accentMats` | `preloadAll` nạp 39.15 MB trước khi mở nút `Khai Chiến`; không dispose material/texture phụ & không dọn `accentMats` | Chưa có |
| `src/scene/steppeWorld.js` | Bầu trời, địa hình, cỏ/hoa instanced, props lâu đài/cây, đuốc, cờ, hồ nước, tia nắng | `three`, `GLTFLoader`, `textures.js` | `animatables`, `windmillBlades`, `bannerTexCache` | Không có `dispose()` để chuyển sang bàn cờ thứ 2; tạo `createSoftParticleTexture()` 4 lần | Chưa có |
| `src/scene/combatAnimator.js` | Tween frame-sync, di chuyển, đấu kiếm khí, ngã gục | `three`, `effects`, `sound`, `glbManager` | `activeTweens`, `activeTimers`, `speedMode` | Không có `cancelAll()` khi người dùng bấm Ván mới / Về màn chính giữa trận đấu | Chưa có |
| `src/scene/battleEffects.js` | Particle bụi/tia lửa/linh hồn, kiếm khí crescent, trụ sáng, rune sigil | `three`, `textures.js` | Các mảng VFX sống | Có pool một số geometry và dispose beam/projectile/pillar/sigil tốt; chưa có `dispose()` tổng | Chưa có |
| `src/scene/warriorFactory.js` | Dựng quân cờ thủ tục cũ kiểu Trung Hoa (fallback) | `three`, `textures.js` | 6 `CanvasTexture` cấp module | **Nợ kỹ thuật lớn:** 35.5 KB còn import tĩnh ở `src/main.js:9`, luôn tạo 6 texture dù GLB nạp thành công | Chưa có |
| `src/scene/textures.js` | Sinh CanvasTexture thủ tục | `three` | Stateless | 3 hàm (`createLamellarArmorTexture`, `createSilkBrocadeTexture`, `createChineseShieldTexture`) chỉ phục vụ `warriorFactory.js` cũ | Chưa có |

### Khả năng di động, UX & Accessibility
- **Thiếu xử lý mất WebGL context (`suy luận từ code`):** Không có listener `webglcontextlost` / `webglcontextrestored` ở toàn bộ `src/` (đã quét toàn bộ file). Trên Chrome Android / Safari iOS khi chuyển app nền hoặc thiếu VRAM, canvas sẽ đen/đơ không tự khôi phục.
- **Xoay màn hình điện thoại (`suy luận từ code`):** `src/main.js:1843-1851` chỉ xử lý `resize` cập nhật `camera.aspect` và `renderer.setSize`, **không** có `orientationchange` và **không** gọi lại `setCameraPreset(cameraPreset)` để căn lại `portraitTacticalY` khi xoay dọc ↔ ngang.
- **Khóa zoom accessibility (`suy luận từ code`):** `index.html:5` đặt `maximum-scale=1.0, user-scalable=no`.
- **Keyboard focus & reduced motion (`suy luận từ code`):** `src/styles.css:1258` đặt `outline: none` trên input (có box-shadow riêng khi `:focus`), nhưng chưa có `:focus-visible` thống nhất cho nút/pill và chưa có `@media (prefers-reduced-motion: reduce)`.
- **Design tokens chưa nhất quán (`suy luận từ code`):** `src/styles.css:1-34` đã có biến `:root`, nhưng vẫn rải rác nhiều màu hex/rgba cứng trong các rule phía dưới (ví dụ `#fde047`, `#fda4af` inline JS ở `src/main.js:1013`).
- **Nhãn thương hiệu chưa đồng nhất (`suy luận từ code`):** `index.html:6,33` ghi `Cờ Vua Thảo Nguyên 3D (Chessorax)`, còn tài liệu Master Spec nhắc `Fantasy Chess Kingdom` (cần chốt ở mục Quyết định chủ dự án).
- **Chống XSS ở render danh sách (`suy luận từ code`):** `src/main.js:1120-1209` đã bọc `escapeHtml()` cho tên phòng/kỳ thủ/mã phòng — tốt. `src/main.js:419` chèn `hist[i].san` qua `innerHTML` (nguồn từ `chess.js`, rủi ro thấp nhưng nên đổi sang `textContent`).

---

## 4. Khảo sát Game Engine 3D & Tài nguyên (Assets)

### Số đo dung lượng thực tế
| Nhóm tài nguyên | Số file | Dung lượng (bytes) | Tương đương | Cách nạp hiện tại |
|---|---:|---:|---:|---|
| `public/models/kaykit/*.glb` (9 nhân vật) | 9 | 37,341,964 | **37.34 MB** (35.61 MiB) | `preloadAll()` **chặn nút Khai Chiến** |
| `public/models/kaykit/*` khác (`.gltf/.bin/.png` vũ khí) | 33 | 439,225 | **0.44 MB** | `preloadAll()` chặn nút Khai Chiến |
| `public/models/cc0/` (2 ngựa `Horse_White.glb`, `Horse.glb`) | 2 | 1,364,616 | **1.36 MB** | `preloadAll()` chặn nút Khai Chiến |
| `public/models/world/` (môi trường Hex Pack) | 55 | 2,677,863 | **2.68 MB** | Tải bất đồng bộ sau khi scene khởi tạo |
| **Tổng asset 3D production** | **99** | **41,823,668** | **41.82 MB** | Chưa nén gzip/br, chưa Draco/Meshopt/KTX2 |
| `public/models/references/` (ảnh/tham chiếu) | 12 | 7,051,371 | **7.05 MB** | Loại bởi `.dockerignore:8`; **có trong `dist/` local** |
| `dist/assets/index-B2lAUrGU.js` | 1 | 854,802 | **0.85 MB** | Chưa code-split, không nén HTTP |
| `dist/assets/index-DAA_NzIe.css` | 1 | 20,786 | **0.02 MB** | Không nén HTTP |
| `public/og-cover.png` | 1 | 1,141,943 | **1.14 MB** | Ảnh preview mạng xã hội (nên nén WebP/JPEG <300 KB) |
| **Tổng `dist/` local hiện tại** | — | **50,916,477** | **50.92 MB** | (~43.86 MB nếu loại `references/`) |

Chi tiết 9 file GLB nhân vật nặng nhất (mỗi file 3.59–4.86 MB): `Skeleton_Warrior.glb` (4,863,620 B), `Skeleton_Rogue.glb` (4,827,024 B), `Skeleton_Minion.glb` (4,814,296 B), `Skeleton_Mage.glb` (4,761,048 B), `Knight.glb` (3,659,532 B), `Rogue.glb` (3,616,284 B), `Barbarian.glb` (3,613,268 B), `Rogue_Hooded.glb` (3,597,652 B), `Mage.glb` (3,589,240 B).

### Vấn đề 3D & Vòng đời GPU
- **`PERF-P1-01` (`đã tái hiện` thiếu nén + `suy luận từ code` tải thừa):** `preloadAll()` tại [src/scene/glbLoader.js:879-900](src/scene/glbLoader.js#L879-L900) và [src/main.js:1864-1870](src/main.js#L1864-L1870) tải đồng thời **39.15 MB** trước khi cho người chơi bấm `Khai Chiến` — vượt xa mục tiêu MVP `≤ [10] MB` trên 4G. Lưu ý: `.glb` KayKit thường chứa toàn bộ clip animation chưa cắt & chưa nén Draco/Meshopt.
- **`PERF-P1-02` (`suy luận từ code`) Rò rỉ tài nguyên GPU ở bàn cờ:**
  - `src/scene/chessBoard3D.js:327-334` (`clearSelection`): Gỡ mesh con nhưng không dispose `dotGeo`, `haloGeo`, `capGeo`, `capInnerGeo`, `dotMat`, `haloMat`, `capMat` được tạo mới mỗi lần gọi `showSelection()` (`:344-357`).
  - `src/scene/chessBoard3D.js:379-388` (`setLastMove`): Gọi `dispose()` lặp hai lần lên `planeGeo` và `mat` dùng chung giữa 2 ô (`:392-399`).
  - `src/scene/chessBoard3D.js:450-452` (`setHint`): Gỡ ring mà không dispose `geo`/`mat`.
- **`PERF-P2-01` (`suy luận từ code`) Rò rỉ nhẹ ở `GlbPieceManager`:** `disposePiece()` ([src/scene/glbLoader.js:1265-1280](src/scene/glbLoader.js#L1265-L1280)) dừng & gỡ `mixer`, nhưng không dispose `badgeMat` (`:1212`), `shadow`/`coreShadow` (`:994-1017`), và không xóa các material đã push vào `this.accentMats` (`:481`, `:556`) khi quân bị ăn/phong cấp/reset.
- **`PERF-P2-02` (`suy luận từ code`) Tạo trùng texture đuốc:** `src/scene/steppeWorld.js:641` gọi `createSoftParticleTexture()` trong vòng lặp 4 lò lửa (tạo 4 CanvasTexture giống hệt nhau).
- **`PERF-P2-03` (`suy luận từ code`) Chưa kiểm chứng chất lượng 3D toàn phần:** Số triangle, draw calls, VRAM thực tế, số material/mesh mỗi nhân vật khi render, kiểm tra clipping/UV/normal 6 góc nhìn → **`chưa đo`**.
- **Điểm tốt đáng giữ lại:** Đã gom 64 ô bàn cờ vào 2 `InstancedMesh` (`chessBoard3D.js:140-156`), 1 `hitPlane` duy nhất (`:160-168`), cỏ/bụi cây/đá bước gom `InstancedMesh`, shader gió/cờ/hồ/hạt bụi chạy trên GPU, cache shadow thông minh (`main.js:1994-2009`), 3-way staggered idle skinning (`glbLoader.js:1287-1302`), và adaptive DPR (`main.js:2012-2038`).

---

## 5. Khảo sát Backend & WebSocket

### Danh sách REST API & WS Events
| Giao thức | Endpoint / Event | Auth hiện tại | Vấn đề chính |
|---|---|---|---|
| `GET` | `/api/health` (`server/index.js:305`) | Công khai | Trả HTTP `200` ngay cả khi fallback `local-json` ở production |
| `GET` | `/api/rooms` (`server/index.js:316`) | Công khai | Chỉ trả phòng `waiting` & `public`, không lộ `player_id` |
| `GET` | `/api/rooms/:code` (`server/index.js:323`) | **Không** | **P0:** Trả nguyên row `rooms` kèm `white_player_id` & `black_player_id` |
| `POST` | `/api/rooms` (`server/index.js:352`) | **Không** | Tin `playerId` từ client, không rate limit, phòng không chủ tồn tại mãi trong `activeRooms` |
| `GET` | `/api/matches` (`server/index.js:336`) | Công khai | PG ẩn `*_player_id`; **`local-json` lộ `white_player_id`/`black_player_id`** |
| `GET` | `/api/leaderboard` (`server/index.js:344`) | Công khai | PG ẩn `player_id`; **`local-json` lộ `player_id`** |
| `WS /ws` | `create_room`, `join_room`, `find_random`, `cancel_random`, `make_move`, `resign`, `rematch`, `leave_room` | **Chỉ dựa vào `playerId` do client tự khai** | Không auth token, không Origin check, không rate limit, không heartbeat ping/pong, không `maxPayload` |

### Lỗi ổn định & Logic Online (`server/index.js`, `src/online/onlineClient.js`)
- **`REL-P1-01` (`đã tái hiện`) `activeRooms` không bao giờ được dọn:** Sau khi ván đấu kết thúc và cả 3 WebSocket đóng, `/api/health` vẫn trả `"roomsActive": 1`. Với thời gian chạy dài, bộ nhớ RAM sẽ phình liên tục (`server/index.js:56`, không có `activeRooms.delete()` ở bất kỳ dòng nào).
- **`REL-P1-02` (`suy luận từ code`) Mất phòng khi lỗi `db.createRoom()`:** `server/index.js:229` và `:371` gọi `activeRooms.set(code, room)` **trước** `await db.createRoom(room)`. Nếu DB lỗi, phòng "ma" nằm kẹt trong RAM.
- **`REL-P1-03` (`suy luận từ code`) Không có reconnect tự động & bỏ trận (abandon):**
  - `src/online/onlineClient.js:61-64` khi `onclose` chỉ báo `connected = false`, **không** tự reconnect với backoff, không gửi lại trạng thái phiên hay `sequence number` chống trùng nước đi.
  - Không có luật xử thua khi đối thủ ngắt kết nối kéo dài — đặc biệt ván **không giới hạn giờ** (`timeLimitSec === 0`) sẽ kẹt `playing` vô hạn.
- **`REL-P1-04` (`suy luận từ code`) `find_random` bỏ sót phòng công khai chỉ còn ở DB:** `server/index.js:464-469` chỉ duyệt `activeRooms.values()` trong RAM, không tìm phòng `waiting/public` đã lưu trong Postgres sau khi server restart.
- **`REL-P1-05` (`suy luận từ code`) `setInterval` không bắt lỗi / không chống chồng lệnh:** `server/index.js:278-286` gọi `async` `finishRoom()` mỗi giây mà không có `try/catch` và không khóa chống chạy trùng khi DB chậm.
- **`REL-P1-06` (`suy luận từ code`) Thiếu graceful shutdown:** Không có xử lý `SIGTERM`/`SIGINT` để gọi `wss.close()`, `server.close()`, `db.flushJsonNow()`, `pool.end()` trước khi Railway tắt container.
- **`SEC-P1-05` (`suy luận từ code`) Chiếm ghế ngay cả khi chủ ghế đang online:** `server/index.js:249-264` gán đè `room.sockets[seat] = ws` mà không đóng socket cũ hay phát cảnh báo.
- **`SEC-P1-06` (`suy luận từ code`) PRNG yếu:** `makeRoomCode()` (`server/index.js:34-38`) và `cleanPlayerId()` (`:43`) dùng `Math.random()` thay vì `node:crypto` (`randomBytes`/`randomUUID`).
- **`REL-P2-01` (`suy luận từ code`) Race condition `rematch` & mất biên bản `room_moves`:** `server/index.js:550-564` reset trận và gọi `db.clearRoomMoves(room.code)` không có transaction (dù `match_history` có lưu `pgn`).

---

## 6. Khảo sát Cơ sở dữ liệu (Database)

### Schema hiện tại (4 bảng tạo inline trong [server/db.js:56-120](server/db.js#L56-L120))
1. **`players`**: `player_id (PK, VARCHAR(64))`, `display_name`, `wins`, `losses`, `draws`, `created_at`, `last_seen_at`.
2. **`rooms`**: `code (PK, VARCHAR(8))`, `status`, `visibility`, `time_limit_sec`, `time_inc_sec`, `fen`, `turn`, `white_player_id`, `white_name`, `black_player_id`, `black_name`, `white_ms`, `black_ms`, `last_tick_at (BIGINT)`, `winner_color`, `end_reason`, `created_at`, `updated_at`. Index: `idx_rooms_waiting_public (status, visibility, created_at DESC)`.
3. **`room_moves`**: `id (BIGSERIAL PK)`, `room_code (FK -> rooms.code ON DELETE CASCADE)`, `ply`, `color`, `from_sq`, `to_sq`, `promotion`, `san`, `fen_after`, `played_at`. Index: `idx_room_moves_code_ply (room_code, ply)`.
4. **`match_history`**: `id (BIGSERIAL PK)`, `room_code`, `white_player_id`, `white_name`, `black_player_id`, `black_name`, `winner_color`, `end_reason`, `total_moves`, `pgn`, `time_control`, `finished_at`.

### Các vấn đề DB phát hiện
- **`REL-P0-03` (`đã tái hiện`) Fallback `local-json` ở production:** [server/db.js:21-36](server/db.js#L21-L36).
- **`SEC-P1-01` (`suy luận từ code`) Tắt xác thực chứng chỉ TLS Postgres:** [server/db.js:25](server/db.js#L25) đặt `ssl: { rejectUnauthorized: false }` (mặc định khi `DATABASE_SSL !== 'false'`), dễ bị MITM nếu kết nối qua mạng công cộng không pin CA.
- **`DB-P1-01` (`suy luận từ code`) Thiếu Transaction khi kết thúc ván:** [server/db.js:330-369](server/db.js#L330-L369) thực hiện 3 câu lệnh SQL tách rời (`INSERT match_history`, `UPDATE players` thắng, `UPDATE players` thua). Nếu câu thứ 2 hoặc 3 lỗi, lịch sử và thống kê lệch nhau vĩnh viễn. Tương tự `appendMove` + `updateRoom` (`server/index.js:520-521`).
- **`DB-P1-02` (`suy luận từ code`) Không có hệ thống migration có version:** Mọi DDL nằm cứng trong `createPostgresSchema()` ([server/db.js:54-120](server/db.js#L54-L120)), không có bảng `schema_migrations`, không có rollback/forward recovery khi thêm bảng `users`, `wallets`, `shop_items`, `inventory`.
- **`DB-P1-03` (`đã tái hiện`) Lệch dữ liệu giữa PG và `local-json`:** `listRecentMatches()` (`server/db.js:392-403`) và `getLeaderboard()` (`:405-420`) dùng `SELECT` lọc cột ở Postgres nhưng trả nguyên object có chứa `player_id` / `white_player_id` / `black_player_id` ở chế độ JSON.
- **`DB-P2-01` (`suy luận từ code`) Thiếu index phục vụ sắp xếp & thiếu ràng buộc:** Chưa có index trên `match_history (finished_at DESC)` và `players (wins DESC, draws DESC, losses ASC)` (tác động thực tế: **`chưa đo`**, chưa chạy `EXPLAIN ANALYZE` trên PG); `room_moves` chưa có `UNIQUE (room_code, ply)` chống ghi trùng nước đi; `players` chưa có cột `CHECK (wins >= 0)`.
- **`DB-P2-02` (`suy luận từ code`) Ngữ nghĩa cột `total_moves` chưa rõ:** Đang lưu `room.moves.length` tức số **ply** (nửa nước đi) thay vì số lượt cờ đầy đủ (`server/index.js:183`).
- **`DB-P2-03` (`chưa đo`) Chiến lược Backup / Restore Postgres:** Chưa có script/runbook backup tự động hoặc kiểm chứng khôi phục dữ liệu trong repo.

---

## 7. Danh mục Phát hiện Bảo mật (Security Register)

> **`npm audit --json` (chạy cục bộ, read-only):** `0` lỗ hổng (`critical: 0, high: 0, moderate: 0, low: 0, info: 0`) trên 81 dependency (17 prod, 64 dev, 54 optional).

| ID | Mức | Vị trí (`file:line`) | Nhãn | Mô tả & Tác động | Đề xuất khắc phục | Cách xác nhận đã sửa |
|---|---|---|---|---|---|---|
| `SEC-P0-01` | **P0** | [server/index.js:292](server/index.js#L292) | `đã tái hiện` | `new URL(req.url, ...)` nằm ngoài `try/catch`; gửi `GET //` làm Node crash (`exitCode: 1`, `ERR_INVALID_URL`). DoS từ 1 request duy nhất. | Đưa parse URL vào `try/catch`, validate `Host` header & trả `400 Bad Request` khi URL lỗi. | Gửi `GET //` & Host sai → server trả `400` và vẫn sống (`/api/health` = `200`). |
| `SEC-P0-02` | **P0** | [server/index.js:323-333](server/index.js#L323-L333), [server/index.js:249-256](server/index.js#L249-L256), [server/db.js:289-299](server/db.js#L289-L299), `:401`, `:419` | `đã tái hiện` | API lộ `white_player_id`/`black_player_id` (PG & JSON ở `/api/rooms/:code`; JSON ở `/api/matches` & `/api/leaderboard`). `playerId` là credential duy nhất → kẻ tấn công chiếm ghế Alice và đầu hàng thay Alice. | Tách `publicId` khỏi `secretToken` (`crypto.randomBytes(32)`) hash lưu DB; tuyệt đối không trả token hoặc ID nội bộ ra REST API; bắt buộc xác thực token khi `join_room`/reconnect/resign. | Test tích hợp: `/api/rooms/:code`, `/api/matches`, `/api/leaderboard` không chứa token/ID bí mật; WS dùng `publicId` hoặc token sai bị từ chối `401/error`. |
| `REL-P0-03` | **P0** | [server/db.js:21-36](server/db.js#L21-L36) | `đã tái hiện` | Trong `NODE_ENV=production` với `DATABASE_URL` không kết nối được, server im lặng fallback về `local-json` và `/api/health` trả `200`. Mất dữ liệu âm thầm trên ephemeral container. | Trong `NODE_ENV=production` (hoặc khi `DATABASE_URL` được khai báo mà không bật cờ `ALLOW_JSON_FALLBACK=true`), ném lỗi và thoát `process.exit(1)` rõ ràng. | Chạy server với `NODE_ENV=production` + `DATABASE_URL` sai → thoát mã lỗi khác `0`. |
| `SEC-P1-01` | **P1** | [server/db.js:25](server/db.js#L25) | `suy luận từ code` | Postgres TLS dùng `rejectUnauthorized: false` mặc định. | Đọc `PGSSLMODE` / `DATABASE_CA_CERT` chuẩn, mặc định `rejectUnauthorized: true` khi SSL bật (giữ opt-in env cho mạng nội bộ Railway nếu cần chứng chỉ self-signed). | Test cấu hình kết nối từ biến env + kiểm tra cảnh báo khi tắt xác thực. |
| `SEC-P1-02` | **P1** | [server/index.js:295](server/index.js#L295) | `đã tái hiện` | CORS mở toang `Access-Control-Allow-Origin: *` cho mọi API REST. | Giới hạn theo allowlist `ALLOWED_ORIGINS` (mặc định same-origin + `chessorax.online` + dev localhost). | Gọi OPTIONS/GET từ `Origin: https://evil.example` → không trả `*`. |
| `SEC-P1-03` | **P1** | [server/index.js:412](server/index.js#L412) | `đã tái hiện` | WebSocket không kiểm tra `Origin` (đã chấp nhận `https://evil.example`), không rate limit, không heartbeat ping/pong, không giới hạn `maxPayload`. | Thêm `verifyClient` kiểm tra Origin, `maxPayload: 16384`, ping/pong heartbeat 30s, rate limit theo IP & per-socket (vd. 20 msg/s). | WS từ origin lạ bị từ chối `403`; payload >16 KB bị đóng kết nối; spam bị chặn. |
| `SEC-P1-04` | **P1** | [server/index.js:352-378](server/index.js#L352-L378) | `suy luận từ code` | `POST /api/rooms` không rate limit, không giới hạn số phòng mỗi IP/player → nguy cơ spam làm tràn `activeRooms` và DB. | Thêm rate limit, giới hạn số phòng `waiting` tối đa mỗi player, và validation schema JSON chặt. | Test gửi >N request liên tiếp nhận `429`. |
| `SEC-P1-05` | **P1** | [server/index.js:249-264](server/index.js#L249-L264) | `suy luận từ code` | Reconnect ghi đè socket mà không đóng socket cũ và chưa có xác thực token. | Chỉ cho phép reconnect bằng token bí mật hợp lệ; đóng socket cũ với mã chuẩn (`4001 replaced`). | Test 2 WS mở cùng token → socket cũ nhận event close rõ ràng. |
| `SEC-P1-06` | **P1** | [server/index.js:34-44](server/index.js#L34-L44) | `suy luận từ code` | `makeRoomCode` và `cleanPlayerId` dùng `Math.random()`. | Đổi sang `crypto.randomInt()` / `crypto.randomBytes()`. | Code review + unit test độ dài/bảng ký tự. |
| `SEC-P2-01` | **P2** | [server/index.js:394-400](server/index.js#L394-L400) | `đã tái hiện` (không lộ file) / `suy luận từ code` (nên gia cố) | Đã thử `/../../package.json` và `/%2e%2e/` đều trả `index.html`, chưa lộ file. Tuy nhiên chưa có `decodeURIComponent` an toàn, chưa kiểm tra `path.resolve(...).startsWith(DIST_DIR + path.sep)` và chưa chặn dotfile (`.env`, `.git`). | Gia cố static resolver dùng `path.resolve` + check prefix + chặn dotfile + trả `404` cho asset tĩnh thiếu thay vì `index.html`. | Unit test traversal/dotfile trả `403`/`404`. |
| `SEC-P2-02` | **P2** | [server/index.js:291-410](server/index.js#L291-L410) | `suy luận từ code` | Thiếu HTTP security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options`, `CSP` cơ bản). | Bổ sung security headers tối thiểu phù hợp WebGL/WS/same-origin. | Kiểm tra header response HTTP bằng `curl`/test. |
| `SEC-P2-03` | **P2** | [Dockerfile:16-29](Dockerfile#L16-L29) | `suy luận từ code` | Container chạy bằng user `root`, không có `HEALTHCHECK`, dùng `npm ci \|\| npm install` che giấu sai lệch `package-lock.json`. | Chuyển sang `USER node`, bỏ fallback `\|\| npm install`, thêm `HEALTHCHECK` tới `/api/health`. | Build & kiểm tra `id` trong container + `docker inspect`. |
| `SEC-P3-01` | **P3** | [server/index.js:376](server/index.js#L376) | `suy luận từ code` | Trả trực tiếp `err.message` ra HTTP `400` khi JSON lỗi/DB lỗi (có thể lộ chi tiết nội bộ). | Trả mã lỗi chuẩn (`VALIDATION_ERROR`) và log chi tiết phía server. | Test gửi JSON lỗi → không lộ stack/thông báo DB. |
| `SEC-P3-02` | **P3** | [src/main.js:419](src/main.js#L419) | `suy luận từ code` | Chèn `hist[i].san` qua `innerHTML`. | Dùng `textContent` / tạo `<span>` bằng DOM API. | Review code + test render biên bản. |

---

## 8. Khảo sát Hiệu suất (Performance Audit)

| Chỉ số | Giá trị đo được | Trạng thái | Ghi chú |
|---|---:|---|---|
| JS bundle production (uncompressed) | **854,802 B** (`dist/assets/index-B2lAUrGU.js`) | `đã đo` | Chưa nén HTTP, chưa code-split |
| CSS bundle production (uncompressed) | **20,786 B** (`dist/assets/index-DAA_NzIe.css`) | `đã đo` | — |
| Asset 3D tải chặn trước trận (`kaykit` + `cc0`) | **39,145,805 B** (~39.15 MB) | `đã đo` | Chặn nút `Khai Chiến` đến khi tải xong |
| Asset 3D thế giới nền (`world/`) | **2,677,863 B** (~2.68 MB) | `đã đo` | Nạp bất đồng bộ sau scene |
| Nén HTTP (`Content-Encoding` trên JS & `.glb`) | **`(none)`** dù client gửi `Accept-Encoding: gzip, br` | `đã tái hiện` | [server/index.js:401-409](server/index.js#L401-L409) pipe thẳng file không nén |
| Cache header trên asset chưa hash (`.glb`) | `public, max-age=2592000, immutable` | `đã tái hiện` | Nguy hiểm khi cập nhật model cùng tên file mà không đổi query/hash |
| `public/og-cover.png` | **1,141,943 B** (~1.14 MB) | `đã đo` | Nặng so với ảnh Open Graph |
| FPS thực tế trên Android tầm trung / iPhone | — | `chưa đo` | Cần thiết bị thật ở Phase 6/7/8 |
| Frame time (p50/p95), Draw calls, Triangles, GPU/Heap memory | — | `chưa đo` | Cần Chrome DevTools Performance + `renderer.info` |
| Thời gian tải lần đầu & chơi được trên 4G | — | `chưa đo` | Cần throttle mạng thật / Lighthouse mobile |
| Latency API, p95/p99 & tải đồng thời WS | — | `chưa đo` | Lập kịch bản load test ở Phase 8 |
| `EXPLAIN ANALYZE` các truy vấn PostgreSQL | — | `chưa đo` | Không kết nối DB production trong Phase 0 |

### Điểm nghẽn hiệu suất chính từ mã nguồn (`suy luận từ code`)
1. `preloadAll()` chặn màn đầu với 39.15 MB không nén; không nén Meshopt/Draco hay KTX2.
2. `src/chess/ai.js` chạy minimax depth 3 đồng bộ trên main thread → dễ giật/đơ animation khi AI suy nghĩ ở cấp Khó (`src/main.js:704`). Cần chuyển sang Web Worker.
3. Không có HTTP compression (`gzip`/`brotli`) trên Node server — dù Railway/Cloudflare edge có thể nén một phần văn bản khi bật proxy, hiện `chessorax.online` đang cấu hình **`DNS only`** nên traffic đi thẳng tới Node không nén!
4. `src/scene/warriorFactory.js` vẫn import tĩnh và tạo 6 texture thừa lúc boot.
5. `src/scene/chessBoard3D.js` rò rỉ geometry/material qua mỗi nước chọn/gợi ý/lịch sử.

---

## 9. Kiểm thử & DevOps

- **Testing (`đã kiểm chứng`):** Chưa có bất kỳ test unit, integration, API, E2E, visual regression hay load test nào trong repo. Không có `test` script trong `package.json`.
- **Lint / Format / Type check (`đã kiểm chứng`):** Không có ESLint, Prettier hay `tsconfig.json`/`checkJs`.
- **CI/CD (`đã kiểm chứng`):** Chưa có `.github/workflows/`.
- **Docker (`suy luận từ code`):**
  - `Dockerfile:1-29` multi-stage gọn nhưng chạy `root`, không `HEALTHCHECK`, và `npm ci || npm install` che lệch lockfile.
  - `.dockerignore` đã loại `public/models/references` và `scripts` (tốt), nhưng **Vite build local** vẫn chép `public/models/references` (7.05 MB) vào `dist/`.
- **Logging & Monitoring (`suy luận từ code`):** Dùng `console.info/warn/error` tự do, chưa có JSON structured log, `requestId`, metrics hay cảnh báo sự cố.

---

## 10. Nợ kỹ thuật (Technical Debt Register)

| Mã nợ | Mô tả | Ảnh hưởng | Chi phí sửa | Kế hoạch |
|---|---|---|---|---|
| `TD-01` | `src/main.js` 1,958 dòng (78.5 KB) gộp mọi trách nhiệm | Khó test, dễ hồi quy khi thêm auth/shop/inventory | Trung bình | Phase 2 (tách dần sau khi có test nền) |
| `TD-02` | `README.md` lỗi thời + `nginx.conf.template` thừa | Gây nhầm lẫn khi onboard/deploy | Thấp | Phase 1 |
| `TD-03` | `warriorFactory.js` (35.5 KB) + 3 hàm texture Trung Hoa thừa vẫn import tĩnh | Tăng bundle & tạo 6 texture thừa mỗi lần vào game | Thấp | Phase 2 (dynamic import hoặc xóa khi chủ dự án duyệt) |
| `TD-04` | Server tự gọi `chess.js` trực tiếp thay vì dùng domain helper dùng chung với client | Nguy cơ lệch quy tắc trạng thái/nhãn `total_moves` | Trung bình | Phase 2 |
| `TD-05` | `local-json` vs Postgres trả schema JSON khác nhau | Bug ẩn chỉ xuất hiện ở prod hoặc local | Thấp | Phase 1 |
| `TD-06` | `public/models/references/` nằm trong `public/` nên `vite build` local chép vào `dist/` | Gây lệch dung lượng build local vs Docker | Thấp | Phase 2 (di chuyển ra ngoài `public/` sau khi hỏi ý kiến) |
| `TD-07` | Minimax AI chạy đồng bộ trên main thread | Khựng FPS trên mobile cấp AI Khó | Thấp–Trung bình | Phase 7 (Web Worker) |
| `TD-08` | Chưa có `dispose()` chuẩn trên `steppeWorld`, `battleEffects`, `soundEngine`, `chessBoard3D` | Rò VRAM khi đổi bàn cờ / chuyển màn nhiều lần (bắt buộc cho tính năng 2 bàn cờ MVP) | Trung bình | Phase 2 / Phase 6 |

---

## 11. Những gì NÊN GIỮ LẠI vs CẦN SỬA

### Giữ lại (giá trị cao, đã chạy ổn)
- Stack gọn nhẹ hiện tại: **Vite + Three.js + `chess.js` + Node `http`/`ws` + PostgreSQL** (không cần viết lại sang React hay framework nặng).
- `src/chess/rules.js` (đã bọc FIDE chuẩn qua `chess.js`).
- Các tối ưu 3D đã làm tốt: `InstancedMesh` bàn cờ/cỏ/bụi/đá bước, 1 `hitPlane`, shader GPU cờ/nước/bụi phấn, shadow cache 1Hz/2-frame, 3-way staggered idle skinning, adaptive DPR.
- Hệ thống bảng màu hỗ trợ mù màu (`colorblind`, `mono`, `classic`) và UI mobile drawer `<= 768px`.
- 2 phe KayKit CC0 + 2 ngựa Quaternius CC0 + gói cảnh `world/` CC0 và cơ chế `escapeHtml()` ở render danh sách online.

### Bắt buộc sửa / xây thêm
- 3 lỗi P0 (`SEC-P0-01`, `SEC-P0-02`, `REL-P0-03`) + hardening WS/CORS/TLS/rate-limit/heartbeat.
- Dọn `activeRooms`, SQL transaction, versioned DB migrations, graceful shutdown.
- Test runner nền (`node:test` có sẵn ở Node 22 hoặc hỏi thêm thư viện) + CI GitHub Actions.
- Tách module dần từ `src/main.js`, Web Worker cho AI, `webglcontextlost` + `orientationchange`, nén HTTP + tối ưu tải GLB (Draco/Meshopt/lazy load) + sửa leak GPU trước khi thêm phe thứ 3 và bàn cờ thứ 2.

