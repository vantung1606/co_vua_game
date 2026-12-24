# Cờ Vua Thảo Nguyên 3D (Steppe Chess)

Game cờ vua 3D trên nền **Three.js + Vite + chess.js**, chuẩn luật FIDE đầy đủ (nhập thành, bắt tốt qua đường, phong cấp, chiếu, chiếu hết, hòa cờ), đấu AI 3 cấp độ hoặc 2 người chơi tại chỗ, hiệu ứng giao chiến & âm thanh Web Audio.

## Nhân vật & Thế giới 3D (CC0)
- **Phe Trắng (Liên Minh Anh Hùng):** `KayKit Adventurers` (CC0) — `Rogue_Hooded`, `Barbarian`, `Mage`, `Rogue`, `Knight` + ngựa trắng `Horse_White` (Quaternius CC0).
- **Phe Đen (Quân Đoàn Xương):** `KayKit Skeletons` (CC0) — `Skeleton_Minion`, `Skeleton_Warrior`, `Skeleton_Mage`, `Skeleton_Rogue` + ngựa ô `Horse` (Quaternius CC0).
- **Khung cảnh:** `KayKit Medieval Hexagon Pack` (CC0) — lâu đài, tháp canh, doanh trại, cối xay gió, rào đá, đồi núi & cây xanh + cỏ hoa thảo nguyên.

## Chạy local
```bash
npm install
npm run dev
```
Mở `http://localhost:5175`.

## Build production
```bash
npm run build
npm run preview
```

## Deploy lên Railway
Repo đã cấu hình sẵn `Dockerfile` (multi-stage `node:20-alpine` → `nginx:alpine`) và `nginx.conf.template` tự nhận `$PORT` của Railway, bật gzip và cache 30 ngày cho `.glb`/`.gltf`/`.bin`.

1. Trên Railway: **New Project** → **Deploy from GitHub repo** → chọn `vantung1606/co_vua_game`.
2. Railway tự build bằng `Dockerfile` (không cần cấu hình biến môi trường).
3. Vào **Settings → Networking → Generate Domain** để lấy link web công khai.
