# Cờ Vua Thảo Nguyên 3D (Chessorax)

Game cờ vua 3D trên nền **Three.js + Vite + chess.js**, backend **Node.js (`node:http` + `ws`) + PostgreSQL (`pg`)**, chuẩn luật FIDE đầy đủ (nhập thành, bắt tốt qua đường, phong cấp, chiếu, chiếu hết, hòa cờ), đấu AI 3 cấp độ, 2 người chơi cùng máy và chơi Online thời gian thực.

## Nhân vật & Thế giới 3D (CC0)
- **Mười bộ quân cờ**, mở sẵn cho mọi người. Bộ mặc định Medieval Kingdom dùng nhân vật KayKit dưới đây; chín bộ còn lại dựng bằng mã.
- **Cửa hàng:** nhân vật, bàn cờ, sân đấu, cảnh quan và gói, đều dùng thật trong ván đấu. Danh sách đầy đủ: [ASSET_CATALOG.md](ASSET_CATALOG.md).
- **Phe Trắng (Liên Minh Anh Hùng):** `KayKit Adventurers` (CC0) — `Rogue_Hooded`, `Barbarian`, `Mage`, `Rogue`, `Knight` + ngựa trắng `Horse_White` (Quaternius CC0).
- **Phe Đen (Quân Đoàn Xương):** `KayKit Skeletons` (CC0) — `Skeleton_Minion`, `Skeleton_Warrior`, `Skeleton_Mage`, `Skeleton_Rogue` + ngựa ô `Horse` (Quaternius CC0).
- **Khung cảnh:** `KayKit Medieval Hexagon Pack` (CC0) — lâu đài, tháp canh, doanh trại, cối xay gió, rào đá, đồi núi & cây xanh + cỏ hoa thảo nguyên.

## Chạy local
Cài dependency:
```bash
npm ci
```
Chạy song song backend API/WS (`:8080`) và Vite dev server (`:5175`):
```bash
# Terminal 1 (mặc định dùng local JSON ở ./data nếu chưa đặt DATABASE_URL)
npm run server

# Terminal 2
npm run dev
```
Mở `http://localhost:5175`.

## Kiểm thử & Build production
```bash
npm run build      # một ca kiểm thử cần dist/
npm test
npm run test:e2e   # cần Chrome; chạy trên bản build
npm start
```

## Biến môi trường Backend
- `PORT`: Cổng HTTP/WS (mặc định `8080` khi chạy local, Railway tự truyền `$PORT`).
- `NODE_ENV`: Đặt `production` khi triển khai.
- `DATABASE_URL`: Chuỗi kết nối PostgreSQL. **Lưu ý:** Trong `NODE_ENV=production` hoặc khi `DATABASE_URL` được khai báo mà kết nối lỗi, server sẽ **fail-fast** (thoát mã lỗi `1`) thay vì rơi về file JSON cục bộ.
- `DATABASE_SSL`: Đặt `false` nếu kết nối Postgres nội bộ không dùng TLS.
- `DATABASE_CA_CERT`: (Tùy chọn) Chứng chỉ CA PEM để xác thực TLS PostgreSQL (`rejectUnauthorized: true` là mặc định).
- `DATABASE_SSL_REJECT_UNAUTHORIZED`: Chỉ đặt `false` nếu endpoint Postgres dùng chứng chỉ self-signed chưa cấp CA (có log cảnh báo).
- `ALLOWED_ORIGINS`: Danh sách origin cho phép CORS/WS, phân tách bằng dấu phẩy (cùng domain/same-origin luôn được phép).
- `ROOM_FINISHED_TTL_MS` / `ROOM_WAITING_TTL_MS`: Thời gian giữ phòng không có socket trong RAM trước khi giải phóng (mặc định 5 phút / 15 phút; dữ liệu vẫn còn trong DB).
- `DATA_DIR`: Ghi đè thư mục lưu trữ `local-json` khi dev/test (mặc định `./data`).
- `RESEND_API_KEY`, `MAIL_FROM`, `PUBLIC_BASE_URL`: Gửi email đặt lại mật khẩu qua Resend. Thiếu hai biến đầu thì email **không được gửi**.
- `STARTING_GOLD`, `STARTING_GEMS`, `DAILY_GOLD`, `DAILY_GEMS`: Quà khởi đầu và quà mỗi ngày (mặc định `150`, `5`, `40`, `1`).
- `TEST_DATABASE_URL`: Chỉ khi kiểm thử, chạy thêm bộ kiểm thử tài khoản trên PostgreSQL thật. Dùng một cơ sở dữ liệu trống.
- `ALLOW_JSON_FALLBACK`: Chỉ dùng ngoài production (`true`) nếu cố ý muốn fallback về JSON khi Postgres local chưa bật.

## Tài liệu
[Khảo sát](PROJECT_AUDIT.md) · [Báo cáo triển khai](IMPLEMENTATION_REPORT.md) · [API](API_DOCUMENTATION.md) · [Cơ sở dữ liệu](DATABASE_DOCUMENTATION.md) · [Kiểm thử](TEST_REPORT.md) · [Vật phẩm 3D](ASSET_CATALOG.md) · [Vận hành](DEPLOYMENT.md)

## Deploy lên Railway
Repo chạy bằng multi-stage `Dockerfile` (`node:20-alpine` build `dist/` → `node:20-alpine` chạy `node server/index.js` với user non-root `node`, `HEALTHCHECK` tới `/api/health`, phục vụ static + REST API + WebSocket `/ws` + PostgreSQL migrations có version).

> **Lưu ý khi nâng cấp DB production có sẵn:** Trước khi chạy migration `002_integrity_indexes.sql`, kiểm tra không có bản ghi `(room_code, ply)` trùng trong `room_moves`. Ngoài ra nếu kết nối Railway Postgres báo lỗi TLS `self-signed certificate`, hãy cấp `DATABASE_CA_CERT` (hoặc tạm đặt `DATABASE_SSL_REJECT_UNAUTHORIZED=false` trong lúc chuyển đổi).
